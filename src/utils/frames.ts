import type { Frame } from "../types";

export function mergeFrames(previous: Frame[] | undefined, fileNames: string[]): Frame[] {
  const byName = new Map<string, Frame>();
  for (const frame of previous ?? []) {
    if (frame.fileName && !byName.has(frame.fileName)) {
      byName.set(frame.fileName, frame);
    }
  }
  return fileNames.map((fileName, index) => {
    const old = byName.get(fileName);
    return {
      index: index + 1,
      fileName,
      rating: old?.rating ?? 0,
      keeper: old?.keeper ?? false,
      tags: old?.tags ? [...old.tags] : [],
      note: old?.note,
      exposure: old?.exposure,
      geometry: old?.geometry,
    };
  });
}
