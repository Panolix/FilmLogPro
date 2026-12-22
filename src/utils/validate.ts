import type { ChemistryData, DevSession, GearData, Roll } from "../types";

// Shape checks used when loading vault files so hand-edited or truncated JSON
// that still parses cannot break screens. Rules mirror the Rust bundle
// validators (src-tauri/src/lib.rs).

const ROLL_STATUSES = ["loaded", "shot", "developed", "scanned", "archived"];
const STORAGE_VALUES = ["freezer", "fridge", "shelf"];
const SESSION_KINDS = ["self", "lab"];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

export function isValidVaultId(value: unknown): value is string {
  return isString(value) && value.length > 0 && value.length <= 128 && /^[A-Za-z0-9_-]+$/.test(value);
}

function isValidFrame(value: unknown): boolean {
  if (!isObject(value)) return false;
  if (!isFiniteNumber(value.index) || !isFiniteNumber(value.rating)) return false;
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
  if (value.notes !== undefined && !isString(value.notes)) return false;
  if (value.location !== undefined && !isString(value.location)) return false;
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
  return true;
}

export function isValidGearData(value: unknown): value is GearData {
  if (!isObject(value)) return false;
  return ["cameras", "lenses", "maintenance"].every((field) => Array.isArray(value[field]));
}

export function isValidChemistryData(value: unknown): value is ChemistryData {
  if (!isObject(value)) return false;
  if (!["filmStock", "chemistry", "shoppingList"].every((field) => Array.isArray(value[field]))) {
    return false;
  }
  const filmStock = value.filmStock as unknown[];
  for (const entry of filmStock) {
    if (!isObject(entry) || !isString(entry.stockRef) || !isFiniteNumber(entry.rollsLeft)) return false;
    if (!isString(entry.storage)) return false;
  }
  const chemistry = value.chemistry as unknown[];
  for (const item of chemistry) {
    if (!isObject(item) || !isString(item.name) || !isFiniteNumber(item.usedRolls)) return false;
  }
  const shoppingList = value.shoppingList as unknown[];
  for (const item of shoppingList) {
    if (!isObject(item) || !isString(item.text) || typeof item.done !== "boolean") return false;
  }
  return true;
}
