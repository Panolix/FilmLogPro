import { tGlobal, pluralText } from "./i18n";
import type { ChemistryKind, FilmStorage, MaintenanceKind, RollStatus } from "./types";
import type { ExpiryStatus } from "./utils/expiry";

export function rollStatusText(status: RollStatus): string {
  switch (status) {
    case "loaded":
      return tGlobal("Loaded");
    case "shot":
      return tGlobal("Shot");
    case "developed":
      return tGlobal("Developed");
    case "scanned":
      return tGlobal("Scanned");
    case "archived":
      return tGlobal("Archived");
  }
}

export function dashboardStatusText(status: RollStatus): string {
  switch (status) {
    case "loaded":
      return tGlobal("Shooting");
    case "shot":
      return tGlobal("Awaiting dev");
    case "developed":
      return tGlobal("To scan");
    case "scanned":
      return tGlobal("Scanning");
    case "archived":
      return tGlobal("Archived");
  }
}

export function verdictText(verdict: string): string {
  switch (verdict) {
    case "spot-on":
      return tGlobal("spot-on");
    case "dense":
      return tGlobal("dense");
    case "thin":
      return tGlobal("thin");
    case "lab-ok":
      return tGlobal("lab-ok");
    default:
      return verdict;
  }
}

export function capacityText(status: "exhausted" | "watch" | "active"): string {
  switch (status) {
    case "exhausted":
      return tGlobal("Exhausted");
    case "watch":
      return tGlobal("Watch");
    case "active":
      return tGlobal("Active");
  }
}

export function chemistryKindText(kind: ChemistryKind): string {
  switch (kind) {
    case "bw-dev":
      return tGlobal("B&W developer");
    case "color-kit":
      return tGlobal("Color kit");
    case "fixer":
      return tGlobal("Fixer");
    case "wetting":
      return tGlobal("Wetting agent");
    case "stop":
      return tGlobal("Stop bath");
    case "other":
      return tGlobal("Other");
  }
}

export function storageText(storage: FilmStorage): string {
  switch (storage) {
    case "freezer":
      return tGlobal("Freezer");
    case "fridge":
      return tGlobal("Fridge");
    case "shelf":
      return tGlobal("Shelf");
  }
}

/** Human-readable "expires in N days" / "expired · N days ago" text, if the date warrants attention. */
export function expiryNoteText(
  status: ExpiryStatus,
  t: (text: string) => string
): { text: string; tone: "warn" | "bad" } | null {
  if (status.state === "expired" && status.daysLeft != null) {
    const days = Math.abs(status.daysLeft);
    return {
      text: `${t("expired")} · ${days} ${pluralText(days, "day", "days")} ${t("ago")}`,
      tone: "bad",
    };
  }
  if (status.state === "soon" && status.daysLeft != null) {
    return {
      text:
        status.daysLeft === 0
          ? t("Expires today")
          : `${t("expires in")} ${status.daysLeft} ${pluralText(status.daysLeft, "day", "days")}`,
      tone: "warn",
    };
  }
  return null;
}

export function maintenanceKindText(kind: MaintenanceKind): string {
  switch (kind) {
    case "cla":
      return tGlobal("CLA");
    case "light-seals":
      return tGlobal("Light seals");
    case "shutter-test":
      return tGlobal("Shutter test");
    case "battery":
      return tGlobal("Battery");
    case "repair":
      return tGlobal("Repair");
    case "other":
      return tGlobal("Other");
  }
}

export function conditionText(condition: string): string {
  switch (condition) {
    case "Excellent":
      return tGlobal("Excellent");
    case "Good":
      return tGlobal("Good");
    case "Fair":
      return tGlobal("Fair");
    case "Poor":
      return tGlobal("Poor");
    default:
      return condition;
  }
}

export function accentText(color: string): string {
  switch (color) {
    case "#ffb366":
      return tGlobal("Film amber");
    case "#e07a5f":
      return tGlobal("Safelight red");
    case "#81b29a":
      return tGlobal("Sage");
    case "#8fa8c9":
      return tGlobal("Ice blue");
    case "#c9a1c8":
      return tGlobal("Mauve");
    default:
      return color;
  }
}

export function searchResultKindText(
  kind: "roll" | "frame" | "gear" | "session" | "chemistry" | "stock"
): string {
  switch (kind) {
    case "roll":
      return tGlobal("roll");
    case "frame":
      return tGlobal("frame");
    case "gear":
      return tGlobal("gear");
    case "session":
      return tGlobal("session");
    case "chemistry":
      return tGlobal("chemistry");
    case "stock":
      return tGlobal("stock");
  }
}
