import type { DevSession } from "../types";

export function parseTime(value?: string): number | null {
  if (!value) return null;
  const rawParts = value.trim().split(":");
  if (rawParts.length !== 1 && rawParts.length !== 2) return null;
  const parts: number[] = [];
  for (const part of rawParts) {
    const trimmed = part.trim();
    if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    parts.push(parsed);
  }
  if (parts.length === 2) {
    const [minutes, seconds] = parts;
    if (seconds >= 60) return null;
    return minutes * 60 + seconds;
  }
  return parts[0];
}

export interface CalibrationRow {
  key: string;
  stockName: string;
  developer: string;
  dilution?: string;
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
    const seenInSession = new Set<string>();
    for (const result of session.results) {
      const stockName = rollStock(result.rollId);
      const dilution = session.dilution?.trim() || undefined;
      const normalizedDilution = dilution?.toLowerCase() ?? "";
      const key = `${stockName}::${session.developer}::${normalizedDilution}`;
      const row = map.get(key) ?? {
        key,
        stockName,
        developer: session.developer,
        dilution,
        stockTime: null,
        myTime: null,
        sessions: 0,
        latestVerdict: "spot-on",
      };
      // A multi-roll tank is still one session for this film/developer pair.
      if (!seenInSession.has(key)) {
        seenInSession.add(key);
        row.sessions += 1;
      }
      // Times and verdict always come from the same (latest) session so the
      // delta never pairs a new verdict with stale times.
      row.stockTime = parseTime(session.stockTime);
      row.myTime = parseTime(session.time);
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
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "—";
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
