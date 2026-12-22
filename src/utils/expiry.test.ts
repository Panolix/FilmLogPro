import { describe, expect, it } from "vitest";
import { expiryStatus } from "./expiry";

const at = (iso: string) => new Date(`${iso}T12:00:00`);

describe("expiryStatus", () => {
  it("returns null when no expiry is set or it cannot be parsed", () => {
    expect(expiryStatus(undefined, "shelf", at("2026-06-01"))).toBeNull();
    expect(expiryStatus("", "shelf", at("2026-06-01"))).toBeNull();
    expect(expiryStatus("soon", "shelf", at("2026-06-01"))).toBeNull();
    expect(expiryStatus("2026-02-31", "shelf", at("2026-06-01"))).toBeNull();
    expect(expiryStatus("13/2028", "shelf", at("2026-06-01"))).toBeNull();
  });

  it("computes calendar days left for ISO dates", () => {
    expect(expiryStatus("2026-06-01", "shelf", at("2026-06-01"))).toEqual({
      state: "soon",
      daysLeft: 0,
    });
    expect(expiryStatus("2026-06-11", "shelf", at("2026-06-01"))).toEqual({
      state: "soon",
      daysLeft: 10,
    });
    expect(expiryStatus("2026-11-01", "shelf", at("2026-06-01"))).toEqual({
      state: "ok",
      daysLeft: 153,
    });
    expect(expiryStatus("2026-05-31", "shelf", at("2026-06-01"))).toEqual({
      state: "expired",
      daysLeft: -1,
    });
  });

  it("treats month/year stock labels as valid through the end of that month", () => {
    expect(expiryStatus("04/2028", "shelf", at("2028-04-30"))).toEqual({
      state: "soon",
      daysLeft: 0,
    });
    expect(expiryStatus("04/2028", "shelf", at("2028-05-01"))).toEqual({
      state: "expired",
      daysLeft: -1,
    });
    expect(expiryStatus("4/28", "fridge", at("2028-05-01"))).toEqual({
      state: "expired",
      daysLeft: -1,
    });
    expect(expiryStatus("2028-04", "shelf", at("2028-04-30"))?.state).toBe("soon");
  });

  it("marks film in the freezer as frozen and pauses expiry warnings", () => {
    expect(expiryStatus("2020-01-01", "freezer", at("2026-06-01"))).toEqual({
      state: "frozen",
      daysLeft: null,
    });
    expect(expiryStatus("2026-06-10", "freezer", at("2026-06-01"))).toEqual({
      state: "frozen",
      daysLeft: null,
    });
  });
});
