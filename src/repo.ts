import { invoke } from "@tauri-apps/api/core";

const THUMB_CACHE_LIMIT = 400;

const thumbCache = new Map<string, string>();

export interface ThumbGeometry {
  rotate?: number;
  flipH?: boolean;
  crop?: { x: number; y: number; w: number; h: number };
}

async function loadThumbnail(
  path: string,
  maxSide: number,
  geo?: ThumbGeometry
): Promise<string> {
  const rotate = geo?.rotate ?? 0;
  const flipH = geo?.flipH ?? false;
  const crop = geo?.crop ?? null;
  const key = `${path}|${maxSide}|${rotate}|${flipH}|${crop ? JSON.stringify(crop) : ""}`;
  const hit = thumbCache.get(key);
  if (hit) {
    thumbCache.delete(key);
    thumbCache.set(key, hit);
    return hit;
  }
  const data = await invoke<string>("frame_thumbnail", { path, maxSide, rotate, flipH, crop });
  thumbCache.set(key, data);
  while (thumbCache.size > THUMB_CACHE_LIMIT) {
    const oldest = thumbCache.keys().next().value;
    if (oldest === undefined) break;
    thumbCache.delete(oldest);
  }
  return data;
}

type PendingWrite = {
  snapshot: unknown;
  timer: ReturnType<typeof setTimeout> | null;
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
  for (const [relPath, value] of entries) {
    await writeJsonQueued(relPath, value, 0);
  }
}

export function clearFailedWrites(): void {
  failedWrites.clear();
  errorReported = false;
}

function settle(relPath: string, entry: PendingWrite, error?: unknown): void {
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
    entry = { snapshot: value, timer: null, listeners: [] };
    pendingWrites.set(relPath, entry);
  } else {
    entry.snapshot = value;
    if (entry.timer !== null) clearTimeout(entry.timer);
  }
  const target = entry;
  return new Promise<void>((resolve, reject) => {
    target.listeners.push({ resolve, reject });
    target.timer = setTimeout(() => {
      target.timer = null;
      if (pendingWrites.get(relPath) === target) {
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
  backupVault: () => invoke<string>("backup_vault"),
  listScanFiles: (path: string) => invoke<string[]>("list_scan_files", { path }),
  saveTextFile: (path: string, contents: string) =>
    invoke<void>("save_text_file", { path, contents }),
  exportBundle: (path: string) => invoke<void>("export_bundle", { path }),
  listTrash: () => invoke<{ name: string; origin: string | null }[]>("list_trash"),
  restoreFromTrash: (name: string) => invoke<void>("restore_from_trash", { name }),
  deletePermanent: (name: string) => invoke<void>("delete_permanent", { name }),
  emptyTrash: () => invoke<number>("empty_trash"),
  listBackups: () =>
    invoke<{ name: string; created_ms: number; files: number }[]>("list_backups"),
  restoreBackup: (name: string) => invoke<number>("restore_backup", { name }),
  saveBase64File: (path: string, data: string) =>
    invoke<void>("save_base64_file", { path, data }),
  copyScansToVault: (sourceDir: string, fileNames: string[], subFolder: string) =>
    invoke<string>("copy_scans_to_vault", { sourceDir, fileNames, subFolder }),
  writeXmpSidecars: (files: { path: string; contents: string }[]) =>
    invoke<number>("write_xmp_sidecars", { files }),
  frameThumbnail: loadThumbnail,
  bakeCorrected: (
    sourcePath: string,
    destPath: string,
    geo?: ThumbGeometry
  ) =>
    invoke<void>("bake_corrected", {
      sourcePath,
      destPath,
      rotate: geo?.rotate ?? 0,
      flipH: geo?.flipH ?? false,
      crop: geo?.crop ?? null,
    }),
  importBundle: (path: string) => invoke<number>("import_bundle", { path }),
};

export function newId(): string {
  return crypto.randomUUID();
}
