import { useMemo, useState } from "react";
import GearFormModal from "./GearFormModal";
import MaintenanceModal from "./MaintenanceModal";
import { useT } from "../../i18n";
import { useStore } from "../../store";
import { conditionText, maintenanceKindText } from "../../statusLabels";
import { confirmAction, notify } from "../../feedback";
import type { Camera, Lens, MaintenanceEntry } from "../../types";

type ModalState =
  | { kind: "none" }
  | { kind: "camera-add" }
  | { kind: "camera-edit"; camera: Camera }
  | { kind: "lens-add" }
  | { kind: "lens-edit"; lens: Lens }
  | { kind: "maintenance" }
  | { kind: "maintenance-edit"; entry: MaintenanceEntry };

function conditionBadge(condition: string): string {
  if (condition === "Excellent") return "b-good";
  if (condition === "Fair" || condition === "Poor") return "b-fair";
  return "b-idle";
}

export default function GearScreen() {
  const t = useT();
  const gear = useStore((s) => s.gear);
  const deleteCamera = useStore((s) => s.deleteCamera);
  const deleteLens = useStore((s) => s.deleteLens);
  const deleteMaintenance = useStore((s) => s.deleteMaintenance);
  const [modal, setModal] = useState<ModalState>({ kind: "none" });

  const maintenance = useMemo(
    () => [...(gear?.maintenance ?? [])].sort((a, b) => b.date.localeCompare(a.date)),
    [gear?.maintenance]
  );

  const gearName = (gearId: string): string => {
    const camera = gear?.cameras.find((c) => c.id === gearId);
    if (camera) return camera.name;
    const lens = gear?.lenses.find((l) => l.id === gearId);
    return lens?.designation ?? "—";
  };

  if (!gear) {
    return (
      <>
        <div className="topbar"><div><h1>{t("Gear")}</h1><div className="sub">{t("Loading vault…")}</div></div></div>
      </>
    );
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t("Gear")}</h1>
          <div className="sub">{gear.cameras.length} {t("Cameras")} · {gear.lenses.length} {t("Lenses")}</div>
        </div>
        <div className="actions">
          <button className="btn" onClick={() => setModal({ kind: "maintenance" })}>{t("+ Log maintenance")}</button>
          <button className="btn" onClick={() => setModal({ kind: "lens-add" })}>{t("+ Add lens")}</button>
          <button className="btn primary" onClick={() => setModal({ kind: "camera-add" })}>{t("+ Add camera")}</button>
        </div>
      </div>

      <section>
        <div className="section-head"><h2>{t("Cameras")}</h2></div>
        {gear.cameras.length === 0 ? (
          <div className="panel empty-state">
            {t("No cameras yet — add your first body to start logging rolls against it.")}
          </div>
        ) : (
          <div className="card-grid">
            {gear.cameras.map((camera) => (
              <div className="card" key={camera.id}>
                <div className="card-top">
                  <div>
                    <h3>{camera.name}</h3>
                    <div className="meta">{camera.format} · {camera.mount}{camera.brand ? ` · ${camera.brand}` : ""}</div>
                  </div>
                  <span className={`badge ${conditionBadge(camera.condition)}`}>{conditionText(camera.condition)}</span>
                </div>
                <div className="kv">
                  <span className="k">{t("Serial")}</span><span>{camera.serial ?? "—"}</span>
                  <span className="k">{t("Notes")}</span><span>{camera.notes ?? "—"}</span>
                </div>
                <div className="btn-row" style={{ marginTop: 12 }}>
                  <button className="btn" onClick={() => setModal({ kind: "camera-edit", camera })}>{t("Edit")}</button>
                  <button
                    className="btn ghost"
                    onClick={async () => {
                      const ok = await confirmAction(
                        `${t("Delete")} ${camera.name}? ${t("Maintenance entries for it are removed too.")}`,
                        { confirmLabel: t("Delete"), danger: true }
                      );
                      if (!ok) return;
                      try {
                        await deleteCamera(camera.id);
                      } catch (error) {
                        notify(`${t("Failed")}: ${error}`, "danger");
                      }
                    }}
                  >
                    {t("Delete")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="section-head"><h2>{t("Lenses")}</h2></div>
        {gear.lenses.length === 0 ? (
          <div className="panel empty-state">{t("No lenses yet.")}</div>
        ) : (
          <div className="table-card">
            <table>
              <thead>
                <tr><th>{t("Lens")}</th><th>{t("Mount")}</th><th>{t("Max aperture")}</th><th>{t("Attached to")}</th><th>{t("Serial")}</th><th>{t("Condition")}</th><th></th></tr>
              </thead>
              <tbody>
                {gear.lenses.map((lens) => (
                  <tr key={lens.id}>
                    <td><b>{lens.designation}</b>{lens.notes ? ` — ${lens.notes}` : ""}</td>
                    <td>{lens.mount || "—"}</td>
                    <td>{lens.maxAperture || "—"}</td>
                    <td>{gear.cameras.find((c) => c.id === lens.attachedToCameraId)?.name ?? "—"}</td>
                    <td>{lens.serial ?? "—"}</td>
                    <td><span className={`badge ${conditionBadge(lens.condition)}`}>{conditionText(lens.condition)}</span></td>
                  <td>
                    <span className="row-actions">
                      <button className="btn" onClick={() => setModal({ kind: "lens-edit", lens })}>{t("Edit")}</button>
                      <button
                        className="btn ghost"
                        onClick={async () => {
                          const ok = await confirmAction(`${t("Delete")} ${lens.designation}?`, {
                            confirmLabel: t("Delete"),
                            danger: true,
                          });
                          if (!ok) return;
                          try {
                            await deleteLens(lens.id);
                          } catch (error) {
                            notify(`${t("Failed")}: ${error}`, "danger");
                          }
                        }}
                      >
                        {t("Delete")}
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <div className="section-head"><h2>{t("Maintenance log")}</h2></div>
        {maintenance.length === 0 ? (
          <div className="panel empty-state">
            {t("No maintenance logged yet — CLAs, light seals, shutter tests and batteries live here.")}
          </div>
        ) : (
          <div className="table-card">
            <table>
              <thead>
              <tr><th>{t("Date")}</th><th>{t("Item")}</th><th>{t("Type")}</th><th>{t("Details")}</th><th></th></tr>
              </thead>
              <tbody>
              {maintenance.map((entry) => (
                <tr key={entry.id}>
                  <td>{entry.date}</td>
                  <td><b>{gearName(entry.gearId)}</b></td>
                  <td>{maintenanceKindText(entry.kind)}</td>
                  <td>{entry.details || "—"}</td>
                  <td>
                    <span className="row-actions">
                      <button className="btn" onClick={() => setModal({ kind: "maintenance-edit", entry })}>{t("Edit")}</button>
                      <button
                        className="btn ghost"
                        onClick={async () => {
                          const ok = await confirmAction(`${t("Delete")} ${maintenanceKindText(entry.kind)} ${entry.date}?`, {
                            confirmLabel: t("Delete"),
                            danger: true,
                          });
                          if (!ok) return;
                          try {
                            await deleteMaintenance(entry.id);
                          } catch (error) {
                            notify(`${t("Failed")}: ${error}`, "danger");
                          }
                        }}
                      >
                        {t("Delete")}
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modal.kind === "camera-add" && <GearFormModal mode="camera-add" onClose={() => setModal({ kind: "none" })} />}
      {modal.kind === "camera-edit" && <GearFormModal mode="camera-edit" initial={modal.camera} onClose={() => setModal({ kind: "none" })} />}
      {modal.kind === "lens-add" && <GearFormModal mode="lens-add" onClose={() => setModal({ kind: "none" })} />}
      {modal.kind === "lens-edit" && <GearFormModal mode="lens-edit" initial={modal.lens} onClose={() => setModal({ kind: "none" })} />}
      {modal.kind === "maintenance" && <MaintenanceModal onClose={() => setModal({ kind: "none" })} />}
      {modal.kind === "maintenance-edit" && (
        <MaintenanceModal entry={modal.entry} onClose={() => setModal({ kind: "none" })} />
      )}
    </>
  );
}
