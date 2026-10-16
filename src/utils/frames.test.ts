import { describe, expect, it } from "vitest";
import { mergeFrames } from "./frames";
import type { Frame } from "../types";

const frame = (partial: Partial<Frame> & { index: number }): Frame => ({
  rating: 0,
  keeper: false,
  tags: [],
  ...partial,
});

describe("mergeFrames", () => {
  it("carries metadata over by file name", () => {
    const previous = [
      frame({
        index: 1,
        fileName: "img1.jpg",
        rating: 4,
        keeper: true,
        tags: ["street"],
        note: "backlit",
        exposure: { aperture: "f/8" },
        geometry: { rotate: 90, flipH: true },
      }),
    ];
    const merged = mergeFrames(previous, ["img1.jpg"]);
    expect(merged).toEqual([
      {
        index: 1,
        fileName: "img1.jpg",
        rating: 4,
        keeper: true,
        tags: ["street"],
        note: "backlit",
        exposure: { aperture: "f/8" },
        geometry: { rotate: 90, flipH: true },
      },
    ]);
  });

  it("copies tags instead of sharing the array", () => {
    const previous = [frame({ index: 1, fileName: "img1.jpg", tags: ["a"] })];
    const merged = mergeFrames(previous, ["img1.jpg"]);
    merged[0].tags.push("b");
    expect(previous[0].tags).toEqual(["a"]);
  });

  it("creates fresh frames for new files and drops removed ones", () => {
    const previous = [frame({ index: 1, fileName: "img1.jpg", rating: 5 })];
    const merged = mergeFrames(previous, ["img0.jpg", "img2.jpg"]);
    expect(merged.map((f) => f.fileName)).toEqual(["img0.jpg", "img2.jpg"]);
    expect(merged[0].rating).toBe(0);
    expect(merged[1].rating).toBe(0);
  });

  it("reindexes in file name order", () => {
    const previous = [
      frame({ index: 1, fileName: "img2.jpg", rating: 3 }),
      frame({ index: 2, fileName: "img1.jpg", rating: 5 }),
    ];
    const merged = mergeFrames(previous, ["img1.jpg", "img2.jpg"]);
    expect(merged.map((f) => [f.index, f.fileName, f.rating])).toEqual([
      [1, "img1.jpg", 5],
      [2, "img2.jpg", 3],
    ]);
  });

  it("handles undefined previous frames", () => {
    const merged = mergeFrames(undefined, ["img1.jpg"]);
    expect(merged).toHaveLength(1);
    expect(merged[0].rating).toBe(0);
  });
});
