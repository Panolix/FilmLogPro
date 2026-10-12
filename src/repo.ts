import { invoke } from "@tauri-apps/api/core";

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
  if (hit) return hit;
  const data = await invoke<string>("frame_thumbnail", { path, maxSide, rotate, flipH, crop });
  thumbCache.set(key, data);
  return data;
}

export const repo = {
  readJson: <T>(relPath: string) => invoke<T>("read_json", { relPath }),
  writeJson: (relPath: string, value: unknown) =>
    invoke<void>("write_json", { relPath, value }),
  listJson: (relDir: string) => invoke<string[]>("list_json", { relDir }),
  trashFile: (relPath: string) => invoke<void>("trash_file", { relPath }),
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
