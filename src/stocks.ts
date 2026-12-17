export type StockProcess = "bw" | "c41" | "e6" | "ecn2";

export interface StockDef {
  id: string;
  brand: string;
  name: string;
  process: StockProcess;
  boxIso: number;
  color: string;
}

export const STOCKS: StockDef[] = [
  // Black & white
  { id: "trix400", brand: "Kodak", name: "Tri-X 400", process: "bw", boxIso: 400, color: "#a8a29a" },
  { id: "tmax400", brand: "Kodak", name: "T-Max 400", process: "bw", boxIso: 400, color: "#9a9a9a" },
  { id: "tmax100", brand: "Kodak", name: "T-Max 100", process: "bw", boxIso: 100, color: "#b3b3b3" },
  { id: "tmaxp3200", brand: "Kodak", name: "T-Max P3200", process: "bw", boxIso: 3200, color: "#7f7f8a" },
  { id: "doublex", brand: "Kodak", name: "Double-X 5222", process: "bw", boxIso: 250, color: "#94918c" },
  { id: "hp5", brand: "Ilford", name: "HP5+", process: "bw", boxIso: 400, color: "#b9b9b9" },
  { id: "delta3200", brand: "Ilford", name: "Delta 3200", process: "bw", boxIso: 3200, color: "#8a8a8a" },
  { id: "delta100", brand: "Ilford", name: "Delta 100", process: "bw", boxIso: 100, color: "#c4c4c4" },
  { id: "fp4", brand: "Ilford", name: "FP4+", process: "bw", boxIso: 125, color: "#cfcfcf" },
  { id: "panf50", brand: "Ilford", name: "Pan F 50", process: "bw", boxIso: 50, color: "#d4d4d4" },
  { id: "kentmere400", brand: "Kentmere", name: "400", process: "bw", boxIso: 400, color: "#adadad" },
  { id: "kentmere100", brand: "Kentmere", name: "100", process: "bw", boxIso: 100, color: "#c9c9c9" },
  { id: "fomapan400", brand: "Fomapan", name: "400", process: "bw", boxIso: 400, color: "#a3a39b" },
  { id: "fomapan200", brand: "Fomapan", name: "200", process: "bw", boxIso: 200, color: "#b5b5aa" },
  { id: "fomapan100", brand: "Fomapan", name: "100", process: "bw", boxIso: 100, color: "#c2c2b8" },
  { id: "rpx400", brand: "Rollei", name: "RPX 400", process: "bw", boxIso: 400, color: "#9b9b9b" },
  { id: "acros100", brand: "Fujifilm", name: "Acros 100", process: "bw", boxIso: 100, color: "#8f9aa6" },

  // Color negative (C-41)
  { id: "portra400", brand: "Kodak", name: "Portra 400", process: "c41", boxIso: 400, color: "#e8b078" },
  { id: "portra160", brand: "Kodak", name: "Portra 160", process: "c41", boxIso: 160, color: "#eec9a3" },
  { id: "portra800", brand: "Kodak", name: "Portra 800", process: "c41", boxIso: 800, color: "#d9a06b" },
  { id: "ektar100", brand: "Kodak", name: "Ektar 100", process: "c41", boxIso: 100, color: "#d95f4b" },
  { id: "gold200", brand: "Kodak", name: "Gold 200", process: "c41", boxIso: 200, color: "#f0c060" },
  { id: "colorplus200", brand: "Kodak", name: "ColorPlus 200", process: "c41", boxIso: 200, color: "#e8a45c" },
  { id: "ultramax400", brand: "Kodak", name: "Ultramax 400", process: "c41", boxIso: 400, color: "#d98f4e" },
  { id: "proimage100", brand: "Kodak", name: "Pro Image 100", process: "c41", boxIso: 100, color: "#e6b27a" },
  { id: "cinestill800t", brand: "CineStill", name: "800T", process: "c41", boxIso: 800, color: "#b98ab5" },
  { id: "superia400", brand: "Fujifilm", name: "Superia X-TRA 400", process: "c41", boxIso: 400, color: "#7fa86b" },
  { id: "c200", brand: "Fujifilm", name: "Fujicolor C200", process: "c41", boxIso: 200, color: "#9bbf7a" },
  { id: "xp2", brand: "Ilford", name: "XP2 Super", process: "c41", boxIso: 400, color: "#b8b2a8" },

  // Motion picture negative (ECN-2)
  { id: "vision350d", brand: "Kodak", name: "Vision3 50D", process: "ecn2", boxIso: 50, color: "#c8b06a" },
  { id: "vision3200t", brand: "Kodak", name: "Vision3 200T", process: "ecn2", boxIso: 200, color: "#c99b6d" },
  { id: "vision3250d", brand: "Kodak", name: "Vision3 250D", process: "ecn2", boxIso: 250, color: "#dbb573" },
  { id: "vision3500t", brand: "Kodak", name: "Vision3 500T", process: "ecn2", boxIso: 500, color: "#8c7ea6" },

  // Color reversal / slide (E-6)
  { id: "velvia50", brand: "Fujifilm", name: "Velvia 50", process: "e6", boxIso: 50, color: "#3d9c8f" },
  { id: "velvia100", brand: "Fujifilm", name: "Velvia 100", process: "e6", boxIso: 100, color: "#2f8f82" },
  { id: "provia100f", brand: "Fujifilm", name: "Provia 100F", process: "e6", boxIso: 100, color: "#6aa3c9" },
  { id: "e100", brand: "Kodak", name: "Ektachrome E100", process: "e6", boxIso: 100, color: "#7fb069" },
];

export function processLabel(process: StockProcess): string {
  return process === "ecn2" ? "ECN-2" : process.toUpperCase();
}

export const BW_DEVELOPERS = [
  "D-76",
  "D-76 1+1",
  "HC-110 dil. B",
  "HC-110 dil. H",
  "Rodinal 1+25",
  "Rodinal 1+50",
  "Xtol 1+1",
  "Microphen 1+1",
  "DD-X 1+4",
  "Stock (undiluted)",
];

export function stockById(id: string): StockDef {
  return (
    STOCKS.find((s) => s.id === id) ?? {
      id,
      brand: "",
      name: id,
      process: "bw",
      boxIso: 0,
      color: "#7a7a7a",
    }
  );
}

export function stockLabel(id: string): string {
  const s = stockById(id);
  return s.brand ? `${s.brand} ${s.name}` : s.name;
}
