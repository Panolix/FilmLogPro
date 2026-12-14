# FilmLogPro

[![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/License-CC_BY--NC--SA_4.0-blue.svg)](https://creativecommons.org/licenses/by-nc-sa/4.0/)
[![CI](https://github.com/Panolix/FilmLogPro/actions/workflows/ci.yml/badge.svg)](https://github.com/Panolix/FilmLogPro/actions/workflows/ci.yml)
![Platform](https://img.shields.io/badge/Platform-macOS%20%7C%20Windows%20%7C%20Linux-blue)
![Built with](https://img.shields.io/badge/Built%20with-Rust%20%7C%20Tauri%202%20%7C%20React-orange)

A local-first, privacy-focused darkroom logbook for film photographers: **Gear → Rolls → Frames**, with
a development log that learns from your own results (personal calibration), a chemistry & film-stock
inventory, and stats that close the loop — keeper rate, cost per keeper, rolls by stock.

Fully standalone: your vault, your machine, plain JSON files.

**Current release: v1.0.3** — see [Releases](https://github.com/Panolix/FilmLogPro/releases) and the
[v1.0.3 release notes](RELEASE_NOTES_v1.0.3.md).

## Why

You finish a roll, get scans back weeks later, and have no idea what you did. FilmLogPro is the
**desktop-side** workflow: log the roll when you load it, log the development when the tank is
agitating, link the folder where your scans live, add frames manually, rate and flag keepers,
archive the negatives — and let the app learn your personal development times from your own verdicts.

Field frame-by-frame logging is deliberately out of scope (that's the mobile apps' game);
FilmLogPro owns the post-scan archive workflow and leaves image editing to Lightroom and friends.

## Features

- **Vault system (local-first)** — choose a folder, everything is stored as plain JSON files
  (`Rolls\`, `Dev Sessions\`, `gear.json`, `chemistry.json`). No accounts, no cloud, fully
  portable. Scans are **referenced in place**, never copied: link a roll to its scan folder and
  reveal it in Explorer/Finder when you need it. A hidden `.filmlogpro\` folder holds rolling
  backups, pre-delete snapshots and any file that could not be read (quarantined instead of
  blocking the vault from opening).
- **Gear** — cameras & lenses with condition, serials, and a maintenance log (CLA, light seals,
  shutter tests, batteries).
- **Rolls** — one file per roll, lifecycle-driven: `loaded → shot → developed → scanned → archived`.
  Manual frame log with per-frame ★ ratings, ⚑ keepers, tags, notes and exposure overrides, plus a
  linked scan folder and optional XMP sidecars for Lightroom. Archive location (binder/page) so you
  can find the negatives again.
- **Darkroom** — one screen with **Sessions / Chemistry / Film stock** tabs:
  - **Sessions** — development sessions (a tank can hold several rolls), lab drop-offs tracked too,
    and a **calibration table**: the chart says 16:00, your negatives say otherwise — FilmLogPro
    shows your adjusted time per film/developer combo, built from your own result verdicts.
    Suggestions only, never applied automatically.
  - **Chemistry** — developers with capacity tracking auto-counted from dev sessions, and a
    shopping list.
  - **Film stock** — stock in the freezer/fridge with expiry, storage and low-stock status.
- **Stats** — rolls by stock, camera usage, keeper rate per camera, monthly activity, and estimated
  spend with **cost per keeper**.
- **Global search** — `Ctrl/Cmd+K` across rolls, frames, gear and sessions.
- **Backups, Trash & export/import** — manual vault backup, automatic daily/weekly backups,
  restorable Trash, full JSON bundle export and import, and CSV export of all rolls.

## Historical design mockups

`mockups/` contains the original pre-1.0 HTML design mockups and is kept for history only. Several
screens and features shown there (scan import, contact sheets, external suite integrations) were
later changed or removed. See [docs/HISTORY.md](docs/HISTORY.md#historical-design-mockups) for the
historical note.

## Installation

Ready-to-run installers are on the
[Releases](https://github.com/Panolix/FilmLogPro/releases) page. Asset availability varies by
release — check the assets list for that release before downloading. Windows releases ship a
per-user NSIS `.exe` installer only; releases that include macOS provide a `.dmg`, and releases
that include Linux provide `.deb`, `.rpm`, and `.AppImage` packages. Linux release builds use
Ubuntu 24.04 as the compatibility baseline so they remain usable on newer Ubuntu releases that
provide WebKitGTK 4.1.

### Windows: SmartScreen warning

Windows installers are not code-signed, so SmartScreen may warn about an unknown publisher.
Download only from this repository's Releases page and compare the installer's SHA-256 hash with
the release's `SHA256SUMS.txt`.

### macOS: "App is damaged"

The macOS build is not signed with a paid Apple Developer certificate, so Gatekeeper sometimes
refuses to open it. If that happens:

1. Move `FilmLogPro.app` from the `.dmg` into `/Applications`.
2. Open Terminal and run:

   ```bash
   xattr -cr /Applications/FilmLogPro.app
   ```

3. Open the app normally.

Without signing there isn't a nicer workaround; the command only removes the "downloaded from the
internet" flag.

## Building from Source

Prerequisites: Node.js 20.19+, Rust stable, [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
git clone https://github.com/Panolix/FilmLogPro.git
cd FilmLogPro
npm install
npm run tauri dev    # develop
npm run tauri build  # build installers for your platform
```

Releases are tag-driven. Sync versions across manifests with
`npm run sync:version <X.Y.Z>`, write the notes in `RELEASE_NOTES_vX.Y.Z.md`, then push a matching
annotated tag:

```bash
git tag -a vX.Y.Z -m "FilmLogPro vX.Y.Z"
git push origin vX.Y.Z
```

The Release workflow builds the Windows, macOS and Linux installers and attaches them to a draft
release. To build and package the canonical Windows installer locally:

```bash
npm run release:windows
```

This builds the per-user NSIS installer only and writes
`release-assets/FilmLogPro-<version>-windows-x64-setup.exe` together with
`release-assets/SHA256SUMS.txt` for uploading to a GitHub release. The installer detects and
migrates existing per-user installs from earlier publisher keys, cleans up legacy WiX/MSI installs,
keeps a Start Menu folder with app and Uninstall shortcuts, and does not produce an MSI so
duplicate per-machine/per-user installs cannot occur.

## Project Structure

```
FilmLogPro/
├── src/                  # React + TypeScript frontend
│   ├── components/       # screens & modals (gear, rolls, darkroom, stats, settings)
│   ├── store.ts          # zustand store — all app state & actions
│   ├── repo.ts           # typed wrappers over Rust vault commands
│   ├── feedback.ts       # in-app toast + confirmation queue
│   ├── stocks.ts         # built-in film stock definitions
│   └── App.css           # design system (near-black + film-amber, Inter)
├── public/fonts/         # bundled Inter variable font + OFL license
├── src-tauri/            # Rust backend (Tauri 2)
│   ├── src/lib.rs        # vault commands (path-confined JSON IO, trash, backup, export)
│   └── nsis/             # Windows installer template, upgrade hooks & legacy migration
├── scripts/              # sync-version, release-assets, deepl-translator
├── docs/HISTORY.md       # consolidated historical planning, handoff and mockup notes
├── mockups/              # historical pre-1.0 HTML design mockups (kept for history)
├── THIRD_PARTY_LICENSES.md # font/dependency licenses
└── .github/workflows/    # CI + tag-driven release pipeline (Win/macOS/Linux)
```

## Documentation

- [RELEASE_NOTES_v1.0.3.md](RELEASE_NOTES_v1.0.3.md) — current release notes
- [RELEASE_NOTES_v1.0.0.md](RELEASE_NOTES_v1.0.0.md) and older `RELEASE_NOTES_*.md` — historical release notes
- [docs/HISTORY.md](docs/HISTORY.md) — consolidated historical planning, handoff and mockup notes
- [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) — bundled font and dependency licenses

## License

**Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0)** — see [LICENSE](LICENSE).

**License text:** [human-readable summary](https://creativecommons.org/licenses/by-nc-sa/4.0/) · [full legal code](https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode.en) · [SPDX entry](https://spdx.org/licenses/CC-BY-NC-SA-4.0.html)

**Source-available, not open source.** You may use, fork, modify and share it
for non-commercial purposes, provided you credit **Panagiotis Smponias**, link
back to this repository, state what you changed, and license your version
under the same terms.

**Commercial use requires a paid license** — see [COMMERCIAL.md](COMMERCIAL.md).
Attribution, share-alike and trademark terms: [NOTICE](NOTICE).
Third-party components and font licenses: [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

## Author

**Panagiotis Smponias**
- GitHub: [@Panolix](https://github.com/Panolix)
- Website: [City Frame Photography](https://cityframe-photography.com)
