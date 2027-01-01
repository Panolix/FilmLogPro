export type Screen =
  | "dashboard"
  | "rolls"
  | "gear"
  | "stats"
  | "darkroom"
  | "settings";

export type RollStatus = "loaded" | "shot" | "developed" | "scanned" | "archived";

export type FilmProcess = "bw" | "c41" | "e6" | "ecn2";

export type FilmStorage = "freezer" | "fridge" | "shelf";

export interface Camera {
  id: string;
  name: string;
  brand: string;
  format: string;
  mount: string;
  serial?: string;
  condition: string;
  notes?: string;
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

export interface FrameExposure {
  aperture?: string;
  shutter?: string;
}

export interface Frame {
  index: number;
  fileName?: string;
  rating: number;
  keeper: boolean;
  tags: string[];
  note?: string;
  exposure?: FrameExposure;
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
  expiry?: string;
  storage?: FilmStorage;
  capacity?: number;
  dev?: RollDevInfo;
  lab?: { labName: string; cost?: number };
  scanFolder?: string;
  archive?: { binder: string; page: string };
  defaultExposure?: FrameExposure;
  /** True when creating this roll decremented a tracked film-stock entry. */
  stockConsumed?: boolean;
  frames: Frame[];
}

export type DevVerdict = "dense" | "spot-on" | "thin" | "lab-ok";

export interface DevSessionResult {
  rollId: string;
  verdict: DevVerdict;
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
  cost?: number;
}

export type ChemistryKind =
  | "bw-dev"
  | "color-kit"
  | "fixer"
  | "wetting"
  | "stop"
  | "other";

export interface ChemistryItem {
  id: string;
  name: string;
  kind: ChemistryKind;
  mixedDate?: string;
  dilution?: string;
  capacityRolls?: number;
  usedRolls: number;
  pricePerRoll?: number;
  notes?: string;
}

export interface FilmStockInventoryEntry {
  stockRef: string;
  rollsLeft: number;
  expiry?: string;
  storage: FilmStorage;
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
}
