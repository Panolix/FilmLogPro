import { useMemo } from "react";
import { useStore } from "../../store";
import { tGlobal, useT, pluralText } from "../../i18n";
import { stockById, stockLabel } from "../../stocks";
import { statusBadgeClass } from "../rolls/RollsScreen";
import { capacityText, dashboardStatusText, expiryNoteText } from "../../statusLabels";
import { onActivate } from "../../utils/a11y";
import { capacityLevel } from "../../utils/chemistry";
import { expiryStatus } from "../../utils/expiry";

export default function Dashboard() {
  const t = useT();
  const rolls = useStore((s) => s.rolls);
  const gear = useStore((s) => s.gear);
  const chemistry = useStore((s) => s.chemistry);
  const openRoll = useStore((s) => s.openRoll);
  const openFrame = useStore((s) => s.openFrame);
  const setPaletteOpen = useStore((s) => s.setPaletteOpen);

  const data = useMemo(() => {
    const list = rolls ?? [];
    const loaded = list.filter((r) => r.status === "loaded");
    const awaiting = list.filter((r) => r.status === "shot");
    const frames = list.flatMap((r) => r.frames);
    const keepers = frames.filter((f) => f.keeper);
    const keeperRate = frames.length ? Math.round((keepers.length / frames.length) * 100) : null;
    const active = list.filter((r) => r.status !== "archived").slice(0, 6);
    const recentKeepers = list
      .flatMap((r) => r.frames.filter((f) => f.keeper).map((f) => ({ roll: r, frame: f })))
      .sort((a, b) => b.roll.number - a.roll.number)
      .slice(0, 4);
    return { loaded, awaiting, keeperRate, active, recentKeepers };
  }, [rolls]);

  // Derived from the dates on every render — no timers or watchers needed.
  const alerts: { id: string; text: string; label: string; cls: string }[] = [];
  for (const entry of chemistry?.filmStock ?? []) {
    const status = expiryStatus(entry.expiry, entry.storage);
    const note = status ? expiryNoteText(status, t) : null;
    if (!note) continue;
    alerts.push({
      id: `stock-${entry.stockRef}`,
      text: `${stockLabel(entry.stockRef)} (${entry.expiry}) — ${note.text}`,
      label: note.tone === "bad" ? t("Expired") : t("Expires soon"),
      cls: note.tone === "bad" ? "res-bad" : "res-warn",
    });
  }
  for (const roll of rolls ?? []) {
    // Only film that has not been developed yet can still expire.
    if (roll.status !== "loaded" && roll.status !== "shot") continue;
    const status = expiryStatus(roll.expiry, roll.storage);
    const note = status ? expiryNoteText(status, t) : null;
    if (!note) continue;
    alerts.push({
      id: `roll-${roll.id}`,
      text: `#${String(roll.number).padStart(3, "0")} ${stockLabel(roll.stockRef)} — ${note.text}`,
      label: note.tone === "bad" ? t("Expired") : t("Expires soon"),
      cls: note.tone === "bad" ? "res-bad" : "res-warn",
    });
  }
  for (const c of chemistry?.chemistry ?? []) {
    const level = capacityLevel(c.capacityRolls, c.usedRolls);
    if (level !== "watch" && level !== "exhausted") continue;
    alerts.push({
      id: c.id,
      text: `${c.name} ${tGlobal("at")} ${Math.round((c.usedRolls / (c.capacityRolls ?? 1)) * 100)}% ${tGlobal("capacity")}`,
      label: capacityText(level),
      cls: level === "exhausted" ? "res-bad" : "res-warn",
    });
  }

  const cameraName = (id?: string): string => {
    if (!id) return "—";
    return gear?.cameras.find((c) => c.id === id)?.name ?? "—";
  };

  const shortcutLabel = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent)
    ? "⌘K"
    : "Ctrl K";

  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t("Dashboard")}</h1>
        </div>
        <div className="actions">
          <button className="search" onClick={() => setPaletteOpen(true)}>
            <span className="search-label"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>{t("Search everything…")}</span><kbd>{shortcutLabel}</kbd>
          </button>
        </div>
      </div>

      <div className="stat-row">
        <div className="stat-card">
          <div className="label">{t("Rolls in vault")}</div>
          <div className="value">{rolls?.length ?? 0}</div>
        </div>
        <div className="stat-card">
          <div className="label">{t("In cameras")}</div>
          <div className="value">{data.loaded.length}</div>
          <div className="note">{t("rolls currently loaded")}</div>
        </div>
        <div className="stat-card">
          <div className="label">{t("Awaiting development")}</div>
          <div className="value">{data.awaiting.length}</div>
        </div>
        <div className="stat-card">
          <div className="label">{t("Keeper rate")}</div>
          <div className="value">{data.keeperRate != null ? `${data.keeperRate}%` : "—"}</div>
          <div className="note">{data.keeperRate != null ? t("of logged frames") : t("rate some frames first")}</div>
        </div>
      </div>

      {alerts.length > 0 && (
        <section>
          <div className="section-head"><h2>{t("Attention")}</h2></div>
          <div className="row-list">
            {alerts.slice(0, 8).map((alert) => (
              <div className="row-item" key={alert.id}>
                <div className="grow"><div className="title">{alert.text}</div></div>
                <span className={`res ${alert.cls}`}>{alert.label}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="section-head"><h2>{t("Active rolls")}</h2></div>
        {data.active.length === 0 ? (
          <div className="panel empty-state">{t("No active rolls — create one from the Rolls screen when you load film.")}</div>
        ) : (
          <div className="row-list">
            {data.active.map((roll) => (
              <div
                className="row-item"
                key={roll.id}
                onClick={() => openRoll(roll.id)}
                role="button"
                tabIndex={0}
                onKeyDown={onActivate(() => openRoll(roll.id))}
              >
                <div className="grow">
                  <div className="title">
                    #{String(roll.number).padStart(3, "0")} — {stockById(roll.stockRef).name} @ {roll.ei}
                  </div>
                  <div className="sub">{cameraName(roll.cameraId)} · {t("loaded")} {roll.dateLoaded}</div>
                </div>
                <span className={`badge ${statusBadgeClass(roll.status)}`}>{dashboardStatusText(roll.status)}</span>
                <div className="right">
                  {roll.frames.length
                    ? `${roll.frames.length}${roll.capacity && roll.capacity > 0 ? ` / ${roll.capacity}` : ""} ${pluralText(roll.capacity && roll.capacity > 0 ? roll.capacity : roll.frames.length, "frame", "frames")}`
                    : t("no frames")}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="section-head"><h2>{t("Recent keepers")}</h2></div>
        {data.recentKeepers.length === 0 ? (
          <div className="panel empty-state">{t("No keepers flagged yet — rate frames on a roll to build this list.")}</div>
        ) : (
          <div className="card-grid">
            {data.recentKeepers.map(({ roll, frame }) => (
              <div
                className="card"
                key={`${roll.id}-${frame.index}`}
                onClick={() => openFrame(roll.id, frame.index)}
                role="button"
                tabIndex={0}
                onKeyDown={onActivate(() => openFrame(roll.id, frame.index))}
              >
                <div className="card-top">
                  <div>
                    <h3>{t("Frame")} {frame.index} · {t("Roll")} #{String(roll.number).padStart(3, "0")}</h3>
                    <div className="meta">
                      {stockById(roll.stockRef).name}
                      {frame.tags.length ? ` · ${frame.tags.join(" · ")}` : ""}
                    </div>
                  </div>
                  <span className="flag">⚑</span>
                </div>
                {frame.note && <div className="meta">{frame.note}</div>}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
