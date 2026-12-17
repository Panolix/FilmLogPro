export interface ParsedNumber {
  ok: boolean;
  value: number | undefined;
}

/**
 * Parses an optional numeric form field. Empty input is valid and yields
 * undefined; malformed, non-finite, negative (when min is set) or fractional
 * (when integer is set) input is rejected with ok: false.
 */
export function parseOptionalNumber(
  raw: string,
  options: { min?: number; integer?: boolean } = {}
): ParsedNumber {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: undefined };
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return { ok: false, value: undefined };
  if (options.min !== undefined && value < options.min) return { ok: false, value: undefined };
  if (options.integer && !Number.isInteger(value)) return { ok: false, value: undefined };
  return { ok: true, value };
}
