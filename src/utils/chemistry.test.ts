import { describe, expect, it } from "vitest";
import { capacityLevel } from "./chemistry";

describe("capacityLevel", () => {
  it("returns null when no positive capacity is configured", () => {
    expect(capacityLevel(undefined, 3)).toBeNull();
    expect(capacityLevel(0, 3)).toBeNull();
    expect(capacityLevel(-5, 3)).toBeNull();
    expect(capacityLevel(Number.NaN, 3)).toBeNull();
  });

  it("reports active, watch and exhausted bands", () => {
    expect(capacityLevel(10, 0)).toBe("active");
    expect(capacityLevel(10, 7)).toBe("active");
    expect(capacityLevel(10, 8)).toBe("watch");
    expect(capacityLevel(10, 9)).toBe("watch");
    expect(capacityLevel(10, 10)).toBe("exhausted");
    expect(capacityLevel(10, 12)).toBe("exhausted");
  });
});
