#!/usr/bin/node
// DeepL-powered translation filler for FilmLogPro — DEV-ONLY tool, never bundled.
//
// Scans src/**/*.{ts,tsx} for t("...") source strings, compares them with the
// hardcoded German dictionary in src/i18n.ts, translates missing entries via
// DeepL, and rewrites the dictionary block in src/i18n.ts. Language switching
// at runtime stays 100% offline — everything is embedded.
//
// Key handling (the key never lands in source control):
//   set DEEPL_KEY=<your key>          (environment) or
//   put the key into .deepl-key       (gitignored)
// Free keys end with ":fx" and automatically use the api-free endpoint.
//
// Usage:
//   node scripts/deepl-translator.js           fill missing translations
//   node scripts/deepl-translator.js --check   only list missing entries
//   node scripts/deepl-translator.js --prune   also drop entries unused in code

import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';

const i18nPath = resolve('src/i18n.ts');
const START = '// DEEPL-BLOCK-START';
const END = '// DEEPL-BLOCK-END';
const PRUNE = process.argv.includes('--prune');
const CHECK = process.argv.includes('--check');

function fail(message) {
  console.error(message);
  process.exit(1);
}

function walk(dir, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (!full.includes('node_modules') && !full.includes('target')) walk(full, acc);
    } else if (/\.(ts|tsx)$/.test(entry) && full !== i18nPath) {
      acc.push(full);
    }
  }
  return acc;
}

function collectSourceStrings() {
  const strings = new Set();
  const pattern = /\b(?:t|tGlobal)\(\s*(["'])((?:\\.|(?!\1).)*)\1\s*\)/g;
  const pluralPattern =
    /\bpluralText\([^,]+,\s*"((?:\\.|[^"\\])*)"\s*,\s*"((?:\\.|[^"\\])*)"\s*\)/g;
  const unescape = (value) => value.replace(/\\(['"`\\])/g, '$1').replace(/\\n/g, '\n');
  for (const file of walk(resolve('src'))) {
    const raw = readFileSync(file, 'utf8');
    for (const match of raw.matchAll(pattern)) {
      strings.add(unescape(match[2]));
    }
    for (const match of raw.matchAll(pluralPattern)) {
      strings.add(unescape(match[1]));
      strings.add(unescape(match[2]));
    }
  }
  return [...strings].sort();
}

function parseDeDict(raw) {
  const block = raw.split(START)[1].split(END)[0];
  const dict = new Map();
  const pattern = /"((?:\\.|[^"\\])*)"\s*:\s*"((?:\\.|[^"\\])*)"/g;
  for (const match of block.matchAll(pattern)) {
    const key = JSON.parse(`"${match[1]}"`);
    const value = JSON.parse(`"${match[2]}"`);
    dict.set(key, value);
  }
  return dict;
}

function serializeDict(dict) {
  const lines = [...dict.entries()]
    .map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},`)
    .join('\n');
  return `${START}\n${lines}\n${END}`;
}

function keyForApi(key) {
  if (existsSync(resolve('.deepl-key'))) {
    return readFileSync(resolve('.deepl-key'), 'utf8').trim();
  }
  if (process.env.DEEPL_KEY) return process.env.DEEPL_KEY.trim();
  return null;
}

async function translateBatch(texts, key) {
  const endpoint = key.endsWith(':fx')
    ? 'https://api-free.deepl.com/v2/translate'
    : 'https://api.deepl.com/v2/translate';
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `DeepL-Auth-Key ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text: texts, target_lang: 'DE', source_lang: 'EN' }),
  });
  if (!response.ok) {
    fail(`DeepL request failed: ${response.status} ${response.statusText}`);
  }
  const data = await response.json();
  return data.translations.map((t) => t.text);
}

const raw = readFileSync(i18nPath, 'utf8');
if (!raw.includes(START) || !raw.includes(END)) {
  fail('i18n.ts is missing the DEEPL-BLOCK markers.');
}

const sourceStrings = collectSourceStrings();
const dict = parseDeDict(raw);

if (PRUNE) {
  const sourceSet = new Set(sourceStrings);
  for (const key of [...dict.keys()]) {
    if (!sourceSet.has(key)) dict.delete(key);
  }
}

const missing = sourceStrings.filter((s) => !dict.has(s) && s.trim().length > 0);

console.log(`Source strings: ${sourceStrings.length}`);
console.log(`Dictionary entries: ${dict.size}`);
console.log(`Missing translations: ${missing.length}`);

if (CHECK) {
  for (const text of missing) console.log(`  - ${JSON.stringify(text)}`);
  process.exit(0);
}

function writeDict() {
  const nextRaw = raw.replace(
    new RegExp(`${START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
    serializeDict(dict)
  );
  writeFileSync(i18nPath, nextRaw, 'utf8');
}

if (missing.length === 0) {
  if (PRUNE) {
    writeDict();
    console.log(`i18n.ts pruned — ${dict.size} hardcoded German entries.`);
  } else {
    console.log('Nothing to translate — dictionary is complete.');
  }
  process.exit(0);
}

const key = keyForApi();
if (!key) {
  fail('No DeepL key found. Set DEEPL_KEY or put the key into .deepl-key (gitignored).');
}

const batchSize = 40;
for (let i = 0; i < missing.length; i += batchSize) {
  const batch = missing.slice(i, i + batchSize);
  const translations = await translateBatch(batch, key);
  batch.forEach((text, index) => dict.set(text, translations[index]));
  console.log(`Translated ${Math.min(i + batchSize, missing.length)}/${missing.length}`);
}

writeDict();
console.log(`i18n.ts updated — ${dict.size} hardcoded German entries.`);
