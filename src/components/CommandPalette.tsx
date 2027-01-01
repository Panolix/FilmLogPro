import { useEffect, useMemo, useState } from "react";
import { useStore } from "../store";
import { useT } from "../i18n";
import { rollStatusText, searchResultKindText, verdictText } from "../statusLabels";
import { stockLabel } from "../stocks";

interface Result {
  kind: "roll" | "frame" | "gear" | "session" | "chemistry" | "stock";
  id: string;
  title: string;
  sub: string;
}

function PaletteItem({
  id,
  result,
  selected,
  onHover,
  onActivate,
}: {
  id: string;
  result: Result;
  selected: boolean;
  onHover: () => void;
  onActivate: () => void;
}) {
  return (
    <div
      id={id}
      className={`palette-item${selected ? " sel" : ""}`}
      role="option"
      aria-selected={selected}
      onMouseEnter={onHover}
      onClick={onActivate}
    >
      <span className={`res res-flat palette-kind`}>{searchResultKindText(result.kind)}</span>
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
  const chemistry = useStore((s) => s.chemistry);
  const openRoll = useStore((s) => s.openRoll);
  const openFrame = useStore((s) => s.openFrame);
  const setScreen = useStore((s) => s.setScreen);
  const setDarkroomTab = useStore((s) => s.setDarkroomTab);
  const setPaletteOpen = useStore((s) => s.setPaletteOpen);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);

  const results = useMemo<Result[]>(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const all: Result[] = [];

    for (const roll of rolls ?? []) {
      all.push({
        kind: "roll",
        id: roll.id,
        title: `#${String(roll.number).padStart(3, "0")} — ${stockLabel(roll.stockRef)} @ ${roll.ei}`,
        sub: `${rollStatusText(roll.status)} · ${roll.dateLoaded}${roll.location ? ` · ${roll.location}` : ""}`,
      });
      for (const frame of roll.frames) {
        if (frame.tags.length || frame.note || frame.fileName) {
          all.push({
            kind: "frame",
            id: `${roll.id}:${frame.index}`,
            title: `#${String(roll.number).padStart(3, "0")} · ${t("Frame")} ${frame.index}`,
            sub: [...frame.tags, frame.note, frame.fileName].filter(Boolean).join(" · "),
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
    for (const item of chemistry?.chemistry ?? []) {
      all.push({
        kind: "chemistry",
        id: item.id,
        title: item.name,
        sub: `${t("Chemistry")} · ${item.usedRolls}${item.capacityRolls ? `/${item.capacityRolls}` : ""}`,
      });
    }
    for (const entry of chemistry?.filmStock ?? []) {
      all.push({
        kind: "stock",
        id: entry.stockRef,
        title: stockLabel(entry.stockRef),
        sub: `${t("Film stock")} · ${entry.rollsLeft} ${t("rolls")}`,
      });
    }

    if (terms.length === 0) {
      return all.filter((r) => r.kind === "roll").slice(0, 8);
    }
    return all
      .filter((r) => {
        const haystack = `${r.title} ${r.sub}`.toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
      .slice(0, 12);
  }, [query, rolls, gear, sessions, chemistry, t]);

  useEffect(() => {
    setCursor(0);
  }, [query]);

  // Keep the keyboard-highlighted result visible when arrowing past the fold.
  useEffect(() => {
    document
      .getElementById(`palette-option-${cursor}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [cursor, results.length]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Close only the palette, never a modal that happens to be underneath it.
      event.preventDefault();
      event.stopPropagation();
      setPaletteOpen(false);
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [setPaletteOpen]);

  const activate = (result: Result) => {
    if (result.kind === "roll") openRoll(result.id);
    if (result.kind === "frame") {
      const [rollId, index] = result.id.split(":");
      openFrame(rollId, Number(index));
    }
    if (result.kind === "gear") setScreen("gear");
    if (result.kind === "session") {
      setDarkroomTab("sessions");
      setScreen("darkroom");
    }
    if (result.kind === "chemistry") {
      setDarkroomTab("chemistry");
      setScreen("darkroom");
    }
    if (result.kind === "stock") {
      setDarkroomTab("stock");
      setScreen("darkroom");
    }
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
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-results"
          aria-autocomplete="list"
          aria-activedescendant={results[cursor] ? `palette-option-${cursor}` : undefined}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Search rolls, frames, gear, dev sessions…")}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setCursor((c) => Math.min(c + 1, Math.max(0, results.length - 1)));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setCursor((c) => Math.max(0, c - 1));
            }
            if (e.key === "Enter" && results[cursor]) activate(results[cursor]);
          }}
        />
        <div className="palette-results" id="palette-results" role="listbox">
          {results.length === 0 && <div className="palette-empty">{t("No matches")}</div>}
          {results.map((result, index) => (
            <PaletteItem
              key={`${result.kind}-${result.id}`}
              id={`palette-option-${index}`}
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
