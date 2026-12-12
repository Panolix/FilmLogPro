# FilmLogPro

A local-first desktop logbook for film photographers: **Gear → Rolls → Frames**, with a development
log that learns from your own results (personal calibration), a chemistry & film-stock inventory,
and stats that close the loop — keeper rate, cost per keeper, rolls by stock.

Fully standalone: your vault, your machine, plain JSON files.

**Version 1.0 is the first stable release.**

![Platform Support](https://img.shields.io/badge/Platform-macOS%20%7C%20Windows%20%7C%20Linux-blue)
[![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/License-CC_BY--NC--SA_4.0-blue.svg)](https://creativecommons.org/licenses/by-nc-sa/4.0/)
![Built with](https://img.shields.io/badge/Built%20with-Rust%20%7C%20Tauri%202%20%7C%20React-orange)

## Why

You finish a roll, get scans back weeks later, and have no idea what you did. FilmLogPro is the
**desktop-side** workflow: log the roll when you load it, log the development when the tank is
agitating, link the folder where your scans live, rate and flag keepers, archive the negatives —
and let the app learn your personal development times from your own verdicts.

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
  Frame log with per-frame ★ ratings, ⚑ keepers, tags, notes and exposure overrides, plus a linked
  scan folder and optional XMP sidecars for Lightroom. Archive location (binder/page) so you can
  find the negatives again.
- **Dev log** — sessions (a tank can hold several rolls), lab drop-offs tracked too, and a
  **calibration table**: the chart says 16:00, your negatives say otherwise — FilmLogPro shows your
  adjusted time per film/developer combo, built from your own result verdicts. Suggestions only,
  never applied automatically.
- **Chemistry** — film stock in the freezer/fridge with expiry, developers with capacity tracking
  auto-counted from dev sessions, and a shopping list.
- **Stats** — rolls by stock, camera usage, keeper rate per camera, monthly activity, and estimated
  spend with **cost per keeper**.
- **Global search** — `Ctrl/Cmd+K` across rolls, frames, gear and sessions.
- **Backups & export** — one-click vault backup, full JSON bundle export, CSV of all rolls.

## Screenshots

See `mockups/` for the approved HTML design mockups.

## Building from Source

Prerequisites: Node.js 20+, Rust stable, [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
git clone https://github.com/Panolix/FilmLogPro.git
cd FilmLogPro
npm install
npm run tauri dev    # develop
npm run tauri build  # build installers for your platform
```

Releases are built automatically for Windows (MSI), macOS (universal DMG) and Linux
(deb/rpm/AppImage) by pushing a `v*` tag — versions are synchronized across
`package.json`, `package-lock.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`
via `scripts/sync-version.mjs`.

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
├── src-tauri/            # Rust backend (Tauri 2)
│   └── src/lib.rs        # vault commands (path-confined JSON IO, trash, backup, export)
├── mockups/              # approved HTML design mockups
├── PROJECT_PLAN.md       # the living savelog: planning, phases, status
└── .github/workflows/    # CI + tag-driven release pipeline (Win/macOS/Linux)
```

## License

**Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0)** — see [LICENSE](LICENSE).

**License text:** [human-readable summary](https://creativecommons.org/licenses/by-nc-sa/4.0/) · [full legal code](https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode.en) · [SPDX entry](https://spdx.org/licenses/CC-BY-NC-SA-4.0.html)

**Source-available, not open source.** You may use, fork, modify and share it
for non-commercial purposes, provided you credit **Panagiotis Smponias**, link
back to this repository, state what you changed, and license your version
under the same terms.

**Commercial use requires a paid license** — see [COMMERCIAL.md](COMMERCIAL.md).
Attribution, share-alike and trademark terms: [NOTICE](NOTICE).

## Author

**Panagiotis Smponias**
- GitHub: [@Panolix](https://github.com/Panolix)
- Website: [City Frame Photography](https://cityframe-photography.com)
