import { describe, expect, it } from "vitest";
import {
  isValidChemistryData,
  isValidGearData,
  isValidRoll,
  isValidSession,
} from "./validate";

function validRoll(overrides: Record<string, unknown> = {}) {
  return {
    id: "roll-1",
    number: 1,
    stockRef: "portra400",
    stockName: "Kodak Portra 400",
    ei: 400,
    format: "135",
    dateLoaded: "2026-01-01",
    status: "loaded",
    pushStops: 0,
    frames: [{ index: 1, rating: 0, keeper: false, tags: [] }],
    ...overrides,
  };
}

function validSession(overrides: Record<string, unknown> = {}) {
  return {
    id: "s1",
    date: "2026-01-02",
    kind: "self",
    developer: "D-76",
    rolls: ["roll-1"],
    results: [{ rollId: "roll-1", verdict: "spot-on" }],
    ...overrides,
  };
}

describe("vault load validation", () => {
  it("accepts complete rolls including the optional expiry/storage/capacity fields", () => {
    expect(isValidRoll(validRoll())).toBe(true);
    expect(
      isValidRoll(
        validRoll({
          expiry: "2027-04-30",
          storage: "freezer",
          capacity: 36,
          status: "archived",
          frames: [
            {
              index: 1,
              rating: 4,
              keeper: true,
              tags: ["street"],
              note: "rain",
              fileName: "DSC_0001.jpg",
              exposure: { aperture: "f/8", shutter: "1/250" },
            },
          ],
        })
      )
    ).toBe(true);
  });

  it("rejects malformed rolls", () => {
    expect(isValidRoll(null)).toBe(false);
    expect(isValidRoll(validRoll({ id: "../evil" }))).toBe(false);
    expect(isValidRoll(validRoll({ status: "lost" }))).toBe(false);
    expect(isValidRoll(validRoll({ number: "1" }))).toBe(false);
    expect(isValidRoll(validRoll({ storage: "oven" }))).toBe(false);
    expect(isValidRoll(validRoll({ capacity: 0 }))).toBe(false);
    expect(isValidRoll(validRoll({ expiry: 20270430 }))).toBe(false);
    expect(isValidRoll(validRoll({ frames: "none" }))).toBe(false);
    expect(isValidRoll(validRoll({ frames: [{ index: 1, rating: 2, keeper: false }] }))).toBe(false);
  });

  it("validates sessions", () => {
    expect(isValidSession(validSession())).toBe(true);
    expect(isValidSession(validSession({ kind: "lab", cost: 12.5 }))).toBe(true);
    expect(isValidSession(validSession({ kind: "post" }))).toBe(false);
    expect(isValidSession(validSession({ cost: -1 }))).toBe(false);
    expect(isValidSession(validSession({ rolls: [1] }))).toBe(false);
    expect(isValidSession(validSession({ results: [{ rollId: "roll-1" }] }))).toBe(false);
  });

  it("validates gear and chemistry seeds", () => {
    expect(isValidGearData({ cameras: [], lenses: [], maintenance: [] })).toBe(true);
    expect(isValidGearData({ cameras: [] })).toBe(false);
    expect(
      isValidChemistryData({
        filmStock: [{ stockRef: "hp5", rollsLeft: 2, storage: "fridge", expiry: "04/2028" }],
        chemistry: [{ id: "c1", name: "D-76", usedRolls: 1 }],
        shoppingList: [{ id: "s1", text: "Fixer", done: false }],
      })
    ).toBe(true);
    expect(
      isValidChemistryData({
        filmStock: [{ stockRef: "hp5", rollsLeft: "two", storage: "fridge" }],
        chemistry: [],
        shoppingList: [],
      })
    ).toBe(false);
    expect(isValidChemistryData({ filmStock: [], chemistry: [] })).toBe(false);
  });
});
