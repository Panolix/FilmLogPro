export type CapacityLevel = "exhausted" | "watch" | "active";

export const CAPACITY_WATCH_RATIO = 0.75;

/** Classifies how much of a chemistry item's roll capacity has been used. */
export function capacityLevel(
  capacityRolls: number | null | undefined,
  usedRolls: number
): CapacityLevel | null {
  if (capacityRolls == null || !Number.isFinite(capacityRolls) || capacityRolls <= 0) {
    return null;
  }
  if (usedRolls >= capacityRolls) return "exhausted";
  if (usedRolls >= capacityRolls * CAPACITY_WATCH_RATIO) return "watch";
  return "active";
}
