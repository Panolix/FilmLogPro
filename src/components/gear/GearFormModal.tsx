import { useState } from "react";
import Modal from "../Modal";
import { useT } from "../../i18n";
import { useStore } from "../../store";
import { conditionText } from "../../statusLabels";
import { notify } from "../../feedback";
import type { Camera, Lens } from "../../types";

const CONDITIONS = ["Excellent", "Good", "Fair", "Poor"];

interface GearFormModalProps {
  mode: "camera-add" | "camera-edit" | "lens-add" | "lens-edit";
  initial?: Camera | Lens;
  onClose: () => void;
}

export default function GearFormModal({ mode, initial, onClose }: GearFormModalProps) {
  const t = useT();
  const addCamera = useStore((s) => s.addCamera);
  const updateCamera = useStore((s) => s.updateCamera);
  const addLens = useStore((s) => s.addLens);
  const updateLens = useStore((s) => s.updateLens);

  const isCamera = mode.startsWith("camera");
  const cameras = useStore((s) => s.gear?.cameras ?? []);
  const [name, setName] = useState(
    initial ? (isCamera ? (initial as Camera).name : (initial as Lens).designation) : ""
  );
  const [brand, setBrand] = useState(initial && isCamera ? (initial as Camera).brand : "");
  const [format, setFormat] = useState(initial && isCamera ? (initial as Camera).format : "135");
  const [detailA, setDetailA] = useState(
    initial ? (isCamera ? (initial as Camera).mount : (initial as Lens).maxAperture) : ""
  );
  const [detailB, setDetailB] = useState(initial && !isCamera ? (initial as Lens).mount : "");
  const [serial, setSerial] = useState(initial?.serial ?? "");
  const [condition, setCondition] = useState(initial?.condition ?? "Good");
  const [attachedTo, setAttachedTo] = useState(
    initial && !isCamera ? (initial as Lens).attachedToCameraId ?? "" : ""
  );
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const title = mode === "camera-add"
    ? t("Add camera")
    : mode === "lens-add"
      ? t("Add lens")
      : mode === "camera-edit"
        ? t("Edit camera")
        : t("Edit lens");

  const submit = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
        if (isCamera) {
          const payload = {
            name: name.trim(),
            brand: brand.trim(),
            format: format.trim() || "135",
            mount: detailA.trim(),
            serial: serial.trim() || undefined,
            condition,
            notes: notes.trim() || undefined,
          };
        if (mode === "camera-add") await addCamera(payload);
        else if (initial) await updateCamera(initial.id, payload);
      } else {
        const payload = {
          designation: name.trim(),
          mount: detailB.trim(),
          maxAperture: detailA.trim(),
          serial: serial.trim() || undefined,
          condition,
          attachedToCameraId: attachedTo || undefined,
          notes: notes.trim() || undefined,
        };
        if (mode === "lens-add") await addLens(payload);
        else if (initial) await updateLens(initial.id, payload);
      }
      onClose();
    } catch (error) {
      notify(`${t("Failed to save")}: ${error}`, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={title} onClose={onClose}>
      <div className="form-grid">
        <label className="form-field">
          <span>{isCamera ? t("Name (e.g. Nikon FM2)") : t("Designation (e.g. Nikkor 50mm f/1.4)")}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        {isCamera ? (
          <>
            <label className="form-field">
              <span>{t("Brand")}</span>
              <input value={brand} onChange={(e) => setBrand(e.target.value)} />
            </label>
            <label className="form-field">
              <span>{t("Film format")}</span>
              <input
                list="format-list"
                value={format}
                onChange={(e) => setFormat(e.target.value)}
                placeholder="135"
              />
              <datalist id="format-list">
                <option value="135" />
                <option value="120" />
                <option value="110" />
                <option value="Sheet" />
              </datalist>
            </label>
            <label className="form-field">
              <span>{t("Mount")}</span>
              <input value={detailA} onChange={(e) => setDetailA(e.target.value)} />
            </label>
          </>
        ) : (
          <>
            <label className="form-field">
              <span>{t("Max aperture")}</span>
              <input value={detailA} onChange={(e) => setDetailA(e.target.value)} placeholder="f/1.4" />
            </label>
            <label className="form-field">
              <span>{t("Mount")}</span>
              <input value={detailB} onChange={(e) => setDetailB(e.target.value)} />
            </label>
          </>
        )}
        <label className="form-field">
          <span>{t("Serial (optional)")}</span>
          <input value={serial} onChange={(e) => setSerial(e.target.value)} />
        </label>
        <label className="form-field">
          <span>{t("Condition")}</span>
          <select value={condition} onChange={(e) => setCondition(e.target.value)}>
            {CONDITIONS.map((c) => (
              <option key={c} value={c}>{conditionText(c)}</option>
            ))}
          </select>
        </label>
        {!isCamera && (
          <label className="form-field">
            <span>{t("Attached to camera")}</span>
            <select value={attachedTo} onChange={(e) => setAttachedTo(e.target.value)}>
              <option value="">{t("— body only —")}</option>
              {cameras.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
        )}
        <label className="form-field span-2">
          <span>{t("Notes (optional)")}</span>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </div>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving || !name.trim()}>
          {saving ? t("Saving…") : t("Save")}
        </button>
      </div>
    </Modal>
  );
}
