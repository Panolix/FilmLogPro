import { useCallback, useEffect, useState } from "react";
import Modal from "../Modal";
import { repo, flushAllWrites } from "../../repo";
import { useStore } from "../../store";
import { useT } from "../../i18n";
import { confirmAction, notify } from "../../feedback";

interface BackupEntry {
  name: string;
  created_ms: number;
  files: number;
}

function formatDate(ms: number): string {
  if (!ms) return "—";
  const d = new Date(Number(ms));
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function BackupsModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [items, setItems] = useState<BackupEntry[] | null>(null);
  const [restoring, setRestoring] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setItems(await repo.listBackups());
    } catch (error) {
      notify(`${t("Failed to list backups")}: ${error}`, "danger");
      setItems([]);
    }
  }, [t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const restore = async (entry: BackupEntry) => {
    const ok = await confirmAction(
      `${t("Restore")} ${formatDate(entry.created_ms)}?\n\n${entry.files} ${t("JSON files from this backup will be copied back over your current vault data (files not in the backup are kept). Scans are unaffected.")}`,
      { confirmLabel: t("Restore"), danger: true }
    );
    if (!ok) return;
    setRestoring(entry.name);
    try {
      await flushAllWrites();
      const count = await repo.restoreBackup(entry.name);
      await useStore.getState().reloadData();
      await refresh();
      notify(`${t("Restored")} ${count} ${count === 1 ? t("file") : t("files")}.`, "success");
      onClose();
    } catch (error) {
      notify(`${t("Restore failed")}: ${error}`, "danger");
    } finally {
      setRestoring(null);
    }
  };

  return (
    <Modal title={t("Backups")} onClose={onClose}>
      {items === null ? (
        <div className="meta">{t("Loading…")}</div>
      ) : items.length === 0 ? (
        <div className="empty-state panel">
          {t('No backups yet — use "Back up now" to snapshot your vault.')}
        </div>
      ) : (
        <div className="row-list">
          {items.map((entry) => (
            <div className="row-item" key={entry.name}>
              <div className="grow">
                <div className="title">{formatDate(entry.created_ms)}</div>
                <div className="sub">{entry.files} {t("JSON files")} · {entry.name}</div>
              </div>
              <button
                className="btn"
                onClick={() => void restore(entry)}
                disabled={restoring !== null}
              >
                {restoring === entry.name ? t("Working…") : t("Restore")}
              </button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
