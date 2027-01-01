import { useState } from "react";
import Modal from "../Modal";
import Select from "../Select";
import { useT } from "../../i18n";
import { useStore } from "../../store";
import { maintenanceKindText } from "../../statusLabels";
import { notify } from "../../feedback";
import { localDateISO } from "../../utils/date";
import type { MaintenanceEntry, MaintenanceKind } from "../../types";

const KINDS: MaintenanceKind[] = ["cla", "light-seals", "shutter-test", "battery", "repair", "other"];

interface MaintenanceModalProps {
  entry?: MaintenanceEntry;
  onClose: () => void;
}

export default function MaintenanceModal({ entry, onClose }: MaintenanceModalProps) {
  const t = useT();
  const gear = useStore((s) => s.gear);
  const addMaintenance = useStore((s) => s.addMaintenance);
  const updateMaintenance = useStore((s) => s.updateMaintenance);

  const options = [
    ...(gear?.cameras ?? []).map((c) => ({ id: c.id, label: c.name })),
    ...(gear?.lenses ?? []).map((l) => ({ id: l.id, label: l.designation })),
  ];

  const initialGearId =
    entry?.gearId && options.some((option) => option.id === entry.gearId)
      ? entry.gearId
      : options[0]?.id ?? "";
  const [gearId, setGearId] = useState(initialGearId);
  const [kind, setKind] = useState<MaintenanceKind>(entry?.kind ?? "cla");
  const [date, setDate] = useState(entry?.date ?? localDateISO());
  const [details, setDetails] = useState(entry?.details ?? "");
  const [saving, setSaving] = useState(false);
  const gearValid = options.some((option) => option.id === gearId);

  const submit = async () => {
    if (!gearValid || !date) return;
    setSaving(true);
    try {
      if (entry) {
        await updateMaintenance(entry.id, { gearId, kind, date, details: details.trim() });
      } else {
        await addMaintenance({ gearId, kind, date, details: details.trim() });
      }
      onClose();
    } catch (error) {
      notify(`${t("Failed to save")}: ${error}`, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={entry ? t("Edit maintenance") : t("Log maintenance")} onClose={onClose}>
      <div className="form-grid">
        <label className="form-field">
          <span>{t("Item")}</span>
          <Select value={gearId} onChange={setGearId}>
            {options.map((o) => (
              <option key={o.id} value={o.id}>{o.label}</option>
            ))}
          </Select>
        </label>
        <label className="form-field">
          <span>{t("Type")}</span>
          <Select value={kind} onChange={(value) => setKind(value as MaintenanceKind)}>
            {KINDS.map((k) => (
              <option key={k} value={k}>{maintenanceKindText(k)}</option>
            ))}
          </Select>
        </label>
        <label className="form-field">
          <span>{t("Date")}</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="form-field span-2">
          <span>{t("Details")}</span>
          <input value={details} onChange={(e) => setDetails(e.target.value)} placeholder={t("e.g. Full service, shutter speeds verified")} />
        </label>
      </div>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving || !gearValid || !date}>
          {saving ? t("Saving…") : entry ? t("Save changes") : t("Save entry")}
        </button>
      </div>
    </Modal>
  );
}
