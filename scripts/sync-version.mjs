import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

function fail(message) {
  console.error(message);
  process.exit(1);
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

function writeTextIfChanged(filePath, nextText) {
  const currentText = readFileSync(filePath, 'utf8');
  if (currentText === nextText) {
    return false;
  }

  writeFileSync(filePath, nextText, 'utf8');
  return true;
}

function writeJsonIfChanged(filePath, value) {
  const currentText = readFileSync(filePath, 'utf8');
  const eol = currentText.includes('\r\n') ? '\r\n' : '\n';
  let nextText = `${JSON.stringify(value, null, 2)}\n`;
  if (eol === '\r\n') {
    nextText = nextText.replace(/\n/g, '\r\n');
  }

  if (currentText === nextText) {
    return false;
  }

  writeFileSync(filePath, nextText, 'utf8');
  return true;
}

const version = process.argv[2] ?? process.env.VERSION;
if (!version) {
  fail('Missing version argument. Usage: node scripts/sync-version.mjs <version>');
}

if (!VERSION_PATTERN.test(version)) {
  fail(`Invalid version "${version}". Expected SemVer like 1.2.3 or 1.2.3-beta.1`);
}

const releaseNotesRel = `docs/releases/v${version}.md`;
if (!existsSync(resolve(releaseNotesRel))) {
  fail(`Missing release notes: ${releaseNotesRel}`);
}

const packageJsonPath = resolve('package.json');
const packageLockPath = resolve('package-lock.json');
const tauriConfigPath = resolve('src-tauri', 'tauri.conf.json');
const cargoTomlPath = resolve('src-tauri', 'Cargo.toml');
const cargoLockPath = resolve('src-tauri', 'Cargo.lock');
const changedFiles = [];

const packageJson = readJson(packageJsonPath);
packageJson.version = version;
if (writeJsonIfChanged(packageJsonPath, packageJson)) {
  changedFiles.push('package.json');
}

if (existsSync(packageLockPath)) {
  const packageLock = readJson(packageLockPath);
  packageLock.version = version;
  if (packageLock.packages && packageLock.packages['']) {
    packageLock.packages[''].version = version;
  }
  if (writeJsonIfChanged(packageLockPath, packageLock)) {
    changedFiles.push('package-lock.json');
  }
}

const tauriConfig = readJson(tauriConfigPath);
tauriConfig.version = version;
if (writeJsonIfChanged(tauriConfigPath, tauriConfig)) {
  changedFiles.push('src-tauri/tauri.conf.json');
}

const cargoToml = readFileSync(cargoTomlPath, 'utf8');
const packageVersionPattern = /(\[package\][\s\S]*?\nversion\s*=\s*")[^"]+(")/m;
if (!packageVersionPattern.test(cargoToml)) {
  fail('Could not find [package] version in src-tauri/Cargo.toml');
}

const updatedCargoToml = cargoToml.replace(packageVersionPattern, `$1${version}$2`);
if (writeTextIfChanged(cargoTomlPath, updatedCargoToml)) {
  changedFiles.push('src-tauri/Cargo.toml');
}

if (existsSync(cargoLockPath)) {
  const cargoLock = readFileSync(cargoLockPath, 'utf8');
  const lockVersionPattern =
    /(\[\[package\]\]\s*\nname = "FilmLogPro"\s*\nversion = ")[^"]+(")/;
  if (!lockVersionPattern.test(cargoLock)) {
    fail('Could not find FilmLogPro package version in src-tauri/Cargo.lock');
  }
  const updatedCargoLock = cargoLock.replace(lockVersionPattern, `$1${version}$2`);
  if (writeTextIfChanged(cargoLockPath, updatedCargoLock)) {
    changedFiles.push('src-tauri/Cargo.lock');
  }
}

const readmePath = resolve('README.md');
if (existsSync(readmePath)) {
  const readme = readFileSync(readmePath, 'utf8');
  const nextReadme = readme
    .replace(
      /\*\*Current release: v[^*]+\*\* — \[release notes\]\([^)]+\)/,
      `**Current release: v${version}** — [release notes](${releaseNotesRel})`
    )
    .replace(
      /- \[Release notes for v[^\]]+\]\([^)]+\)/,
      `- [Release notes for v${version}](${releaseNotesRel})`
    );
  if (writeTextIfChanged(readmePath, nextReadme)) {
    changedFiles.push('README.md');
  }
}

const historyPath = resolve('docs', 'HISTORY.md');
if (existsSync(historyPath)) {
  const history = readFileSync(historyPath, 'utf8');
  const nextHistory = history.replace(
    /- Current release notes: \[[^\]]+\]\([^)]+\)/,
    `- Current release notes: [releases/v${version}.md](releases/v${version}.md)`
  );
  if (writeTextIfChanged(historyPath, nextHistory)) {
    changedFiles.push('docs/HISTORY.md');
  }
}

console.log(`Synchronized project versions to ${version}`);
if (changedFiles.length > 0) {
  console.log(`Updated files: ${changedFiles.join(', ')}`);
} else {
  console.log('No file updates were needed.');
}
