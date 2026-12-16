# Release Notes — FilmLogPro v0.1.0

First release of FilmLogPro — a local-first desktop logbook for film photographers.

## Highlights

- **Vault system** — choose a folder, everything lives there as plain JSON (`Rolls\`,
  `Dev Sessions\`, `gear.json`, `chemistry.json`). No accounts, no cloud, fully portable.
  Your scans stay where they are and are referenced in place.
- **Gear** — cameras & lenses with condition, serials, and a maintenance log
  (CLA, light seals, shutter tests, batteries).
- **Rolls** — lifecycle-driven logbook: `loaded → shot → developed → scanned → archived`.
  Contact-sheet filmstrip with your real scan thumbnails, per-frame ★ ratings,
  ⚑ keepers, tags and notes; roll exposure defaults with per-frame overrides;
  archive location (binder/page) so negatives can be found again.
- **Dev log** — development sessions (one tank, multiple rolls), lab drop-offs tracked too,
  per-roll result verdicts (dense / spot-on / thin), and a **calibration table** comparing
  the stock time against your own adjusted time — built from your verdicts, never applied
  automatically.
- **Chemistry & film stock** — freezer/fridge inventory with expiry, developer capacity
  tracking auto-counted from dev sessions, shopping list, dashboard alerts.
- **Stats** — keeper rate, average rating, rolls by stock, camera usage, monthly activity,
  and estimated spend with cost per keeper.
- **Global search** — `Ctrl/Cmd+K` across rolls, frames, gear and sessions.
- **Safety** — deletions go to a restorable Trash, one-click vault backup, full JSON bundle
  export, CSV of all rolls.
- **Personalization** — five accent colors, applied live and remembered.

## Platforms

- Windows (MSI)
- macOS (universal DMG — unsigned; right-click → Open on first launch)
- Linux (deb / rpm / AppImage)

## Known limitations

- Film stock list is built-in (16 stocks); no external database import yet.
- Light theme and compact density are scaffolded but not implemented.
- Lab development costs are not yet part of the spend estimate.
