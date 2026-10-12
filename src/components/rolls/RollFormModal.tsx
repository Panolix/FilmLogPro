import { useEffect, useState } from "react";
import Modal from "../Modal";
import { useStore } from "../../store";
import { STOCKS, stockById, stockLabel } from "../../stocks";
import type { Roll } from "../../types";

interface RollFormModalProps {
  initial?: Roll;
  onClose: () => void;
}

export default function RollFormModal({ initial, onClose }: RollFormModalProps) {
  const gear = useStore((s) => s.gear);
  const rolls = useStore((s) => s.rolls);
  const createRoll = useStore((s) => s.createRoll);
  const updateRoll = useStore((s) => s.updateRoll);

  const [stockRef, setStockRef] = useState(initial?.stockRef ?? STOCKS[0].id);
  const [ei, setEi] = useState(String(initial?.ei ?? STOCKS[0].boxIso));
  const [cameraId, setCameraId] = useState(initial?.cameraId ?? "");
  const [lensId, setLensId] = useState(initial?.lensId ?? "");
  const [format, setFormat] = useState(initial?.format ?? "135");
  const [pushStops, setPushStops] = useState(String(initial?.pushStops ?? 0));
  const [dateLoaded, setDateLoaded] = useState(initial?.dateLoaded ?? new Date().toISOString().slice(0, 10));
  const [dateFinished, setDateFinished] = useState(initial?.dateFinished ?? "");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initial) return;
    const camera = (gear?.cameras ?? []).find((c) => c.id === cameraId);
    if (camera?.format) setFormat(camera.format);
  }, [cameraId, gear, initial]);

  const pickStock = (id: string) => {
    setStockRef(id);
    if (!initial) setEi(String(stockById(id).boxIso));
  };

  const submit = async () => {
    const camera = (gear?.cameras ?? []).find((c) => c.id === cameraId);
    if (camera) {
      const loadedElsewhere = (rolls ?? []).find(
        (r) => r.cameraId === camera.id && r.status === "loaded" && r.id !== initial?.id
      );
      if (loadedElsewhere) {
        window.alert(
          `${camera.name} already has roll #${String(loadedElsewhere.number).padStart(3, "0")} loaded.\nMark that roll as fully shot first, or pick another body — a camera can only hold one roll at a time.`
        );
        return;
      }
    }
    setSaving(true);
    try {
      const patch = {
        stockRef,
        stockName: stockLabel(stockRef),
        ei: Number(ei) || stockById(stockRef).boxIso,
        format: format.trim() || "135",
        cameraId: cameraId || undefined,
        lensId: lensId || undefined,
        pushStops: Number(pushStops) || 0,
        dateLoaded,
        dateFinished: dateFinished || undefined,
        location: location.trim() || undefined,
        notes: notes.trim() || undefined,
      };
      if (initial) {
        await updateRoll(initial.id, patch);
      } else {
        await createRoll(patch);
      }
      onClose();
    } catch (error) {
      window.alert(`Failed to save roll: ${error}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={initial ? `Edit roll #${String(initial.number).padStart(3, "0")}` : "New roll"} onClose={onClose}>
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
          <span>Format</span>
          <select value={format} onChange={(e) => setFormat(e.target.value)}>
            <option value="135">135 (35mm)</option>
            <option value="120">120 (medium format)</option>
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
        {initial && (
          <label className="form-field">
            <span>Date finished</span>
            <input type="date" value={dateFinished} onChange={(e) => setDateFinished(e.target.value)} />
          </label>
        )}
        <label className="form-field span-2">
          <span>Location (optional)</span>
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Athens" />
        </label>
        <label className="form-field span-2">
          <span>Roll notes (optional)</span>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Context for the whole roll" />
        </label>
      </div>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving}>
          {saving ? "Saving…" : initial ? "Save changes" : "Create roll"}
        </button>
      </div>
    </Modal>
  );
}
