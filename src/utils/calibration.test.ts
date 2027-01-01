import { describe, expect, it } from "vitest";
import {
  buildCalibration,
  formatDelta,
  formatTime,
  isTimeAdjusted,
  parseTime,
  type CalibrationRow,
} from "./calibration";
import type { DevSession } from "../types";

function session(partial: Partial<DevSession> & { id: string; date: string }): DevSession {
  return {
    kind: "self",
    developer: "D-76",
    rolls: [],
    results: [],
    ...partial,
  };
}

describe("parseTime", () => {
  it("parses mm:ss", () => {
    expect(parseTime("9:30")).toBe(570);
    expect(parseTime("1:05")).toBe(65);
  });

  it("parses bare seconds", () => {
    expect(parseTime("30")).toBe(30);
  });

  it("returns null for empty or invalid input", () => {
    expect(parseTime(undefined)).toBeNull();
    expect(parseTime("")).toBeNull();
    expect(parseTime("9:xx")).toBeNull();
    expect(parseTime("1:2:3")).toBeNull();
    expect(parseTime("9:")).toBeNull();
    expect(parseTime(":30")).toBeNull();
    expect(parseTime("9:60")).toBeNull();
    expect(parseTime("-5")).toBeNull();
    expect(parseTime("1e3")).toBeNull();
  });
});

describe("isTimeAdjusted", () => {
  const row = (stockTime: number | null, myTime: number | null): CalibrationRow => ({
    key: "k",
    stockName: "TMax",
    developer: "D-76",
    stockTime,
    myTime,
    sessions: 1,
    latestVerdict: "spot-on",
  });

  it("is false within 5%", () => {
    expect(isTimeAdjusted(row(600, 610))).toBe(false);
    expect(isTimeAdjusted(row(60, 63))).toBe(false);
  });

  it("is true beyond 5%", () => {
    expect(isTimeAdjusted(row(600, 640))).toBe(true);
    expect(isTimeAdjusted(row(600, 560))).toBe(true);
  });

  it("is false when times are missing or stock time is zero", () => {
    expect(isTimeAdjusted(row(null, 600))).toBe(false);
    expect(isTimeAdjusted(row(600, null))).toBe(false);
    expect(isTimeAdjusted(row(0, 600))).toBe(false);
  });
});

describe("formatTime", () => {
  it("formats seconds as m:ss", () => {
    expect(formatTime(570)).toBe("9:30");
    expect(formatTime(65)).toBe("1:05");
    expect(formatTime(0)).toBe("0:00");
  });

  it("renders a placeholder for null and invalid values", () => {
    expect(formatTime(null)).toBe("—");
    expect(formatTime(-5)).toBe("—");
    expect(formatTime(Number.NaN)).toBe("—");
  });

  it("rounds seconds once so it never shows 60 seconds", () => {
    expect(formatTime(119.6)).toBe("2:00");
    expect(formatTime(59.6)).toBe("1:00");
    expect(formatTime(90.4)).toBe("1:30");
  });
});

describe("formatDelta", () => {
  const row = (stockTime: number | null, myTime: number | null): CalibrationRow => ({
    key: "k",
    stockName: "TMax",
    developer: "D-76",
    stockTime,
    myTime,
    sessions: 1,
    latestVerdict: "spot-on",
  });

  it("formats signed percentages", () => {
    expect(formatDelta(row(600, 630))).toBe("+5%");
    expect(formatDelta(row(600, 570))).toBe("-5%");
    expect(formatDelta(row(600, 600))).toBe("±0");
  });

  it("falls back to ±0 when times are missing", () => {
    expect(formatDelta(row(null, 600))).toBe("±0");
    expect(formatDelta(row(600, null))).toBe("±0");
  });
});

describe("buildCalibration", () => {
  it("aggregates self sessions per stock and developer", () => {
    const sessions: DevSession[] = [
      session({
        id: "a",
        date: "2026-01-01",
        developer: "D-76",
        stockTime: "9:00",
        time: "9:30",
        rolls: ["r1"],
        results: [{ rollId: "r1", verdict: "thin" }],
      }),
      session({
        id: "b",
        date: "2026-02-01",
        developer: "D-76",
        stockTime: "9:00",
        time: "10:30",
        rolls: ["r2"],
        results: [{ rollId: "r2", verdict: "dense" }],
      }),
    ];
    const rows = buildCalibration(sessions, () => "TMax 400");
    expect(rows).toHaveLength(1);
    expect(rows[0].sessions).toBe(2);
    expect(rows[0].stockTime).toBe(540);
    expect(rows[0].myTime).toBe(630);
    expect(rows[0].latestVerdict).toBe("dense");
  });

  it("takes times and verdict from the same latest session", () => {
    const sessions: DevSession[] = [
      session({
        id: "a",
        date: "2026-01-01",
        developer: "D-76",
        stockTime: "9:00",
        time: "9:30",
        rolls: ["r1"],
        results: [{ rollId: "r1", verdict: "thin" }],
      }),
      session({
        id: "b",
        date: "2026-02-01",
        developer: "D-76",
        rolls: ["r2"],
        results: [{ rollId: "r2", verdict: "dense" }],
      }),
    ];
    const rows = buildCalibration(sessions, () => "TMax 400");
    expect(rows).toHaveLength(1);
    expect(rows[0].latestVerdict).toBe("dense");
    expect(rows[0].stockTime).toBeNull();
    expect(rows[0].myTime).toBeNull();
  });

  it("ignores lab sessions and keeps rows sorted by session count", () => {
    const sessions: DevSession[] = [
      session({
        id: "lab",
        date: "2026-01-01",
        kind: "lab",
        rolls: ["r1"],
        results: [{ rollId: "r1", verdict: "lab-ok" }],
      }),
      session({
        id: "self-1",
        date: "2026-01-02",
        developer: "HC-110",
        stockTime: "8:00",
        time: "8:00",
        rolls: ["r2"],
        results: [{ rollId: "r2", verdict: "spot-on" }],
      }),
      session({
        id: "self-2",
        date: "2026-01-03",
        developer: "HC-110",
        stockTime: "8:00",
        time: "8:00",
        rolls: ["r2", "r3"],
        results: [
          { rollId: "r2", verdict: "spot-on" },
          { rollId: "r3", verdict: "thin" },
        ],
      }),
    ];
    const rows = buildCalibration(sessions, (id) => (id === "r2" ? "Tri-X" : "HP5"));
    expect(rows).toHaveLength(2);
    expect(rows[0].stockName).toBe("Tri-X");
    expect(rows[0].sessions).toBe(2);
    expect(rows[1].stockName).toBe("HP5");
    expect(rows[1].sessions).toBe(1);
  });

  it("counts a multi-roll tank as one session per film/developer pair", () => {
    const sessions: DevSession[] = [
      session({
        id: "tank",
        date: "2026-03-01",
        developer: "D-76",
        stockTime: "9:00",
        time: "9:30",
        rolls: ["r1", "r2"],
        results: [
          { rollId: "r1", verdict: "spot-on" },
          { rollId: "r2", verdict: "thin" },
        ],
      }),
    ];
    const rows = buildCalibration(sessions, () => "Tri-X 400");
    expect(rows).toHaveLength(1);
    expect(rows[0].sessions).toBe(1);
    expect(rows[0].latestVerdict).toBe("thin");
  });

  it("keeps different stocks with the same numeric name in separate rows", () => {
    const sessions: DevSession[] = [
      session({
        id: "a",
        date: "2026-01-01",
        rolls: ["r1"],
        results: [{ rollId: "r1", verdict: "spot-on" }],
      }),
      session({
        id: "b",
        date: "2026-01-02",
        rolls: ["r2"],
        results: [{ rollId: "r2", verdict: "dense" }],
      }),
    ];
    const labels: Record<string, string> = { r1: "Kentmere 400", r2: "Fomapan 400" };
    const rows = buildCalibration(sessions, (id) => labels[id]);
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.stockName).sort()).toEqual(["Fomapan 400", "Kentmere 400"]);
  });

  it("separates dilutions and normalizes whitespace/case in the key", () => {
    const sessions: DevSession[] = [
      session({
        id: "a",
        date: "2026-01-01",
        dilution: "1+1",
        rolls: ["r1"],
        results: [{ rollId: "r1", verdict: "spot-on" }],
      }),
      session({
        id: "b",
        date: "2026-01-02",
        dilution: " 1+1 ",
        rolls: ["r2"],
        results: [{ rollId: "r2", verdict: "dense" }],
      }),
      session({
        id: "c",
        date: "2026-01-03",
        dilution: "1+3",
        rolls: ["r3"],
        results: [{ rollId: "r3", verdict: "thin" }],
      }),
    ];
    const rows = buildCalibration(sessions, () => "Kentmere 400");
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.dilution === "1+1")?.sessions).toBe(2);
    expect(rows.find((row) => row.dilution === "1+3")?.sessions).toBe(1);
  });
});
