import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.stubGlobal("window", {
  matchMedia: () => ({ matches: false, addEventListener: () => undefined }),
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  setInterval: vi.fn(() => 0),
});

function walk(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (/\.(ts|tsx)$/.test(entry) && !entry.endsWith(".test.ts") && entry !== "i18n.ts") {
      acc.push(full);
    }
  }
  return acc;
}

function unescape(raw: string): string {
  return raw.replace(/\\(['"`\\])/g, "$1").replace(/\\n/g, "\n");
}

describe("German dictionary coverage", () => {
  it("contains a hardcoded German entry for every literal UI string", async () => {
    const { hasGermanTranslation } = await import("./i18n");
    const srcRoot = resolve("src");
    const missing: string[] = [];
    const callPattern = /\b(?:t|tGlobal)\(\s*(["'])((?:\\.|(?!\1).)*)\1\s*\)/g;
    const pluralPattern =
      /\bpluralText\([^,]+,\s*"((?:\\.|[^"\\])*)"\s*,\s*"((?:\\.|[^"\\])*)"\s*\)/g;
    for (const file of walk(srcRoot)) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(callPattern)) {
        const key = unescape(match[2]);
        if (key.trim() && !hasGermanTranslation(key)) missing.push(`${file}: ${key}`);
      }
      for (const match of source.matchAll(pluralPattern)) {
        for (const key of [unescape(match[1]), unescape(match[2])]) {
          if (key.trim() && !hasGermanTranslation(key)) missing.push(`${file}: ${key}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
