# Release Notes — FilmLogPro v0.2.0

Second release — edit-everything, speed, safety nets, and light mode.

## New

- **Edit everything** — rolls (film stock, camera, lens, EI, push/pull, dates, location),
  development sessions (recipes and per-roll verdicts, with re-sync to the attached rolls),
  chemistry items and film-stock entries. Mistakes are no longer dead ends.
- **Keyboard rating flow** — in roll detail: `J`/`K` or `↑`/`↓` to move between frames,
  `1`–`5` to rate, `0` clears, `X` toggles keeper, `Esc` deselects. Rate a full roll in under a minute.
- **Frame lightbox** — click a frame preview for a fullscreen view with `←`/`→` navigation.
- **Contact-sheet PDF** — one click per roll: A4 landscape, roll metadata header, 12 frames per
  page with ratings and keeper labels, page numbers. TIFF scans render as placeholders (JPEG,
  PNG, WebP and AVIF are embedded).
- **Light mode** — full token-level theme with a darker amber accent; the filmstrip stays dark
  in light mode, like a contact sheet on paper. Theme and accent persist across restarts.
- **Backup restore** — Settings lists every vault snapshot with date and file counts; restore
  with confirmation (additive restore, scans untouched).
- **Trash "Delete all"** — purge the whole Trash with one confirmed click.
- **"Copy into vault" import mode** — scans are duplicated into `Vault\Scans\roll-XXX\` for a
  fully self-contained vault (reference mode stays the default).
- **Snapshots before destructive deletes** — deleting a camera, lens or chemistry item first
  writes a full JSON snapshot into `Snapshots\`.
- **Lens attachment** — assign lenses to camera bodies; shown in the gear table.
- **Lab development costs** — optional € cost per lab-developed roll, included in the spend
  estimate and cost-per-keeper.
- **Scan re-import keeps ratings** — re-importing merges by filename; ratings, keepers, tags,
  notes and exposure survive.
- **Responsive pass** — content centers on ultra-wide displays; stat cards and contact sheets
  reflow fluidly with window width.
- **Own app icon** — film-frame mark replacing the placeholder set.

## Fixes

- Restoring from Trash now refreshes the UI immediately.
- Settings layout no longer crushes long labels (import-mode row).
- CI now runs the Rust test suite (8 tests) on every push, across all three platforms.

## Platforms

- Windows (MSI / NSIS setup)
- macOS (universal DMG — unsigned; right-click → Open on first launch)
- Linux (deb / rpm / AppImage)
