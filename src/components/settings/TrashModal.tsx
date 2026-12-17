import { useCallback, useEffect, useState } from "react";
import Modal from "../Modal";
import { repo, flushAllWrites } from "../../repo";
import { useStore } from "../../store";
import { useT } from "../../i18n";
import { confirmAction, notify } from "../../feedback";

interface TrashEntry {
  name: string;
  origin: string | null;
}

export default function TrashModal({ onClose, onChanged }: { onClose: () => void; onChanged?: () => void }) {
  const t = useT();
  const reloadData = useStore((s) => s.reloadData);
  const [items, setItems] = useState<TrashEntry[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setItems(await repo.listTrash());
    } catch (error) {
      notify(`${t("Failed to read Trash")}: ${error}`, "danger");
      setItems([]);
    }
  }, [t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const restore = async (entry: TrashEntry) => {
    setBusy(`restore:${entry.name}`);
    try {
      await flushAllWrites();
      await repo.restoreFromTrash(entry.name);
      await reloadData();
      await refresh();
      onChanged?.();
    } catch (error) {
      notify(`${t("Restore failed")}: ${error}`, "danger");
    } finally {
      setBusy(null);
    }
  };

  const removeForever = async (entry: TrashEntry) => {
    const ok = await confirmAction(
      `${t("Permanently delete")} ${entry.name}? ${t("This cannot be undone.")}`,
      { confirmLabel: t("Delete forever"), danger: true }
    );
    if (!ok) return;
    setBusy(`delete:${entry.name}`);
    try {
      await repo.deletePermanent(entry.name);
      await refresh();
      onChanged?.();
    } catch (error) {
      notify(`${t("Delete failed")}: ${error}`, "danger");
    } finally {
      setBusy(null);
    }
  };

  const emptyAll = async () => {
    if (!items || items.length === 0) return;
    const ok = await confirmAction(
      `${t("Permanently delete all")} ${items.length} ${items.length === 1 ? t("item") : t("items")} ${t("in the Trash? This cannot be undone.")}`,
      { confirmLabel: t("Delete all"), danger: true }
    );
    if (!ok) return;
    setBusy("empty");
    try {
      const count = await repo.emptyTrash();
      await refresh();
      onChanged?.();
      notify(`${t("Deleted")} ${count} ${count === 1 ? t("item") : t("items")}.`, "success");
    } catch (error) {
      notify(`${t("Empty Trash failed")}: ${error}`, "danger");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal title={t("Trash")} onClose={onClose}>
      {items !== null && items.length > 0 && (
        <div className="modal-foot" style={{ marginTop: 0, marginBottom: "var(--sp-3)", justifyContent: "flex-start" }}>
          <button className="btn" onClick={() => void emptyAll()} disabled={busy !== null}>
            {busy === "empty" ? `${t("Working…")}` : `${t("Delete all")} (${items.length})`}
          </button>
        </div>
      )}
      {items === null ? (
        <div className="meta">{t("Loading…")}</div>
      ) : items.length === 0 ? (
        <div className="empty-state panel">{t("Trash is empty — deleted rolls and sessions land here first.")}</div>
      ) : (
        <div className="row-list">
          {items.map((item) => (
            <div className="row-item" key={item.name}>
              <div className="grow">
                <div className="title">{item.origin ? item.name.split("__").slice(1).join("__") : item.name}</div>
                <div className="sub">
                  {item.origin ? `${t("from")} ${item.origin}` : t("unknown origin — cannot restore")}
                </div>
              </div>
              {item.origin && (
                <button className="btn" onClick={() => void restore(item)} disabled={busy !== null}>
                  {busy === `restore:${item.name}` ? t("Working…") : t("Restore")}
                </button>
              )}
              <button className="btn ghost" onClick={() => void removeForever(item)} disabled={busy !== null}>
                {busy === `delete:${item.name}` ? t("Working…") : t("Delete forever")}
              </button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
