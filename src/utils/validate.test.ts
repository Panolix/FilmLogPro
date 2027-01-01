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
    for (const rating of [-1, 6, 2.5]) {
      expect(
        isValidRoll(
          validRoll({ frames: [{ index: 1, rating, keeper: false, tags: [] }] })
        )
      ).toBe(false);
    }
  });

  it("validates sessions", () => {
    expect(isValidSession(validSession())).toBe(true);
    expect(isValidSession(validSession({ kind: "lab", cost: 12.5 }))).toBe(true);
    expect(isValidSession(validSession({ kind: "post" }))).toBe(false);
    expect(isValidSession(validSession({ cost: -1 }))).toBe(false);
    expect(isValidSession(validSession({ rolls: [1] }))).toBe(false);
    expect(isValidSession(validSession({ results: [{ rollId: "roll-1" }] }))).toBe(false);
    expect(isValidSession(validSession({ dilution: 5 }))).toBe(false);
    expect(isValidSession(validSession({ tempC: "20" }))).toBe(false);
  });

  it("validates optional nested roll shapes", () => {
    expect(isValidRoll(validRoll({ dev: { developer: "D-76" } }))).toBe(true);
    expect(isValidRoll(validRoll({ lab: { labName: "Foto Müller", cost: 6 } }))).toBe(true);
    expect(isValidRoll(validRoll({ archive: { binder: "A", page: "12" } }))).toBe(true);
    expect(isValidRoll(validRoll({ stockConsumed: true }))).toBe(true);
    expect(isValidRoll(validRoll({ dev: "D-76" }))).toBe(false);
    expect(isValidRoll(validRoll({ dev: { dilution: "1+1" } }))).toBe(false);
    expect(isValidRoll(validRoll({ lab: { cost: 6 } }))).toBe(false);
    expect(isValidRoll(validRoll({ archive: { binder: "A" } }))).toBe(false);
    expect(isValidRoll(validRoll({ defaultExposure: { aperture: 8 } }))).toBe(false);
    expect(isValidRoll(validRoll({ stockConsumed: "yes" }))).toBe(false);
  });

  it("validates gear and chemistry seeds", () => {
    expect(isValidGearData({ cameras: [], lenses: [], maintenance: [] })).toBe(true);
    expect(isValidGearData({ cameras: [] })).toBe(false);
    expect(
      isValidChemistryData({
        filmStock: [{ stockRef: "hp5", rollsLeft: 2, storage: "fridge", expiry: "04/2028" }],
        chemistry: [{ id: "c1", name: "D-76", kind: "bw-dev", usedRolls: 1 }],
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

  it("rejects malformed gear entries", () => {
    const gear = () => ({
      cameras: [
        {
          id: "c1",
          name: "OM-1",
          brand: "Olympus",
          format: "135",
          mount: "OM",
          condition: "Good",
        },
      ],
      lenses: [
        {
          id: "l1",
          designation: "50mm f/1.8",
          mount: "OM",
          maxAperture: "f/1.8",
          condition: "Good",
        },
      ],
      maintenance: [
        { id: "m1", gearId: "c1", date: "2026-01-01", kind: "cla", details: "" },
      ],
    });
    expect(isValidGearData(gear())).toBe(true);
    expect(isValidGearData({ ...gear(), cameras: [null] })).toBe(false);
    expect(isValidGearData({ ...gear(), cameras: [{ ...gear().cameras[0], name: "" }] })).toBe(false);
    expect(isValidGearData({ ...gear(), cameras: [{ ...gear().cameras[0], id: "../evil" }] })).toBe(false);
    expect(isValidGearData({ ...gear(), lenses: [{ ...gear().lenses[0], designation: undefined }] })).toBe(false);
    expect(isValidGearData({ ...gear(), maintenance: [{ ...gear().maintenance[0], date: undefined }] })).toBe(false);
    expect(isValidGearData({ ...gear(), maintenance: [{ ...gear().maintenance[0], kind: "oil-change" }] })).toBe(false);
    expect(isValidGearData({ ...gear(), lenses: [...gear().lenses, gear().lenses[0]] })).toBe(false);
    expect(isValidGearData({ ...gear(), maintenance: [...gear().maintenance, gear().maintenance[0]] })).toBe(false);
    expect(isValidGearData({ ...gear(), lenses: [{ ...gear().lenses[0], id: "c1" }] })).toBe(false);
  });

  it("rejects malformed chemistry entries", () => {
    const data = () => ({
      filmStock: [{ stockRef: "hp5", rollsLeft: 2, storage: "fridge" }],
      chemistry: [{ id: "c1", name: "D-76", kind: "bw-dev", usedRolls: 1 }],
      shoppingList: [{ id: "s1", text: "Fixer", done: false }],
    });
    expect(isValidChemistryData(data())).toBe(true);
    expect(
      isValidChemistryData({ ...data(), filmStock: [{ stockRef: "hp5", rollsLeft: 2, storage: "oven" }] })
    ).toBe(false);
    expect(
      isValidChemistryData({ ...data(), chemistry: [{ id: "c1", name: "D-76", usedRolls: 1 }] })
    ).toBe(false);
    expect(
      isValidChemistryData({ ...data(), chemistry: [{ id: "c1", name: "D-76", kind: "acid", usedRolls: 1 }] })
    ).toBe(false);
    expect(
      isValidChemistryData({ ...data(), chemistry: [{ id: "c1", name: "D-76", kind: "bw-dev", usedRolls: -1 }] })
    ).toBe(false);
    expect(isValidChemistryData({ ...data(), shoppingList: [{ id: "s1", text: "Fixer", done: "no" }] })).toBe(false);
    expect(isValidChemistryData({ ...data(), filmStock: [...data().filmStock, data().filmStock[0]] })).toBe(false);
    expect(isValidChemistryData({ ...data(), chemistry: [...data().chemistry, data().chemistry[0]] })).toBe(false);
    expect(isValidChemistryData({ ...data(), shoppingList: [...data().shoppingList, data().shoppingList[0]] })).toBe(false);
  });
});
