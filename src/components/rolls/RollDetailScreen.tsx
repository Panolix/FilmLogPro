import { useCallback, useEffect, useRef, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import Modal from "../Modal";
import RollFormModal from "./RollFormModal";
import { useStore } from "../../store";
import { repo } from "../../repo";
import { stockLabel, BW_DEVELOPERS } from "../../stocks";
import { formatMoney } from "../../utils/format";
import { statusBadgeClass } from "./RollsScreen";
import { rollStatusText } from "../../statusLabels";
import { useT, pluralText } from "../../i18n";
import { onActivate } from "../../utils/a11y";
import { confirmAction, notify } from "../../feedback";
import type { Frame, Roll } from "../../types";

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
            tabIndex={0}
            aria-label={`${n}/5`}
            aria-pressed={n <= value}
            onKeyDown={onActivate(() => onChange(n === value ? 0 : n))}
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

function FrameStarsText(rating: number): string {
  return "★".repeat(rating) + "☆".repeat(5 - rating);
}

function FrameChip({
  frame,
  selected,
  onSelect,
}: {
  frame: Frame;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={`frame-chip${selected ? " sel" : ""}`}
      onClick={onSelect}
      aria-pressed={selected}
    >
      <span className="frame-chip-index">#{frame.index}</span>
      {frame.rating > 0 && <span className="frame-chip-stars">{FrameStarsText(frame.rating)}</span>}
      {frame.keeper && <span className="frame-chip-keeper">⚑</span>}
      {frame.tags.length > 0 && (
        <span className="frame-chip-tags">{frame.tags.slice(0, 2).join(" · ")}</span>
      )}
    </button>
  );
}

function TagField({
  tags,
  onCommit,
  placeholder,
}: {
  tags: string[];
  onCommit: (tags: string[]) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState(tags.join(", "));

  const update = (value: string) => {
    setDraft(value);
    onCommit(value.split(",").map((tag) => tag.trim()).filter(Boolean));
  };

  return (
    <input
      value={draft}
      onChange={(e) => update(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      placeholder={placeholder}
    />
  );
}

function DevModal({ roll, onClose }: { roll: Roll; onClose: () => void }) {
  const t = useT();
  const setDeveloped = useStore((s) => s.setDeveloped);
  const [kind, setKind] = useState<"self" | "lab">("self");
  const [developer, setDeveloper] = useState(BW_DEVELOPERS[0]);
  const [dilution, setDilution] = useState("");
  const [tempC, setTempC] = useState("20");
  const [time, setTime] = useState("");
  const [labName, setLabName] = useState("");
  const [labCost, setLabCost] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    try {
      if (kind === "lab") {
        await setDeveloped(roll.id, { developer: "" }, {
          labName: labName.trim() || "Lab",
          cost: labCost ? Number(labCost) : undefined,
        });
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
      notify(`${t("Failed")}: ${error}`, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`${t("Development")} — ${t("Roll")} #${String(roll.number).padStart(3, "0")}`} onClose={onClose}>
      <div className="seg" style={{ marginBottom: 14 }}>
        <button type="button" className={kind === "self" ? "on" : ""} onClick={() => setKind("self")} aria-pressed={kind === "self"}>{t("Self-developed")}</button>
        <button type="button" className={kind === "lab" ? "on" : ""} onClick={() => setKind("lab")} aria-pressed={kind === "lab"}>{t("Lab")}</button>
      </div>
      {kind === "self" ? (
        <div className="form-grid">
          <label className="form-field span-2">
            <span>{t("Developer")}</span>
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
            <span>{t("Dilution")}</span>
            <input value={dilution} onChange={(e) => setDilution(e.target.value)} placeholder="1+1" />
          </label>
          <label className="form-field">
            <span>{t("Temperature °C")}</span>
            <input type="number" value={tempC} onChange={(e) => setTempC(e.target.value)} />
          </label>
          <label className="form-field">
            <span>{t("Time (mm:ss)")}</span>
            <input value={time} onChange={(e) => setTime(e.target.value)} placeholder="9:30" />
          </label>
        </div>
      ) : (
        <div className="form-grid">
          <label className="form-field">
            <span>{t("Lab name")}</span>
            <input value={labName} onChange={(e) => setLabName(e.target.value)} autoFocus />
          </label>
          <label className="form-field">
            <span>{t("Cost (€, optional)")}</span>
            <input type="number" step="0.01" value={labCost} onChange={(e) => setLabCost(e.target.value)} />
          </label>
        </div>
      )}
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving}>
          {saving ? t("Saving…") : t("Mark developed")}
        </button>
      </div>
    </Modal>
  );
}

function ArchiveModal({ roll, onClose }: { roll: Roll; onClose: () => void }) {
  const t = useT();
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
      notify(`${t("Failed")}: ${error}`, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={t("Archive negatives")} onClose={onClose}>
      <div className="form-grid">
        <label className="form-field">
          <span>{t("Binder")}</span>
          <input value={binder} onChange={(e) => setBinder(e.target.value)} placeholder="A" autoFocus />
        </label>
        <label className="form-field">
          <span>{t("Page")}</span>
          <input value={page} onChange={(e) => setPage(e.target.value)} placeholder="12" />
        </label>
      </div>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving}>
          {saving ? t("Saving…") : t("Archive")}
        </button>
      </div>
    </Modal>
  );
}

function DefaultsModal({ roll, onClose }: { roll: Roll; onClose: () => void }) {
  const t = useT();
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
      notify(`${t("Failed")}: ${error}`, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={t("Roll exposure defaults")} onClose={onClose}>
      <p className="import-note">
        {t("Most shots on a roll share settings (zone focusing, locked-down daylight). Set the defaults here — individual frames can override them.")}
      </p>
      <div className="form-grid">
        <label className="form-field">
          <span>{t("Aperture")}</span>
          <input value={aperture} onChange={(e) => setAperture(e.target.value)} placeholder="f/8" autoFocus />
        </label>
        <label className="form-field">
          <span>{t("Shutter")}</span>
          <input value={shutter} onChange={(e) => setShutter(e.target.value)} placeholder="1/250" />
        </label>
      </div>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button className="btn primary" onClick={() => void submit()} disabled={saving}>
          {saving ? t("Saving…") : t("Save defaults")}
        </button>
      </div>
    </Modal>
  );
}

function escXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function RollDetailScreen({ roll }: { roll: Roll }) {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const closeRoll = useStore((s) => s.closeRoll);
  const gear = useStore((s) => s.gear);
  const updateFrame = useStore((s) => s.updateFrame);
  const updateRoll = useStore((s) => s.updateRoll);
  const markShot = useStore((s) => s.markShot);
  const deleteRoll = useStore((s) => s.deleteRoll);
  const focusFrame = useStore((s) => s.focusFrame);
  const clearFocusFrame = useStore((s) => s.clearFocusFrame);

  const [selectedFrame, setSelectedFrame] = useState<number | null>(null);
  const [modal, setModal] = useState<"none" | "dev" | "archive" | "defaults" | "edit">("none");
  const [linking, setLinking] = useState(false);
  const frameEditorRef = useRef<HTMLDivElement>(null);

  const camera = gear?.cameras.find((c) => c.id === roll.cameraId);
  const lens = gear?.lenses.find((l) => l.id === roll.lensId);
  const frame = roll.frames.find((f) => f.index === selectedFrame) ?? null;
  const keepers = roll.frames.filter((f) => f.keeper).length;

  useEffect(() => {
    setSelectedFrame(null);
    setModal("none");
  }, [roll.id]);

  useEffect(() => {
    if (focusFrame?.rollId === roll.id) {
      setSelectedFrame(focusFrame.index);
      clearFocusFrame();
    }
  }, [focusFrame, roll.id, clearFocusFrame]);

  useEffect(() => {
    if (selectedFrame == null) return;
    frameEditorRef.current?.scrollIntoView({ block: "nearest" });
  }, [selectedFrame]);

  const patchFrame = useCallback(
    (patch: Partial<Frame>) => {
      if (selectedFrame == null) return;
      void updateFrame(roll.id, selectedFrame, patch);
    },
    [selectedFrame, roll.id, updateFrame]
  );

  const linkFolder = async () => {
    const selection = await openDialog({ directory: true, multiple: false });
    if (!selection) return;
    setLinking(true);
    try {
      await updateRoll(roll.id, {
        scanFolder: selection as string,
        ...(roll.status === "developed" ? { status: "scanned" as const } : {}),
      });
      notify(t("Scan folder linked."), "success");
    } catch (error) {
      notify(`${t("Failed")}: ${error}`, "danger");
    } finally {
      setLinking(false);
    }
  };

  const unlinkFolder = async () => {
    if (
      !(await confirmAction(t("Unlink the scan folder? Frames and ratings are kept."), {
        confirmLabel: t("Unlink"),
        danger: true,
      }))
    ) {
      return;
    }
    try {
      await updateRoll(roll.id, {
        scanFolder: undefined,
        ...(roll.status === "scanned" ? { status: "developed" as const } : {}),
      });
    } catch (error) {
      notify(`${t("Failed")}: ${error}`, "danger");
    }
  };

  const revealFolder = async () => {
    if (!roll.scanFolder) return;
    try {
      await revealItemInDir(roll.scanFolder);
    } catch (error) {
      notify(`${t("Could not reveal folder")}: ${error}`, "danger");
    }
  };

  const addFrame = () => {
    const nextIndex = roll.frames.reduce((max, f) => Math.max(max, f.index), 0) + 1;
    const nextFrame: Frame = { index: nextIndex, rating: 0, keeper: false, tags: [] };
    setSelectedFrame(nextIndex);
    void updateRoll(roll.id, { frames: [...roll.frames, nextFrame] });
  };

  const writeSidecars = async () => {
    if (!roll.scanFolder) return;
    const targets = roll.frames.filter((f) => f.fileName?.trim());
    if (targets.length === 0) return;
    const ok = await confirmAction(
      `${t("Write XMP sidecar files for")} ${targets.length} ${targets.length === 1 ? t("frame") : t("frames")}.\n\n${t("Existing sidecars with the same name are overwritten. Lightroom and other tools read these automatically.")}`,
      { confirmLabel: t("Write XMP sidecars") }
    );
    if (!ok) return;
    try {
      const files = targets.map((f) => {
        const base = (f.fileName as string).trim().replace(/\.[^.]+$/, "");
        const context = `Roll #${String(roll.number).padStart(3, "0")}, ${stockLabel(roll.stockRef)} @ EI ${roll.ei}${camera ? `, ${camera.name}` : ""}`;
        const description = [f.note, context].filter(Boolean).join(" — ");
        const subjects = f.tags.map((tag) => `<rdf:li>${escXml(tag)}</rdf:li>`).join("");
        const xmp = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/">\n <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n  <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:Rating="${f.rating}" xmp:Label="${f.keeper ? "Keeper" : ""}" dc:description="${escXml(description)}">${f.tags.length ? `<dc:subject><rdf:Bag>${subjects}</rdf:Bag></dc:subject>` : ""}</rdf:Description>\n </rdf:RDF>\n</x:xmpmeta>\n<?xpacket end="w"?>`;
        return {
          path: `${roll.scanFolder!.replace(/[\\/]+$/, "")}/${base}.xmp`,
          contents: xmp,
        };
      });
      const count = await repo.writeXmpSidecars(files);
      notify(`${t("XMP sidecars written")}: ${count}`, "success");
    } catch (error) {
      notify(`${t("XMP export failed")}: ${error}`, "danger");
    }
  };

  const removeRoll = async () => {
    const ok = await confirmAction(
      `${t("Delete roll")} #${String(roll.number).padStart(3, "0")}? ${t("It moves to the vault Trash.")}`,
      { confirmLabel: t("Delete roll"), danger: true }
    );
    if (ok) await deleteRoll(roll.id);
  };

  const action: { label: string; run: () => void } | null =
    roll.status === "loaded"
      ? { label: t("Mark fully shot"), run: () => void markShot(roll.id) }
      : roll.status === "shot"
        ? { label: t("Log development…"), run: () => setModal("dev") }
        : roll.status === "developed"
          ? roll.scanFolder
            ? { label: t("Mark scanned"), run: () => void updateRoll(roll.id, { status: "scanned" }) }
            : { label: t("Link scan folder…"), run: () => void linkFolder() }
          : roll.status === "scanned"
            ? { label: t("Archive…"), run: () => setModal("archive") }
            : null;

  useEffect(() => {
    if (roll.frames.length === 0 || modal !== "none") return;
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const count = roll.frames.length;
      const currentIndex = roll.frames.findIndex((f) => f.index === selectedFrame);
      const move = (delta: number) => {
        const nextIndex = currentIndex === -1 ? 0 : (currentIndex + delta + count) % count;
        setSelectedFrame(roll.frames[nextIndex].index);
      };
      switch (event.key) {
        case "j":
        case "J":
        case "ArrowDown":
          event.preventDefault();
          move(1);
          break;
        case "k":
        case "K":
        case "ArrowUp":
          event.preventDefault();
          move(-1);
          break;
        case "1":
        case "2":
        case "3":
        case "4":
        case "5":
          if (selectedFrame != null) patchFrame({ rating: Number(event.key) });
          break;
        case "0":
          if (selectedFrame != null) patchFrame({ rating: 0 });
          break;
        case "x":
        case "X":
          if (selectedFrame != null) {
            const active = roll.frames.find((f) => f.index === selectedFrame);
            if (active) patchFrame({ keeper: !active.keeper });
          }
          break;
        case "Escape":
          setSelectedFrame(null);
          break;
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [roll.frames, selectedFrame, modal, patchFrame]);

  return (
    <>
      <div className="detail-head">
        <div className="crumb">
          <span className="crumb-link" onClick={closeRoll} role="button" tabIndex={0} onKeyDown={onActivate(closeRoll)}>{t("Rolls")}</span> / <b>#{String(roll.number).padStart(3, "0")}</b>
        </div>
        <h1>
          {t("Roll")} #{String(roll.number).padStart(3, "0")} — {stockLabel(roll.stockRef)}{" "}
          <small>@ EI {roll.ei}{roll.pushStops !== 0 ? ` · ${roll.pushStops > 0 ? "+" : ""}${roll.pushStops} ${Math.abs(roll.pushStops) > 1 ? t("stops") : t("stop")}` : ""}</small>
        </h1>
        <div className="chips">
          <span className={`badge ${statusBadgeClass(roll.status)}`}>{rollStatusText(roll.status)}</span>
          <span className="mchip">{t("Camera")} <b>{camera?.name ?? "—"}</b></span>
          <span className="mchip">{t("Lens")} <b>{lens?.designation ?? "—"}</b></span>
          <span className="mchip">{t("Format")} <b>{roll.format}</b></span>
          <span className="mchip">{t("Loaded")} <b>{roll.dateLoaded}</b></span>
          {roll.dateFinished && <span className="mchip">{t("Finished")} <b>{roll.dateFinished}</b></span>}
          {roll.location && <span className="mchip">{t("Location")} <b>{roll.location}</b></span>}
          {roll.dev && <span className="mchip">{t("Dev")} <b>{[roll.dev.developer, roll.dev.dilution, roll.dev.tempC != null ? `${roll.dev.tempC}°C` : null, roll.dev.time].filter(Boolean).join(" · ")}</b></span>}
          {roll.lab && <span className="mchip">{t("Lab")} <b>{[roll.lab.labName, roll.lab.cost ? formatMoney(roll.lab.cost, lang) : null].filter(Boolean).join(" · ")}</b></span>}
          {roll.archive && <span className="mchip">{t("Archive")} <b>{t("Binder")} {roll.archive.binder} · {t("Page")} {roll.archive.page}</b></span>}
          {roll.defaultExposure && (
            <span className="mchip">
              {t("Defaults")} <b>{[roll.defaultExposure.aperture, roll.defaultExposure.shutter].filter(Boolean).join(" · ")}</b>
            </span>
          )}
        </div>
      </div>

      {roll.notes && <p className="roll-notes">{roll.notes}</p>}
      <div className="roll-actions">
        {action && (
          <button className="btn primary" onClick={action.run}>{action.label}</button>
        )}
        <button className="btn" onClick={() => setModal("edit")}>{t("Edit roll…")}</button>
        {roll.frames.some((f) => f.fileName?.trim()) && roll.scanFolder && (
          <button className="btn" onClick={() => void writeSidecars()}>{t("Write XMP sidecars")}</button>
        )}
        <button className="btn" onClick={() => setModal("defaults")}>{t("Exposure defaults…")}</button>
        <button className="btn ghost" onClick={() => void removeRoll()}>
          {t("Delete roll")}
        </button>
      </div>

      <div className="panel folder-panel">
        <div className="info">
          <h4>{t("Scan folder")}</h4>
          <div className="desc">{roll.scanFolder ?? t("No folder linked")}</div>
        </div>
        <div className="control">
          <button className="btn" onClick={() => void linkFolder()} disabled={linking}>
            {roll.scanFolder ? t("Change folder…") : t("Choose folder…")}
          </button>
          {roll.scanFolder && (
            <button className="btn" onClick={() => void revealFolder()}>{t("Reveal")}</button>
          )}
          {roll.scanFolder && (
            <button className="btn ghost" onClick={() => void unlinkFolder()}>{t("Unlink")}</button>
          )}
        </div>
      </div>

      <section>
        <div className="section-head">
          <h2>{t("Frames")}</h2>
          <div className="row-actions">
            <span className="more">
              {roll.frames.length} {pluralText(roll.frames.length, "frame", "frames")} · {keepers} {pluralText(keepers, "keeper", "keepers")}
            </span>
            <button className="btn" onClick={addFrame}>{t("+ Add frame")}</button>
          </div>
        </div>
        {roll.frames.length === 0 ? (
          <div className="panel empty-state">
            {t("No frames yet. Add frames manually to rate exposures and keep notes.")}
          </div>
        ) : (
          <>
            <div className="frame-grid">
              {roll.frames.map((f) => (
                <FrameChip
                  key={f.index}
                  frame={f}
                  selected={selectedFrame === f.index}
                  onSelect={() => setSelectedFrame(f.index === selectedFrame ? null : f.index)}
                />
              ))}
            </div>
            <div className="strip-note">
              ★ {t("rate with 1-5")} · ⚑ {t("toggle keeper with X")} · {t("move with J/K or arrows")}
            </div>
          </>
        )}
      </section>

      {frame && (
        <div className="panel frame-editor" ref={frameEditorRef}>
          <h3>{t("Frame")} {frame.index}</h3>
          <div className="kv">
            <span className="k">{t("Rating")}</span><FrameStars value={frame.rating} onChange={(v) => patchFrame({ rating: v })} />
            <span className="k">{t("Keeper")}</span>
            <span>
              <button
                className={`chip${frame.keeper ? " on" : ""}`}
                onClick={() => patchFrame({ keeper: !frame.keeper })}
              >
                ⚑ {frame.keeper ? t("Keeper") : t("Not kept")}
              </button>
            </span>
            <span className="k">{t("Aperture")}</span>
            <input
              className="input"
              value={frame.exposure?.aperture ?? ""}
              onChange={(e) => patchFrame({ exposure: { ...(frame.exposure ?? {}), aperture: e.target.value } })}
              onBlur={(e) => patchFrame({ exposure: { ...(frame.exposure ?? {}), aperture: e.currentTarget.value.trim() || undefined } })}
              placeholder={roll.defaultExposure?.aperture ? `${roll.defaultExposure.aperture} (${t("default")})` : "f/8"}
            />
            <span className="k">{t("Shutter")}</span>
            <input
              className="input"
              value={frame.exposure?.shutter ?? ""}
              onChange={(e) => patchFrame({ exposure: { ...(frame.exposure ?? {}), shutter: e.target.value } })}
              onBlur={(e) => patchFrame({ exposure: { ...(frame.exposure ?? {}), shutter: e.currentTarget.value.trim() || undefined } })}
              placeholder={roll.defaultExposure?.shutter ? `${roll.defaultExposure.shutter} (${t("default")})` : "1/250"}
            />
            <span className="k">{t("File name")}</span>
            <input
              className="input"
              value={frame.fileName ?? ""}
              onChange={(e) => patchFrame({ fileName: e.target.value })}
              onBlur={(e) => patchFrame({ fileName: e.currentTarget.value.trim() || undefined })}
              placeholder="DSC_0001.jpg"
            />
          </div>
          <label className="form-field">
            <span>{t("Tags (comma separated)")}</span>
            <TagField
              key={frame.index}
              tags={frame.tags}
              onCommit={(tags) => patchFrame({ tags })}
              placeholder={t("street, athens, rain")}
            />
          </label>
          <label className="form-field">
            <span>{t("Note")}</span>
            <input
              value={frame.note ?? ""}
              onChange={(e) => patchFrame({ note: e.target.value })}
              placeholder={t("What happened in this frame?")}
            />
          </label>
        </div>
      )}

      {modal === "dev" && <DevModal roll={roll} onClose={() => setModal("none")} />}
      {modal === "archive" && <ArchiveModal roll={roll} onClose={() => setModal("none")} />}
      {modal === "defaults" && <DefaultsModal roll={roll} onClose={() => setModal("none")} />}
      {modal === "edit" && <RollFormModal initial={roll} onClose={() => setModal("none")} />}
    </>
  );
}
