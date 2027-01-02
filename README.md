# FilmLogPro

<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="120" alt="FilmLogPro icon">
</p>

FilmLogPro is a local-first darkroom logbook for film photographers. It keeps your gear, rolls, frame notes, development sessions, chemistry and film stock in a folder you choose, and turns your own results into development-time suggestions.

Everything is stored as plain JSON on your machine: no account, cloud or subscription.

[![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/License-CC_BY--NC--SA_4.0-blue.svg)](https://creativecommons.org/licenses/by-nc-sa/4.0/)
[![CI](https://github.com/Panolix/FilmLogPro/actions/workflows/ci.yml/badge.svg)](https://github.com/Panolix/FilmLogPro/actions/workflows/ci.yml)
![Platform](https://img.shields.io/badge/Platform-macOS%20%7C%20Windows%20%7C%20Linux-blue)

**Current release: v1.3.2** — [release notes](docs/releases/v1.3.2.md) · [all releases](https://github.com/Panolix/FilmLogPro/releases)

## Screenshots

![FilmLogPro dashboard](docs/screenshots/dashboard.webp)

**Dashboard** — vault totals for rolls, rolls loaded in cameras, rolls awaiting development and keeper rate, attention items for expiring film stock and chemistry capacity, active rolls with status pills, and recent keepers.

<table align="center">
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/rolls.webp" alt="FilmLogPro Rolls screen showing a grid of roll cards with stock, camera, status, frame counts and keeper counts" width="100%"><br>
      <b>Rolls</b><br>
      <sub>Filter by lifecycle status (loaded, shot, developed, scanned, archived) and see stock, camera, format, location and keeper counts on every roll card.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/darkroom.webp" alt="FilmLogPro Darkroom sessions view with a calibration table and development session cards" width="100%"><br>
      <b>Darkroom &amp; calibration</b><br>
      <sub>Development sessions, multi-roll tanks and lab drop-offs, plus a personal calibration table built from your own result verdicts.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/chemistry.webp" alt="FilmLogPro chemistry inventory tracking developer capacity and shelf-life warnings" width="100%"><br>
      <b>Chemistry &amp; film stock</b><br>
      <sub>Track mixed chemistry, capacity used, shelf-life notes and warnings, alongside the film stock inventory.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/stats.webp" alt="FilmLogPro Stats screen showing rolls by film stock, camera usage donut, keeper rate and estimated spend" width="100%"><br>
      <b>Stats</b><br>
      <sub>Rolls by film stock, camera usage, keeper rate per camera, costs and cost per keeper — derived from the vault without re-entering anything.</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/gear.webp" width="560" alt="FilmLogPro Gear screen showing camera cards and a lens table with mount, aperture and condition">
</p>

**Gear** — cameras and lenses with serials, condition notes, maintenance history and the lens attached to each camera.

*(Screenshots use a fictional demo vault with 12 rolls, six development sessions, four cameras and four lenses.)*

## Features

- **Local vault.** Plain JSON files in a folder of your choice (`Rolls/`, `Dev Sessions/`, `gear.json`, `chemistry.json`). Scans are referenced in place, never copied, with optional XMP sidecars for Lightroom. A hidden `.filmlogpro/` folder holds rolling backups, pre-delete snapshots and quarantined unreadable files.
- **English and German interface.** Switch language in Settings; translations are embedded and nothing is fetched.
- **Gear.** Cameras and lenses with condition, serials and a maintenance log (CLA, light seals, shutter tests, batteries).
- **Rolls.** Lifecycle from `loaded` to `archived`; optional expiry date, storage location (a roll in the freezer pauses expiry warnings) and roll length with frame progress; manual frame log with ratings, keeper flags, tags, notes, exposure overrides, a linked scan folder and negative archive location.
- **Darkroom.** Development sessions (multi-roll tanks, lab drop-offs and per-roll lab costs), a personal calibration table built from your own result verdicts, developer capacity tracking with a shopping list, and film-stock inventory with expiry and low-stock status. Loading a roll takes one from tracked stock; deleting it puts one back.
- **Stats and search.** Rolls by stock, camera usage, keeper rate per camera, monthly activity, estimated spend and cost per keeper; `Ctrl/Cmd+K` search across rolls, frames, gear, sessions, chemistry and film stock.
- **Backups and export.** Manual and scheduled backups (including an optional external backup folder outside the vault), restorable trash, JSON bundle import/export and CSV export.

## Installation

Installers are available on the [Releases](https://github.com/Panolix/FilmLogPro/releases) page:

| Platform | Installer |
| --- | --- |
| Windows x64 | `FilmLogPro-<version>-windows-x64-setup.exe` — per-user Inno Setup wizard; includes the WebView2 offline runtime |
| macOS (Apple Silicon) | `FilmLogPro-<version>-macos-arm64.dmg` |
| Linux x64 (Debian/Ubuntu) | `FilmLogPro-<version>-linux-amd64.deb` |

On Linux, install the package with:

```bash
sudo apt install ./FilmLogPro-<version>-linux-amd64.deb
```

> **macOS:** FilmLogPro requires Apple Silicon (M-series / arm64). Intel Macs are not supported.

Everything needed to run is bundled in the installer: the compiled app, frontend bundle, Inter font, icons, license documents and, on Windows, the WebView2 offline installer. FilmLogPro does not download models, weights or other files at runtime, and no Node.js or Rust toolchain is needed on the target machine.

> **Unsigned builds.** Windows SmartScreen may warn about an unknown publisher; choose **More info → Run anyway** if you downloaded the installer from this repository. The macOS app bundle is ad-hoc signed (so Gatekeeper will not report it as damaged) but not notarized. On first launch, allow it via **System Settings → Privacy & Security → Open Anyway** (or right-click the app → **Open**). Terminal alternative: `xattr -cr /Applications/FilmLogPro.app`.

## Build from source

Requires Node.js 20.19+, a recent stable Rust toolchain and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/). On macOS, only Apple Silicon (arm64) builds are supported.

```bash
git clone https://github.com/Panolix/FilmLogPro.git
cd FilmLogPro
npm install
npm run tauri dev     # development
npm run tauri build   # platform bundles in src-tauri/target/release/bundle/
```

The canonical Windows installer can be packaged locally with `npm run release:windows`.

## Contributing

Bug reports and pull requests are welcome. Please review [NOTICE](NOTICE) and [CLA.md](CLA.md) before opening a PR (outside contributions require agreeing to the CLA so commercial licensing remains possible).

Before submitting changes, run the same checks CI enforces:

```bash
npm run lint
npm test
npm run build
(cd src-tauri && cargo fmt --check && cargo clippy --locked --all-targets -- -D warnings && cargo test --locked)
```

## Documentation

- [Release notes for v1.3.2](docs/releases/v1.3.2.md) · [all releases](https://github.com/Panolix/FilmLogPro/releases)
- [Historical notes](docs/HISTORY.md)
- [Third-party licenses](THIRD_PARTY_LICENSES.md)

## License

FilmLogPro is licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) — see [LICENSE](LICENSE). It is source-available, not open source: you may use, modify and share it for non-commercial purposes with attribution to **Panagiotis Smponias**, a link back to this repository, a note of your changes and the same license. Commercial use requires a paid license — see [COMMERCIAL.md](COMMERCIAL.md). See [NOTICE](NOTICE) for attribution and trademark terms.

Made by Panagiotis Smponias · [@Panolix](https://github.com/Panolix) · [cityframe-photography.com](https://cityframe-photography.com)
