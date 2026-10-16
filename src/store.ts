import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { load } from "@tauri-apps/plugin-store";
import { repo, newId, flushQueuedWrites, writeJsonQueued } from "./repo";
import { mergeFrames } from "./utils/frames";
import { tGlobal } from "./i18n";
import { stockLabel } from "./stocks";
import type {
  Camera,
  ChemistryData,
  DevSession,
  FilmStockInventoryEntry,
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

type ThemeSetting = "dark" | "light" | "system";
type DensitySetting = "comfortable" | "compact";
type AutoBackupSetting = "off" | "daily" | "weekly";

const mql = window.matchMedia("(prefers-color-scheme: light)");
let mqlBound = false;
let backupTimerBound = false;

const EMPTY_GEAR: GearData = { cameras: [], lenses: [], maintenance: [] };
const EMPTY_CHEMISTRY: ChemistryData = { filmStock: [], chemistry: [], shoppingList: [] };

const rollPath = (id: string) => `Rolls/${id}.json`;
const sessionPath = (id: string) => `Dev Sessions/${id}.json`;

async function loadVaultData() {
  const [gear, rolls, sessions, chemistry] = await Promise.all([
    repo.readJson<GearData>(GEAR_FILE),
    loadJsonList<Roll>("Rolls", (r) => (r as Roll).number),
    loadJsonList<DevSession>("Dev Sessions", (s) => (s as DevSession).date),
    repo.readJson<ChemistryData>(CHEMISTRY_FILE),
  ]);
  return { gear, rolls, sessions, chemistry };
}

interface AppState {
  ready: boolean;
  vaultPath: string | null;
  vaultInfo: VaultInfo | null;
  gear: GearData | null;
  rolls: Roll[] | null;
  sessions: DevSession[] | null;
  chemistry: ChemistryData | null;
  screen: Screen;
  selectedRollId: string | null;
  accent: string;
  theme: ThemeSetting;
  density: DensitySetting;
  lang: "en" | "de";
  autoBackup: AutoBackupSetting;
  vaultRecents: string[];
  importMode: "reference" | "copy";
  paletteOpen: boolean;
  setScreen: (screen: Screen) => void;
  openRoll: (id: string) => void;
  closeRoll: () => void;
  setPaletteOpen: (open: boolean) => void;
  setAccent: (color: string, persist?: boolean) => Promise<void>;
  setTheme: (theme: ThemeSetting) => Promise<void>;
  setDensity: (density: DensitySetting) => Promise<void>;
  setLang: (lang: "en" | "de") => Promise<void>;
  setAutoBackup: (value: AutoBackupSetting) => Promise<void>;
  switchVault: (path: string) => Promise<void>;
  setImportMode: (mode: "reference" | "copy") => Promise<void>;
  reloadData: () => Promise<void>;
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
  createRoll: (data: {
    stockRef: string;
    ei: number;
    format: string;
    cameraId?: string;
    lensId?: string;
    pushStops: number;
    dateLoaded: string;
    location?: string;
  }) => Promise<void>;
  updateRoll: (id: string, patch: Partial<Roll>) => Promise<void>;
  deleteRoll: (id: string) => Promise<void>;
  markShot: (id: string) => Promise<void>;
  setDeveloped: (id: string, dev: RollDevInfo, lab?: { labName: string; cost?: number }) => Promise<void>;
  importScans: (id: string, folder: string, fileNames: string[]) => Promise<void>;
  updateFrame: (rollId: string, index: number, patch: {
    rating?: number;
    keeper?: boolean;
    tags?: string[];
    note?: string;
    fileName?: string;
  }) => Promise<void>;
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

async function loadJsonList<T>(dir: string, sortKey: (item: T) => string | number): Promise<T[]> {
  const names = await repo.listJson(dir);
  const items = await Promise.all(names.map((n) => repo.readJson<T>(`${dir}/${n}`)));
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
    await repo.writeJson(`Snapshots/${file}-${stamp}.json`, data);
  } catch {
    return;
  }
}

async function maybeAutoBackup(setting: AutoBackupSetting): Promise<void> {
  if (setting !== "daily" && setting !== "weekly") return;
  try {
    const backups = await repo.listBackups();
    const latest = backups.reduce((max, b) => Math.max(max, b.created_ms), 0);
    const intervalMs = (setting === "daily" ? 1 : 7) * 24 * 3600 * 1000;
    if (Date.now() - latest > intervalMs) {
      await flushQueuedWrites();
      await repo.backupVault();
    }
  } catch {
    return;
  }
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

function applyTheme(theme: ThemeSetting, accent: string) {
  const effective = theme === "system" ? (mql.matches ? "light" : "dark") : theme;
  if (effective === "light") {
    document.documentElement.dataset.theme = "light";
    if (accent === "#ffb366") {
      document.documentElement.style.removeProperty("--accent");
      document.documentElement.style.removeProperty("--accent-dim");
    } else {
      applyAccent(accent);
    }
  } else {
    delete document.documentElement.dataset.theme;
    applyAccent(accent);
  }
}

function applyDensity(density: DensitySetting) {
  if (density === "compact") {
    document.documentElement.dataset.density = "compact";
  } else {
    delete document.documentElement.dataset.density;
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
  selectedRollId: null,
  accent: "#ffb366",
  theme: "dark",
  density: "comfortable",
  lang: "en",
  autoBackup: "off",
  vaultRecents: [],
  importMode: "reference",
  paletteOpen: false,

  setScreen: (screen) => set({ screen }),
  openRoll: (id) => set({ selectedRollId: id, screen: "rolls" }),
  closeRoll: () => set({ selectedRollId: null }),

  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),

  reloadData: async () => {
    await flushQueuedWrites();
    const [gear, rolls, sessions, chemistry] = await Promise.all([
      repo.readJson<GearData>(GEAR_FILE),
      loadJsonList<Roll>("Rolls", (r) => (r as Roll).number),
      loadJsonList<DevSession>("Dev Sessions", (s) => (s as DevSession).date),
      repo.readJson<ChemistryData>(CHEMISTRY_FILE),
    ]);
    set({ gear, rolls, sessions, chemistry });
  },

  setTheme: async (theme) => {
    applyTheme(theme, get().accent);
    set({ theme });
    try {
      const settings = await load(SETTINGS_STORE, { autoSave: true });
      await settings.set("theme", theme);
    } catch {
      return;
    }
  },

  setDensity: async (density) => {
    applyDensity(density);
    set({ density });
    try {
      const settings = await load(SETTINGS_STORE, { autoSave: true });
      await settings.set("density", density);
    } catch {
      return;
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

  setLang: async (lang) => {
    set({ lang });
    try {
      const settings = await load(SETTINGS_STORE, { autoSave: true });
      await settings.set("lang", lang);
    } catch {
      return;
    }
  },

  setImportMode: async (mode) => {
    set({ importMode: mode });
    try {
      const settings = await load(SETTINGS_STORE, { autoSave: true });
      await settings.set("importMode", mode);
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
      const theme = await settings.get<ThemeSetting>("theme");
      const density = await settings.get<DensitySetting>("density");
      const autoBackup = await settings.get<AutoBackupSetting>("autoBackup");
      const recents = await settings.get<string[]>("vaultRecents");
      const importMode = await settings.get<"reference" | "copy">("importMode");
      const lang = await settings.get<"en" | "de">("lang");
      if (lang === "de") {
        set({ lang: "de" });
      }
      if (importMode === "copy") {
        set({ importMode: "copy" });
      }
      if (accent) {
        applyAccent(accent);
        set({ accent });
      }
      if (theme === "light" || theme === "dark" || theme === "system") {
        applyTheme(theme, accent ?? "#ffb366");
        set({ theme });
      }
      if (density === "compact") {
        applyDensity(density);
        set({ density });
      }
      if (autoBackup === "daily" || autoBackup === "weekly") {
        set({ autoBackup });
      }
      if (recents) {
        set({ vaultRecents: recents });
      }
      if (!mqlBound) {
        mqlBound = true;
        mql.addEventListener("change", () => {
          const state = get();
          if (state.theme === "system") applyTheme("system", state.accent);
        });
      }
      if (saved) {
        const info = await initVault(saved);
        const data = await loadVaultData();
        set({
          vaultPath: info.path,
          vaultInfo: info,
          ...data,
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
          await maybeAutoBackup(autoBackup);
        }
        if (!backupTimerBound) {
          backupTimerBound = true;
          window.setInterval(() => {
            void maybeAutoBackup(get().autoBackup);
          }, 3600 * 1000);
        }
        return;
      }
    } catch {
      set({ ready: true });
      return;
    }
    set({ ready: true });
  },

  pickVault: async () => {
    const selection = await open({ directory: true, multiple: false });
    if (!selection) return;
    await get().switchVault(selection as string);
  },

  switchVault: async (path) => {
    await flushQueuedWrites();
    const info = await initVault(path);
    const data = await loadVaultData();
    set({
      vaultPath: info.path,
      vaultInfo: info,
      ...data,
      selectedRollId: null,
      screen: "dashboard",
    });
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
    await flushQueuedWrites();
    return repo.backupVault();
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
  },

  addMaintenance: async (data) => {
    const current = get().gear ?? EMPTY_GEAR;
    const entry: MaintenanceEntry = { id: newId(), ...data };
    await get().saveGear({
      ...current,
      maintenance: sortMaintenance([...current.maintenance, entry]),
    });
  },

  createRoll: async (data) => {
    const existing = get().rolls ?? [];
    const conflict = cameraConflict(existing, data.cameraId);
    if (conflict) throw busyCameraError(conflict);
    const roll: Roll = {
      id: newId(),
      number: existing.reduce((m, r) => Math.max(m, r.number), 0) + 1,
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
      frames: [],
    };
    await repo.writeJson(rollPath(roll.id), roll);
    set({ rolls: [roll, ...existing].sort((a, b) => b.number - a.number) });
  },

  updateRoll: async (id, patch) => {
    const current = get().rolls ?? [];
    const next = current.map((r) => (r.id === id ? { ...r, ...patch } : r));
    const updated = next.find((r) => r.id === id);
    if (!updated) return;
    if (patch.cameraId !== undefined) {
      const conflict = cameraConflict(next, updated.cameraId, id);
      if (conflict) throw busyCameraError(conflict);
    }
    set({ rolls: next });
    await writeJsonQueued(rollPath(id), updated, 250);
  },

  deleteRoll: async (id) => {
    await flushQueuedWrites(rollPath(id));
    await repo.trashFile(rollPath(id));
    const current = get().rolls ?? [];
    set({ rolls: current.filter((r) => r.id !== id) });
    if (get().selectedRollId === id) set({ selectedRollId: null });
  },

  markShot: async (id) => {
    await get().updateRoll(id, {
      status: "shot",
      dateFinished: new Date().toISOString().slice(0, 10),
    });
  },

  setDeveloped: async (id, dev, lab) => {
    const patch: Partial<Roll> = { status: "developed", dev: lab ? undefined : dev };
    if (lab) patch.lab = lab;
    await get().updateRoll(id, patch);
  },

  importScans: async (id, folder, fileNames) => {
    const roll = (get().rolls ?? []).find((r) => r.id === id);
    if (!roll) return;
    const frames = mergeFrames(roll.frames, fileNames);
    await get().updateRoll(id, { scanFolder: folder, frames, status: "scanned" });
  },

  updateFrame: async (rollId, index, patch) => {
    const roll = (get().rolls ?? []).find((r) => r.id === rollId);
    if (!roll) return;
    const frames = roll.frames.map((f) => (f.index === index ? { ...f, ...patch } : f));
    await get().updateRoll(rollId, { frames });
  },

  archiveRoll: async (id, binder, page) => {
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
    };
    await repo.writeJson(sessionPath(session.id), session);
    const current = get().sessions ?? [];
    set({ sessions: [session, ...current].sort((a, b) => b.date.localeCompare(a.date)) });

    for (const item of data.rolls) {
      const roll = (get().rolls ?? []).find((r) => r.id === item.rollId);
      if (!roll) continue;
      if (data.kind === "self") {
        await get().updateRoll(item.rollId, {
          status: "developed",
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
        await get().updateRoll(item.rollId, {
          status: "developed",
          lab: { labName: "Lab" },
        });
      }
    }

    const chemistry = get().chemistry;
    if (chemistry) {
      const match = chemistry.chemistry.find((c) => c.name === data.developer);
      if (match) {
        const nextChem = {
          ...chemistry,
          chemistry: chemistry.chemistry.map((c) =>
            c.id === match.id ? { ...c, usedRolls: c.usedRolls + data.rolls.length } : c
          ),
        };
        await get().setChemistry(nextChem);
      }
    }
  },

  deleteSession: async (id) => {
    await flushQueuedWrites(sessionPath(id));
    await repo.trashFile(sessionPath(id));
    const current = get().sessions ?? [];
    set({ sessions: current.filter((s) => s.id !== id) });
  },

  updateSession: async (id, patch) => {
    const current = get().sessions ?? [];
    const session = current.find((s) => s.id === id);
    if (!session) return;
    const next: DevSession = {
      ...session,
      date: patch.date ?? session.date,
      developer: patch.developer ?? session.developer,
      dilution: patch.dilution ?? session.dilution,
      tempC: patch.tempC ?? session.tempC,
      time: patch.time ?? session.time,
      stockTime: patch.stockTime ?? session.stockTime,
      agitation: patch.agitation ?? session.agitation,
      notes: patch.notes ?? session.notes,
      results: patch.results
        ? patch.results.map((r) => ({ rollId: r.rollId, verdict: r.verdict as DevSession["results"][0]["verdict"] }))
        : session.results,
    };
    await repo.writeJson(sessionPath(id), next);
    set({ sessions: [next, ...current.filter((s) => s.id !== id)].sort((a, b) => b.date.localeCompare(a.date)) });

    if (session.kind === "self") {
      for (const rollId of session.rolls) {
        await get().updateRoll(rollId, {
          dev: {
            developer: next.developer,
            dilution: next.dilution,
            tempC: next.tempC,
            time: next.time,
            agitation: next.agitation,
            sessionRef: session.id,
          },
        });
      }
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
