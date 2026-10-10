export interface StockDef {
  id: string;
  brand: string;
  name: string;
  process: "bw" | "c41" | "e6";
  boxIso: number;
  color: string;
}

export const STOCKS: StockDef[] = [
  { id: "trix400", brand: "Kodak", name: "Tri-X 400", process: "bw", boxIso: 400, color: "#a8a29a" },
  { id: "tmax400", brand: "Kodak", name: "T-Max 400", process: "bw", boxIso: 400, color: "#9a9a9a" },
  { id: "hp5", brand: "Ilford", name: "HP5+", process: "bw", boxIso: 400, color: "#b9b9b9" },
  { id: "delta3200", brand: "Ilford", name: "Delta 3200", process: "bw", boxIso: 3200, color: "#8a8a8a" },
  { id: "delta100", brand: "Ilford", name: "Delta 100", process: "bw", boxIso: 100, color: "#c4c4c4" },
  { id: "fp4", brand: "Ilford", name: "FP4+", process: "bw", boxIso: 125, color: "#cfcfcf" },
  { id: "acros100", brand: "Fujifilm", name: "Acros 100", process: "bw", boxIso: 100, color: "#8f9aa6" },
  { id: "portra400", brand: "Kodak", name: "Portra 400", process: "c41", boxIso: 400, color: "#e8b078" },
  { id: "portra160", brand: "Kodak", name: "Portra 160", process: "c41", boxIso: 160, color: "#eec9a3" },
  { id: "portra800", brand: "Kodak", name: "Portra 800", process: "c41", boxIso: 800, color: "#d9a06b" },
  { id: "ektar100", brand: "Kodak", name: "Ektar 100", process: "c41", boxIso: 100, color: "#d95f4b" },
  { id: "gold200", brand: "Kodak", name: "Gold 200", process: "c41", boxIso: 200, color: "#f0c060" },
  { id: "cinestill800t", brand: "CineStill", name: "800T", process: "c41", boxIso: 800, color: "#b98ab5" },
  { id: "velvia50", brand: "Fujifilm", name: "Velvia 50", process: "e6", boxIso: 50, color: "#3d9c8f" },
  { id: "provia100f", brand: "Fujifilm", name: "Provia 100F", process: "e6", boxIso: 100, color: "#6aa3c9" },
  { id: "e100", brand: "Kodak", name: "Ektachrome E100", process: "e6", boxIso: 100, color: "#7fb069" },
];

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
