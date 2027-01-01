import { useMemo } from "react";
import { useStore } from "../../store";
import { stockById, stockLabel } from "../../stocks";
import { tGlobal, useT, pluralText } from "../../i18n";
import { formatMoney } from "../../utils/format";
import type { Frame } from "../../types";

const DONUT_COLORS = ["#ffb366", "#6a9bd8", "#4caf50", "#a78bda", "#e07a5f", "#8fa8c9"];

export default function StatsScreen() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const rolls = useStore((s) => s.rolls);
  const gear = useStore((s) => s.gear);
  const chemistry = useStore((s) => s.chemistry);

  const stats = useMemo(() => {
    const list = rolls ?? [];
    const frames: Frame[] = [];
    const byStock = new Map<string, number>();
    const byCamera = new Map<string, number>();
    const framesByCamera = new Map<string, Frame[]>();
    let ratedCount = 0;
    let ratingSum = 0;
    let keeperCount = 0;

    for (const roll of list) {
      byStock.set(roll.stockRef, (byStock.get(roll.stockRef) ?? 0) + 1);
      if (roll.cameraId) {
        byCamera.set(roll.cameraId, (byCamera.get(roll.cameraId) ?? 0) + 1);
      }
      for (const frame of roll.frames) {
        frames.push(frame);
        if (frame.rating > 0) {
          ratedCount += 1;
          ratingSum += frame.rating;
        }
        if (frame.keeper) keeperCount += 1;
        if (roll.cameraId) {
          const cameraFrames = framesByCamera.get(roll.cameraId);
          if (cameraFrames) cameraFrames.push(frame);
          else framesByCamera.set(roll.cameraId, [frame]);
        }
      }
    }

    const avgRating = ratedCount ? ratingSum / ratedCount : null;
    const stockRows = [...byStock.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id, count]) => ({ id, count, stock: stockById(id) }));

    const months: { key: string; label: string; count: number }[] = [];
    const now = new Date();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
        label: d.toLocaleString(lang === "de" ? "de" : "en", { month: "short" }),
        count: 0,
      });
    }
    const monthByKey = new Map(months.map((m) => [m.key, m]));
    for (const roll of list) {
      const key = (roll.dateFinished ?? roll.dateLoaded ?? "").slice(0, 7);
      const bucket = monthByKey.get(key);
      if (bucket) bucket.count += 1;
    }

    const totalCameraRolls = [...byCamera.values()].reduce((a, b) => a + b, 0);
    const cameraRows = [...byCamera.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id, count], index) => ({
        id,
        count,
        pct: totalCameraRolls ? Math.round((count / totalCameraRolls) * 100) : 0,
        name: gear?.cameras.find((c) => c.id === id)?.name ?? tGlobal("Unknown"),
        color: DONUT_COLORS[index % DONUT_COLORS.length],
      }));

    let gradientPosition = 0;
    const donutGradient = cameraRows
      .map((c, index) => {
        const start = gradientPosition;
        const rawPct = totalCameraRolls ? (c.count / totalCameraRolls) * 100 : 0;
        gradientPosition =
          index === cameraRows.length - 1 ? 100 : gradientPosition + rawPct;
        return `${c.color} ${start}% ${gradientPosition}%`;
      })
      .join(", ");

    const keeperByCamera = cameraRows.map((c) => {
      const camFrames = framesByCamera.get(c.id) ?? [];
      const camKeepers = camFrames.reduce((n, f) => n + (f.keeper ? 1 : 0), 0);
      return {
        ...c,
        keeperPct: camFrames.length ? Math.round((camKeepers / camFrames.length) * 100) : 0,
      };
    });

    return {
      total: list.length,
      totalCameraRolls,
      frames: frames.length,
      keeperRate: frames.length ? Math.round((keeperCount / frames.length) * 100) : null,
      avgRating,
      stockRows,
      months,
      cameraRows,
      donutGradient,
      keeperByCamera,
    };
  }, [rolls, gear, lang]);

  const costs = useMemo(() => {
    const filmPrices = new Map(
      (chemistry?.filmStock ?? []).map((f) => [f.stockRef, f.pricePerRoll ?? 0])
    );
    const devPrices = new Map(
      (chemistry?.chemistry ?? []).map((c) => [c.name, c.pricePerRoll ?? 0])
    );
    let filmSpend = 0;
    let devSpend = 0;
    for (const roll of rolls ?? []) {
      filmSpend += filmPrices.get(roll.stockRef) ?? 0;
      if (roll.dev?.developer) devSpend += devPrices.get(roll.dev.developer) ?? 0;
      if (roll.lab?.cost) devSpend += roll.lab.cost;
    }
    const keepers = (rolls ?? []).flatMap((r) => r.frames).filter((f) => f.keeper).length;
    const total = filmSpend + devSpend;
    return {
      filmSpend,
      devSpend,
      total,
      perKeeper: keepers > 0 ? total / keepers : null,
    };
  }, [rolls, chemistry]);

  const maxStock = Math.max(1, ...stats.stockRows.map((s) => s.count));
  const maxMonth = Math.max(1, ...stats.months.map((m) => m.count));
  const maxKeeper = Math.max(1, ...stats.keeperByCamera.map((c) => c.keeperPct));

  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t("Stats")}</h1>
          <div className="sub">{t("Derived from your vault — nothing entered twice")}</div>
        </div>
      </div>

      <div className="stat-row">
        <div className="stat-card">
          <div className="label">{t("Total rolls")}</div>
          <div className="value">{stats.total}</div>
        </div>
        <div className="stat-card">
          <div className="label">{t("Frames logged")}</div>
          <div className="value">{stats.frames}</div>
        </div>
        <div className="stat-card">
          <div className="label">{t("Keeper rate")}</div>
          <div className="value">{stats.keeperRate != null ? `${stats.keeperRate}%` : "—"}</div>
        </div>
        <div className="stat-card">
          <div className="label">{t("Avg rating")}</div>
          <div className="value">{stats.avgRating != null ? stats.avgRating.toFixed(1) : "—"}</div>
          <div className="note">{t("of 5 stars")}</div>
        </div>
      </div>

      <div className="two-col">
        <div className="panel">
          <h2>{t("Rolls by film stock")}</h2>
          {stats.stockRows.length === 0 ? (
            <div className="meta">{t("No rolls yet.")}</div>
          ) : (
            stats.stockRows.map((row) => (
              <div className="hbar" key={row.id}>
                <span className="lbl">
                  <i className="film-chip" style={{ display: "inline-flex" }}>
                    <i style={{ background: row.stock.color }} />
                  </i>
                  {stockLabel(row.id).replace(`${row.stock.brand} `, "")}
                </span>
                <div className="track">
                  <div className="fill" style={{ width: `${(row.count / maxStock) * 100}%`, background: row.stock.color }} />
                </div>
                <span className="val">{row.count}</span>
              </div>
            ))
          )}
        </div>

        <div className="panel">
          <h2>{t("Camera usage")}</h2>
          {stats.cameraRows.length === 0 ? (
            <div className="meta">{t("No rolls assigned to cameras yet.")}</div>
          ) : (
            <div className="donut-wrap">
              <div className="donut" style={{ background: `conic-gradient(${stats.donutGradient})` }}>
                <div className="center"><b>{stats.totalCameraRolls}</b>{pluralText(stats.totalCameraRolls, "roll", "rolls")}</div>
              </div>
              <div className="legend">
                {stats.cameraRows.map((c) => (
                  <span key={c.id}><i style={{ background: c.color }} />{c.name} · {c.pct}%</span>
                ))}
              </div>
            </div>
          )}
          <h2 style={{ marginTop: 20 }}>{t("Keeper rate by camera")}</h2>
          {stats.keeperByCamera.length === 0 ? (
            <div className="meta">—</div>
          ) : (
            stats.keeperByCamera.map((c) => (
              <div className="hbar" key={c.id}>
                <span className="lbl">{c.name}</span>
                <div className="track">
                  <div className="fill" style={{ width: `${(c.keeperPct / maxKeeper) * 100}%` }} />
                </div>
                <span className="val">{c.keeperPct}%</span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="panel" style={{ marginTop: 14 }}>
        <h2>{t("Costs (estimated from prices set in Darkroom)")}</h2>
        <p className="import-note">{t("Estimated using current stock and chemistry prices.")}</p>
        <div className="stat-row" style={{ marginBottom: 0 }}>
          <div className="stat-card">
            <div className="label">{t("Film spend")}</div>
            <div className="value">{formatMoney(costs.filmSpend, lang)}</div>
          </div>
          <div className="stat-card">
            <div className="label">{t("Development spend")}</div>
            <div className="value">{formatMoney(costs.devSpend, lang)}</div>
            <div className="note">{t("self-development chemistry and lab drop-offs")}</div>
          </div>
          <div className="stat-card">
            <div className="label">{t("Total")}</div>
            <div className="value">{formatMoney(costs.total, lang)}</div>
          </div>
          <div className="stat-card">
            <div className="label">{t("Cost per keeper")}</div>
            <div className="value">{costs.perKeeper != null ? formatMoney(costs.perKeeper, lang) : "—"}</div>
            <div className="note">{t("total ÷ flagged keepers")}</div>
          </div>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 14 }}>
        <h2>{t("Rolls per month — last 12 months")}</h2>
        <div className="vbars">
          {stats.months.map((m) => (
            <div className="vbar" key={m.key}>
              <span className="n">{m.count}</span>
              <div className="vbar-track">
                <i style={{ height: `${Math.max(2, (m.count / maxMonth) * 100)}%` }} />
              </div>
              <span>{m.label}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
