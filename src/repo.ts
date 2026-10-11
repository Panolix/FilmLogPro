import { invoke } from "@tauri-apps/api/core";

const thumbCache = new Map<string, string>();

async function loadThumbnail(path: string, maxSide: number): Promise<string> {
  const key = `${path}|${maxSide}`;
  const hit = thumbCache.get(key);
  if (hit) return hit;
  const data = await invoke<string>("frame_thumbnail", { path, maxSide });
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
};

export function newId(): string {
  return crypto.randomUUID();
}
