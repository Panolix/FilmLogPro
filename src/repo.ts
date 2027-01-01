import { invoke } from "@tauri-apps/api/core";

type PendingWrite = {
  snapshot: unknown;
  timer: ReturnType<typeof setTimeout> | null;
  inFlight: boolean;
  listeners: { resolve: () => void; reject: (error: unknown) => void }[];
};

const pendingWrites = new Map<string, PendingWrite>();
const failedWrites = new Map<string, unknown>();
const blockedPaths = new Set<string>();
let errorReported = false;
let writeErrorHandler: ((relPath: string, error: unknown | null) => void) | null = null;

export function setWriteErrorHandler(
  handler: ((relPath: string, error: unknown | null) => void) | null
): void {
  writeErrorHandler = handler;
}

export async function retryFailedWrites(): Promise<void> {
  const keys = [...failedWrites.keys()];
  let firstError: unknown = null;
  for (const relPath of keys) {
    // A trashed/deleted file may have been discarded while earlier retries ran.
    if (blockedPaths.has(relPath) || !failedWrites.has(relPath)) continue;
    // A newer coalesced write for the same file supersedes the failed snapshot.
    if (pendingWrites.has(relPath)) continue;
    const value = failedWrites.get(relPath);
    try {
      await writeJsonQueued(relPath, value, 0);
    } catch (error) {
      if (firstError === null) firstError = error;
    }
  }
  if (firstError !== null) throw firstError;
}

/** Drops a failed snapshot for a path that no longer exists (e.g. it was trashed). */
export function discardFailedWrite(relPath: string): void {
  if (!failedWrites.delete(relPath)) return;
  if (errorReported && failedWrites.size === 0) {
    errorReported = false;
    writeErrorHandler?.(relPath, null);
  }
}

/**
 * Blocks new writes for a path that is about to be trashed, cancels its
 * pending timer/failed snapshot and rejects waiting callers so no write can
 * land after the file has been moved to Trash.
 */
export function blockWrites(relPath: string): void {
  blockedPaths.add(relPath);
  discardFailedWrite(relPath);
  const entry = pendingWrites.get(relPath);
  if (!entry) return;
  if (entry.timer !== null) {
    clearTimeout(entry.timer);
    entry.timer = null;
  }
  if (!entry.inFlight) {
    pendingWrites.delete(relPath);
    const listeners = entry.listeners;
    entry.listeners = [];
    for (const listener of listeners) listener.reject(new Error(`Write cancelled: ${relPath}`));
  }
}

export function unblockWrites(relPath: string): void {
  blockedPaths.delete(relPath);
}

/**
 * Flushes coalesced writes and retries previously failed ones until nothing is
 * left queued (an awaited flush can queue follow-up writes such as stock
 * adjustments). Throws if any write still cannot be saved, leaving the failed
 * entries queued for a later retry. Use before destructive vault operations so
 * stale snapshots never land after the operation.
 */
export async function flushAllWrites(): Promise<void> {
  for (let pass = 0; pass < 20; pass += 1) {
    if (pendingWrites.size > 0) await flushQueuedWrites();
    if (failedWrites.size > 0) await retryFailedWrites();
    if (pendingWrites.size === 0 && failedWrites.size === 0) return;
  }
  throw new Error("Could not finish saving all pending changes");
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
      if (!blockedPaths.has(relPath)) {
        failedWrites.set(relPath, entry.snapshot);
        errorReported = true;
        writeErrorHandler?.(relPath, error);
      }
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
  if (blockedPaths.has(relPath)) {
    return Promise.reject(new Error(`File is being removed: ${relPath}`));
  }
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
