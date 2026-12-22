import { invoke } from "@tauri-apps/api/core";

type PendingWrite = {
  snapshot: unknown;
  timer: ReturnType<typeof setTimeout> | null;
  inFlight: boolean;
  listeners: { resolve: () => void; reject: (error: unknown) => void }[];
};

const pendingWrites = new Map<string, PendingWrite>();
const failedWrites = new Map<string, unknown>();
let errorReported = false;
let writeErrorHandler: ((relPath: string, error: unknown | null) => void) | null = null;

export function setWriteErrorHandler(
  handler: ((relPath: string, error: unknown | null) => void) | null
): void {
  writeErrorHandler = handler;
}

export async function retryFailedWrites(): Promise<void> {
  const entries = [...failedWrites.entries()];
  failedWrites.clear();
  let firstError: unknown = null;
  for (const [relPath, value] of entries) {
    try {
      await writeJsonQueued(relPath, value, 0);
    } catch (error) {
      if (!failedWrites.has(relPath)) failedWrites.set(relPath, value);
      if (firstError === null) firstError = error;
    }
  }
  if (firstError !== null) throw firstError;
}

/**
 * Flushes coalesced writes and retries previously failed ones. Throws if any
 * write still cannot be saved, leaving the failed entries queued for a later
 * retry. Use before destructive vault operations so stale snapshots never
 * land after the operation.
 */
export async function flushAllWrites(): Promise<void> {
  await flushQueuedWrites();
  await retryFailedWrites();
}

export function clearFailedWrites(): void {
  failedWrites.clear();
  errorReported = false;
}

function settle(relPath: string, entry: PendingWrite, error?: unknown): void {
  entry.inFlight = false;
  const listeners = entry.listeners;
  entry.listeners = [];
  if (pendingWrites.get(relPath) === entry) {
    pendingWrites.delete(relPath);
  }
  for (const listener of listeners) {
    if (error === undefined) listener.resolve();
    else listener.reject(error);
  }
}

async function drain(relPath: string, entry: PendingWrite): Promise<void> {
  while (true) {
    const snapshot = entry.snapshot;
    try {
      await invoke<void>("write_json", { relPath, value: snapshot });
      failedWrites.delete(relPath);
      if (errorReported && failedWrites.size === 0) {
        errorReported = false;
        writeErrorHandler?.(relPath, null);
      }
    } catch (error) {
      failedWrites.set(relPath, entry.snapshot);
      errorReported = true;
      writeErrorHandler?.(relPath, error);
      settle(relPath, entry, error);
      return;
    }
    if (entry.snapshot === snapshot) {
      settle(relPath, entry);
      return;
    }
  }
}

export function writeJsonQueued(relPath: string, value: unknown, coalesceMs = 200): Promise<void> {
  failedWrites.delete(relPath);
  let entry = pendingWrites.get(relPath);
  if (!entry) {
    entry = { snapshot: value, timer: null, inFlight: false, listeners: [] };
    pendingWrites.set(relPath, entry);
  } else {
    entry.snapshot = value;
    if (entry.timer !== null) {
      clearTimeout(entry.timer);
      entry.timer = null;
    }
  }
  const target = entry;
  return new Promise<void>((resolve, reject) => {
    target.listeners.push({ resolve, reject });
    // A drain is already running; it will observe the new snapshot and loop.
    if (target.inFlight) return;
    target.timer = setTimeout(() => {
      target.timer = null;
      if (pendingWrites.get(relPath) === target) {
        target.inFlight = true;
        void drain(relPath, target);
      }
    }, coalesceMs);
  });
}

export async function flushQueuedWrites(relPath?: string): Promise<void> {
  if (relPath === undefined) {
    await Promise.all([...pendingWrites.keys()].map((key) => flushQueuedWrites(key)));
    return;
  }
  const entry = pendingWrites.get(relPath);
  if (!entry) return;
  if (entry.timer !== null) {
    clearTimeout(entry.timer);
    entry.timer = null;
  }
  if (!entry.inFlight) {
    entry.inFlight = true;
    void drain(relPath, entry);
  }
  await new Promise<void>((resolve, reject) => {
    entry.listeners.push({ resolve, reject });
  });
}

export const repo = {
  readJson: <T>(relPath: string) => invoke<T>("read_json", { relPath }),
  writeJson: (relPath: string, value: unknown) =>
    invoke<void>("write_json", { relPath, value }),
  listJson: (relDir: string) => invoke<string[]>("list_json", { relDir }),
  trashFile: (relPath: string) => invoke<void>("trash_file", { relPath }),
  quarantineFile: (relPath: string) => invoke<string>("quarantine_file", { relPath }),
  backupVault: (externalDir?: string) =>
    invoke<string>("backup_vault", { externalDir: externalDir ?? null }),
  saveTextFile: (path: string, contents: string) =>
    invoke<void>("save_text_file", { path, contents }),
  exportBundle: (path: string) => invoke<void>("export_bundle", { path }),
  listTrash: () => invoke<{ name: string; origin: string | null }[]>("list_trash"),
  restoreFromTrash: (name: string) => invoke<string>("restore_from_trash", { name }),
  deletePermanent: (name: string) => invoke<void>("delete_permanent", { name }),
  emptyTrash: () => invoke<number>("empty_trash"),
  listBackups: () =>
    invoke<{ name: string; created_ms: number; files: number }[]>("list_backups"),
  restoreBackup: (name: string) => invoke<number>("restore_backup", { name }),
  writeXmpSidecars: (files: { path: string; contents: string }[]) =>
    invoke<number>("write_xmp_sidecars", { files }),
  importBundle: (path: string) => invoke<number>("import_bundle", { path }),
};

export function newId(): string {
  return crypto.randomUUID();
}
