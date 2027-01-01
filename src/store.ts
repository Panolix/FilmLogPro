import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { load } from "@tauri-apps/plugin-store";
import { repo, newId, flushQueuedWrites, flushAllWrites, writeJsonQueued, retryFailedWrites, setWriteErrorHandler, blockWrites, unblockWrites } from "./repo";
import { tGlobal } from "./i18n";
import { stockLabel } from "./stocks";
import { localDateISO } from "./utils/date";
import {
  isValidChemistryData,
  isValidGearData,
  isValidRoll,
  isValidSession,
  normalizeChemistryDataForLoad,
  normalizeGearDataForLoad,
  normalizeRollForLoad,
} from "./utils/validate";
import type {
  Camera,
  ChemistryData,
  DevSession,
  FilmStockInventoryEntry,
  FilmStorage,
  Frame,
  GearData,
  Lens,
  MaintenanceEntry,
  Roll,
  RollDevInfo,
  ShoppingItem,
  Screen,
  VaultInfo,
} from "./types";

const SETTINGS_STORE = "settings.json";
const VAULT_KEY = "vaultPath";
const GEAR_FILE = "gear.json";
const CHEMISTRY_FILE = "chemistry.json";

type AutoBackupSetting = "off" | "daily" | "weekly";

function isCorruptJsonError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes("Invalid JSON");
}

let backupTimerBound = false;

const EMPTY_GEAR: GearData = { cameras: [], lenses: [], maintenance: [] };
const EMPTY_CHEMISTRY: ChemistryData = { filmStock: [], chemistry: [], shoppingList: [] };

const rollPath = (id: string) => `Rolls/${id}.json`;
const sessionPath = (id: string) => `Dev Sessions/${id}.json`;

async function quarantineFile(relPath: string, issues: string[]): Promise<boolean> {
  let moved = false;
  try {
    await repo.quarantineFile(relPath);
    moved = true;
  } catch {
    // The file could not be moved (missing/permissions) — still report it.
  }
  issues.push(relPath);
  return moved;
}

async function loadVaultData(): Promise<{
  gear: GearData;
  rolls: Roll[];
  sessions: DevSession[];
  chemistry: ChemistryData;
  issues: string[];
}> {
  const issues: string[] = [];
  const readSeed = async <T>(
    rel: string,
    fallback: T,
    isValid: (value: unknown) => value is T,
    normalize: (value: unknown) => unknown
  ): Promise<T> => {
    let parsed: unknown;
    try {
      parsed = await repo.readJson<unknown>(rel);
    } catch (error) {
      if (!isCorruptJsonError(error)) throw error;
      const moved = await quarantineFile(rel, issues);
      if (!moved) throw error;
      await repo.writeJson(rel, fallback).catch(() => undefined);
      return fallback;
    }
    const normalized = normalize(parsed);
    if (!isValid(normalized)) {
      const moved = await quarantineFile(rel, issues);
      if (!moved) throw new Error(`Invalid data in ${rel}`);
      await repo.writeJson(rel, fallback).catch(() => undefined);
      return fallback;
    }
    return normalized;
  };
  const [gear, chemistry] = await Promise.all([
    readSeed<GearData>(GEAR_FILE, EMPTY_GEAR, isValidGearData, normalizeGearDataForLoad),
    readSeed<ChemistryData>(
      CHEMISTRY_FILE,
      EMPTY_CHEMISTRY,
      isValidChemistryData,
      normalizeChemistryDataForLoad
    ),
  ]);
  const [rolls, sessions] = await Promise.all([
    loadJsonList<Roll>("Rolls", (r) => r.number, issues, isValidRoll, normalizeRollForLoad),
    loadJsonList<DevSession>("Dev Sessions", (s) => s.date, issues, isValidSession),
  ]);
  return { gear, rolls, sessions, chemistry, issues };
};

interface AppState {
  ready: boolean;
  vaultPath: string | null;
  vaultInfo: VaultInfo | null;
  gear: GearData | null;
  rolls: Roll[] | null;
  sessions: DevSession[] | null;
  chemistry: ChemistryData | null;
  screen: Screen;
  darkroomTab: "sessions" | "chemistry" | "stock";
  selectedRollId: string | null;
  focusFrame: { rollId: string; index: number } | null;
  accent: string;
  lang: "en" | "de";
  autoBackup: AutoBackupSetting;
  backupDir: string | null;
  vaultRecents: string[];
  paletteOpen: boolean;
  loadIssues: string[];
  openError: string | null;
  writeError: string | null;
  dismissLoadIssues: () => void;
  retryWrites: () => Promise<void>;
  setScreen: (screen: Screen) => void;
  setDarkroomTab: (tab: "sessions" | "chemistry" | "stock") => void;
  openRoll: (id: string) => void;
  openFrame: (rollId: string, index: number) => void;
  clearFocusFrame: () => void;
  closeRoll: () => void;
  setPaletteOpen: (open: boolean) => void;
  setAccent: (color: string, persist?: boolean) => Promise<void>;
  setLang: (lang: "en" | "de") => Promise<void>;
  setAutoBackup: (value: AutoBackupSetting) => Promise<void>;
  setBackupDir: (dir: string | null) => Promise<void>;
  switchVault: (path: string) => Promise<void>;
  reloadData: () => Promise<void>;
  restoreFromTrash: (name: string) => Promise<void>;
  bootstrap: () => Promise<void>;
  pickVault: () => Promise<void>;
  backupVault: () => Promise<string>;
  saveGear: (next: GearData) => Promise<void>;
  addCamera: (data: Omit<Camera, "id">) => Promise<void>;
  updateCamera: (id: string, patch: Partial<Camera>) => Promise<void>;
  deleteCamera: (id: string) => Promise<void>;
  addLens: (data: Omit<Lens, "id">) => Promise<void>;
  updateLens: (id: string, patch: Partial<Lens>) => Promise<void>;
  deleteLens: (id: string) => Promise<void>;
  addMaintenance: (data: Omit<MaintenanceEntry, "id">) => Promise<void>;
  updateMaintenance: (id: string, patch: Partial<Omit<MaintenanceEntry, "id">>) => Promise<void>;
  deleteMaintenance: (id: string) => Promise<void>;
  createRoll: (data: {
    stockRef: string;
    ei: number;
    format: string;
    cameraId?: string;
    lensId?: string;
    pushStops: number;
    dateLoaded: string;
    location?: string;
    notes?: string;
    expiry?: string;
    storage?: FilmStorage;
    capacity?: number;
  }) => Promise<void>;
  updateRoll: (id: string, patch: Partial<Roll>) => Promise<void>;
  deleteRoll: (id: string) => Promise<void>;
  markShot: (id: string) => Promise<void>;
  setDeveloped: (id: string, dev: RollDevInfo, lab?: { labName: string; cost?: number }) => Promise<void>;
  updateFrame: (rollId: string, index: number, patch: Partial<Omit<Frame, "index">>) => Promise<void>;
  deleteFrame: (rollId: string, index: number) => Promise<void>;
  archiveRoll: (id: string, binder: string, page: string) => Promise<void>;
  createSession: (data: {
    date: string;
    kind: "self" | "lab";
    developer: string;
    dilution?: string;
    tempC?: number;
    time?: string;
    stockTime?: string;
    agitation?: string;
    notes?: string;
    labName?: string;
    cost?: number;
    rolls: { rollId: string; verdict: string }[];
  }) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  updateSession: (id: string, patch: {
    date?: string;
    developer?: string;
    dilution?: string;
    tempC?: number;
    time?: string;
    stockTime?: string;
    agitation?: string;
    notes?: string;
    cost?: number;
    rolls?: string[];
    results?: { rollId: string; verdict: string }[];
  }) => Promise<void>;
  setChemistry: (next: ChemistryData) => Promise<void>;
  addChemistryItem: (data: Omit<import("./types").ChemistryItem, "id" | "usedRolls">) => Promise<void>;
  updateChemistryItem: (id: string, patch: Partial<import("./types").ChemistryItem>) => Promise<void>;
  deleteChemistryItem: (id: string) => Promise<void>;
  addFilmStockEntry: (data: FilmStockInventoryEntry) => Promise<void>;
  updateFilmStockEntry: (stockRef: string, patch: Partial<FilmStockInventoryEntry>) => Promise<void>;
  deleteFilmStockEntry: (stockRef: string) => Promise<void>;
  addShoppingItem: (text: string) => Promise<void>;
  toggleShoppingItem: (id: string) => Promise<void>;
  deleteShoppingItem: (id: string) => Promise<void>;
}

async function initVault(path: string): Promise<VaultInfo> {
  return invoke<VaultInfo>("init_vault", { path });
}

function sortMaintenance(entries: MaintenanceEntry[]): MaintenanceEntry[] {
  return [...entries].sort((a, b) => b.date.localeCompare(a.date));
}

async function loadJsonList<T>(
  dir: string,
  sortKey: (item: T) => string | number,
  issues: string[],
  isValid: (value: unknown) => value is T,
  normalize: (value: unknown) => unknown = (value) => value
): Promise<T[]> {
  const names = await repo.listJson(dir);
  const loaded = await Promise.all(
    names.map(async (n): Promise<T | null> => {
      const relPath = `${dir}/${n}`;
      let parsed: unknown;
      try {
        parsed = await repo.readJson<unknown>(relPath);
      } catch (error) {
        if (!isCorruptJsonError(error)) throw error;
        await quarantineFile(relPath, issues);
        return null;
      }
      const normalized = normalize(parsed);
      if (!isValid(normalized)) {
        await quarantineFile(relPath, issues);
        return null;
      }
      return normalized;
    })
  );
  const items = loaded.filter((item) => item !== null) as T[];
  items.sort((a, b) => {
    const ka = sortKey(a);
    const kb = sortKey(b);
    return ka < kb ? 1 : ka > kb ? -1 : 0;
  });
  return items;
}

export const ACCENTS = [
  { name: "Film amber", color: "#ffb366" },
  { name: "Safelight red", color: "#e07a5f" },
  { name: "Sage", color: "#81b29a" },
  { name: "Ice blue", color: "#8fa8c9" },
  { name: "Mauve", color: "#c9a1c8" },
];

function applyAccent(color: string) {
  const root = document.documentElement;
  root.style.setProperty("--accent", color);
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  root.style.setProperty("--accent-dim", `rgba(${r}, ${g}, ${b}, 0.12)`);
}

async function snapshotData(file: string, data: unknown): Promise<void> {
  const stamp = Date.now();
  try {
    await repo.writeJson(`.filmlogpro/snapshots/${file}-${stamp}.json`, data);
  } catch {
    return;
  }
}

async function maybeAutoBackup(
  setting: AutoBackupSetting,
  backupDir?: string | null
): Promise<void> {
  if (setting !== "daily" && setting !== "weekly") return;
  try {
    const backups = await repo.listBackups();
    const latest = backups.reduce((max, b) => Math.max(max, b.created_ms), 0);
    const intervalMs = (setting === "daily" ? 1 : 7) * 24 * 3600 * 1000;
    if (Date.now() - latest > intervalMs) {
      await flushAllWrites();
      await repo.backupVault(backupDir ?? undefined);
    }
  } catch {
    return;
  }
}

function ensureBackupTimer(getState: () => AppState): void {
  if (backupTimerBound) return;
  backupTimerBound = true;
  window.setInterval(() => {
    const state = getState();
    void maybeAutoBackup(state.autoBackup, state.backupDir);
  }, 3600 * 1000);
}

function cameraConflict(
  rolls: Roll[],
  cameraId: string | undefined,
  excludeId?: string
): Roll | undefined {
  if (!cameraId) return undefined;
  return rolls.find(
    (r) => r.cameraId === cameraId && r.status === "loaded" && r.id !== excludeId
  );
}

function busyCameraError(roll: Roll): Error {
  return new Error(
    `${tGlobal("Camera already has roll")} #${String(roll.number).padStart(3, "0")} ${tGlobal("loaded").toLowerCase()}`
  );
}

async function maxTrashedRollNumber(): Promise<number> {
  try {
    const items = await repo.listTrash();
    const numbers = await Promise.all(
      items
        .filter((item) => item.origin === "Rolls")
        .map(async (item) => {
          try {
            const roll = await repo.readJson<Roll>(`Trash/${item.name}`);
            return Number(roll.number) || 0;
          } catch {
            return 0;
          }
        })
    );
    return numbers.reduce((max, n) => Math.max(max, n), 0);
  } catch {
    return 0;
  }
}

export const useStore = create<AppState>((set, get) => ({
  ready: false,
  vaultPath: null,
  vaultInfo: null,
  gear: null,
  rolls: null,
  sessions: null,
  chemistry: null,
  screen: "dashboard",
  darkroomTab: "sessions",
  selectedRollId: null,
  focusFrame: null,
  accent: "#ffb366",
  lang: "en",
  autoBackup: "off",
  backupDir: null,
  vaultRecents: [],
  paletteOpen: false,
  loadIssues: [],
  openError: null,
  writeError: null,

  dismissLoadIssues: () => set({ loadIssues: [] }),

  retryWrites: async () => {
    set({ writeError: null });
    try {
      await retryFailedWrites();
    } catch (error) {
      set({ writeError: error instanceof Error ? error.message : String(error) });
    }
  },

  setScreen: (screen) => set({ screen }),
  setDarkroomTab: (darkroomTab) => set({ darkroomTab }),
  openRoll: (id) => set({ selectedRollId: id, screen: "rolls", focusFrame: null }),
  openFrame: (rollId, index) => set({ selectedRollId: rollId, screen: "rolls", focusFrame: { rollId, index } }),
  clearFocusFrame: () => set({ focusFrame: null }),
  closeRoll: () => set({ selectedRollId: null, focusFrame: null }),

  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),

  reloadData: async () => {
    await flushAllWrites();
    const { issues, ...data } = await loadVaultData();
    set({ ...data, loadIssues: issues, openError: null });
  },

  restoreFromTrash: async (name) => {
    await flushAllWrites();
    const relPath = await repo.restoreFromTrash(name);
    await get().reloadData();
    if (typeof relPath !== "string") return;
    if (relPath.startsWith("Rolls/") && relPath.endsWith(".json")) {
      try {
        const restored = await repo.readJson<Roll>(relPath);
        const stockRef = typeof restored?.stockRef === "string" ? restored.stockRef : null;
        const chemistry = stockRef ? get().chemistry : null;
        const entry = chemistry?.filmStock.find((f) => f.stockRef === stockRef);
        let consumedStock = false;
        if (chemistry && entry && entry.rollsLeft > 0) {
          consumedStock = true;
          await get().setChemistry({
            ...chemistry,
            filmStock: chemistry.filmStock.map((f) =>
              f.stockRef === stockRef ? { ...f, rollsLeft: Math.max(0, f.rollsLeft - 1) } : f
            ),
          });
        }
        const roll = (get().rolls ?? []).find((r) => r.id === restored.id);
        const patch: Partial<Roll> = {};
        if (consumedStock) patch.stockConsumed = true;
        if (roll && roll.status === "loaded" && roll.cameraId) {
          const conflict = cameraConflict(get().rolls ?? [], roll.cameraId, roll.id);
          if (conflict) patch.cameraId = undefined;
        }
        if (roll && Object.keys(patch).length > 0) {
          await get().updateRoll(roll.id, patch);
        }
        const restoredRoll = roll ? { ...roll, ...patch } : restored;
        // Put a restored self-developed roll back into its session and usage count.
        if (restoredRoll?.status === "developed" && restoredRoll.dev?.sessionRef) {
          const sessions = get().sessions ?? [];
          const session = sessions.find((s) => s.id === restoredRoll.dev?.sessionRef);
          if (session && session.kind === "self" && !session.rolls.includes(restoredRoll.id)) {
            const nextSession: DevSession = {
              ...session,
              rolls: [...session.rolls, restoredRoll.id],
              results: [...session.results, { rollId: restoredRoll.id, verdict: "spot-on" }],
            };
            await repo.writeJson(sessionPath(session.id), nextSession);
            set({ sessions: sessions.map((s) => (s.id === session.id ? nextSession : s)) });
            const chemNow = get().chemistry;
            if (chemNow) {
              const match = chemNow.chemistry.find((c) => c.name === session.developer);
              if (match) {
                await get().setChemistry({
                  ...chemNow,
                  chemistry: chemNow.chemistry.map((c) =>
                    c.id === match.id ? { ...c, usedRolls: c.usedRolls + 1 } : c
                  ),
                });
              }
            }
          }
        }
      } catch {
        // Stock/camera/session reconciliation is best-effort; the restored vault data is kept.
      }
    } else if (relPath.startsWith("Dev Sessions/") && relPath.endsWith(".json")) {
      try {
        const restored = await repo.readJson<DevSession>(relPath);
        const session = (get().sessions ?? []).find((s) => s.id === restored?.id);
        if (session) {
          let linked = 0;
          for (const rollId of session.rolls) {
            const roll = (get().rolls ?? []).find((r) => r.id === rollId);
            if (!roll || roll.status !== "shot") continue;
            if (session.kind === "self") {
              await get().updateRoll(rollId, {
                status: "developed",
                lab: undefined,
                dev: {
                  developer: session.developer,
                  dilution: session.dilution,
                  tempC: session.tempC,
                  time: session.time,
                  agitation: session.agitation,
                  sessionRef: session.id,
                },
              });
            } else {
              await get().updateRoll(rollId, {
                status: "developed",
                dev: undefined,
                lab: { labName: session.developer, cost: session.cost },
              });
            }
            linked += 1;
          }
          const chemNow = get().chemistry;
          if (linked > 0 && session.kind === "self" && chemNow) {
            const match = chemNow.chemistry.find((c) => c.name === session.developer);
            if (match) {
              await get().setChemistry({
                ...chemNow,
                chemistry: chemNow.chemistry.map((c) =>
                  c.id === match.id ? { ...c, usedRolls: c.usedRolls + linked } : c
                ),
              });
            }
          }
        }
      } catch {
        // Session reconciliation is best-effort; the restored vault data is kept.
      }
    }
  },

  setAutoBackup: async (value) => {
    set({ autoBackup: value });
    try {
      const settings = await load(SETTINGS_STORE, { autoSave: true });
      await settings.set("autoBackup", value);
    } catch {
      return;
    }
  },

  setBackupDir: async (dir) => {
    set({ backupDir: dir });
    try {
      const settings = await load(SETTINGS_STORE, { autoSave: true });
      await settings.set("backupDir", dir);
    } catch {
      return;
    }
  },

  setLang: async (lang) => {
    set({ lang });
    try {
      const settings = await load(SETTINGS_STORE, { autoSave: true });
      await settings.set("lang", lang);
    } catch {
      return;
    }
  },

  setAccent: async (color, persist = true) => {
    applyAccent(color);
    set({ accent: color });
    if (persist) {
      try {
        const settings = await load(SETTINGS_STORE, { autoSave: true });
        await settings.set("accentColor", color);
      } catch {
        return;
      }
    }
  },

  bootstrap: async () => {
    try {
      const settings = await load(SETTINGS_STORE, { autoSave: true });
      const saved = await settings.get<string>(VAULT_KEY);
      const accent = await settings.get<string>("accentColor");
      const autoBackup = await settings.get<AutoBackupSetting>("autoBackup");
      const backupDir = await settings.get<string>("backupDir");
      const recents = await settings.get<string[]>("vaultRecents");
      const lang = await settings.get<"en" | "de">("lang");
      if (lang === "de") {
        set({ lang: "de" });
      }
      if (accent) {
        applyAccent(accent);
        set({ accent });
      }
      if (autoBackup === "daily" || autoBackup === "weekly") {
        set({ autoBackup });
      }
      if (typeof backupDir === "string" && backupDir.trim()) {
        set({ backupDir });
      }
      if (recents) {
        set({ vaultRecents: recents });
      }
      if (saved) {
        const info = await initVault(saved);
        const { issues, ...data } = await loadVaultData();
        set({
          vaultPath: info.path,
          vaultInfo: info,
          ...data,
          loadIssues: issues,
          openError: null,
          ready: true,
          accent: accent ?? "#ffb366",
        });
        const recentsNext = [saved, ...(recents ?? []).filter((r) => r !== saved)].slice(0, 5);
        set({ vaultRecents: recentsNext });
        try {
          await settings.set("vaultRecents", recentsNext);
        } catch {
          return;
        }
        if (autoBackup === "daily" || autoBackup === "weekly") {
          await maybeAutoBackup(autoBackup, backupDir);
        }
        ensureBackupTimer(get);
        return;
      }
    } catch (error) {
      set({
        ready: true,
        openError: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    set({ ready: true });
  },

  pickVault: async () => {
    const selection = await open({ directory: true, multiple: false });
    if (!selection) return;
    try {
      await get().switchVault(selection as string);
    } catch (error) {
      set({ openError: error instanceof Error ? error.message : String(error) });
    }
  },

  switchVault: async (path) => {
    await flushAllWrites();
    const previousPath = get().vaultPath;
    const info = await initVault(path);
    let loaded: Awaited<ReturnType<typeof loadVaultData>>;
    try {
      loaded = await loadVaultData();
    } catch (error) {
      if (previousPath) {
        try {
          await initVault(previousPath);
        } catch {
          // Keep the original load error; the backend rollback is best-effort.
        }
      }
      throw error;
    }
    const { issues, ...data } = loaded;
    set({
      vaultPath: info.path,
      vaultInfo: info,
      ...data,
      loadIssues: issues,
      openError: null,
      writeError: null,
      selectedRollId: null,
      focusFrame: null,
      screen: "dashboard",
    });
    ensureBackupTimer(get);
    try {
      const settings = await load(SETTINGS_STORE, { autoSave: true });
      await settings.set(VAULT_KEY, path);
      const recentsNext = [path, ...(get().vaultRecents ?? []).filter((r) => r !== path)].slice(0, 5);
      set({ vaultRecents: recentsNext });
      await settings.set("vaultRecents", recentsNext);
    } catch {
      return;
    }
  },

  backupVault: async () => {
    await flushAllWrites();
    return repo.backupVault(get().backupDir ?? undefined);
  },

  saveGear: async (next) => {
    set({ gear: next });
    await writeJsonQueued(GEAR_FILE, next, 200);
  },

  addCamera: async (data) => {
    const current = get().gear ?? EMPTY_GEAR;
    await get().saveGear({ ...current, cameras: [...current.cameras, { id: newId(), ...data }] });
  },

  updateCamera: async (id, patch) => {
    const current = get().gear ?? EMPTY_GEAR;
    await get().saveGear({
      ...current,
      cameras: current.cameras.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  },

  deleteCamera: async (id) => {
    const current = get().gear ?? EMPTY_GEAR;
    await snapshotData("gear", current);
    await get().saveGear({
      ...current,
      cameras: current.cameras.filter((c) => c.id !== id),
      lenses: current.lenses.map((l) =>
        l.attachedToCameraId === id ? { ...l, attachedToCameraId: null } : l
      ),
      maintenance: current.maintenance.filter((m) => m.gearId !== id),
    });
    const affected = (get().rolls ?? []).filter((r) => r.cameraId === id);
    if (affected.length > 0) {
      await Promise.all(affected.map((r) => get().updateRoll(r.id, { cameraId: undefined })));
    }
  },

  addLens: async (data) => {
    const current = get().gear ?? EMPTY_GEAR;
    await get().saveGear({ ...current, lenses: [...current.lenses, { id: newId(), ...data }] });
  },

  updateLens: async (id, patch) => {
    const current = get().gear ?? EMPTY_GEAR;
    await get().saveGear({
      ...current,
      lenses: current.lenses.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  },

  deleteLens: async (id) => {
    const current = get().gear ?? EMPTY_GEAR;
    await snapshotData("gear", current);
    await get().saveGear({
      ...current,
      lenses: current.lenses.filter((l) => l.id !== id),
      maintenance: current.maintenance.filter((m) => m.gearId !== id),
    });
    const affected = (get().rolls ?? []).filter((r) => r.lensId === id);
    if (affected.length > 0) {
      await Promise.all(affected.map((r) => get().updateRoll(r.id, { lensId: undefined })));
    }
  },

  addMaintenance: async (data) => {
    const current = get().gear ?? EMPTY_GEAR;
    const entry: MaintenanceEntry = { id: newId(), ...data };
    await get().saveGear({
      ...current,
      maintenance: sortMaintenance([...current.maintenance, entry]),
    });
  },

  updateMaintenance: async (id, patch) => {
    const current = get().gear ?? EMPTY_GEAR;
    await get().saveGear({
      ...current,
      maintenance: sortMaintenance(
        current.maintenance.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry))
      ),
    });
  },

  deleteMaintenance: async (id) => {
    const current = get().gear ?? EMPTY_GEAR;
    await snapshotData("gear", current);
    await get().saveGear({
      ...current,
      maintenance: current.maintenance.filter((entry) => entry.id !== id),
    });
  },

  createRoll: async (data) => {
    const initialConflict = cameraConflict(get().rolls ?? [], data.cameraId);
    if (initialConflict) throw busyCameraError(initialConflict);
    const trashedMax = await maxTrashedRollNumber();
    const existing = get().rolls ?? [];
    const conflict = cameraConflict(existing, data.cameraId);
    if (conflict) throw busyCameraError(conflict);
    // Loading a roll consumes one from the matching tracked stock entry.
    const chemistry = get().chemistry;
    const stockEntry = chemistry?.filmStock.find((entry) => entry.stockRef === data.stockRef);
    const consumesStock = Boolean(chemistry && stockEntry && stockEntry.rollsLeft > 0);
    const roll: Roll = {
      id: newId(),
      number: Math.max(existing.reduce((m, r) => Math.max(m, r.number), 0), trashedMax) + 1,
      stockRef: data.stockRef,
      stockName: stockLabel(data.stockRef),
      ei: data.ei,
      format: data.format || "135",
      cameraId: data.cameraId,
      lensId: data.lensId,
      dateLoaded: data.dateLoaded,
      status: "loaded",
      pushStops: data.pushStops,
      location: data.location,
      notes: data.notes,
      expiry: data.expiry,
      storage: data.storage,
      capacity: data.capacity,
      stockConsumed: consumesStock,
      frames: [],
    };
    await repo.writeJson(rollPath(roll.id), roll);
    const latestRolls = get().rolls ?? [];
    set({ rolls: [roll, ...latestRolls].sort((a, b) => b.number - a.number) });

    if (consumesStock) {
      const latestChemistry = get().chemistry;
      const latestStock = latestChemistry?.filmStock.find(
        (entry) => entry.stockRef === roll.stockRef
      );
      if (latestChemistry && latestStock) {
        try {
          await get().setChemistry({
            ...latestChemistry,
            filmStock: latestChemistry.filmStock.map((entry) =>
              entry.stockRef === roll.stockRef
                ? { ...entry, rollsLeft: Math.max(0, entry.rollsLeft - 1) }
                : entry
            ),
          });
        } catch {
          // The roll itself is saved; the stock write stays queued for retry.
        }
      }
    }
  },

  updateRoll: async (id, patch) => {
    const current = get().rolls ?? [];
    const previous = current.find((r) => r.id === id);
    if (!previous) return;
    let next = current.map((r) => (r.id === id ? { ...r, ...patch } : r));
    let updated = next.find((r) => r.id === id);
    if (!updated) return;

    // Changing the film stock moves one roll between tracked stock entries.
    let stockMove: { from: string; to: string; shouldReturn: boolean; consume: boolean } | null = null;
    if (patch.stockRef !== undefined && patch.stockRef !== previous.stockRef) {
      const chemistry = get().chemistry;
      const consumeEntry = chemistry?.filmStock.find((entry) => entry.stockRef === patch.stockRef);
      const hasPreviousEntry = Boolean(
        chemistry?.filmStock.some((entry) => entry.stockRef === previous.stockRef)
      );
      const shouldReturn = hasPreviousEntry && previous.stockConsumed !== false;
      const consume = Boolean(consumeEntry && consumeEntry.rollsLeft > 0);
      if (shouldReturn || consume) {
        const stockConsumed = consume;
        next = next.map((r) => (r.id === id ? { ...r, stockConsumed } : r));
        updated = next.find((r) => r.id === id) ?? updated;
        stockMove = { from: previous.stockRef, to: patch.stockRef, shouldReturn, consume };
      } else {
        next = next.map((r) => (r.id === id ? { ...r, stockConsumed: false } : r));
        updated = next.find((r) => r.id === id) ?? updated;
      }
    }

    // Only a loaded roll can conflict with another loaded roll in the same camera.
    if (
      updated.status === "loaded" &&
      (patch.cameraId !== undefined || patch.status !== undefined)
    ) {
      const conflict = cameraConflict(next, updated.cameraId, id);
      if (conflict) throw busyCameraError(conflict);
    }
    set({ rolls: next });
    await writeJsonQueued(rollPath(id), updated, 250);

    if (stockMove) {
      const move = stockMove;
      const chemistry = get().chemistry;
      if (chemistry) {
        try {
          await get().setChemistry({
            ...chemistry,
            filmStock: chemistry.filmStock.map((entry) => {
              if (entry.stockRef === move.from && move.shouldReturn) {
                return { ...entry, rollsLeft: entry.rollsLeft + 1 };
              }
              if (entry.stockRef === move.to && move.consume) {
                return { ...entry, rollsLeft: Math.max(0, entry.rollsLeft - 1) };
              }
              return entry;
            }),
          });
        } catch {
          // The roll change is saved; the stock write stays queued for retry.
        }
      }
    }
  },

  deleteRoll: async (id) => {
    const removedRoll = (get().rolls ?? []).find((r) => r.id === id);
    const path = rollPath(id);
    blockWrites(path);
    try {
      await flushQueuedWrites(path).catch(() => undefined);
      await repo.trashFile(path);
    } finally {
      unblockWrites(path);
    }
    const current = get().rolls ?? [];
    set({ rolls: current.filter((r) => r.id !== id) });
    if (get().selectedRollId === id) set({ selectedRollId: null });

    const sessions = get().sessions ?? [];
    const affectedSessions = sessions.filter(
      (s) => s.rolls.includes(id) || s.results.some((r) => r.rollId === id)
    );
    if (affectedSessions.length > 0) {
      const affectedIds = new Set(affectedSessions.map((s) => s.id));
      const nextSessions = sessions.map((s) =>
        affectedIds.has(s.id)
          ? {
              ...s,
              rolls: s.rolls.filter((rollId) => rollId !== id),
              results: s.results.filter((result) => result.rollId !== id),
            }
          : s
      );
      set({ sessions: nextSessions });
      await Promise.allSettled(
        nextSessions
          .filter((s) => affectedIds.has(s.id))
          .map((s) => writeJsonQueued(sessionPath(s.id), s, 0))
      );

      // Keep chemistry usage consistent with the removed session references.
      const chemistry = get().chemistry;
      if (chemistry) {
        const decrements = new Map<string, number>();
        for (const session of affectedSessions) {
          if (session.kind !== "self") continue;
          const removedCount = session.rolls.filter((rollId) => rollId === id).length;
          if (removedCount <= 0) continue;
          const match = chemistry.chemistry.find((c) => c.name === session.developer);
          if (match) {
            decrements.set(match.id, (decrements.get(match.id) ?? 0) + removedCount);
          }
        }
        if (decrements.size > 0) {
          try {
            await get().setChemistry({
              ...chemistry,
              chemistry: chemistry.chemistry.map((c) => {
                const removed = decrements.get(c.id);
                return removed
                  ? { ...c, usedRolls: Math.max(0, c.usedRolls - removed) }
                  : c;
              }),
            });
          } catch {
            // The roll is already trashed; keep going with the remaining reconciliation.
          }
        }
      }
    }

    // Put a roll back into tracked film stock only if it actually consumed one.
    const chemistryAfter = get().chemistry;
    const stockEntry = removedRoll
      ? chemistryAfter?.filmStock.find((entry) => entry.stockRef === removedRoll.stockRef)
      : undefined;
    if (chemistryAfter && stockEntry && removedRoll?.stockConsumed) {
      try {
        await get().setChemistry({
          ...chemistryAfter,
          filmStock: chemistryAfter.filmStock.map((entry) =>
            entry.stockRef === stockEntry.stockRef
              ? { ...entry, rollsLeft: entry.rollsLeft + 1 }
              : entry
          ),
        });
      } catch {
        // The roll is already trashed; the stock adjustment stays queued for retry.
      }
    }
  },

  markShot: async (id) => {
    const roll = (get().rolls ?? []).find((r) => r.id === id);
    if (!roll || roll.status !== "loaded") return;
    await get().updateRoll(id, {
      status: "shot",
      dateFinished: localDateISO(),
    });
  },

  setDeveloped: async (id, dev, lab) => {
    const roll = (get().rolls ?? []).find((r) => r.id === id);
    if (!roll || roll.status !== "shot") return;
    const patch: Partial<Roll> = {
      status: "developed",
      dev: lab ? undefined : dev,
      lab: lab ? lab : undefined,
    };
    await get().updateRoll(id, patch);
  },

  updateFrame: async (rollId, index, patch) => {
    const roll = (get().rolls ?? []).find((r) => r.id === rollId);
    if (!roll) return;
    const frames = roll.frames.map((f) => (f.index === index ? { ...f, ...patch } : f));
    await get().updateRoll(rollId, { frames });
  },

  deleteFrame: async (rollId, index) => {
    const roll = (get().rolls ?? []).find((r) => r.id === rollId);
    if (!roll || !roll.frames.some((f) => f.index === index)) return;
    // Keep a restorable copy in .filmlogpro/snapshots before dropping the frame.
    await snapshotData(`roll-${roll.id}`, roll);
    await get().updateRoll(rollId, { frames: roll.frames.filter((f) => f.index !== index) });
  },

  archiveRoll: async (id, binder, page) => {
    const roll = (get().rolls ?? []).find((r) => r.id === id);
    if (!roll || roll.status !== "scanned") return;
    await get().updateRoll(id, { status: "archived", archive: { binder, page } });
  },

  createSession: async (data) => {
    const session: DevSession = {
      id: newId(),
      date: data.date,
      kind: data.kind,
      developer: data.developer,
      dilution: data.dilution,
      tempC: data.tempC,
      time: data.time,
      stockTime: data.stockTime,
      agitation: data.agitation,
      rolls: data.rolls.map((r) => r.rollId),
      results: data.rolls.map((r) => ({ rollId: r.rollId, verdict: r.verdict as DevSession["results"][0]["verdict"] })),
      notes: data.notes,
      cost: data.kind === "lab" ? data.cost : undefined,
    };
    await repo.writeJson(sessionPath(session.id), session);
    const current = get().sessions ?? [];
    set({ sessions: [session, ...current].sort((a, b) => b.date.localeCompare(a.date)) });

    await Promise.allSettled(
      data.rolls.map(async (item) => {
        const roll = (get().rolls ?? []).find((r) => r.id === item.rollId);
        if (!roll) return;
        if (data.kind === "self") {
          await get().updateRoll(item.rollId, {
            status: "developed",
            lab: undefined,
            dev: {
              developer: data.developer,
              dilution: data.dilution,
              tempC: data.tempC,
              time: data.time,
              agitation: data.agitation,
              sessionRef: session.id,
            },
          });
        } else {
          const existingLab = roll.lab;
          await get().updateRoll(item.rollId, {
            status: "developed",
            dev: undefined,
            lab: {
              labName: data.labName || existingLab?.labName || "Lab",
              cost: data.cost ?? existingLab?.cost,
            },
          });
        }
      })
    );

    const chemistry = get().chemistry;
    if (chemistry && data.kind === "self") {
      const match = chemistry.chemistry.find((c) => c.name === data.developer);
      if (match) {
        const nextChem = {
          ...chemistry,
          chemistry: chemistry.chemistry.map((c) =>
            c.id === match.id ? { ...c, usedRolls: c.usedRolls + data.rolls.length } : c
          ),
        };
        try {
          await get().setChemistry(nextChem);
        } catch {
          // The session is saved; the chemistry write stays queued for retry.
        }
      }
    }
  },

  deleteSession: async (id) => {
    const session = (get().sessions ?? []).find((s) => s.id === id);
    const path = sessionPath(id);
    blockWrites(path);
    try {
      await flushQueuedWrites(path).catch(() => undefined);
      await repo.trashFile(path);
    } finally {
      unblockWrites(path);
    }
    set({ sessions: (get().sessions ?? []).filter((s) => s.id !== id) });
    const chemistry = get().chemistry;
    if (session && chemistry && session.kind === "self") {
      const match = chemistry.chemistry.find((c) => c.name === session.developer);
      if (match) {
        try {
          await get().setChemistry({
            ...chemistry,
            chemistry: chemistry.chemistry.map((c) =>
              c.id === match.id
                ? { ...c, usedRolls: Math.max(0, c.usedRolls - session.rolls.length) }
                : c
            ),
          });
        } catch {
          // The session is already trashed; keep going with the remaining reconciliation.
        }
      }
    }
    if (session && session.kind === "self") {
      const linkedRolls = (get().rolls ?? []).filter(
        (roll) => roll.dev?.sessionRef === session.id
      );
      await Promise.allSettled(
        linkedRolls.map((roll) =>
          roll.status === "developed"
            ? get().updateRoll(roll.id, { status: "shot", dev: undefined })
            : get().updateRoll(roll.id, {
                dev: { ...roll.dev!, sessionRef: null },
              })
        )
      );
    } else if (session) {
      // Lab sessions link their rolls through the session.rolls list.
      const linkedRolls = (get().rolls ?? []).filter(
        (roll) =>
          session.rolls.includes(roll.id) &&
          roll.status === "developed" &&
          roll.lab !== undefined
      );
      await Promise.allSettled(
        linkedRolls.map((roll) => get().updateRoll(roll.id, { status: "shot", lab: undefined }))
      );
    }
  },

  updateSession: async (id, patch) => {
    const current = get().sessions ?? [];
    const session = current.find((s) => s.id === id);
    if (!session) return;
    const nextRolls = patch.rolls ? [...patch.rolls] : session.rolls;
    const addedRolls = nextRolls.filter((rollId) => !session.rolls.includes(rollId));
    const removedRolls = session.rolls.filter((rollId) => !nextRolls.includes(rollId));
    // Optional fields can be cleared: only an omitted key keeps the old value,
    // while an explicit `undefined` clears it.
    const next: DevSession = {
      ...session,
      date: patch.date ?? session.date,
      developer: patch.developer ?? session.developer,
      dilution: "dilution" in patch ? patch.dilution : session.dilution,
      tempC: "tempC" in patch ? patch.tempC : session.tempC,
      time: "time" in patch ? patch.time : session.time,
      stockTime: "stockTime" in patch ? patch.stockTime : session.stockTime,
      agitation: "agitation" in patch ? patch.agitation : session.agitation,
      notes: "notes" in patch ? patch.notes : session.notes,
      cost: session.kind === "lab" ? ("cost" in patch ? patch.cost : session.cost) : undefined,
      rolls: nextRolls,
      results: patch.results
        ? patch.results.map((r) => ({ rollId: r.rollId, verdict: r.verdict as DevSession["results"][0]["verdict"] }))
        : session.results.filter((r) => nextRolls.includes(r.rollId)),
    };
    await repo.writeJson(sessionPath(id), next);
    set({ sessions: [next, ...current.filter((s) => s.id !== id)].sort((a, b) => b.date.localeCompare(a.date)) });

    // Only self-developed sessions consume developer capacity.
    if (session.kind === "self") {
      const chemistry = get().chemistry;
      if (chemistry) {
        const deltas = new Map<string, number>();
        const addDelta = (developer: string, delta: number) => {
          const match = chemistry.chemistry.find((c) => c.name === developer);
          if (match) deltas.set(match.id, (deltas.get(match.id) ?? 0) + delta);
        };
        if (session.developer !== next.developer) {
          addDelta(session.developer, -session.rolls.length);
          addDelta(next.developer, nextRolls.length);
        } else if (nextRolls.length !== session.rolls.length) {
          addDelta(next.developer, nextRolls.length - session.rolls.length);
        }
        if ([...deltas.values()].some((delta) => delta !== 0)) {
          await get().setChemistry({
            ...chemistry,
            chemistry: chemistry.chemistry.map((c) => {
              const delta = deltas.get(c.id) ?? 0;
              return delta ? { ...c, usedRolls: Math.max(0, c.usedRolls + delta) } : c;
            }),
          });
        }
      }
    }

    const devInfo: RollDevInfo = {
      developer: next.developer,
      dilution: next.dilution,
      tempC: next.tempC,
      time: next.time,
      agitation: next.agitation,
      sessionRef: session.id,
    };

    if (session.kind === "self") {
      await Promise.all(
        nextRolls.map((rollId) =>
          addedRolls.includes(rollId)
            ? get().updateRoll(rollId, {
                status: "developed",
                lab: undefined,
                dev: devInfo,
              })
            : get().updateRoll(rollId, { dev: devInfo })
        )
      );
      await Promise.all(
        removedRolls.map((rollId) => {
          const roll = (get().rolls ?? []).find((r) => r.id === rollId);
          if (!roll || roll.dev?.sessionRef !== session.id) return Promise.resolve();
          return roll.status === "developed"
            ? get().updateRoll(rollId, { status: "shot", dev: undefined })
            : get().updateRoll(rollId, { dev: { ...roll.dev, sessionRef: null } });
        })
      );
    } else {
      const labInfo = { labName: next.developer.trim() || "Lab", cost: next.cost };
      await Promise.all(
        nextRolls.map((rollId) =>
          addedRolls.includes(rollId)
            ? get().updateRoll(rollId, {
                status: "developed",
                dev: undefined,
                lab: labInfo,
              })
            : get().updateRoll(rollId, { lab: labInfo })
        )
      );
      await Promise.all(
        removedRolls.map((rollId) => {
          const roll = (get().rolls ?? []).find((r) => r.id === rollId);
          if (!roll || roll.status !== "developed") return Promise.resolve();
          return get().updateRoll(rollId, { status: "shot", lab: undefined });
        })
      );
    }
  },

  setChemistry: async (next) => {
    set({ chemistry: next });
    await writeJsonQueued(CHEMISTRY_FILE, next, 200);
  },

  addChemistryItem: async (data) => {
    const current = get().chemistry ?? EMPTY_CHEMISTRY;
    await get().setChemistry({
      ...current,
      chemistry: [...current.chemistry, { id: newId(), usedRolls: 0, ...data }],
    });
  },

  updateChemistryItem: async (id, patch) => {
    const current = get().chemistry ?? EMPTY_CHEMISTRY;
    await get().setChemistry({
      ...current,
      chemistry: current.chemistry.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  },

  deleteChemistryItem: async (id) => {
    const current = get().chemistry ?? EMPTY_CHEMISTRY;
    await snapshotData("chemistry", current);
    await get().setChemistry({
      ...current,
      chemistry: current.chemistry.filter((c) => c.id !== id),
    });
  },

  addFilmStockEntry: async (data) => {
    const current = get().chemistry ?? EMPTY_CHEMISTRY;
    if (current.filmStock.some((f) => f.stockRef === data.stockRef)) {
      return;
    }
    await get().setChemistry({ ...current, filmStock: [...current.filmStock, data] });
  },

  updateFilmStockEntry: async (stockRef, patch) => {
    const current = get().chemistry ?? EMPTY_CHEMISTRY;
    await get().setChemistry({
      ...current,
      filmStock: current.filmStock.map((f) =>
        f.stockRef === stockRef ? { ...f, ...patch, stockRef } : f
      ),
    });
  },

  deleteFilmStockEntry: async (stockRef) => {
    const current = get().chemistry ?? EMPTY_CHEMISTRY;
    await get().setChemistry({
      ...current,
      filmStock: current.filmStock.filter((f) => f.stockRef !== stockRef),
    });
  },

  addShoppingItem: async (text) => {
    const current = get().chemistry ?? EMPTY_CHEMISTRY;
    const item: ShoppingItem = { id: newId(), text, done: false };
    await get().setChemistry({ ...current, shoppingList: [...current.shoppingList, item] });
  },

  toggleShoppingItem: async (id) => {
    const current = get().chemistry ?? EMPTY_CHEMISTRY;
    await get().setChemistry({
      ...current,
      shoppingList: current.shoppingList.map((s) => (s.id === id ? { ...s, done: !s.done } : s)),
    });
  },

  deleteShoppingItem: async (id) => {
    const current = get().chemistry ?? EMPTY_CHEMISTRY;
    await get().setChemistry({
      ...current,
      shoppingList: current.shoppingList.filter((s) => s.id !== id),
    });
  },
}));

setWriteErrorHandler((relPath, error) => {
  if (error === null) {
    useStore.setState({ writeError: null });
    return;
  }
  const message = error instanceof Error ? error.message : String(error);
  useStore.setState({ writeError: `${relPath}: ${message}` });
});
