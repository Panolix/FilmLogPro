import type { ChemistryData, DevSession, GearData, Roll } from "../types";

// Shape checks used when loading vault files so hand-edited or truncated JSON
// that still parses cannot break screens. Rules mirror the Rust bundle
// validators (src-tauri/src/bundle.rs).

const ROLL_STATUSES = ["loaded", "shot", "developed", "scanned", "archived"];
const STORAGE_VALUES = ["freezer", "fridge", "shelf"];
const SESSION_KINDS = ["self", "lab"];
const CHEMISTRY_KINDS = ["bw-dev", "color-kit", "fixer", "wetting", "stop", "other"];
const MAINTENANCE_KINDS = ["cla", "light-seals", "shutter-test", "battery", "repair", "other"];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isNonEmptyString(value: unknown): value is string {
  return isString(value) && value.trim().length > 0;
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || isString(value);
}

function isOptionalFiniteNumber(value: unknown): boolean {
  return value === undefined || isFiniteNumber(value);
}

function isOptionalBoolean(value: unknown): boolean {
  return value === undefined || typeof value === "boolean";
}

function isOptionalNonNegativeNumber(value: unknown): boolean {
  return value === undefined || (isFiniteNumber(value) && value >= 0);
}

function hasUnique<T>(values: T[], key: (value: T) => string): boolean {
  const seen = new Set<string>();
  for (const value of values) {
    const itemKey = key(value);
    if (seen.has(itemKey)) return false;
    seen.add(itemKey);
  }
  return true;
}

export function isValidVaultId(value: unknown): value is string {
  return isString(value) && value.length > 0 && value.length <= 128 && /^[A-Za-z0-9_-]+$/.test(value);
}

function isValidFrame(value: unknown): boolean {
  if (!isObject(value)) return false;
  if (!isFiniteNumber(value.index)) return false;
  if (
    !isFiniteNumber(value.rating) ||
    !Number.isInteger(value.rating) ||
    value.rating < 0 ||
    value.rating > 5
  ) {
    return false;
  }
  if (typeof value.keeper !== "boolean") return false;
  if (!Array.isArray(value.tags) || value.tags.some((tag) => !isString(tag))) return false;
  if (value.fileName !== undefined && !isString(value.fileName)) return false;
  if (value.note !== undefined && !isString(value.note)) return false;
  if (value.exposure !== undefined) {
    if (!isObject(value.exposure)) return false;
    if (value.exposure.aperture !== undefined && !isString(value.exposure.aperture)) return false;
    if (value.exposure.shutter !== undefined && !isString(value.exposure.shutter)) return false;
  }
  return true;
}

function isValidDevInfo(value: unknown): boolean {
  if (!isObject(value)) return false;
  if (!isString(value.developer)) return false;
  if (!isOptionalString(value.dilution) || !isOptionalString(value.time) || !isOptionalString(value.agitation)) {
    return false;
  }
  if (!isOptionalFiniteNumber(value.tempC)) return false;
  if (value.sessionRef !== undefined && value.sessionRef !== null && !isString(value.sessionRef)) {
    return false;
  }
  return true;
}

function isValidLabInfo(value: unknown): boolean {
  if (!isObject(value)) return false;
  if (!isString(value.labName)) return false;
  if (!isOptionalFiniteNumber(value.cost)) return false;
  return true;
}

export function isValidRoll(value: unknown): value is Roll {
  if (!isObject(value)) return false;
  if (!isValidVaultId(value.id)) return false;
  if (!isFiniteNumber(value.number) || !isFiniteNumber(value.ei) || !isFiniteNumber(value.pushStops)) {
    return false;
  }
  for (const field of ["stockRef", "stockName", "format", "dateLoaded", "status"]) {
    if (!isString(value[field])) return false;
  }
  if (!ROLL_STATUSES.includes(value.status as string)) return false;
  if (!Array.isArray(value.frames) || !value.frames.every(isValidFrame)) return false;
  if (value.expiry !== undefined && !isString(value.expiry)) return false;
  if (value.storage !== undefined && !STORAGE_VALUES.includes(value.storage as string)) return false;
  if (
    value.capacity !== undefined &&
    (!isFiniteNumber(value.capacity) || value.capacity <= 0)
  ) {
    return false;
  }
  if (!isOptionalString(value.notes) || !isOptionalString(value.location)) return false;
  if (!isOptionalString(value.cameraId) || !isOptionalString(value.lensId)) return false;
  if (!isOptionalString(value.dateFinished) || !isOptionalString(value.scanFolder)) return false;
  if (!isOptionalBoolean(value.stockConsumed)) return false;
  if (value.dev !== undefined && !isValidDevInfo(value.dev)) return false;
  if (value.lab !== undefined && !isValidLabInfo(value.lab)) return false;
  if (value.archive !== undefined) {
    if (!isObject(value.archive)) return false;
    if (!isString(value.archive.binder) || !isString(value.archive.page)) return false;
  }
  if (value.defaultExposure !== undefined) {
    if (!isObject(value.defaultExposure)) return false;
    if (!isOptionalString(value.defaultExposure.aperture)) return false;
    if (!isOptionalString(value.defaultExposure.shutter)) return false;
  }
  return true;
}

export function isValidSession(value: unknown): value is DevSession {
  if (!isObject(value)) return false;
  if (!isValidVaultId(value.id)) return false;
  for (const field of ["date", "kind", "developer"]) {
    if (!isString(value[field])) return false;
  }
  if (!SESSION_KINDS.includes(value.kind as string)) return false;
  if (!Array.isArray(value.rolls) || !value.rolls.every((id) => isString(id))) return false;
  if (!Array.isArray(value.results)) return false;
  for (const result of value.results) {
    if (!isObject(result) || !isString(result.rollId) || !isString(result.verdict)) return false;
  }
  if (value.cost !== undefined && (!isFiniteNumber(value.cost) || value.cost < 0)) return false;
  if (!isOptionalFiniteNumber(value.tempC)) return false;
  if (
    !isOptionalString(value.dilution) ||
    !isOptionalString(value.time) ||
    !isOptionalString(value.stockTime) ||
    !isOptionalString(value.agitation) ||
    !isOptionalString(value.notes)
  ) {
    return false;
  }
  return true;
}

function isValidCamera(value: unknown): boolean {
  if (!isObject(value) || !isValidVaultId(value.id)) return false;
  if (!isNonEmptyString(value.name)) return false;
  for (const field of ["brand", "format", "mount", "condition"]) {
    if (!isString(value[field])) return false;
  }
  return isOptionalString(value.serial) && isOptionalString(value.notes);
}

function isValidLens(value: unknown): boolean {
  if (!isObject(value) || !isValidVaultId(value.id)) return false;
  if (!isNonEmptyString(value.designation)) return false;
  for (const field of ["mount", "maxAperture", "condition"]) {
    if (!isString(value[field])) return false;
  }
  if (!isOptionalString(value.serial) || !isOptionalString(value.notes)) return false;
  return (
    value.attachedToCameraId === undefined ||
    value.attachedToCameraId === null ||
    isString(value.attachedToCameraId)
  );
}

function isValidMaintenanceEntry(value: unknown): boolean {
  if (!isObject(value) || !isValidVaultId(value.id)) return false;
  if (!isNonEmptyString(value.gearId)) return false;
  if (!isNonEmptyString(value.date)) return false;
  if (!MAINTENANCE_KINDS.includes(value.kind as string)) return false;
  return isString(value.details);
}

export function isValidGearData(value: unknown): value is GearData {
  if (!isObject(value)) return false;
  if (
    !Array.isArray(value.cameras) ||
    !Array.isArray(value.lenses) ||
    !Array.isArray(value.maintenance)
  ) {
    return false;
  }
  if (
    !value.cameras.every(isValidCamera) ||
    !value.lenses.every(isValidLens) ||
    !value.maintenance.every(isValidMaintenanceEntry)
  ) {
    return false;
  }
  const entries = [
    ...(value.cameras as { id: string }[]),
    ...(value.lenses as { id: string }[]),
    ...(value.maintenance as { id: string }[]),
  ];
  return hasUnique(entries, (entry) => entry.id);
}

function isValidFilmStockEntry(value: unknown): boolean {
  if (!isObject(value)) return false;
  if (!isNonEmptyString(value.stockRef)) return false;
  if (!isFiniteNumber(value.rollsLeft) || value.rollsLeft < 0) return false;
  if (!STORAGE_VALUES.includes(value.storage as string)) return false;
  if (!isOptionalString(value.expiry)) return false;
  return isOptionalNonNegativeNumber(value.pricePerRoll);
}

function isValidChemistryItem(value: unknown): boolean {
  if (!isObject(value) || !isValidVaultId(value.id)) return false;
  if (!isNonEmptyString(value.name)) return false;
  if (!CHEMISTRY_KINDS.includes(value.kind as string)) return false;
  if (!isFiniteNumber(value.usedRolls) || value.usedRolls < 0) return false;
  if (
    !isOptionalString(value.mixedDate) ||
    !isOptionalString(value.dilution) ||
    !isOptionalString(value.notes)
  ) {
    return false;
  }
  if (!isOptionalNonNegativeNumber(value.capacityRolls)) return false;
  return isOptionalNonNegativeNumber(value.pricePerRoll);
}

function isValidShoppingItem(value: unknown): boolean {
  if (!isObject(value) || !isValidVaultId(value.id)) return false;
  return isString(value.text) && typeof value.done === "boolean";
}

export function isValidChemistryData(value: unknown): value is ChemistryData {
  if (!isObject(value)) return false;
  if (
    !Array.isArray(value.filmStock) ||
    !Array.isArray(value.chemistry) ||
    !Array.isArray(value.shoppingList)
  ) {
    return false;
  }
  if (
    !value.filmStock.every(isValidFilmStockEntry) ||
    !value.chemistry.every(isValidChemistryItem) ||
    !value.shoppingList.every(isValidShoppingItem)
  ) {
    return false;
  }
  return (
    hasUnique(value.filmStock as { stockRef: string }[], (entry) => entry.stockRef) &&
    hasUnique(value.chemistry as { id: string }[], (entry) => entry.id) &&
    hasUnique(value.shoppingList as { id: string }[], (entry) => entry.id)
  );
}

function dedupeByField(entries: unknown, field: string, seen: Set<string>): unknown {
  if (!Array.isArray(entries)) return entries;
  return entries.filter((entry) => {
    if (!isObject(entry) || !isString(entry[field])) return true;
    const key = entry[field] as string;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Load-time normalization for vault files written by older versions or edited
 * by hand. Benign anomalies are repaired before strict validation so a single
 * duplicate entry or out-of-range frame rating cannot quarantine a whole file.
 * Bundle import keeps using the strict validators unchanged.
 */
export function normalizeGearDataForLoad(value: unknown): unknown {
  if (!isObject(value)) return value;
  const seen = new Set<string>();
  return {
    ...value,
    cameras: dedupeByField(value.cameras, "id", seen),
    lenses: dedupeByField(value.lenses, "id", seen),
    maintenance: dedupeByField(value.maintenance, "id", seen),
  };
}

export function normalizeChemistryDataForLoad(value: unknown): unknown {
  if (!isObject(value)) return value;
  return {
    ...value,
    filmStock: dedupeByField(value.filmStock, "stockRef", new Set<string>()),
    chemistry: dedupeByField(value.chemistry, "id", new Set<string>()),
    shoppingList: dedupeByField(value.shoppingList, "id", new Set<string>()),
  };
}

export function normalizeRollForLoad(value: unknown): unknown {
  if (!isObject(value) || !Array.isArray(value.frames)) return value;
  let changed = false;
  const frames = value.frames.map((frame) => {
    if (!isObject(frame) || typeof frame.rating !== "number" || !Number.isFinite(frame.rating)) {
      return frame;
    }
    const rating = Math.max(0, Math.min(5, Math.round(frame.rating)));
    if (rating === frame.rating) return frame;
    changed = true;
    return { ...frame, rating };
  });
  return changed ? { ...value, frames } : value;
}
