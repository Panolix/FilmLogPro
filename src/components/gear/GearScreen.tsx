import { useMemo, useState } from "react";
import GearFormModal from "./GearFormModal";
import MaintenanceModal from "./MaintenanceModal";
import { useStore } from "../../store";
import type { Camera, Lens } from "../../types";

type ModalState =
  | { kind: "none" }
  | { kind: "camera-add" }
  | { kind: "camera-edit"; camera: Camera }
  | { kind: "lens-add" }
  | { kind: "lens-edit"; lens: Lens }
  | { kind: "maintenance" };

function conditionBadge(condition: string): string {
  if (condition === "Excellent") return "b-good";
  if (condition === "Fair" || condition === "Poor") return "b-fair";
  return "b-idle";
}

export default function GearScreen() {
  const gear = useStore((s) => s.gear);
  const deleteCamera = useStore((s) => s.deleteCamera);
  const deleteLens = useStore((s) => s.deleteLens);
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
        <div className="topbar"><div><h1>Gear</h1><div className="sub">Loading vault…</div></div></div>
      </>
    );
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Gear</h1>
          <div className="sub">{gear.cameras.length} cameras · {gear.lenses.length} lenses</div>
        </div>
        <div className="actions">
          <button className="btn" onClick={() => setModal({ kind: "maintenance" })}>+ Log maintenance</button>
          <button className="btn" onClick={() => setModal({ kind: "lens-add" })}>+ Add lens</button>
          <button className="btn primary" onClick={() => setModal({ kind: "camera-add" })}>+ Add camera</button>
        </div>
      </div>

      <section>
        <div className="section-head"><h2>Cameras</h2></div>
        {gear.cameras.length === 0 ? (
          <div className="panel empty-state">
            No cameras yet — add your first body to start logging rolls against it.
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
                  <span className={`badge ${conditionBadge(camera.condition)}`}>{camera.condition}</span>
                </div>
                <div className="kv">
                  <span className="k">Serial</span><span>{camera.serial ?? "—"}</span>
                  <span className="k">Notes</span><span>{camera.notes ?? "—"}</span>
                </div>
                <div className="btn-row" style={{ marginTop: 12 }}>
                  <button className="btn" onClick={() => setModal({ kind: "camera-edit", camera })}>Edit</button>
                  <button
                    className="btn ghost"
                    onClick={() => {
                      if (window.confirm(`Delete ${camera.name}? Maintenance entries for it are removed too.`)) {
                        void deleteCamera(camera.id);
                      }
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="section-head"><h2>Lenses</h2></div>
        {gear.lenses.length === 0 ? (
          <div className="panel empty-state">No lenses yet.</div>
        ) : (
          <div className="table-card">
            <table>
              <thead>
                <tr><th>Lens</th><th>Mount</th><th>Max aperture</th><th>Attached to</th><th>Serial</th><th>Condition</th><th></th></tr>
              </thead>
              <tbody>
                {gear.lenses.map((lens) => (
                  <tr key={lens.id}>
                    <td><b>{lens.designation}</b>{lens.notes ? ` — ${lens.notes}` : ""}</td>
                    <td>{lens.mount || "—"}</td>
                    <td>{lens.maxAperture || "—"}</td>
                    <td>{gear.cameras.find((c) => c.id === lens.attachedToCameraId)?.name ?? "—"}</td>
                    <td>{lens.serial ?? "—"}</td>
                    <td><span className={`badge ${conditionBadge(lens.condition)}`}>{lens.condition}</span></td>
                  <td>
                    <span className="row-actions">
                      <button className="btn" onClick={() => setModal({ kind: "lens-edit", lens })}>Edit</button>
                      <button
                        className="btn ghost"
                        onClick={() => {
                          if (window.confirm(`Delete ${lens.designation}?`)) void deleteLens(lens.id);
                        }}
                      >
                        Delete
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
        <div className="section-head"><h2>Maintenance log</h2></div>
        {maintenance.length === 0 ? (
          <div className="panel empty-state">
            No maintenance logged yet — CLAs, light seals, shutter tests and batteries live here.
          </div>
        ) : (
          <div className="table-card">
            <table>
              <thead>
              <tr><th>Date</th><th>Item</th><th>Type</th><th>Details</th></tr>
              </thead>
              <tbody>
              {maintenance.map((entry) => (
                <tr key={entry.id}>
                  <td>{entry.date}</td>
                  <td><b>{gearName(entry.gearId)}</b></td>
                  <td>{entry.kind}</td>
                  <td>{entry.details || "—"}</td>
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
    </>
  );
}
