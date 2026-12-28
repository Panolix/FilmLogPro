import { useMemo, useState } from "react";
import RollFormModal from "./RollFormModal";
import { useStore } from "../../store";
import { stockById } from "../../stocks";
import { useT, pluralText } from "../../i18n";
import { onActivate } from "../../utils/a11y";
import { rollStatusText } from "../../statusLabels";
import type { GearData, Roll, RollStatus } from "../../types";

const STATUS_ORDER: (RollStatus | "all")[] = ["all", "loaded", "shot", "developed", "scanned", "archived"];

export function statusBadgeClass(status: RollStatus): string {
  if (status === "loaded") return "b-loaded";
  if (status === "shot") return "b-shot";
  if (status === "developed") return "b-dev";
  if (status === "scanned") return "b-scan";
  return "b-idle";
}

export function borderClass(status: RollStatus): string {
  if (status === "loaded") return "s-loaded";
  if (status === "shot") return "s-shot";
  if (status === "developed") return "s-dev";
  if (status === "scanned") return "s-scan";
  return "s-idle";
}

function gearName(gear: GearData | null, id: string | undefined): string {
  if (!id) return "—";
  const camera = gear?.cameras.find((c) => c.id === id);
  if (camera) return camera.name;
  const lens = gear?.lenses.find((l) => l.id === id);
  return lens?.designation ?? "—";
}

function RollCard({ roll }: { roll: Roll }) {
  const t = useT();
  const openRoll = useStore((s) => s.openRoll);
  const gear = useStore((s) => s.gear);
  const stock = stockById(roll.stockRef);
  const keepers = roll.frames.filter((f) => f.keeper).length;
  const capacity = roll.capacity != null && roll.capacity > 0 ? roll.capacity : null;
  const devLine = roll.dev
    ? `${roll.dev.developer}${roll.dev.dilution ? ` · ${roll.dev.dilution}` : ""}${roll.dev.time ? ` · ${roll.dev.time}` : ""}`
    : roll.lab
      ? `${t("Lab")}: ${roll.lab.labName}`
      : null;

  return (
    <div
      className={`card ${borderClass(roll.status)}`}
      onClick={() => openRoll(roll.id)}
      role="button"
      tabIndex={0}
      onKeyDown={onActivate(() => openRoll(roll.id))}
    >
      <div className="card-top">
        <div>
          <span className="film-chip">
            <i style={{ background: stock.color }} />
            <b>{stock.name}</b> @ {roll.ei}
            {roll.pushStops !== 0 ? ` · ${roll.pushStops > 0 ? "+" : ""}${roll.pushStops}` : ""}
          </span>
          <h3 style={{ marginTop: 6 }}>{t("Roll")} #{String(roll.number).padStart(3, "0")}</h3>
        </div>
        <span className={`badge ${statusBadgeClass(roll.status)}`}>{rollStatusText(roll.status)}</span>
      </div>
      <div className="meta">{gearName(gear, roll.cameraId)} · {roll.format}{roll.location ? ` · ${roll.location}` : ""}</div>
      <div className="meta">
        {devLine ?? `${t("Loaded")} ${roll.dateLoaded}`}
      </div>
      <div className="progress-label" style={{ marginTop: 10 }}>
        <span>
          {roll.frames.length
            ? `${roll.frames.length}${capacity != null ? ` / ${capacity}` : ""} ${pluralText(capacity ?? roll.frames.length, "frame", "frames")} · ${keepers} ${pluralText(keepers, "keeper", "keepers")}`
            : t("no frames yet")}
        </span>
        <span>{roll.dateFinished ?? roll.dateLoaded}</span>
      </div>
    </div>
  );
}

export default function RollsScreen() {
  const t = useT();
  const rolls = useStore((s) => s.rolls);
  const [filter, setFilter] = useState<RollStatus | "all">("all");
  const [showNew, setShowNew] = useState(false);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const status of STATUS_ORDER) map.set(status, 0);
    for (const roll of rolls ?? []) map.set(roll.status, (map.get(roll.status) ?? 0) + 1);
    map.set("all", rolls?.length ?? 0);
    return map;
  }, [rolls]);

  const visible = useMemo(() => {
    const list = rolls ?? [];
    return filter === "all" ? list : list.filter((r) => r.status === filter);
  }, [rolls, filter]);

  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t("Rolls")}</h1>
          <div className="sub">{rolls?.length ?? 0} {pluralText(rolls?.length ?? 0, "roll in vault", "rolls in vault")}</div>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={() => setShowNew(true)}>{t("New roll")}</button>
        </div>
      </div>

      <div className="filter-bar">
        {STATUS_ORDER.map((status) => {
          const label = status === "all" ? t("All") : rollStatusText(status);
          const count = counts.get(status) ?? 0;
          return (
            <button
              key={status}
              className={`chip${filter === status ? " on" : ""}`}
              onClick={() => setFilter(status)}
            >
              {/* Invisible widest count reserves the chip width without padding the visible label. */}
              <span className="grid justify-items-center tabular-nums">
                <span className="invisible col-start-1 row-start-1" aria-hidden="true">{`${label} · 99`}</span>
                <span className="col-start-1 row-start-1">{`${label} · ${count}`}</span>
              </span>
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <div className="panel empty-state">
          {filter === "all"
            ? `${t("No rolls yet.")} ${t("Create one when you load film into a camera.")}`
            : `${t("No rolls in")} "${rollStatusText(filter as RollStatus)}".`}
        </div>
      ) : (
        <div className="card-grid">
          {visible.map((roll) => (
            <RollCard key={roll.id} roll={roll} />
          ))}
        </div>
      )}

      {showNew && <RollFormModal onClose={() => setShowNew(false)} />}
    </>
  );
}
