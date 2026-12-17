import { useState } from "react";
import Modal from "../Modal";
import { useT } from "../../i18n";
import { useStore } from "../../store";
import { maintenanceKindText } from "../../statusLabels";
import { notify } from "../../feedback";
import { localDateISO } from "../../utils/date";
import type { MaintenanceKind } from "../../types";

const KINDS: MaintenanceKind[] = ["cla", "light-seals", "shutter-test", "battery", "repair", "other"];

interface MaintenanceModalProps {
  onClose: () => void;
}

export default function MaintenanceModal({ onClose }: MaintenanceModalProps) {
  const t = useT();
  const gear = useStore((s) => s.gear);
  const addMaintenance = useStore((s) => s.addMaintenance);

  const options = [
    ...(gear?.cameras ?? []).map((c) => ({ id: c.id, label: c.name })),
    ...(gear?.lenses ?? []).map((l) => ({ id: l.id, label: l.designation })),
  ];

  const [gearId, setGearId] = useState(options[0]?.id ?? "");
  const [kind, setKind] = useState<MaintenanceKind>("cla");
  const [date, setDate] = useState(localDateISO());
  const [details, setDetails] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!gearId || !date) return;
    setSaving(true);
    try {
      await addMaintenance({ gearId, kind, date, details: details.trim() });
      onClose();
    } catch (error) {
      notify(`${t("Failed to save")}: ${error}`, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={t("Log maintenance")} onClose={onClose}>
      <div className="form-grid">
        <label className="form-field">
          <span>{t("Item")}</span>
          <select value={gearId} onChange={(e) => setGearId(e.target.value)}>
            {options.map((o) => (
              <option key={o.id} value={o.id}>{o.label}</option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>{t("Type")}</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as MaintenanceKind)}>
            {KINDS.map((k) => (
              <option key={k} value={k}>{maintenanceKindText(k)}</option>
            ))}
          </select>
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
        <button className="btn primary" onClick={() => void submit()} disabled={saving || !gearId}>
          {saving ? t("Saving…") : t("Save entry")}
        </button>
      </div>
    </Modal>
  );
}
