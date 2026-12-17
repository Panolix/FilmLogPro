const INVALID_FILE_CHARS = /[<>:"|?*]/;

function hasInvalidChars(value: string): boolean {
  for (const char of value) {
    if (char.charCodeAt(0) < 32 || INVALID_FILE_CHARS.test(char)) return true;
  }
  return false;
}

/**
 * Derives a safe sidecar base name from a user-entered frame file name.
 * Directory components are discarded, dotfiles/invalid names are rejected,
 * and the last extension is stripped. Returns null when no safe name exists.
 */
export function sidecarBaseName(fileName: string): string | null {
  const trimmed = fileName.trim();
  if (!trimmed) return null;
  const leaf = trimmed.split(/[\\/]/).pop() ?? "";
  if (!leaf || leaf === "." || leaf === "..") return null;
  const base = leaf.replace(/\.[^.]+$/, "").trim();
  if (!base || base === "." || base === ".." || hasInvalidChars(base)) return null;
  return base;
}
