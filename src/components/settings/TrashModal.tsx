import { useEffect, useState } from "react";
import Modal from "../Modal";
import { repo } from "../../repo";
import { useStore } from "../../store";

interface TrashEntry {
  name: string;
  origin: string | null;
}

export default function TrashModal({ onClose, onChanged }: { onClose: () => void; onChanged?: () => void }) {
  const reloadData = useStore((s) => s.reloadData);
  const [items, setItems] = useState<TrashEntry[] | null>(null);

  const refresh = async () => {
    try {
      setItems(await repo.listTrash());
    } catch (error) {
      window.alert(`Failed to read Trash: ${error}`);
      setItems([]);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const restore = async (entry: TrashEntry) => {
    try {
      await repo.restoreFromTrash(entry.name);
      await reloadData();
      await refresh();
      onChanged?.();
    } catch (error) {
      window.alert(`Restore failed: ${error}`);
    }
  };

  const removeForever = async (entry: TrashEntry) => {
    if (!window.confirm(`Permanently delete ${entry.name}? This cannot be undone.`)) return;
    try {
      await repo.deletePermanent(entry.name);
      await refresh();
      onChanged?.();
    } catch (error) {
      window.alert(`Delete failed: ${error}`);
    }
  };

  return (
    <Modal title="Trash" onClose={onClose}>
      {items === null ? (
        <div className="meta">Loading…</div>
      ) : items.length === 0 ? (
        <div className="empty-state panel">Trash is empty — deleted rolls and sessions land here first.</div>
      ) : (
        <div className="row-list">
          {items.map((item) => (
            <div className="row-item" key={item.name}>
              <div className="grow">
                <div className="title">{item.origin ? item.name.split("__").slice(1).join("__") : item.name}</div>
                <div className="sub">
                  {item.origin ? `from ${item.origin}` : "unknown origin — cannot restore"}
                </div>
              </div>
              {item.origin && (
                <button className="btn" onClick={() => void restore(item)}>Restore</button>
              )}
              <button className="btn ghost" onClick={() => void removeForever(item)}>Delete forever</button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
