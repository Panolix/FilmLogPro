import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import Modal from "../Modal";
import RollFormModal from "./RollFormModal";
import { useStore } from "../../store";
import { repo } from "../../repo";
import { stockLabel, BW_DEVELOPERS } from "../../stocks";
import { buildContactSheetBase64 } from "../../utils/contactSheet";
import { formatMoney } from "../../utils/format";
import { statusBadgeClass } from "./RollsScreen";
import { rollStatusText } from "../../statusLabels";
import { useT, pluralText } from "../../i18n";
import { onActivate } from "../../utils/a11y";
import type { Frame, FrameGeometry, Roll } from "../../types";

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

function geometryOf(frame: Frame | null): FrameGeometry {
  return frame?.geometry ?? { rotate: 0 };
}

function FrameImage({
  roll,
  frame,
  maxSide,
  variant,
}: {
  roll: Roll;
  frame: Frame;
  maxSide: number;
  variant: "cell" | "fit" | "lightbox";
}) {
  const t = useT();
  const [thumb, setThumb] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const geoKey = JSON.stringify(frame.geometry ?? null);

  useEffect(() => {
    let alive = true;
    setThumb(null);
    setFailed(false);
    if (!roll.scanFolder || !frame.fileName) return;
    const abs = `${roll.scanFolder.replace(/[\\/]+$/, "")}/${frame.fileName}`;
    const geo = frame.geometry ?? undefined;
    repo
      .frameThumbnail(abs, maxSide, geo)
      .then((data) => {
        if (alive) setThumb(data);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [roll.scanFolder, roll.id, frame.fileName, maxSide, geoKey]);

  if (thumb) {
    if (variant === "cell") {
      return <img className="frame-img" src={thumb} alt={`${t("Frame")} ${frame.index}`} />;
    }
    if (variant === "fit") {
      return <img className="frame-img fit" src={thumb} alt={`${t("Frame")} ${frame.index}`} />;
    }
    return <img src={thumb} alt={`${t("Frame")} ${frame.index}`} />;
  }
  return (
    <div className={variant === "fit" ? "frame-placeholder tall" : "frame-placeholder"}>
      {failed ? t("no preview") : "…"}
    </div>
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
  return (
    <div
      className={`frame g2${selected ? " sel" : ""}`}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${frame.index}`}
      onKeyDown={onActivate(onSelect)}
    >
      <FrameImage roll={roll} frame={frame} maxSide={640} variant="cell" />
      <span className="num">{frame.index}</span>
      {frame.keeper && <span className="keep">⚑</span>}
      {frame.rating > 0 && <span className="stars frame-stars">{FrameStarsText(frame.rating)}</span>}
    </div>
  );
}

function FrameStarsText(rating: number): string {
  return "★".repeat(rating) + "☆".repeat(5 - rating);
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
      window.alert(`${t("Failed")}: ${error}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`${t("Development")} — ${t("Roll")} #${String(roll.number).padStart(3, "0")}`} onClose={onClose}>
      <div className="seg" style={{ marginBottom: 14 }}>
        <span className={kind === "self" ? "on" : ""} onClick={() => setKind("self")} role="button" tabIndex={0} aria-pressed={kind === "self"} onKeyDown={onActivate(() => setKind("self"))}>{t("Self-developed")}</span>
        <span className={kind === "lab" ? "on" : ""} onClick={() => setKind("lab")} role="button" tabIndex={0} aria-pressed={kind === "lab"} onKeyDown={onActivate(() => setKind("lab"))}>{t("Lab")}</span>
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
      window.alert(`${t("Failed")}: ${error}`);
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

function ImportModal({ roll, onClose }: { roll: Roll; onClose: () => void }) {
  const t = useT();
  const importScans = useStore((s) => s.importScans);
  const importMode = useStore((s) => s.importMode);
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
      window.alert(`${t("Failed to list folder")}: ${error}`);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!folder || !files || files.length === 0) return;
    setBusy(true);
    try {
      let targetFolder = folder;
      if (importMode === "copy") {
        targetFolder = await invoke<string>("copy_scans_to_vault", {
          sourceDir: folder,
          fileNames: files,
          subFolder: `roll-${String(roll.number).padStart(3, "0")}`,
        });
      }
      await importScans(roll.id, targetFolder, files);
      onClose();
    } catch (error) {
      window.alert(`${t("Failed to import")}: ${error}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t("Import scans")} onClose={onClose}>
      <p className="import-note">
        {importMode === "copy"
          ? t("Copy mode: files are duplicated into your vault (Scans\\roll-XXX) so it stays self-contained.")
          : t("Reference mode: scans stay in place — FilmLogPro only links to the folder. Frames are numbered in filename order.")}
      </p>
      <div className="set-row" style={{ paddingLeft: 0, paddingRight: 0 }}>
        <div className="info">
          <h4>{t("Scan folder")}</h4>
          <div className="desc">{folder || t("No folder selected")}</div>
        </div>
        <div className="control">
          <button className="btn" onClick={() => void pick()}>{t("Browse…")}</button>
        </div>
      </div>
      {files && (
        <div className="import-count">
          {files.length === 1 ? t("1 image file found") : `${files.length} ${t("image files found")}`}
          {files.length === 0 ? ` — ${t("nothing to import")}` : ""}
        </div>
      )}
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>{t("Cancel")}</button>
        <button
          className="btn primary"
          onClick={() => void submit()}
          disabled={busy || !files || files.length === 0}
        >
          {busy ? t("Working…") : `${t("Import")}${files ? ` ${files.length} ${t("frames")}` : ""}`}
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
      window.alert(`${t("Failed")}: ${error}`);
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
  const markShot = useStore((s) => s.markShot);
  const deleteRoll = useStore((s) => s.deleteRoll);

  const [selectedFrame, setSelectedFrame] = useState<number | null>(null);
  const [modal, setModal] = useState<"none" | "dev" | "archive" | "import" | "defaults" | "edit">("none");
  const [lightbox, setLightbox] = useState(false);
  const [busyPdf, setBusyPdf] = useState(false);

  const camera = gear?.cameras.find((c) => c.id === roll.cameraId);
  const lens = gear?.lenses.find((l) => l.id === roll.lensId);
  const frame = roll.frames.find((f) => f.index === selectedFrame) ?? null;
  const keepers = roll.frames.filter((f) => f.keeper).length;

  const action: { label: string; run: () => void } | null =
    roll.status === "loaded"
      ? { label: t("Mark fully shot"), run: () => void markShot(roll.id) }
      : roll.status === "shot"
        ? { label: t("Log development…"), run: () => setModal("dev") }
        : roll.status === "developed"
          ? { label: t("Import scans…"), run: () => setModal("import") }
          : roll.status === "scanned"
            ? { label: t("Archive…"), run: () => setModal("archive") }
            : null;

  const writeSidecars = async () => {
    if (!roll.scanFolder) return;
    const targets = roll.frames.filter((f) => f.fileName);
    if (targets.length === 0) return;
    if (
      !window.confirm(
        `${t("Write XMP sidecar files for")} ${targets.length} ${targets.length === 1 ? t("frame") : t("frames")}.\n\n${t("Existing sidecars with the same name are overwritten. Lightroom and other tools read these automatically.")}`
      )
    ) {
      return;
    }
    try {
      const files = targets.map((f) => {
        const base = (f.fileName as string).replace(/\.[^.]+$/, "");
        const context = `Roll #${String(roll.number).padStart(3, "0")}, ${stockLabel(roll.stockRef)} @ EI ${roll.ei}${camera ? `, ${camera.name}` : ""}`;
        const description = [f.note, context].filter(Boolean).join(" — ");
        const subjects = f.tags.map((t) => `<rdf:li>${escXml(t)}</rdf:li>`).join("");
        const xmp = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/">\n <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n  <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:Rating="${f.rating}" xmp:Label="${f.keeper ? "Keeper" : ""}" dc:description="${escXml(description)}">${f.tags.length ? `<dc:subject><rdf:Bag>${subjects}</rdf:Bag></dc:subject>` : ""}</rdf:Description>\n </rdf:RDF>\n</x:xmpmeta>\n<?xpacket end="w"?>`;
        return {
          path: `${roll.scanFolder!.replace(/[\\/]+$/, "")}/${base}.xmp`,
          contents: xmp,
        };
      });
      const count = await repo.writeXmpSidecars(files);
      window.alert(`${t("XMP sidecars written")}: ${count}`);
    } catch (error) {
      window.alert(`${t("XMP export failed")}: ${error}`);
    }
  };

  const exportPdf = async () => {
    if (roll.frames.length === 0) return;
    setBusyPdf(true);
    try {
      const { base64, skipped } = await buildContactSheetBase64(roll, gear ?? undefined);
      const path = await saveDialog({
        defaultPath: `contact-sheet-roll-${String(roll.number).padStart(3, "0")}.pdf`,
        filters: [{ name: "PDF", extensions: ["pdf"] }],
      });
      if (!path) return;
      await invoke("save_base64_file", { path, data: base64 });
      window.alert(
        skipped > 0
          ? skipped === 1
            ? `${t("Contact sheet saved.")} ${t("1 frame had no preview (RAW or missing scans render as placeholders).")}`
            : `${t("Contact sheet saved.")} ${skipped} ${t("frames had no preview (RAW or missing scans render as placeholders).")}`
          : t("Contact sheet saved.")
      );
    } catch (error) {
      window.alert(`${t("PDF export failed")}: ${error}`);
    } finally {
      setBusyPdf(false);
    }
  };

  const patchFrame = (patch: Partial<Frame>) => {
    if (selectedFrame == null) return;
    void updateFrame(roll.id, selectedFrame, patch);
  };

  const rotateFrameBy = (frame: Frame, delta: number) => {
    const geo = geometryOf(frame);
    const rotate = ((((geo.rotate + delta) % 360) + 360) % 360) as FrameGeometry["rotate"];
    patchFrame({ geometry: { ...geo, rotate: rotate } });
  };

  const flipFrame = (frame: Frame) => {
    const geo = geometryOf(frame);
    patchFrame({ geometry: { ...geo, flipH: !geo.flipH } });
  };

  const bakeFrame = async (frame: Frame) => {
    if (!roll.scanFolder || !frame.fileName) return;
    const base = frame.fileName.replace(/\.[^.]+$/, "");
    const source = `${roll.scanFolder.replace(/[\\/]+$/, "")}/${frame.fileName}`;
    const dest = await saveDialog({
      defaultPath: `${roll.scanFolder.replace(/[\\/]+$/, "")}/${base}-corrected.jpg`,
      filters: [{ name: "JPEG", extensions: ["jpg"] }],
    });
    if (!dest) return;
    if (String(dest).trim().toLowerCase() === source.trim().toLowerCase()) {
      window.alert(t("Pick a new file name — the original scan is never overwritten."));
      return;
    }
    try {
      await repo.bakeCorrected(
        source,
        dest as string,
        geometryOf(frame)
      );
      window.alert(t("Corrected JPEG saved next to the scan."));
    } catch (error) {
      window.alert(`${t("Bake failed")}: ${error}`);
    }
  };

  const cropStageRef = useRef<HTMLDivElement>(null);
  const cropStartRef = useRef<{ x: number; y: number } | null>(null);
  const [cropMode, setCropMode] = useState(false);
  const [cropRect, setCropRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const rel = (event: React.MouseEvent) => {
    const rect = cropStageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  };

  const onCropMouseDown = (event: React.MouseEvent) => {
    const point = rel(event);
    cropStartRef.current = point;
    setCropRect({ x: point.x, y: point.y, w: 0, h: 0 });
  };

  const onCropMouseMove = (event: React.MouseEvent) => {
    if (!cropStartRef.current) return;
    const point = rel(event);
    const start = cropStartRef.current;
    setCropRect({
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      w: Math.abs(point.x - start.x),
      h: Math.abs(point.y - start.y),
    });
  };

  const onCropMouseUp = () => {
    cropStartRef.current = null;
  };

  const applyCrop = () => {
    if (!cropRect || cropRect.w < 0.02 || cropRect.h < 0.02) return;
    patchFrame({
      geometry: { ...geometryOf(frame), crop: { ...cropRect, w: cropRect.w, h: cropRect.h } },
    });
    setCropRect(null);
    setCropMode(false);
  };

  useEffect(() => {
    if (roll.frames.length === 0 || modal !== "none" || lightbox) return;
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
            const frame = roll.frames.find((f) => f.index === selectedFrame);
            if (frame) patchFrame({ keeper: !frame.keeper });
          }
          break;
        case "Escape":
          setSelectedFrame(null);
          break;
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  const lightboxIndex = roll.frames.findIndex((f) => f.index === selectedFrame);

  useEffect(() => {
    if (!lightbox) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightbox(false);
      if (event.key === "ArrowRight" && lightboxIndex < roll.frames.length - 1) {
        setSelectedFrame(roll.frames[lightboxIndex + 1].index);
      }
      if (event.key === "ArrowLeft" && lightboxIndex > 0) {
        setSelectedFrame(roll.frames[lightboxIndex - 1].index);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [lightbox, lightboxIndex, roll.frames]);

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
        {roll.frames.length > 0 && roll.scanFolder && (
          <button className="btn" onClick={() => void writeSidecars()}>{t("Write XMP sidecars")}</button>
        )}
        {roll.frames.length > 0 && (
          <button className="btn" onClick={() => void exportPdf()} disabled={busyPdf}>
            {busyPdf ? t("Building PDF…") : t("Contact sheet PDF")}
          </button>
        )}
        <button className="btn" onClick={() => setModal("defaults")}>{t("Exposure defaults…")}</button>
        <button
          className="btn ghost"
          onClick={() => {
            if (window.confirm(`${t("Delete roll")} #${String(roll.number).padStart(3, "0")}? ${t("It moves to the vault Trash.")}`)) {
              void deleteRoll(roll.id);
            }
          }}
        >
          {t("Delete roll")}
        </button>
      </div>

      {roll.frames.length === 0 ? (
        <div className="panel empty-state">
          {roll.status === "developed"
            ? t("Developed — import your scans to build the contact sheet.")
            : t("No scans imported yet.")}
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
            {roll.frames.length} {pluralText(roll.frames.length, "frame", "frames")} · {keepers} {pluralText(keepers, "keeper", "keepers")} · ★ {t("rate with 1-5")} · ⚑ {t("toggle keeper with X")} · {t("move with J/K or arrows")}
          </div>
        </div>
      )}

      {frame && (
        <div className="frame-panel">
          <div
            className="frame-preview"
            style={{ cursor: "zoom-in" }}
            onClick={() => setLightbox(true)}
            role="button"
            tabIndex={0}
            aria-label={t("Open full size")}
            onKeyDown={onActivate(() => setLightbox(true))}
          >
            <FrameImage roll={roll} frame={frame} maxSide={1600} variant="fit" />
          </div>
          <div className="frame-info">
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
              <span className="k">{t("Orientation")}</span>
              <span className="row-actions">
                <button className="btn" title={t("Rotate left")} onClick={() => rotateFrameBy(frame, -90)}>⟲</button>
                <button className="btn" title={t("Rotate right")} onClick={() => rotateFrameBy(frame, 90)}>⟳</button>
                <button className="btn" title={t("Mirror horizontally")} onClick={() => flipFrame(frame)}>⇔</button>
                {frame.geometry && (
                  <button className="btn ghost" onClick={() => patchFrame({ geometry: undefined })}>{t("Reset")}</button>
                )}
              </span>
              <span className="k">{t("Aperture")}</span>
              <input
                className="input"
                value={frame.exposure?.aperture ?? ""}
                onChange={(e) => patchFrame({ exposure: { ...(frame.exposure ?? {}), aperture: e.target.value.trim() || undefined } })}
                placeholder={roll.defaultExposure?.aperture ? `${roll.defaultExposure.aperture} (${t("default")})` : "f/8"}
              />
              <span className="k">{t("Shutter")}</span>
              <input
                className="input"
                value={frame.exposure?.shutter ?? ""}
                onChange={(e) => patchFrame({ exposure: { ...(frame.exposure ?? {}), shutter: e.target.value.trim() || undefined } })}
                placeholder={roll.defaultExposure?.shutter ? `${roll.defaultExposure.shutter} (${t("default")})` : "1/250"}
              />
              <span className="k">{t("File")}</span><span>{frame.fileName ?? "—"}</span>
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
        </div>
      )}

      {modal === "dev" && <DevModal roll={roll} onClose={() => setModal("none")} />}
      {modal === "archive" && <ArchiveModal roll={roll} onClose={() => setModal("none")} />}
      {modal === "import" && <ImportModal roll={roll} onClose={() => setModal("none")} />}
      {modal === "defaults" && <DefaultsModal roll={roll} onClose={() => setModal("none")} />}
      {modal === "edit" && <RollFormModal initial={roll} onClose={() => setModal("none")} />}
      {lightbox && frame && (
        <div className="lightbox" onClick={() => { setLightbox(false); setCropMode(false); }}>
          <div className="lightbox-inner" onClick={(e) => e.stopPropagation()}>
            {cropMode ? (
              <>
                <div
                  className="crop-stage"
                  ref={cropStageRef}
                  onMouseDown={onCropMouseDown}
                  onMouseMove={onCropMouseMove}
                  onMouseUp={onCropMouseUp}
                  onMouseLeave={onCropMouseUp}
                >
                  <FrameImage
                    roll={roll}
                    frame={{ ...frame, geometry: { ...geometryOf(frame), crop: undefined } }}
                    maxSide={1600}
                    variant="lightbox"
                  />
                  {cropRect && (
                    <div
                      className="crop-rect"
                      style={{
                        left: `${cropRect.x * 100}%`,
                        top: `${cropRect.y * 100}%`,
                        width: `${cropRect.w * 100}%`,
                        height: `${cropRect.h * 100}%`,
                      }}
                    />
                  )}
                </div>
                <div className="lightbox-bar">
                  <span className="lightbox-info">{t("Drag a rectangle on the image, then apply.")}</span>
                  <button className="btn primary" onClick={applyCrop} disabled={!cropRect}>
                    {t("Apply crop")}
                  </button>
                  <button className="btn" onClick={() => { setCropMode(false); setCropRect(null); }}>
                    {t("Cancel")}
                  </button>
                </div>
              </>
            ) : (
              <>
                <FrameImage roll={roll} frame={frame} maxSide={1600} variant="lightbox" />
                <div className="lightbox-bar">
                  <button
                    className="btn"
                    disabled={lightboxIndex <= 0}
                    onClick={() => setSelectedFrame(roll.frames[lightboxIndex - 1].index)}
                  >
                    ←
                  </button>
                  <button
                    className="btn"
                    title={t("Rotate left")}
                    onClick={() => rotateFrameBy(frame, -90)}
                  >
                    ⟲
                  </button>
                  <button
                    className="btn"
                    title={t("Rotate right")}
                    onClick={() => rotateFrameBy(frame, 90)}
                  >
                    ⟳
                  </button>
                  <button className="btn" title={t("Mirror horizontally")} onClick={() => flipFrame(frame)}>
                    ⇔
                  </button>
                  <button className="btn" onClick={() => setCropMode(true)}>{t("Crop")}</button>
                  {frame.geometry && (
                    <button
                      className="btn"
                      title={t("Reset rotation, mirror and crop")}
                      onClick={() => patchFrame({ geometry: undefined })}
                    >
                      {t("Reset")}
                    </button>
                  )}
                  <span className="lightbox-info">
                    {t("Frame")} {frame.index} {t("of")} {roll.frames.length} · <span className="stars">{FrameStarsText(frame.rating)}</span>
                    {frame.keeper ? ` · ⚑ ${t("Keeper")}` : ""}
                  </span>
                  <button className="btn" onClick={() => void bakeFrame(frame)}>{t("Save corrected copy")}</button>
                  <button
                    className="btn"
                    disabled={lightboxIndex >= roll.frames.length - 1}
                    onClick={() => setSelectedFrame(roll.frames[lightboxIndex + 1].index)}
                  >
                    →
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
