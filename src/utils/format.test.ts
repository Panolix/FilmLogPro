import { describe, expect, it } from "vitest";
import { formatMoney } from "./format";

describe("formatMoney", () => {
  it("formats euros with the German locale", () => {
    expect(formatMoney(12.5, "de")).toBe("12,50\u00a0€");
  });

  it("formats euros with the English locale", () => {
    expect(formatMoney(12.5, "en")).toBe("€12.50");
  });

  it("formats zero and large values", () => {
    expect(formatMoney(0, "en")).toBe("€0.00");
    expect(formatMoney(1234.5, "en")).toBe("€1,234.50");
  });
});
