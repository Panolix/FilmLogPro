import { describe, expect, it } from "vitest";
import { localDateISO } from "./date";

describe("localDateISO", () => {
  it("formats the local calendar date", () => {
    const date = new Date(2026, 0, 5, 23, 30, 0);
    expect(localDateISO(date)).toBe("2026-01-05");
  });

  it("keeps the local day shortly after midnight", () => {
    const date = new Date(2026, 11, 17, 0, 30, 0);
    expect(localDateISO(date)).toBe("2026-12-17");
  });
});
