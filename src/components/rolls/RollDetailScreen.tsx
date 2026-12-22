import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import Modal from "../Modal";
import RollFormModal from "./RollFormModal";
import { useStore } from "../../store";
import { repo } from "../../repo";
import { stockLabel, BW_DEVELOPERS } from "../../stocks";
import { formatMoney } from "../../utils/format";
import { statusBadgeClass } from "./RollsScreen";
import { expiryNoteText, rollStatusText, storageText } from "../../statusLabels";
import { expiryStatus } from "../../utils/expiry";
import { useT, pluralText } from "../../i18n";
import { onActivate } from "../../utils/a11y";
import { parseOptionalNumber } from "../../utils/number";
import { sidecarBaseName } from "../../utils/sidecar";
import { confirmAction, notify, useFeedback } from "../../feedback";
import type { Frame, FrameExposure, Roll } from "../../types";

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

  // Commit on blur/Enter so typing does not write the roll file per keystroke.
  const commit = () => {
    const next = draft.split(",").map((tag) => tag.trim()).filter(Boolean);
    if (next.join("\u0000") === tags.join("\u0000")) return;
    onCommit(next);
  };

  return (
    <input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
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

function FrameFields({
  frame,
  defaultExposure,
  onPatch,
}: {
  frame: Frame;
  defaultExposure?: FrameExposure;
  onPatch: (patch: Partial<Omit<Frame, "index">>) => void;
}) {
  const t = useT();
  const [aperture, setAperture] = useState(frame.exposure?.aperture ?? "");
  const [shutter, setShutter] = useState(frame.exposure?.shutter ?? "");
  const [fileName, setFileName] = useState(frame.fileName ?? "");
  const [note, setNote] = useState(frame.note ?? "");

  const blurOnEnter = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.currentTarget.blur();
    }
  };

  const commitExposure = () => {
    const nextAperture = aperture.trim() || undefined;
    const nextShutter = shutter.trim() || undefined;
    setAperture(nextAperture ?? "");
    setShutter(nextShutter ?? "");
    if (nextAperture === frame.exposure?.aperture && nextShutter === frame.exposure?.shutter) {
      return;
    }
    onPatch({
      exposure:
        nextAperture || nextShutter
          ? { aperture: nextAperture, shutter: nextShutter }
          : undefined,
    });
  };

  const commitFileName = () => {
    const next = fileName.trim() || undefined;
    setFileName(next ?? "");
    if (next !== frame.fileName) onPatch({ fileName: next });
  };

  const commitNote = () => {
    const next = note.trim() ? note : undefined;
    if (next !== frame.note) onPatch({ note: next });
  };

  return (
    <>
      <div className="kv">
        <span className="k">{t("Rating")}</span>
        <FrameStars value={frame.rating} onChange={(v) => onPatch({ rating: v })} />
        <span className="k">{t("Keeper")}</span>
        <span>
          <button
            className={`chip${frame.keeper ? " on" : ""}`}
            onClick={() => onPatch({ keeper: !frame.keeper })}
          >
            ⚑ {frame.keeper ? t("Keeper") : t("Not kept")}
          </button>
        </span>
        <span className="k">{t("Aperture")}</span>
        <input
          className="input"
          value={aperture}
          onChange={(e) => setAperture(e.target.value)}
          onBlur={commitExposure}
          onKeyDown={blurOnEnter}
          placeholder={defaultExposure?.aperture ? `${defaultExposure.aperture} (${t("default")})` : "f/8"}
        />
        <span className="k">{t("Shutter")}</span>
        <input
          className="input"
          value={shutter}
          onChange={(e) => setShutter(e.target.value)}
          onBlur={commitExposure}
          onKeyDown={blurOnEnter}
          placeholder={defaultExposure?.shutter ? `${defaultExposure.shutter} (${t("default")})` : "1/250"}
        />
        <span className="k">{t("File name")}</span>
        <input
          className="input"
          value={fileName}
          onChange={(e) => setFileName(e.target.value)}
          onBlur={commitFileName}
          onKeyDown={blurOnEnter}
          placeholder="DSC_0001.jpg"
        />
      </div>
      <label className="form-field">
        <span>{t("Tags (comma separated)")}</span>
        <TagField
          tags={frame.tags}
          onCommit={(tags) => onPatch({ tags })}
          placeholder={t("street, athens, rain")}
        />
      </label>
      <label className="form-field">
        <span>{t("Note")}</span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={commitNote}
          onKeyDown={blurOnEnter}
          placeholder={t("What happened in this frame?")}
        />
      </label>
    </>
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
    const cost = parseOptionalNumber(labCost, { min: 0 });
    const temp = parseOptionalNumber(tempC, { min: -50 });
    if (!cost.ok || !temp.ok) {
      notify(t("Enter a valid number."), "danger");
      return;
    }
    if (kind === "self" && !developer.trim()) {
      notify(t("Enter a developer name."), "danger");
      return;
    }
    setSaving(true);
    try {
      if (kind === "lab") {
        await setDeveloped(roll.id, { developer: "" }, {
          labName: labName.trim() || "Lab",
          cost: cost.value,
        });
      } else {
        await setDeveloped(roll.id, {
          developer: developer.trim(),
          dilution: dilution.trim() || undefined,
          tempC: temp.value,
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
        <button
          className="btn primary"
          onClick={() => void submit()}
          disabled={saving || (kind === "self" && !developer.trim())}
        >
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
  const deleteFrame = useStore((s) => s.deleteFrame);
  const updateRoll = useStore((s) => s.updateRoll);
  const markShot = useStore((s) => s.markShot);
  const deleteRoll = useStore((s) => s.deleteRoll);
  const focusFrame = useStore((s) => s.focusFrame);
  const clearFocusFrame = useStore((s) => s.clearFocusFrame);
  const paletteOpen = useStore((s) => s.paletteOpen);
  const confirmOpen = useFeedback((s) => s.confirm !== null);

  const [selectedFrame, setSelectedFrame] = useState<number | null>(null);
  const [modal, setModal] = useState<"none" | "dev" | "archive" | "defaults" | "edit">("none");
  const [linking, setLinking] = useState(false);
  const frameEditorRef = useRef<HTMLDivElement>(null);

  const camera = gear?.cameras.find((c) => c.id === roll.cameraId);
  const lens = gear?.lenses.find((l) => l.id === roll.lensId);
  const frame = roll.frames.find((f) => f.index === selectedFrame) ?? null;
  const keepers = roll.frames.filter((f) => f.keeper).length;
  const capacity = roll.capacity != null && roll.capacity > 0 ? roll.capacity : null;
  const expiry = roll.expiry ? expiryStatus(roll.expiry, roll.storage) : null;
  const expiryNote = expiry ? expiryNoteText(expiry, t) : null;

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

  const runSafely = (task: () => Promise<unknown>) => {
    void task().catch((error) => notify(`${t("Failed")}: ${error}`, "danger"));
  };

  const removeFrame = async (index: number) => {
    const ok = await confirmAction(
      `${t("Delete frame")} ${index}? ${t("Ratings and notes for it are lost.")}`,
      { confirmLabel: t("Delete frame"), danger: true }
    );
    if (!ok) return;
    setSelectedFrame(null);
    runSafely(() => deleteFrame(roll.id, index));
  };

  const writeSidecars = async () => {
    if (!roll.scanFolder) return;
    const targets = roll.frames.filter((f) => f.fileName?.trim());
    if (targets.length === 0) return;
    const files: { path: string; contents: string }[] = [];
    const seen = new Set<string>();
    let skipped = 0;
    for (const f of targets) {
      const base = sidecarBaseName(f.fileName as string);
      if (!base) {
        skipped += 1;
        continue;
      }
      const targetName = `${base}.xmp`;
      if (seen.has(targetName)) {
        skipped += 1;
        continue;
      }
      seen.add(targetName);
      const context = `Roll #${String(roll.number).padStart(3, "0")}, ${stockLabel(roll.stockRef)} @ EI ${roll.ei}${camera ? `, ${camera.name}` : ""}`;
      const description = [f.note, context].filter(Boolean).join(" — ");
      const subjects = f.tags.map((tag) => `<rdf:li>${escXml(tag)}</rdf:li>`).join("");
      const xmp = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/">\n <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n  <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:Rating="${f.rating}" xmp:Label="${f.keeper ? "Keeper" : ""}" dc:description="${escXml(description)}">${f.tags.length ? `<dc:subject><rdf:Bag>${subjects}</rdf:Bag></dc:subject>` : ""}</rdf:Description>\n </rdf:RDF>\n</x:xmpmeta>\n<?xpacket end="w"?>`;
      files.push({
        path: `${roll.scanFolder.replace(/[\\/]+$/, "")}/${targetName}`,
        contents: xmp,
      });
    }
    if (files.length === 0) {
      notify(t("No valid frame file names for XMP sidecars."), "danger");
      return;
    }
    const skippedNote = skipped > 0 ? ` (${skipped} ${t("skipped")})` : "";
    const ok = await confirmAction(
      `${t("Write XMP sidecar files for")} ${files.length} ${files.length === 1 ? t("frame") : t("frames")}${skippedNote}.\n\n${t("Existing sidecars with the same name are overwritten. Lightroom and other tools read these automatically.")}`,
      { confirmLabel: t("Write XMP sidecars") }
    );
    if (!ok) return;
    try {
      const count = await repo.writeXmpSidecars(files);
      notify(
        skipped > 0
          ? `${t("XMP sidecars written")}: ${count} · ${skipped} ${t("skipped")}`
          : `${t("XMP sidecars written")}: ${count}`,
        "success"
      );
    } catch (error) {
      notify(`${t("XMP export failed")}: ${error}`, "danger");
    }
  };

  const removeRoll = async () => {
    const ok = await confirmAction(
      `${t("Delete roll")} #${String(roll.number).padStart(3, "0")}? ${t("It moves to the vault Trash.")}`,
      { confirmLabel: t("Delete roll"), danger: true }
    );
    if (!ok) return;
    await runSafely(() => deleteRoll(roll.id));
  };

  const action: { label: string; run: () => void } | null =
    roll.status === "loaded"
      ? { label: t("Mark fully shot"), run: () => runSafely(() => markShot(roll.id)) }
      : roll.status === "shot"
        ? { label: t("Log development…"), run: () => setModal("dev") }
        : roll.status === "developed"
          ? roll.scanFolder
            ? {
                label: t("Mark scanned"),
                run: () => runSafely(() => updateRoll(roll.id, { status: "scanned" })),
              }
            : { label: t("Link scan folder…"), run: () => void linkFolder() }
          : roll.status === "scanned"
            ? { label: t("Archive…"), run: () => setModal("archive") }
            : null;

  useEffect(() => {
    if (roll.frames.length === 0 || modal !== "none" || confirmOpen || paletteOpen) return;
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
  }, [roll.frames, selectedFrame, modal, patchFrame, confirmOpen, paletteOpen]);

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
          {roll.storage && <span className="mchip">{t("Storage")} <b>{storageText(roll.storage)}</b></span>}
          {roll.expiry && (
            <span className={`mchip${expiryNote ? ` ${expiryNote.tone}` : ""}`}>
              {t("Expiry")} <b>{roll.expiry}{expiryNote ? ` · ${expiryNote.text}` : ""}</b>
            </span>
          )}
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
              {capacity != null
                ? `${roll.frames.length} / ${capacity} ${pluralText(capacity, "frame", "frames")}`
                : `${roll.frames.length} ${pluralText(roll.frames.length, "frame", "frames")}`} · {keepers} {pluralText(keepers, "keeper", "keepers")}
            </span>
            <button className="btn" onClick={addFrame}>{t("+ Add frame")}</button>
          </div>
        </div>
        {capacity != null && roll.frames.length > 0 && (
          <div className="progress" style={{ marginTop: 0, marginBottom: 12 }}>
            <i style={{ width: `${Math.min(100, Math.round((roll.frames.length / capacity) * 100))}%` }} />
          </div>
        )}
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
          <div className="section-head" style={{ marginBottom: 0 }}>
            <h3>{t("Frame")} {frame.index}</h3>
            <button className="btn ghost" onClick={() => void removeFrame(frame.index)}>
              {t("Delete frame")}
            </button>
          </div>
          <FrameFields
            key={frame.index}
            frame={frame}
            defaultExposure={roll.defaultExposure}
            onPatch={patchFrame}
          />
        </div>
      )}

      {modal === "dev" && <DevModal roll={roll} onClose={() => setModal("none")} />}
      {modal === "archive" && <ArchiveModal roll={roll} onClose={() => setModal("none")} />}
      {modal === "defaults" && <DefaultsModal roll={roll} onClose={() => setModal("none")} />}
      {modal === "edit" && <RollFormModal initial={roll} onClose={() => setModal("none")} />}
    </>
  );
}
