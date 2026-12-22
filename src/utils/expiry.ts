import type { FilmStorage } from "../types";

export type ExpiryState = "ok" | "soon" | "expired" | "frozen";

export interface ExpiryStatus {
  state: ExpiryState;
  /** Calendar days until expiry (negative when already expired). Null when paused in the freezer. */
  daysLeft: number | null;
}

export const EXPIRY_SOON_DAYS = 60;

function validYMD(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1) return false;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function parseExpiryDay(value?: string): { year: number; month: number; day: number } | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  // ISO date: 2027-04-15
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    return validYMD(year, month, day) ? { year, month, day } : null;
  }
  // Year-month: 2027-04 (expires at the end of the month)
  match = /^(\d{4})-(\d{1,2})$/.exec(trimmed);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) return null;
    return { year, month, day: daysInMonth(year, month) };
  }
  // Month/year as printed on film boxes: 04/2028 or 4/28 (end of the month)
  match = /^(\d{1,2})\/(\d{2}|\d{4})$/.exec(trimmed);
  if (match) {
    const month = Number(match[1]);
    const rawYear = Number(match[2]);
    const year = match[2].length === 2 ? 2000 + rawYear : rawYear;
    if (month < 1 || month > 12) return null;
    return { year, month, day: daysInMonth(year, month) };
  }
  return null;
}

/**
 * Derives the expiry state from dates alone (no timers or watchers): callers
 * simply re-evaluate it whenever they render. Dates are compared by local
 * calendar day, and a roll stored in the freezer is treated as paused.
 */
export function expiryStatus(
  expiry?: string,
  storage?: FilmStorage,
  now: Date = new Date()
): ExpiryStatus | null {
  const day = parseExpiryDay(expiry);
  if (!day) return null;
  if (storage === "freezer") return { state: "frozen", daysLeft: null };
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(day.year, day.month - 1, day.day);
  const daysLeft = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  if (daysLeft < 0) return { state: "expired", daysLeft };
  if (daysLeft <= EXPIRY_SOON_DAYS) return { state: "soon", daysLeft };
  return { state: "ok", daysLeft };
}
