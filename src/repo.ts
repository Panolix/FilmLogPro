import { invoke } from "@tauri-apps/api/core";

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
};

export function newId(): string {
  return crypto.randomUUID();
}
