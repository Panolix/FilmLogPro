import { useEffect, useState } from "react";
import Modal from "../Modal";
import { useStore } from "../../store";
import { STOCKS, processLabel, stockById, stockLabel } from "../../stocks";
import { storageText } from "../../statusLabels";
import { useT } from "../../i18n";
import { notify } from "../../feedback";
import { localDateISO } from "../../utils/date";
import { parseOptionalNumber } from "../../utils/number";
import type { FilmStorage, Roll } from "../../types";

const KNOWN_FORMATS = ["135", "120", "110", "Sheet"];

function formatLabel(value: string, t: (text: string) => string): string {
  if (value === "135") return t("135 (35mm)");
  if (value === "120") return t("120 (medium format)");
  if (value === "Sheet") return t("Sheet film");
  return value;
}

interface RollFormModalProps {
  initial?: Roll;
  onClose: () => void;
}

export default function RollFormModal({ initial, onClose }: RollFormModalProps) {
  const t = useT();
  const gear = useStore((s) => s.gear);
  const createRoll = useStore((s) => s.createRoll);
  const updateRoll = useStore((s) => s.updateRoll);

  const [stockRef, setStockRef] = useState(initial?.stockRef ?? STOCKS[0].id);
  const [ei, setEi] = useState(String(initial?.ei ?? STOCKS[0].boxIso));
  const [cameraId, setCameraId] = useState(initial?.cameraId ?? "");
  const [lensId, setLensId] = useState(initial?.lensId ?? "");
  const [format, setFormat] = useState(initial?.format ?? "135");
  const [pushStops, setPushStops] = useState(String(initial?.pushStops ?? 0));
  const [dateLoaded, setDateLoaded] = useState(initial?.dateLoaded ?? localDateISO());
  const [dateFinished, setDateFinished] = useState(initial?.dateFinished ?? "");
  const [expiry, setExpiry] = useState(initial?.expiry ?? "");
  const [storage, setStorage] = useState<FilmStorage | "">(initial?.storage ?? "");
  const [capacity, setCapacity] = useState(initial?.capacity != null ? String(initial.capacity) : "");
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
    const parsedEi = parseOptionalNumber(ei, { min: 1, integer: true });
    const parsedCapacity = parseOptionalNumber(capacity, { min: 1, integer: true });
    if (!parsedEi.ok || !parsedCapacity.ok) {
      notify(t("Enter a valid number."), "danger");
      return;
    }
    setSaving(true);
    try {
      const patch = {
        stockRef,
        stockName: stockLabel(stockRef),
        ei: parsedEi.value ?? stockById(stockRef).boxIso,
        format: format.trim() || "135",
        cameraId: cameraId || undefined,
        lensId: lensId || undefined,
        pushStops: Number(pushStops) || 0,
        dateLoaded,
        dateFinished: dateFinished || undefined,
        expiry: expiry || undefined,
        storage: storage || undefined,
        capacity: parsedCapacity.value,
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
      const message = error instanceof Error ? error.message : String(error);
      notify(`${t("Failed to save roll")}: ${message}`, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={initial ? `${t("Edit roll")} #${String(initial.number).padStart(3, "0")}` : t("New roll")} onClose={onClose}>
      <div className="form-grid">
        <label className="form-field">
          <span>{t("Film stock")}</span>
          <select value={stockRef} onChange={(e) => pickStock(e.target.value)}>
            {STOCKS.map((s) => (
              <option key={s.id} value={s.id}>
                {stockLabel(s.id)} · {processLabel(s.process)}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>{t("Exposure index (EI)")}</span>
          <input type="number" value={ei} onChange={(e) => setEi(e.target.value)} />
        </label>
        <label className="form-field">
          <span>{t("Camera")}</span>
          <select value={cameraId} onChange={(e) => setCameraId(e.target.value)}>
            <option value="">{t("— not assigned —")}</option>
            {(gear?.cameras ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>{t("Format")}</span>
          <select value={format} onChange={(e) => setFormat(e.target.value)}>
            {Array.from(new Set([...KNOWN_FORMATS, ...(format ? [format] : [])])).map((value) => (
              <option key={value} value={value}>{formatLabel(value, t)}</option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>{t("Lens")}</span>
          <select value={lensId} onChange={(e) => setLensId(e.target.value)}>
            <option value="">{t("— not assigned —")}</option>
            {(gear?.lenses ?? []).map((l) => (
              <option key={l.id} value={l.id}>{l.designation}</option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>{t("Push / pull")}</span>
          <select value={pushStops} onChange={(e) => setPushStops(e.target.value)}>
            {[-3, -2, -1, 0, 1, 2, 3].map((n) => (
              <option key={n} value={n}>
                {n === 0 ? t("Box speed") : `${n > 0 ? "+" : ""}${n} ${Math.abs(n) > 1 ? t("stops") : t("stop")}`}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>{t("Date loaded")}</span>
          <input type="date" value={dateLoaded} onChange={(e) => setDateLoaded(e.target.value)} />
        </label>
        {initial && (
          <label className="form-field">
            <span>{t("Date finished")}</span>
            <input type="date" value={dateFinished} onChange={(e) => setDateFinished(e.target.value)} />
          </label>
        )}
        <label className="form-field">
          <span>{t("Expiry date (optional)")}</span>
          <input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
        </label>
        <label className="form-field">
          <span>{t("Storage")}</span>
          <select value={storage} onChange={(e) => setStorage(e.target.value as FilmStorage | "")}>
            <option value="">{t("— not set —")}</option>
            <option value="shelf">{storageText("shelf")}</option>
            <option value="fridge">{storageText("fridge")}</option>
            <option value="freezer">{storageText("freezer")}</option>
          </select>
        </label>
        <label className="form-field">
          <span>{t("Roll length (frames, optional)")}</span>
          <input
            type="number"
            min="1"
            step="1"
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            placeholder="36"
          />
        </label>
        <label className="form-field span-2">
          <span>{t("Location (optional)")}</span>
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder={t("e.g. Athens")} />
        </label>
        <label className="form-field span-2">
          <span>{t("Roll notes (optional)")}</span>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("Context for the whole roll")} />
        </label>
      </div>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving}>
          {saving ? t("Saving…") : initial ? t("Save changes") : t("Create roll")}
        </button>
      </div>
    </Modal>
  );
}
