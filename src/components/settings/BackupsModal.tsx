import { useEffect, useState } from "react";
import Modal from "../Modal";
import { repo } from "../../repo";
import { useT } from "../../i18n";

interface BackupEntry {
  name: string;
  created_ms: number;
  files: number;
}

function formatDate(ms: number): string {
  if (!ms) return "unknown date";
  const d = new Date(Number(ms));
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function BackupsModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [items, setItems] = useState<BackupEntry[] | null>(null);

  const refresh = async () => {
    try {
      setItems(await repo.listBackups());
    } catch (error) {
      window.alert(`Failed to list backups: ${error}`);
      setItems([]);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const restore = async (entry: BackupEntry) => {
    if (
      !window.confirm(
        `Restore ${formatDate(entry.created_ms)}?\n\n${entry.files} JSON files from this backup will be copied back over your current vault data (files not in the backup are kept). Scans are unaffected.`
      )
    ) {
      return;
    }
    try {
      const count = await repo.restoreBackup(entry.name);
      window.alert(`Restored ${count} file${count === 1 ? "" : "s"}.`);
      onClose();
    } catch (error) {
      window.alert(`Restore failed: ${error}`);
    }
  };

  return (
    <Modal title={t("Backups")} onClose={onClose}>
      {items === null ? (
        <div className="meta">{t("Loading…")}</div>
      ) : items.length === 0 ? (
        <div className="empty-state panel">
          No backups yet — use "Back up now" to snapshot your vault.
        </div>
      ) : (
        <div className="row-list">
          {items.map((entry) => (
            <div className="row-item" key={entry.name}>
              <div className="grow">
                <div className="title">{formatDate(entry.created_ms)}</div>
                <div className="sub">{entry.files} JSON files · {entry.name}</div>
              </div>
              <button className="btn" onClick={() => void restore(entry)}>{t("Restore")}</button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
