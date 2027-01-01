import { useCallback, useEffect, useState } from "react";
import Modal from "../Modal";
import { repo } from "../../repo";
import { useStore } from "../../store";
import { useT } from "../../i18n";
import { stockLabel } from "../../stocks";
import { confirmAction, notify } from "../../feedback";
import type { DevSession, Roll } from "../../types";

interface TrashEntry {
  name: string;
  origin: string | null;
}

async function trashItemTitle(entry: TrashEntry): Promise<string> {
  const fallback = entry.origin ? entry.name.split("__").slice(1).join("__") : entry.name;
  if (entry.origin === "Rolls") {
    try {
      const roll = await repo.readJson<Roll>(`Trash/${entry.name}`);
      if (roll && typeof roll.number === "number") {
        return `#${String(roll.number).padStart(3, "0")} — ${stockLabel(roll.stockRef)}`;
      }
    } catch {
      return fallback;
    }
  }
  if (entry.origin === "Dev Sessions") {
    try {
      const session = await repo.readJson<DevSession>(`Trash/${entry.name}`);
      if (session && typeof session.date === "string" && typeof session.developer === "string") {
        return `${session.date} — ${session.developer}`;
      }
    } catch {
      return fallback;
    }
  }
  return fallback;
}

export default function TrashModal({ onClose, onChanged }: { onClose: () => void; onChanged?: () => void }) {
  const t = useT();
  const restoreFromTrash = useStore((s) => s.restoreFromTrash);
  const [items, setItems] = useState<TrashEntry[] | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await repo.listTrash();
      setItems(list);
      const resolved = await Promise.all(
        list.map(async (entry) => [entry.name, await trashItemTitle(entry)] as const)
      );
      setTitles(Object.fromEntries(resolved));
    } catch (error) {
      notify(`${t("Failed to read Trash")}: ${error}`, "danger");
      setItems([]);
      setTitles({});
    }
  }, [t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const restore = async (entry: TrashEntry) => {
    setBusy(`restore:${entry.name}`);
    try {
      await restoreFromTrash(entry.name);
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
      `${t("Permanently delete")} ${titles[entry.name] ?? entry.name}? ${t("This cannot be undone.")}`,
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
                <div className="title">{titles[item.name] ?? (item.origin ? item.name.split("__").slice(1).join("__") : item.name)}</div>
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
