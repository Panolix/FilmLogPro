import { describe, expect, it } from "vitest";
import { parseOptionalNumber } from "./number";

describe("parseOptionalNumber", () => {
  it("treats empty input as an omitted value", () => {
    expect(parseOptionalNumber("")).toEqual({ ok: true, value: undefined });
    expect(parseOptionalNumber("   ")).toEqual({ ok: true, value: undefined });
  });

  it("parses finite numbers", () => {
    expect(parseOptionalNumber(" 12.5 ")).toEqual({ ok: true, value: 12.5 });
    expect(parseOptionalNumber("0")).toEqual({ ok: true, value: 0 });
  });

  it("rejects malformed, infinite and out-of-range values", () => {
    expect(parseOptionalNumber("abc").ok).toBe(false);
    expect(parseOptionalNumber("Infinity").ok).toBe(false);
    expect(parseOptionalNumber("1e999").ok).toBe(false);
    expect(parseOptionalNumber("-1", { min: 0 }).ok).toBe(false);
    expect(parseOptionalNumber("1.5", { min: 0, integer: true }).ok).toBe(false);
    expect(parseOptionalNumber("3", { min: 0, integer: true })).toEqual({ ok: true, value: 3 });
  });
});
