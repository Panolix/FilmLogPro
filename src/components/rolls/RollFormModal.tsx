import { useState } from "react";
import Modal from "../Modal";
import { useStore } from "../../store";
import { STOCKS, stockById, stockLabel } from "../../stocks";

interface RollFormModalProps {
  onClose: () => void;
}

export default function RollFormModal({ onClose }: RollFormModalProps) {
  const gear = useStore((s) => s.gear);
  const createRoll = useStore((s) => s.createRoll);

  const [stockRef, setStockRef] = useState(STOCKS[0].id);
  const [ei, setEi] = useState(String(STOCKS[0].boxIso));
  const [cameraId, setCameraId] = useState("");
  const [lensId, setLensId] = useState("");
  const [pushStops, setPushStops] = useState("0");
  const [dateLoaded, setDateLoaded] = useState(new Date().toISOString().slice(0, 10));
  const [location, setLocation] = useState("");
  const [saving, setSaving] = useState(false);

  const pickStock = (id: string) => {
    setStockRef(id);
    setEi(String(stockById(id).boxIso));
  };

  const submit = async () => {
    setSaving(true);
    try {
      await createRoll({
        stockRef,
        ei: Number(ei) || stockById(stockRef).boxIso,
        cameraId: cameraId || undefined,
        lensId: lensId || undefined,
        pushStops: Number(pushStops) || 0,
        dateLoaded,
        location: location.trim() || undefined,
      });
      onClose();
    } catch (error) {
      window.alert(`Failed to create roll: ${error}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="New roll" onClose={onClose}>
      <div className="form-grid">
        <label className="form-field">
          <span>Film stock</span>
          <select value={stockRef} onChange={(e) => pickStock(e.target.value)}>
            {STOCKS.map((s) => (
              <option key={s.id} value={s.id}>
                {stockLabel(s.id)} · {s.process.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>Exposure index (EI)</span>
          <input type="number" value={ei} onChange={(e) => setEi(e.target.value)} />
        </label>
        <label className="form-field">
          <span>Camera</span>
          <select value={cameraId} onChange={(e) => setCameraId(e.target.value)}>
            <option value="">— not assigned —</option>
            {(gear?.cameras ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>Lens</span>
          <select value={lensId} onChange={(e) => setLensId(e.target.value)}>
            <option value="">— not assigned —</option>
            {(gear?.lenses ?? []).map((l) => (
              <option key={l.id} value={l.id}>{l.designation}</option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>Push / pull</span>
          <select value={pushStops} onChange={(e) => setPushStops(e.target.value)}>
            {[-3, -2, -1, 0, 1, 2, 3].map((n) => (
              <option key={n} value={n}>
                {n === 0 ? "Box speed" : `${n > 0 ? "+" : ""}${n} stop${Math.abs(n) > 1 ? "s" : ""}`}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>Date loaded</span>
          <input type="date" value={dateLoaded} onChange={(e) => setDateLoaded(e.target.value)} />
        </label>
        <label className="form-field span-2">
          <span>Location (optional)</span>
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Athens" />
        </label>
      </div>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving}>
          {saving ? "Creating…" : "Create roll"}
        </button>
      </div>
    </Modal>
  );
}
