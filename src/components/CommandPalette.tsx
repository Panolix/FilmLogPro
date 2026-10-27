import { useEffect, useMemo, useState } from "react";
import { useStore } from "../store";
import { repo } from "../repo";
import { useT } from "../i18n";
import { rollStatusText, verdictText } from "../statusLabels";
import { stockLabel } from "../stocks";

interface Result {
  kind: "roll" | "frame" | "gear" | "session";
  id: string;
  title: string;
  sub: string;
  thumbPath?: string;
}

function frameAbsPath(scanFolder: string | undefined, fileName: string | undefined): string | undefined {
  if (!scanFolder || !fileName) return undefined;
  return `${scanFolder.replace(/[\\/]+$/, "")}/${fileName}`;
}

function PaletteItem({
  result,
  selected,
  onHover,
  onActivate,
}: {
  result: Result;
  selected: boolean;
  onHover: () => void;
  onActivate: () => void;
}) {
  const [thumb, setThumb] = useState<string | null>(null);

  useEffect(() => {
    if (!result.thumbPath) return;
    let alive = true;
    repo
      .frameThumbnail(result.thumbPath, 96)
      .then((data) => {
        if (alive) setThumb(data);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [result.thumbPath]);

  const t = useT();

  return (
    <div
      className={`palette-item${selected ? " sel" : ""}`}
      onMouseEnter={onHover}
      onClick={onActivate}
    >
      {thumb && <img className="palette-thumb" src={thumb} alt="" />}
      <span className={`res res-flat palette-kind`}>{t(result.kind)}</span>
      <div className="grow">
        <div className="title">{result.title}</div>
        <div className="sub">{result.sub}</div>
      </div>
    </div>
  );
}

export default function CommandPalette() {
  const t = useT();
  const rolls = useStore((s) => s.rolls);
  const gear = useStore((s) => s.gear);
  const sessions = useStore((s) => s.sessions);
  const openRoll = useStore((s) => s.openRoll);
  const setScreen = useStore((s) => s.setScreen);
  const setPaletteOpen = useStore((s) => s.setPaletteOpen);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const lang = useStore((s) => s.lang);

  const results = useMemo<Result[]>(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const all: Result[] = [];

    for (const roll of rolls ?? []) {
      all.push({
        kind: "roll",
        id: roll.id,
        title: `#${String(roll.number).padStart(3, "0")} — ${stockLabel(roll.stockRef)} @ ${roll.ei}`,
        sub: `${rollStatusText(roll.status)} · ${roll.dateLoaded}${roll.location ? ` · ${roll.location}` : ""}`,
        thumbPath: frameAbsPath(roll.scanFolder, roll.frames.find((f) => f.fileName)?.fileName),
      });
      for (const frame of roll.frames) {
        if (frame.tags.length || frame.note) {
          all.push({
            kind: "frame",
            id: `${roll.id}:${frame.index}`,
            title: `#${String(roll.number).padStart(3, "0")} · ${t("Frame")} ${frame.index}`,
            sub: [...frame.tags, frame.note].filter(Boolean).join(" · "),
            thumbPath: frameAbsPath(roll.scanFolder, frame.fileName),
          });
        }
      }
    }
    for (const camera of gear?.cameras ?? []) {
      all.push({ kind: "gear", id: camera.id, title: camera.name, sub: `${t("camera")} · ${camera.mount}` });
    }
    for (const lens of gear?.lenses ?? []) {
      all.push({ kind: "gear", id: lens.id, title: lens.designation, sub: `${t("lens")} · ${lens.mount}` });
    }
    for (const session of sessions ?? []) {
      all.push({
        kind: "session",
        id: session.id,
        title: `${session.date} — ${session.developer}`,
        sub: session.notes ?? session.results.map((r) => verdictText(r.verdict)).join(", "),
      });
    }

    if (terms.length === 0) {
      return all.filter((r) => r.kind === "roll").slice(0, 8);
    }
    return all
      .filter((r) => {
        const haystack = `${r.title} ${r.sub}`.toLowerCase();
        return terms.every((t) => haystack.includes(t));
      })
      .slice(0, 12);
  }, [query, rolls, gear, sessions, lang]);

  useEffect(() => {
    setCursor(0);
  }, [query]);

  const activate = (result: Result) => {
    if (result.kind === "roll") openRoll(result.id);
    if (result.kind === "frame") openRoll(result.id.split(":")[0]);
    if (result.kind === "gear") setScreen("gear");
    if (result.kind === "session") setScreen("devlog");
    setPaletteOpen(false);
  };

  return (
    <div
      className="modal-backdrop palette-backdrop"
      onMouseDown={() => setPaletteOpen(false)}
    >
      <div className="palette" onMouseDown={(e) => e.stopPropagation()}>
        <input
          className="palette-input"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Search rolls, frames, gear, dev sessions…")}
          onKeyDown={(e) => {
            if (e.key === "Escape") setPaletteOpen(false);
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setCursor((c) => Math.min(c + 1, results.length - 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setCursor((c) => Math.max(0, c - 1));
            }
            if (e.key === "Enter" && results[cursor]) activate(results[cursor]);
          }}
        />
        <div className="palette-results">
          {results.length === 0 && <div className="palette-empty">{t("No matches")}</div>}
          {results.map((result, index) => (
            <PaletteItem
              key={`${t(result.kind)}-${result.id}`}
              result={result}
              selected={index === cursor}
              onHover={() => setCursor(index)}
              onActivate={() => activate(result)}
            />
          ))}
        </div>
        <div className="palette-foot">{t("↑↓ navigate · ↵ open · esc close")}</div>
      </div>
    </div>
  );
}
