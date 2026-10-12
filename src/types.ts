export type Screen =
  | "dashboard"
  | "rolls"
  | "gear"
  | "stats"
  | "devlog"
  | "chemistry"
  | "settings";

export type RollStatus = "loaded" | "shot" | "developed" | "scanned" | "archived";

export type FilmProcess = "bw" | "c41" | "e6";

export interface Camera {
  id: string;
  name: string;
  brand: string;
  format: string;
  mount: string;
  serial?: string;
  condition: string;
  notes?: string;
  loadedRollId?: string | null;
}

export interface Lens {
  id: string;
  designation: string;
  mount: string;
  maxAperture: string;
  serial?: string;
  condition: string;
  notes?: string;
  attachedToCameraId?: string | null;
}

export type MaintenanceKind =
  | "cla"
  | "light-seals"
  | "shutter-test"
  | "battery"
  | "repair"
  | "other";

export interface MaintenanceEntry {
  id: string;
  gearId: string;
  date: string;
  kind: MaintenanceKind;
  details: string;
}

export interface GearData {
  cameras: Camera[];
  lenses: Lens[];
  maintenance: MaintenanceEntry[];
}

export interface FilmStock {
  id: string;
  brand: string;
  name: string;
  process: FilmProcess;
  boxIso: number;
  colorChip: string;
}

export interface FrameExposure {
  aperture?: string;
  shutter?: string;
  ei?: number;
}

export interface FrameGeometry {
  rotate: 0 | 90 | 180 | 270;
  flipH?: boolean;
  crop?: { x: number; y: number; w: number; h: number };
}

export interface Frame {
  index: number;
  fileName?: string;
  rating: number;
  keeper: boolean;
  tags: string[];
  note?: string;
  exposure?: FrameExposure;
  geometry?: FrameGeometry;
}

export interface RollDevInfo {
  developer: string;
  dilution?: string;
  tempC?: number;
  time?: string;
  agitation?: string;
  sessionRef?: string | null;
}

export interface Roll {
  id: string;
  number: number;
  stockRef: string;
  stockName: string;
  ei: number;
  format: string;
  cameraId?: string;
  lensId?: string;
  dateLoaded: string;
  dateFinished?: string;
  status: RollStatus;
  pushStops: number;
  location?: string;
  notes?: string;
  dev?: RollDevInfo;
  lab?: { labName: string; sentDate?: string; cost?: number };
  scanFolder?: string;
  archive?: { binder: string; page: string };
  defaultExposure?: FrameExposure;
  frames: Frame[];
}

export type DevVerdict = "dense" | "spot-on" | "thin" | "lab-ok";

export interface DevSessionResult {
  rollId: string;
  verdict: DevVerdict;
  notes?: string;
}

export interface DevSession {
  id: string;
  date: string;
  kind: "self" | "lab";
  developer: string;
  dilution?: string;
  tempC?: number;
  time?: string;
  stockTime?: string;
  agitation?: string;
  rolls: string[];
  results: DevSessionResult[];
  notes?: string;
}

export type ChemistryKind =
  | "bw-dev"
  | "color-kit"
  | "fixer"
  | "wetting"
  | "stop"
  | "other";

export type ChemistryStatus = "active" | "watch" | "standby" | "empty";

export interface ChemistryItem {
  id: string;
  name: string;
  kind: ChemistryKind;
  mixedDate?: string;
  dilution?: string;
  capacityRolls?: number;
  usedRolls: number;
  status: ChemistryStatus;
  pricePerRoll?: number;
  notes?: string;
}

export interface FilmStockInventoryEntry {
  stockRef: string;
  rollsLeft: number;
  expiry?: string;
  storage: "freezer" | "fridge" | "shelf";
  pricePerRoll?: number;
}

export interface ShoppingItem {
  id: string;
  text: string;
  done: boolean;
}

export interface ChemistryData {
  filmStock: FilmStockInventoryEntry[];
  chemistry: ChemistryItem[];
  shoppingList: ShoppingItem[];
}

export interface VaultInfo {
  path: string;
  rolls: number;
  sessions: number;
}
