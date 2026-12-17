import { describe, expect, it } from "vitest";
import { STOCKS, processLabel, stockById, stockLabel } from "./stocks";

describe("stocks catalog", () => {
  it("has unique ids and valid metadata", () => {
    const ids = STOCKS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const stock of STOCKS) {
      expect(stock.name.trim().length).toBeGreaterThan(0);
      expect(stock.brand.trim().length).toBeGreaterThan(0);
      expect(stock.boxIso).toBeGreaterThan(0);
      expect(stock.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("includes Kodak Vision3 stocks with the ECN-2 process", () => {
    const vision3 = STOCKS.filter((s) => s.name.startsWith("Vision3"));
    expect(vision3.map((s) => s.id)).toEqual([
      "vision350d",
      "vision3200t",
      "vision3250d",
      "vision3500t",
    ]);
    expect(vision3.every((s) => s.brand === "Kodak" && s.process === "ecn2")).toBe(true);
    expect(processLabel("ecn2")).toBe("ECN-2");
    expect(processLabel("c41")).toBe("C41");
  });

  it("labels and falls back for unknown stocks", () => {
    expect(stockLabel("vision3500t")).toBe("Kodak Vision3 500T");
    expect(stockLabel("unknown-ref")).toBe("unknown-ref");
    expect(stockById("unknown-ref").boxIso).toBe(0);
  });
});
