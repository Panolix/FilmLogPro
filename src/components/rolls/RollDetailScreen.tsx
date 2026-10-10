import { useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import Modal from "../Modal";
import { useStore } from "../../store";
import { stockLabel, BW_DEVELOPERS } from "../../stocks";
import { statusBadgeClass } from "./RollsScreen";
import type { Frame, Roll } from "../../types";

const STATUS_LABEL: Record<Roll["status"], string> = {
  loaded: "Loaded",
  shot: "Shot",
  developed: "Developed",
  scanned: "Scanned",
  archived: "Archived",
};

function FrameStars({
  value,
  onChange,
  size,
}: {
  value: number;
  onChange?: (v: number) => void;
  size?: "small";
}) {
  return (
    <span className={`stars${size ? " stars-sm" : ""}`} onClick={(e) => e.stopPropagation()}>
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          <span
            key={n}
            className={n <= value ? "" : "off"}
            onClick={() => onChange(n === value ? 0 : n)}
            role="button"
          >
            ★
          </span>
        ) : (
          <span key={n} className={n <= value ? "" : "off"}>★</span>
        )
      )}
    </span>
  );
}

function FrameCell({
  roll,
  frame,
  selected,
  onSelect,
}: {
  roll: Roll;
  frame: Frame;
  selected: boolean;
  onSelect: () => void;
}) {
  const [broken, setBroken] = useState(false);
  const src = roll.scanFolder && frame.fileName
    ? convertFileSrc(`${roll.scanFolder.replace(/[\\/]+$/, "")}/${frame.fileName}`)
    : null;

  return (
    <div
      className={`frame g2${selected ? " sel" : ""}`}
      onClick={onSelect}
      role="button"
    >
      {src && !broken ? (
        <img
          className="frame-img"
          src={src}
          alt={`Frame ${frame.index}`}
          onError={() => setBroken(true)}
        />
      ) : (
        <span className="frame-placeholder">{src ? "no preview" : ""}</span>
      )}
      <span className="num">{frame.index}</span>
      {frame.keeper && <span className="keep">⚑</span>}
      {frame.rating > 0 && <span className="stars frame-stars">{FrameStarsText(frame.rating)}</span>}
    </div>
  );
}

function FrameStarsText(rating: number): string {
  return "★".repeat(rating) + "☆".repeat(5 - rating);
}

function DevModal({ roll, onClose }: { roll: Roll; onClose: () => void }) {
  const setDeveloped = useStore((s) => s.setDeveloped);
  const [kind, setKind] = useState<"self" | "lab">("self");
  const [developer, setDeveloper] = useState(BW_DEVELOPERS[0]);
  const [dilution, setDilution] = useState("");
  const [tempC, setTempC] = useState("20");
  const [time, setTime] = useState("");
  const [labName, setLabName] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    try {
      if (kind === "lab") {
        await setDeveloped(roll.id, { developer: "" }, labName.trim() || "Lab");
      } else {
        await setDeveloped(roll.id, {
          developer: developer.trim(),
          dilution: dilution.trim() || undefined,
          tempC: tempC ? Number(tempC) : undefined,
          time: time.trim() || undefined,
          sessionRef: null,
        });
      }
      onClose();
    } catch (error) {
      window.alert(`Failed: ${error}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Development — Roll #${String(roll.number).padStart(3, "0")}`} onClose={onClose}>
      <div className="seg" style={{ marginBottom: 14 }}>
        <span className={kind === "self" ? "on" : ""} onClick={() => setKind("self")}>Self-developed</span>
        <span className={kind === "lab" ? "on" : ""} onClick={() => setKind("lab")}>Lab</span>
      </div>
      {kind === "self" ? (
        <div className="form-grid">
          <label className="form-field span-2">
            <span>Developer</span>
            <input
              list="dev-list"
              value={developer}
              onChange={(e) => setDeveloper(e.target.value)}
            />
            <datalist id="dev-list">
              {BW_DEVELOPERS.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </label>
          <label className="form-field">
            <span>Dilution</span>
            <input value={dilution} onChange={(e) => setDilution(e.target.value)} placeholder="1+1" />
          </label>
          <label className="form-field">
            <span>Temperature °C</span>
            <input type="number" value={tempC} onChange={(e) => setTempC(e.target.value)} />
          </label>
          <label className="form-field">
            <span>Time (mm:ss)</span>
            <input value={time} onChange={(e) => setTime(e.target.value)} placeholder="9:30" />
          </label>
        </div>
      ) : (
        <div className="form-grid">
          <label className="form-field span-2">
            <span>Lab name</span>
            <input value={labName} onChange={(e) => setLabName(e.target.value)} autoFocus />
          </label>
        </div>
      )}
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving}>
          {saving ? "Saving…" : "Mark developed"}
        </button>
      </div>
    </Modal>
  );
}

function ArchiveModal({ roll, onClose }: { roll: Roll; onClose: () => void }) {
  const archiveRoll = useStore((s) => s.archiveRoll);
  const [binder, setBinder] = useState(roll.archive?.binder ?? "");
  const [page, setPage] = useState(roll.archive?.page ?? "");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    try {
      await archiveRoll(roll.id, binder.trim(), page.trim());
      onClose();
    } catch (error) {
      window.alert(`Failed: ${error}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Archive negatives" onClose={onClose}>
      <div className="form-grid">
        <label className="form-field">
          <span>Binder</span>
          <input value={binder} onChange={(e) => setBinder(e.target.value)} placeholder="A" autoFocus />
        </label>
        <label className="form-field">
          <span>Page</span>
          <input value={page} onChange={(e) => setPage(e.target.value)} placeholder="12" />
        </label>
      </div>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving}>
          {saving ? "Saving…" : "Archive"}
        </button>
      </div>
    </Modal>
  );
}

function ImportModal({ roll, onClose }: { roll: Roll; onClose: () => void }) {
  const importScans = useStore((s) => s.importScans);
  const [folder, setFolder] = useState(roll.scanFolder ?? "");
  const [files, setFiles] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const pick = async () => {
    const selection = await openDialog({ directory: true, multiple: false });
    if (!selection) return;
    const dir = selection as string;
    setFolder(dir);
    setBusy(true);
    try {
      const names = await invoke<string[]>("list_scan_files", { path: dir });
      setFiles(names);
    } catch (error) {
      window.alert(`Failed to list folder: ${error}`);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!folder || !files || files.length === 0) return;
    setBusy(true);
    try {
      await importScans(roll.id, folder, files);
      onClose();
    } catch (error) {
      window.alert(`Failed to import: ${error}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Import scans" onClose={onClose}>
      <p className="import-note">
        Scans stay in place — FilmLogPro only references the folder. Frames are numbered in
        filename order.
      </p>
      <div className="set-row" style={{ paddingLeft: 0, paddingRight: 0 }}>
        <div className="info">
          <h4>Scan folder</h4>
          <div className="desc">{folder || "No folder selected"}</div>
        </div>
        <div className="control">
          <button className="btn" onClick={() => void pick()}>Browse…</button>
        </div>
      </div>
      {files && (
        <div className="import-count">
          {files.length} image file{files.length === 1 ? "" : "s"} found
          {files.length === 0 ? " — nothing to import" : ""}
        </div>
      )}
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button
          className="btn primary"
          onClick={() => void submit()}
          disabled={busy || !files || files.length === 0}
        >
          {busy ? "Working…" : `Import${files ? ` ${files.length} frames` : ""}`}
        </button>
      </div>
    </Modal>
  );
}

function DefaultsModal({ roll, onClose }: { roll: Roll; onClose: () => void }) {
  const updateRoll = useStore((s) => s.updateRoll);
  const [aperture, setAperture] = useState(roll.defaultExposure?.aperture ?? "");
  const [shutter, setShutter] = useState(roll.defaultExposure?.shutter ?? "");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    try {
      await updateRoll(roll.id, {
        defaultExposure:
          aperture.trim() || shutter.trim()
            ? { aperture: aperture.trim() || undefined, shutter: shutter.trim() || undefined }
            : undefined,
      });
      onClose();
    } catch (error) {
      window.alert(`Failed: ${error}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Roll exposure defaults" onClose={onClose}>
      <p className="import-note">
        Most shots on a roll share settings (zone focusing, locked-down daylight). Set the
        defaults here — individual frames can override them.
      </p>
      <div className="form-grid">
        <label className="form-field">
          <span>Aperture</span>
          <input value={aperture} onChange={(e) => setAperture(e.target.value)} placeholder="f/8" autoFocus />
        </label>
        <label className="form-field">
          <span>Shutter</span>
          <input value={shutter} onChange={(e) => setShutter(e.target.value)} placeholder="1/250" />
        </label>
      </div>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving}>
          {saving ? "Saving…" : "Save defaults"}
        </button>
      </div>
    </Modal>
  );
}

export default function RollDetailScreen({ roll }: { roll: Roll }) {
  const closeRoll = useStore((s) => s.closeRoll);
  const gear = useStore((s) => s.gear);
  const updateFrame = useStore((s) => s.updateFrame);
  const markShot = useStore((s) => s.markShot);
  const deleteRoll = useStore((s) => s.deleteRoll);

  const [selectedFrame, setSelectedFrame] = useState<number | null>(null);
  const [modal, setModal] = useState<"none" | "dev" | "archive" | "import" | "defaults">("none");

  const camera = gear?.cameras.find((c) => c.id === roll.cameraId);
  const lens = gear?.lenses.find((l) => l.id === roll.lensId);
  const frame = roll.frames.find((f) => f.index === selectedFrame) ?? null;
  const keepers = roll.frames.filter((f) => f.keeper).length;

  const action: { label: string; run: () => void } | null =
    roll.status === "loaded"
      ? { label: "Mark fully shot", run: () => void markShot(roll.id) }
      : roll.status === "shot"
        ? { label: "Log development…", run: () => setModal("dev") }
        : roll.status === "developed"
          ? { label: "Import scans…", run: () => setModal("import") }
          : roll.status === "scanned"
            ? { label: "Archive…", run: () => setModal("archive") }
            : null;

  const patchFrame = (patch: Partial<Frame>) => {
    if (selectedFrame == null) return;
    void updateFrame(roll.id, selectedFrame, patch);
  };

  return (
    <>
      <div className="detail-head">
        <div className="crumb">
          <span className="crumb-link" onClick={closeRoll} role="button">Rolls</span> / <b>#{String(roll.number).padStart(3, "0")}</b>
        </div>
        <h1>
          Roll #{String(roll.number).padStart(3, "0")} — {stockLabel(roll.stockRef)}{" "}
          <small>@ EI {roll.ei}{roll.pushStops !== 0 ? ` · ${roll.pushStops > 0 ? "+" : ""}${roll.pushStops} stop${Math.abs(roll.pushStops) > 1 ? "s" : ""}` : ""}</small>
        </h1>
        <div className="chips">
          <span className={`badge ${statusBadgeClass(roll.status)}`}>{STATUS_LABEL[roll.status]}</span>
          <span className="mchip">Camera <b>{camera?.name ?? "—"}</b></span>
          <span className="mchip">Lens <b>{lens?.designation ?? "—"}</b></span>
          <span className="mchip">Loaded <b>{roll.dateLoaded}</b></span>
          {roll.dateFinished && <span className="mchip">Finished <b>{roll.dateFinished}</b></span>}
          {roll.location && <span className="mchip">Location <b>{roll.location}</b></span>}
          {roll.dev && <span className="mchip">Dev <b>{[roll.dev.developer, roll.dev.dilution, roll.dev.tempC != null ? `${roll.dev.tempC}°C` : null, roll.dev.time].filter(Boolean).join(" · ")}</b></span>}
          {roll.lab && <span className="mchip">Lab <b>{roll.lab.labName}</b></span>}
          {roll.archive && <span className="mchip">Archive <b>Binder {roll.archive.binder} · Page {roll.archive.page}</b></span>}
          {roll.defaultExposure && (
            <span className="mchip">
              Defaults <b>{[roll.defaultExposure.aperture, roll.defaultExposure.shutter].filter(Boolean).join(" · ")}</b>
            </span>
          )}
        </div>
      </div>

      <div className="roll-actions">
        {action && (
          <button className="btn primary" onClick={action.run}>{action.label}</button>
        )}
        <button className="btn" onClick={() => setModal("defaults")}>Exposure defaults…</button>
        <button
          className="btn ghost"
          onClick={() => {
            if (window.confirm(`Delete roll #${String(roll.number).padStart(3, "0")}? It moves to the vault Trash.`)) {
              void deleteRoll(roll.id);
            }
          }}
        >
          Delete roll
        </button>
      </div>

      {roll.frames.length === 0 ? (
        <div className="panel empty-state">
          {roll.status === "developed"
            ? "Developed — import your scans to build the contact sheet."
            : "No scans imported yet."}
        </div>
      ) : (
        <div className="strip">
          <div className="sprockets" />
          <div className="frames">
            {roll.frames.map((f) => (
              <FrameCell
                key={f.index}
                roll={roll}
                frame={f}
                selected={selectedFrame === f.index}
                onSelect={() => setSelectedFrame(f.index === selectedFrame ? null : f.index)}
              />
            ))}
          </div>
          <div className="sprockets" />
          <div className="strip-note">
            {roll.frames.length} frames · {keepers} keepers · ★ rating · ⚑ keeper
          </div>
        </div>
      )}

      {frame && (
        <div className="frame-panel">
          <div className="frame-preview">
            {roll.scanFolder && frame.fileName ? (
              <img
                className="frame-img fit"
                src={convertFileSrc(`${roll.scanFolder.replace(/[\\/]+$/, "")}/${frame.fileName}`)}
                alt={`Frame ${frame.index}`}
              />
            ) : (
              <div className="frame-placeholder tall">no preview</div>
            )}
          </div>
          <div className="frame-info">
            <h3>Frame {frame.index}</h3>
            <div className="kv">
              <span className="k">Rating</span><FrameStars value={frame.rating} onChange={(v) => patchFrame({ rating: v })} />
              <span className="k">Keeper</span>
              <span>
                <button
                  className={`chip${frame.keeper ? " on" : ""}`}
                  onClick={() => patchFrame({ keeper: !frame.keeper })}
                >
                  ⚑ {frame.keeper ? "Keeper" : "Not kept"}
                </button>
              </span>
              <span className="k">Aperture</span>
              <input
                className="input"
                value={frame.exposure?.aperture ?? ""}
                onChange={(e) => patchFrame({ exposure: { ...(frame.exposure ?? {}), aperture: e.target.value.trim() || undefined } })}
                placeholder={roll.defaultExposure?.aperture ? `${roll.defaultExposure.aperture} (default)` : "f/8"}
              />
              <span className="k">Shutter</span>
              <input
                className="input"
                value={frame.exposure?.shutter ?? ""}
                onChange={(e) => patchFrame({ exposure: { ...(frame.exposure ?? {}), shutter: e.target.value.trim() || undefined } })}
                placeholder={roll.defaultExposure?.shutter ? `${roll.defaultExposure.shutter} (default)` : "1/250"}
              />
              <span className="k">File</span><span>{frame.fileName ?? "—"}</span>
            </div>
            <label className="form-field">
              <span>Tags (comma separated)</span>
              <input
                value={frame.tags.join(", ")}
                onChange={(e) =>
                  patchFrame({ tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })
                }
                placeholder="street, athens, rain"
              />
            </label>
            <label className="form-field">
              <span>Note</span>
              <input
                value={frame.note ?? ""}
                onChange={(e) => patchFrame({ note: e.target.value })}
                placeholder="What happened in this frame?"
              />
            </label>
          </div>
        </div>
      )}

      {modal === "dev" && <DevModal roll={roll} onClose={() => setModal("none")} />}
      {modal === "archive" && <ArchiveModal roll={roll} onClose={() => setModal("none")} />}
      {modal === "import" && <ImportModal roll={roll} onClose={() => setModal("none")} />}
      {modal === "defaults" && <DefaultsModal roll={roll} onClose={() => setModal("none")} />}
    </>
  );
}
