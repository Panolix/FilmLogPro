import type { DevSession } from "../types";

export function parseTime(value?: string): number | null {
  if (!value) return null;
  const parts = value.trim().split(":").map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return null;
}

export interface CalibrationRow {
  key: string;
  stockName: string;
  developer: string;
  stockTime: number | null;
  myTime: number | null;
  sessions: number;
  latestVerdict: string;
}

export function buildCalibration(
  sessions: DevSession[],
  rollStock: (id: string) => string
): CalibrationRow[] {
  const map = new Map<string, CalibrationRow>();
  const ordered = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  for (const session of ordered) {
    if (session.kind !== "self") continue;
    for (const result of session.results) {
      const stockName = rollStock(result.rollId);
      const key = `${stockName}::${session.developer}`;
      const row = map.get(key) ?? {
        key,
        stockName,
        developer: session.developer,
        stockTime: null,
        myTime: null,
        sessions: 0,
        latestVerdict: "spot-on",
      };
      row.sessions += 1;
      const stock = parseTime(session.stockTime);
      if (stock != null) row.stockTime = stock;
      const mine = parseTime(session.time);
      if (mine != null) row.myTime = mine;
      row.latestVerdict = result.verdict;
      map.set(key, row);
    }
  }
  return [...map.values()].sort((a, b) => b.sessions - a.sessions);
}

export function isTimeAdjusted(row: CalibrationRow): boolean {
  if (row.stockTime == null || row.myTime == null || row.stockTime <= 0) return false;
  return Math.abs(row.myTime - row.stockTime) / row.stockTime > 0.05;
}

export function formatTime(seconds: number | null): string {
  if (seconds == null) return "—";
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function formatDelta(row: CalibrationRow): string {
  if (row.stockTime == null || row.myTime == null || row.stockTime <= 0) return "±0";
  const pct = Math.round(((row.myTime - row.stockTime) / row.stockTime) * 100);
  return pct === 0 ? "±0" : `${pct > 0 ? "+" : ""}${pct}%`;
}
