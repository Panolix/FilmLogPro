# FilmLogPro — Project Plan & Savelog

> Living document. Updated at every step. Sections: Vision / Architecture / Data model / Phases / Status log.
> Last updated: 2026-12-12 (v1.0.0 stable release — audit + UI polish)

---

## 1. Vision

A local-first desktop logbook for film photographers: **Gear → Rolls → Frames**, with a development
log that learns from your own results (personal calibration), a chemistry & film-stock inventory,
and stats that close the loop (cost per keeper, keeper rate).

- **Positioning**: desktop-first post-scan workflow (archive, rate, dev-log, stats, export).
  Field frame-logging is the mobile apps' territory (Pellica, Frames, Filmnotes…) — we do not
  compete there. **Standalone app** — per user decision, all suite integrations (DarkroomPro,
  FilmGrainPro, City Frame) were removed after being built; they can be re-added later.
- **Naming**: FilmLogPro (fits DarkroomPro / FilmGrainPro / TeacherPro family).
- **License**: CC BY-NC-SA 4.0 (family convention).
- **Author**: Panagiotis Smponias — cityframe-photography.com

## 2. Stack & Conventions (matching existing apps)

| Layer     | Choice                                           | Precedent     |
|-----------|--------------------------------------------------|---------------|
| Shell     | Tauri 2 (Rust backend)                           | TeacherPro, DarkroomPro |
| Frontend  | React 19 + TypeScript + Vite                     | TeacherPro    |
| State     | zustand                                          | TeacherPro    |
| Styling   | Vanilla CSS design system (near-black + film-amber #ffb366, Inter variable) | DarkroomPro / mockups |
| Data      | Local Vault folder of JSON files                 | TeacherPro vault pattern |
| Icons     | Lucide-style inline SVG (no icon font)           | —             |
| Releases  | Tag-driven GitHub Actions → Win/macOS/Linux      | TeacherPro release.yml |

Cross-platform targets: **Windows (MSI/NSIS), macOS (universal dmg), Linux (deb/rpm/AppImage)**
via `tauri-action` matrix — same as TeacherPro's release workflow.

## 3. Vault layout (local-first, portable)

```
<Vault>\
├── Rolls\<rollId>.json          one file per roll (frames inside)
├── Dev Sessions\<sessionId>.json one file per development session
├── gear.json                    { cameras, lenses, maintenance }
├── chemistry.json               { filmStock, chemistry, shoppingList }
├── Exports\                     exported bundles, CSV, year reports
├── Trash\                       safe-deleted files, restorable
└── .filmlogpro\                 backups + vault-side settings mirror
```

Rules (carried over from TeacherPro experience):
- Scans are **referenced in place** by path, never copied into the Vault (user keeps their library).
- All deletions go to `Trash\` first (restorable). Nothing is silently destroyed.
- Settings mirrored to `.filmlogpro\ui-settings.backup.json` for recovery after reinstalls.

## 4. Data model (v1)

- **Camera**: id, name, brand, format (135/120/…), mount, serial, condition, notes
- **Lens**: id, designation, mount, maxAperture, serial, condition, notes
- **MaintenanceEntry**: gearId, date, kind (CLA / light-seals / shutter-test / battery / other), details
- **FilmStock**: id, brand, name, process (bw / c41 / e6), boxIso, colorChip
  → sourced later from DarkroomPro `complete_database.json` (shared database)
- **Roll**: id, number, stockRef, ei, format, cameraId, lensId, dateLoaded, dateFinished,
  status (loaded → shot → developed → scanned → archived), pushStops, location, notes,
  dev { developer, dilution, tempC, time, agitation, sessionRef } | lab { labName },
  scanFolder, archive { binder, page }, frames[]
- **Frame**: index, fileName, rating (0–5), keeper, tags[], note, exposure (optional, roll-defaults approach)
- **DevSession**: id, date, kind (self / lab), developer, dilution, tempC, time, agitation,
  rolls[], results[{ rollId, verdict (dense / spot-on / thin / lab-ok), notes }], notes
  → calibration = derived view over sessions (stock time vs my time per film/developer combo)
- **ChemistryItem**: name, kind (bw-dev / color-kit / fixer / wetting / other), mixedDate, dilution,
  capacityRolls, usedRolls (auto-incremented from Dev sessions), status (active / watch / standby / empty)
- **FilmStockInventory**: stockRef, rollsLeft, expiry, storage (freezer / fridge / shelf)
- **ShoppingItem**: text, done

## 5. Phases

- [x] **Phase 0 — Concept & design**
  - Competitive audit (Pellica, Frames, Filmnotes, FilmFolio, analog.cafe, Analog Diary)
  - UI mockups (8 screens) in `mockups/` + 3 style variants → user picked original dark/amber style
  - Readability pass (contrast, weights, sizes), best-practice pass (icons+counts, Ctrl K,
    global search, lifecycle borders, keeper ⚑ vs rating ★, unexposed-frame states)
  - Logic audit: dedoubled search/spend/loaded-state, added archive location + import-scans flow
- [x] **Phase 1 — Scaffold & app shell** ← *current*
  - [x] package.json / vite / tsconfig / index.html
  - [x] src-tauri (Cargo, tauri.conf, capabilities, lib.rs with vault commands)
  - [x] App shell: sidebar + screen router + welcome/vault picker
  - [x] Design system CSS ported from mockups, Inter bundled locally
  - [x] `npm run build` (tsc + vite) green · `cargo check` green, 0 warnings
  - [x] git repo initialized (no commits yet — user commits when ready)
- [x] **Phase 2 — Vault system hardening**: settings persistence, backup command, trash/restore UI,
  vault stats, error surfaces ← *done*
  - [x] Settings persistence via plugin-store (vault path remembered across restarts)
  - [x] `backup_vault` command — copies all vault JSON into `.filmlogpro\backups\backup-<ts>\`
  - [x] Safe deletion via `trash_file` (restorable, timestamped)
  - [x] Trash browse/restore/purge UI in Settings (`list_trash` / `restore_from_trash` /
    `delete_permanent`; trash files carry their origin folder prefix so restore lands correctly)
  - [x] Scheduled automatic backups (daily/weekly, checked hourly at runtime and on vault open)
- [x] **Phase 3 — Gear module** ← *done*
  - [x] Cameras & lenses CRUD (add/edit modal forms, delete with confirmation)
  - [x] Maintenance log with typed entries (CLA / light seals / shutter test / battery / repair)
  - [x] Condition badges, empty states, sidebar gear count
  - [ ] "Loaded with" live state (needs rolls — Phase 4)
- [x] **Phase 4 — Rolls module** ← *done*
  - [x] Roll CRUD: one JSON per roll in `Rolls\`, sequential roll numbers
  - [x] Lifecycle: loaded → mark shot → log development (self recipe or lab) → import scans → archive
  - [x] Rolls grid with status filter chips + counts, film-stock color chips, lifecycle borders
  - [x] Roll detail: crumb + header chips, contact sheet filmstrip with real scan thumbnails
    (asset protocol, `convertFileSrc`, graceful fallback), frame selection
  - [x] Frame editing: rating ★ (click to set/clear), keeper ⚑ toggle, tags, note — autosaved per change
  - [x] Scan import: folder picker → `list_scan_files` (jpg/png/tif/webp/avif, sorted) → frames built
    in filename order; scans referenced in place
  - [x] Archive location (binder/page), delete-to-Trash
  - [x] Roll exposure defaults (open design decision resolved): roll-level aperture/shutter
    defaults set via "Exposure defaults…", shown as a header chip; per-frame override inputs
    in the frame panel show the default as placeholder
- [x] **Phase 5 — Dev log** ← *done*
  - [x] Session CRUD; one session can develop multiple rolls (batch)
  - [x] Self/lab sessions; self sessions write dev info onto rolls and mark them developed
  - [x] Per-roll verdicts (spot-on / dense / thin / lab-ok) at session time
  - [x] Calibration table: stock time vs my time + Δ% per film/developer combo, latest verdict
  - [x] Chemistry usage auto-incremented by developer-name match when sessions are logged
- [x] **Phase 6 — Chemistry** ← *done*
  - [x] Film stock inventory: stock, rolls left (± buttons), expiry, storage, status (OK/Low/Out)
  - [x] Chemistry items: kind, mixed date, dilution, capacity → progress bar, Active/Watch/Exhausted
  - [x] Shopping list with done-toggle
- [x] **Phase 7 — Dashboard & Stats live** ← *done*
  - [x] Dashboard: live stat cards, attention alerts (chemistry ≥75% capacity), active rolls, recent keepers
  - [x] Stats: totals, keeper rate, avg rating, rolls by stock, camera usage donut, keeper rate per
    camera, rolls per month (12-month buckets)
  - [x] Costs: price-per-roll on film stock + chemistry items; estimated film/dev spend and
    cost per keeper (lab prices pending)
- [x] **Phase 8 — Global search + Settings** ← *done*
  - [x] Ctrl/Cmd+K command palette: searches rolls, frames (tags/notes), gear, dev sessions;
    keyboard navigation (↑↓/Enter/Esc), grouped results, navigates everywhere
  - [x] Settings screen: vault path + contents + Reveal in Explorer, one-click backup,
    accent color picker (live CSS vars, persisted), theme/density scaffolding,
    scan-import preferences, Data export (JSON bundle via `export_bundle`, CSV via `save_text_file`),
    About
- [x] ~~**Phase 9 — Integrations**~~ — **removed at user decision; app is standalone**
  - Was fully implemented (DarkroomPro database parsing + stock-time auto-fill, app hand-offs,
    City Frame keeper export) and then removed in the same session. Nothing was committed to git,
    so the code is gone from the working tree — the status-log entries below document exactly how
    it worked, which is enough to rebuild it later if wanted (parse `films[].developers` combos
    from DarkroomPro's `complete_database.json`, dynamic stock registry, stock-time lookup).
- [x] **Phase 10 — Release pipeline** ← *done (v0.5.1 shipped)*
  - [x] scripts/sync-version.mjs (from TeacherPro) + `npm run sync:version`
  - [x] .github/workflows/release.yml — tag-driven, builds Windows MSI + macOS universal DMG +
    Linux deb/rpm/AppImage via tauri-action matrix
  - [x] .github/workflows/ci.yml — frontend build + cargo check on ubuntu/windows/macos
  - [x] README.md, LICENSE (CC BY-NC-SA 4.0)
  - [x] First tagged release v0.1.0 (user decision) + screenshots for README
  - [x] v0.1.0 tag pushed; Release workflow completed — all 3 platforms built (MSI, NSIS exe,
    universal DMG, deb, rpm, AppImage); draft release with 7 assets awaiting publish

- [x] **Phase 11 — v0.2: edit-everything + speed + safety** ← *done*
  - [x] A1 Edit roll (stock/camera/lens/EI/push/dates/location after creation)
  - [x] A2 Edit dev session (recipe + verdicts; syncs attached rolls)
  - [x] A3 Edit chemistry item + film-stock entry
  - [x] A4 Re-import scans preserves existing frame ratings (merge by filename)
  - [x] A5 Attach lenses to cameras (field + form + table column)
  - [x] B7 Keyboard rating flow (J/K or arrows, 1–5 rate, 0 clear, X keeper)
  - [x] B8 Frame lightbox (fullscreen, arrow navigation)
  - [x] C10 Backup list + restore UI
  - [x] C11 Snapshot gear/chemistry before destructive deletes (into Snapshots\)
  - [x] C12 Lab development cost in spend estimate
  - [x] D13 Own app icon (film-frame mark, full set via tauri icon)
  - [x] D14 CI runs cargo test, not just cargo check

- [x] **Phase 14 — v0.3: system theme, auto-backup, multi-vault, metadata** ← *done*
  - [x] Releases housekeeping: v0.1.0 draft deleted, v0.2.0 published live; v0.2.0 MSI
    downloaded to the user's Downloads folder; unused mockup style variants removed from repo
  - [x] Live app version in Settings via `getVersion()` (no more hardcoded strings)
  - [x] "System" theme option — follows OS light/dark live (media-query listener)
  - [x] Compact density mode (token-level spacing reductions, persisted)
  - [x] Scheduled auto-backup: Off/Daily/Weekly — on app start, backs up when the newest
    snapshot is older than the interval
  - [x] Multi-vault: "Switch vault…" lists recently opened vaults + folder picker; switching
    reloads all data and updates the recents list (current vault always untouched)
  - [x] Frame thumbnails in the Ctrl+K palette (roll and frame results)
  - [x] XMP sidecar export: "Write XMP sidecars" per roll — Adobe-standard .xmp next to each
    scan with rating (xmp:Rating), Keeper label, tags (dc:subject) and description; chosen over
    in-file EXIF editing because sidecars are lossless and cannot damage irreplaceable scans
  - [x] Settings layout: import-mode radio row restructured (full-width cards, no crushed labels)
  - Verified: `npm run build` green · `cargo test` 8/8 green

- [x] **Phase 15 — medium format + camera guard** ← *done*
  - [x] Cameras carry their film format (135/120/… via datalist input, was hardcoded 135)
  - [x] Roll form: Format select (135/120) that auto-follows the chosen camera's format
    (manual override allowed); createRoll stores it; shown on roll cards + roll detail
  - [x] One-roll-per-camera guard: a camera with a roll in status "loaded" cannot take another
    (create and edit paths; clear message telling which roll blocks)
  - [x] "Continue where you left off" dashboard card — dropped at user decision
  - [x] v0.3.0 tagged → installers building (medium format + camera guard included)
  - Verified: `npm run build` green · `cargo test` 8/8 green

- [x] **Phase 16 — scan-format reality pass** ← *done (user-corrected: scans are TIFF/DNG/RAW/JPEG/PNG, never WebP/AVIF)*
  - [x] Rust thumbnail pipeline: `frame_thumbnail` command decodes TIFF/JPEG/PNG/WebP via the
    `image` crate, resizes (Triangle filter), encodes JPEG, and caches to
    `.filmlogpro\thumbs\<hash>.jpg` (key = path + size + mtime + max side) — repeat opens instant
  - [x] Filmstrip cells, frame panel preview, lightbox and palette thumbnails all render through
    the Rust pipeline — TIFF scans now display correctly everywhere (the webview cannot decode TIFF)
  - [x] Contact-sheet PDF embeds TIFF scans via the pipeline; only DNG/RAW (no decodable preview)
    render as placeholders and are counted
  - [x] Import filter accepts DNG + camera RAW extensions (cr2/cr3/nef/arw/raf/orf/rw2/heic/heif);
    WebP/AVIF scan assumptions removed (that was website-brain — real scans never arrive as those)
  - [x] In-memory + on-disk thumbnail cache; test added (PNG → data URL, cache file created,
    garbage rejected) — 9 tests total
  - [x] v0.3.0 build cancelled, draft + tag deleted, fix committed (cf04ec5), v0.3.0 re-tagged →
    installers rebuilt with TIFF support
  - Verified: `npm run build` green · `cargo test` 9/9 green

- [x] **Phase 17 — v0.4: frame geometry, roll notes, bundle import, i18n** ← *done*
  - [x] Roll notes (edit modal + display on roll detail)
  - [x] Frame geometry (rotate 90° steps, horizontal mirror, crop rect drawn in the lightbox) —
    non-destructive, stored per frame, applied by the Rust thumbnail pipeline everywhere
    (filmstrip/panel/lightbox/palette/PDF), cache-keyed per geometry
  - [x] "Save corrected copy" — bakes rotation/mirror/crop into a full-resolution
    `<scan>-corrected.jpg` next to the original (original never modified)
  - [x] Bundle import — Settings → Data → Import… restores an exported JSON bundle with
    automatic pre-import backup (replaces rolls/sessions/gear/chemistry)
  - [x] 21 more built-in film stocks (37 total: Kentmere, Fomapan, Rollei, Lomography, Cinestill 50D, Vision3, Pro 400H, …)
  - [x] Stats extras: push/pull distribution + exposure-index distribution panels
  - [x] i18n: English/Deutsch language switch in Settings, persisted; t() wrapper with
    English-source-string dictionary; ALL screens wrapped (210 strings)
  - [x] scripts/deepl-translator.js — DeepL fills missing German entries at dev time
    (key via .deepl-key gitignored file or DEEPL_KEY env; runtime stays 100% offline hardcoded)
  - [x] All 210 strings wrapped; German dictionary complete (260 entries, hand-written —
    0 missing, verified by `deepl-translator.js --check`). The DeepL script remains as the
    workflow for translating FUTURE strings (key via .deepl-key gitignored file or DEEPL_KEY env;
    runtime stays 100% offline hardcoded)
  - Verified: `npm run build` green · `cargo test` 10/10 green

- [x] **Phase 18 — v0.5: reliability & polish pass** ← *done*
  - [x] Frontend write queue (`repo.ts`): per-file coalescing (`writeJsonQueued`), flush
    (`flushQueuedWrites`), optimistic store updates — rapid frame edits never interleave
  - [x] Atomic JSON writes in Rust: unique temp file + rename, temp cleanup on failure
  - [x] RAW/DNG embedded-JPEG previews: largest embedded preview carved out (FFD8…FFD9) and served
    through the normal thumbnail/cache pipeline (filmstrip, panel, lightbox, palette, PDF)
  - [x] Housekeeping: thumb cache pruned beyond 5000 files (oldest by mtime), backups capped at 10
  - [x] mtime in the thumbnail cache key; natural filename sort on scan import
  - [x] Camera busy guard moved into the store (create + edit) with translated message
  - [x] Calibration "adjusted" threshold now percentage-based (>5% of stock time, was raw seconds)
  - [x] `safe_join` rejects backslashes; bundle import trashes replaced files; export version = app version
  - [x] Frame merge preserves rating/keeper/tags/note/exposure/geometry on re-import
  - [x] i18n: translator now extracts `tGlobal(` too; prune no-op fixed; 404/404 strings translated,
    `--check` reports 0 missing; lightbox/contact-sheet sizes quantized to 1600
  - [x] Frontend tests: vitest for `calibration.ts` + `frames.ts` (17 tests); CI on `main` now runs
    `npm test` in addition to build + cargo test
  - Verified: `npm run build` green · `cargo test` 17/17 green · `npm test` 17/17 green ·
    `deepl-translator.js --check` 0 missing

- [x] **Phase 19 — placeholder & localization cleanup** ← *done*
  - [x] Removed the empty "Danger zone" settings row (was a future-feature placeholder)
  - [x] Gear maintenance table now shows translated labels instead of raw enum slugs
    (`cla` / `light-seals` / `shutter-test`); condition values translated for display only
  - [x] Global search uses the translated roll status instead of the raw slug; frame/camera/lens
    subtitles and the keyboard-hint footer translated
  - [x] Lab sessions capture a lab name (new field, add + edit) and no longer clobber a roll's
    existing lab name/cost; session rows show the lab name
  - [x] Stats: corrected stale "lab prices come later" note, translated empty state, localized
    month labels, translated camera fallback
  - [x] Wrapped remaining hardcoded UI strings (dashboard capacity alerts, "loaded" label,
    "Roll #"/"Frame" labels, image alt text, modal close label, save-error alerts, accent tooltips)
  - [x] `Snapshots/` moved under `.filmlogpro/snapshots/` and pruned to the 100 newest at vault open
  - [x] Roll numbers no longer reused after deleting the newest roll (Trash is consulted)
  - [x] Deleting a dev session now decrements the matching chemistry's used-roll count
  - [x] README/project plan: removed the "screenshots with the first release" placeholder and
    refreshed Phase 2 / Phase 10 checkboxes
  - Verified: `tsc` clean · `npm run build` green · `npm test` 17/17 · `cargo test` 19/19

- [x] **Phase 20 — data safety & hardening** ← *done*
  - [x] Tolerant vault loading: unreadable roll/session JSON is moved to `.filmlogpro/quarantine/`
    instead of aborting the load; gear/chemistry parse failures are quarantined and re-seeded; a
    dismissible banner lists affected files; a failed vault open shows the error on Welcome instead
    of silently looking like a fresh install
  - [x] Disk write failures surface in a persistent banner with Retry (the newest snapshot per file
    is kept); the queued writer retries instead of failing silently
  - [x] Single-instance plugin (a second launch focuses the existing window) and window-state plugin
    (size/position restored)
  - [x] App exit (Cmd+Q / `ExitRequested`) flushes queued writes via a Rust→JS event, with a 900 ms
    fallback exit
  - [x] Removed unused `tauri-plugin-fs` / `tauri-plugin-os`, disabled the unused asset protocol
    (`scope: "**"`), tightened CSP `img-src`
  - [x] File-writing commands enforce extension allowlists (CSV/JSON/TXT, PDF/JPG/PNG); the
    corrected-JPEG export refuses to overwrite the source
  - [x] Keyboard accessibility: role=button controls are focusable and Enter/Space operable; modals
    trap focus and restore it on close
  - [x] Deleting a roll prunes its id from dev sessions; deleting a self-dev session returns rolls to
    `shot` and clears the dangling dev ref
  - [x] Currency via `Intl` (German `12,50 €`), plural-aware counts, contact-sheet thumbnails
    preloaded 4-at-a-time
  - [x] Tests: store actions (numbering from Trash, lab name/cost preservation, session delete,
    roll delete pruning) + currency formatting — 24 frontend / 20 Rust
  - Verified: `tsc` clean · `npm run build` green · `npm test` 24/24 · `cargo test` 20/20 ·
    `cargo fmt --check` clean · `cargo clippy -D warnings` clean · `npm audit` 0

- [x] **Phase 12 — user-reported round 1** ← *done*
  - [x] Working light mode: token override block + filmstrip stays dark in light mode
    (contact-sheet-on-paper look); accent contrast handled (default amber swaps to a darker
    amber on light, custom accents kept); persisted in settings store
  - [x] Trash "Delete all (N)" button (`empty_trash` Rust command) with confirmation
  - [x] Contact-sheet PDF export per roll: A4 landscape, 4×3 frames per page, roll header
    (stock/EI/push/camera/lens/dates/dev/archive), per-frame rating + KEEPER labels, page numbers;
    JPEG/PNG embedded via `read_file_base64`, WebP/AVIF via canvas, TIFF frames get a
    "no preview" placeholder (counted and reported); saved through `save_base64_file`
  - Verified: `npm run build` green · `cargo test` 8/8 green

- [x] **Phase 13 — import modes + responsive pass** ← *done*
  - [x] "Copy into vault" implemented for real: `copy_scans_to_vault` Rust command duplicates
    chosen scans into `Vault\Scans\roll-XXX\`; Import modal branches on the selected mode and
    explains it; mode selection is interactive and persisted
  - [x] Responsive pass: main content centers on ultra-wide (max-width 1280 + auto margins),
    stat cards and filmstrip frames now use fluid auto-fit/auto-fill columns (no fixed 4/6
    counts), lost max-width media query restored (two-column layouts collapse below 1000px)
  - Verified: `npm run build` green · `cargo test` 8/8 green
  - Verified: `npm run build` green · `cargo test` 8/8 green after each chunk

## 6. Status log

### 2026-12-12 - v1.0.0 stable release
- 1.0 combines the 0.6.0 audit release with the 1.0 UI polish pass.
- Design system: tokenized type (11/12/13/14/16/22/26), spacing and radius scales; Inter preload;
  400/500/600 weight discipline; native `color-scheme`; overflow-safe tables and topbar.
- Navigation: six sidebar items in workflow order; Darkroom with keyboard-accessible
  Sessions / Chemistry / Film stock tabs; shopping list moved to Film stock.
- Settings: Vault + Appearance / Backup + Data + About; cross-platform “Reveal”; updated copy.
- Interaction: button size/icon variants, modal close + Esc hint, busy states for CSV/backup/trash,
  toast/confirm feedback throughout.
- Verification: 21 frontend tests, 14 Rust tests, tsc/Vite build, rustfmt, clippy, 0 missing
  translations.
- Known limitations recorded in `RELEASE_NOTES_v1.0.0.md`: unsigned installers, no auto-updater,
  no schema versioning, light theme not given a dedicated visual pass, no E2E/visual regression yet.

### 2026-12-12 - v0.6.0 audit release: strip mini-DAM, reliability & design tokens
- Removed the scan/RAW thumbnail, crop/rotate/bake and contact-sheet PDF subsystem together with
  `image`, `base64` and `jspdf`; rolls now use a lightweight scan-folder link + Reveal button.
  XMP sidecar export is kept for Lightroom metadata sync.
- Data safety: in-flight guard in the JSON write queue; quarantine only on corrupt JSON (transient
  I/O errors now fail loudly); parallel session roll updates; deleting a camera/lens clears its
  dangling references on rolls; empty-vault bundle import skips the backup; bundle import writes
  through the atomic JSON writer; `formatTime` no longer renders `1:60`.
- UI reliability: boot gate before Welcome, React Error Boundary, in-app toast queue and
  confirmation modal replacing all `window.alert` / `window.confirm` calls, command-palette frame
  focus, Rolls navigation reset, Dashboard alert keys and i18n fix.
- IA: Dev log + Chemistry merged into a single **Darkroom** screen with Sessions / Chemistry /
  Film stock tabs (sidebar down to 6 items); Settings trimmed (no density or scan-import mode).
- Design: near-black palette, WCAG-safe `--faint`, 7-step type scale, negative heading tracking,
  sticky topbar edge, ghost/active button states, 120 ms modal/palette motion with reduced-motion
  support, accent-aware `color-mix` borders with fallbacks.
- Verification: frontend 21 tests, Rust 14 tests, `tsc`/Vite build, `cargo fmt` and
  `cargo clippy -D warnings` all green.
- Version bumped to **0.6.0**; release notes in `RELEASE_NOTES_v0.6.0.md`.

### 2026-10-10 - Phase 1 complete - scaffold builds green
- Studied TeacherPro (stack, vault pattern, capabilities, release.yml) and DarkroomPro (CSS design
  language, bundled Inter); scaffolded the full Tauri 2 + React + TS project; vault commands in
  Rust; welcome → vault picker → shell; design system CSS ported from the approved mockups.
- `npm run build` (tsc strict + vite) green · `cargo check` green, 0 warnings.
- Environment notes: esbuild postinstall needs `npm install-scripts approve esbuild` on fresh
  clones; tauri commands must be plain `fn`, NOT `pub fn` (E0255 duplicate symbols).

### 2026-10-10 — App runs; Phase 2 (partial) + Phase 3 complete
- Fixed vite dev crash: `EBUSY` file-watch error on `src-tauri\target` — excluded `**/src-tauri/**`
  from the vite watcher (TeacherPro pattern). `npm run tauri dev` verified end-to-end on Windows.
- Gear module live: cameras/lenses CRUD, maintenance log, modal forms, condition badges, sidebar
  counts. `backup_vault` command added.

### 2026-10-10 — Phases 4–6 complete, Phase 7 partial
- Rust: added `list_scan_files`; asset protocol enabled (`protocol-asset` cargo feature required).
- Data layer: gear + rolls (one JSON per roll) + dev sessions + chemistry loaded at vault init.
- Built `stocks.ts`: 16 built-in film stocks with process/box-ISO/chip colors + B&W developer list.
- All screens live: Rolls (grid/filters), Roll detail (contact sheet, frame editing), Dev log
  (batch sessions + verdicts + calibration), Chemistry (inventory/capacity/shopping), Stats, Dashboard.
- Reminder (hit twice): tauri commands must be plain `fn` — `pub fn` breaks the command macro.

### 2026-10-10 — Phases 7–8 complete, Phase 10 pipeline in place
- Costs: `pricePerRoll` on film stock + chemistry items; Stats computes estimated spend and
  cost per keeper.
- Real Settings screen: vault info + reveal, one-click backup, live accent color picker,
  scan-import prefs, About; JSON bundle + CSV export (`export_bundle` / `save_text_file`).
- Ctrl/Cmd+K command palette (rolls/frames/gear/sessions) with keyboard navigation.
- Release pipeline: release.yml (Win/macOS/Linux matrix, tag-driven, sync-version.mjs), ci.yml
  (frontend + cargo check on 3 OS), README.md, LICENSE (CC BY-NC-SA 4.0).

### 2026-10-10 — Phase 9 complete — all phases implemented (later partially removed, see below)
- DarkroomPro database parsing in Rust (`read_darkroom_db`): films + developers + per-combo times
  (dilution/temp/push/pull); dynamic stock registry; stock-time auto-fill in the session form;
  app hand-offs; City Frame keeper export (`export_keepers` + metadata manifest).

### 2026-10-10 — FilmGrainPro & City Frame integrations removed (user decision)
- Kept DarkroomPro integration; removed FilmGrainPro hand-off and City Frame keeper export
  (`export_keepers` command, settings rows, roll-detail buttons, related types/store/repo code).

### 2026-10-10 — DarkroomPro integration also removed — FilmLogPro is now fully standalone
- Removed: `read_darkroom_db` + `launch_external_app` commands, Dk* types, Integrations state,
  dynamic stock registry + `allStocks()` + `lookupStockTime()`, session stock-time auto-fill
  (now a plain manual field), "Open in DarkroomPro" button, Settings Integrations panel.
- Calibration still works fully: the user types the stock time manually (from whichever chart
  they follow); my-time vs stock-time comparison and verdicts are unchanged.
- Note: removed code was never committed — if wanted again, rebuild using the Phase 9 sketch above.

### 2026-10-10 — v0.1.0 feature-complete
- Trash/restore: `trash_file` now prefixes trashed files with their origin folder
  (`Rolls__<id>.json`); new Rust commands `list_trash` / `restore_from_trash` / `delete_permanent`
  (path-validated); TrashModal in Settings → Data with restore + purge (unknown-origin files can
  only be purged).
- Roll exposure defaults: the open "where does frame exposure data come from" decision resolved
  with the roll-defaults approach — roll-level aperture/shutter defaults via "Exposure defaults…"
  (shown as a header chip), per-frame override inputs in the frame panel (defaults as placeholders).
- Draft RELEASE_NOTES_v0.1.0.md at repo root — the release workflow picks it up automatically as
  the release body when the v0.1.0 tag is pushed.
- Build status: `npm run build` green, `cargo check` green.
- Remaining before release: user commits + pushes `v0.1.0` tag (pipeline builds Win/macOS/Linux
  installers); screenshots for README; scheduled auto-backup (optional).

### 2026-10-10 — Phase 16 — scan-format reality pass (user correction)
- User corrected a wrong assumption: film scans arrive as TIFF/DNG/RAW/JPEG/PNG — WebP/AVIF was
  website-brain (cityframe serves those, scanners do not produce them).
- Consequence fixed: the webview cannot decode TIFF, so every image surface (filmstrip, panel,
  lightbox, palette, contact-sheet PDF) previously showed placeholders for TIFF scans. Now a Rust
  pipeline (image crate) decodes + resizes + JPEG-encodes with a content-hash disk cache under
  `.filmlogpro\thumbs\`; all surfaces consume `frame_thumbnail`. Import filter gained DNG and
  camera-RAW extensions and dropped webp/avif.
- v0.3.0 build cancelled mid-run, draft + tag deleted, fix pushed, v0.3.0 re-tagged so the
  installers actually handle real scans.
- Tests: 9/9 (added thumbnail generate/cache/reject-garbage test using the image crate).
- Build status: `npm run build` green, `cargo test` 9/9 green.

### 2026-10-10 — Phase 15 — medium format + camera guard, v0.3.0 tagged
- Camera format now a real field (datalist 135/120/110/Sheet); was hardcoded "135".
- Roll form: format select auto-follows the camera's format; override possible; stored per roll
  and displayed on cards + roll detail.
- Guard: one loaded roll per camera (create + edit), with a message naming the blocking roll.
- v0.3.0 committed (6618488), pushed, tagged — Release workflow queued.
- EXIF vs sidecars decision reaffirmed: XMP sidecars shipped in Phase 14; in-file EXIF embedding
  deliberately not implemented (mutates irreplaceable scans; JPEG-only via exif crates; sidecars
  are the lossless, tool-compatible standard). Revisit only on explicit user request.
- Build status: `npm run build` green, `cargo test` 8/8 green.

### 2026-10-10 — Phase 14 (v0.3) complete
- GitHub: v0.2.0 published live, v0.1.0 draft deleted, v0.2.0 MSI delivered to Downloads.
- Theme system extended to "system" (OS-following via matchMedia listener, StrictMode-safe).
- Density: compact mode via `[data-density='compact']` spacing tokens; Settings segmented control.
- Auto-backup scheduler: Off/Daily/Weekly; on bootstrap compares newest backup age against the
  interval and backs up silently.
- Multi-vault: `switchVault(path)` action + recents list (max 5) persisted in settings store;
  VaultSwitchModal in Settings; switching reloads all data and resets navigation.
- Palette: roll and frame results show scan thumbnails (asset protocol, on-error hidden).
- XMP sidecars: `write_xmp_sidecars` Rust command (.xmp-validated, parent-folder-checked);
  per-frame Adobe XMP with dc:description, dc:subject bag, xmp:Rating, xmp:Label "Keeper".
  Decision recorded: sidecars over in-file EXIF (lossless, non-destructive to scans).
- Settings import-mode row: radio cards now full-width on their own row (content-width flex bug).
- Version bumped to 0.3.0 across manifests via sync-version; Settings version now read live from
  the app binary.
- Build status: `npm run build` green, `cargo test` 8/8 green.

### 2026-10-10 — Phase 11 (v0.2) complete
- Edit-everything: rolls (RollFormModal gained edit mode incl. date finished), dev sessions
  (SessionEditModal: recipe fields + per-roll verdicts; self sessions re-stamp attached rolls),
  chemistry items and film-stock entries (edit modals with price fields).
- Scan re-import now merges by filename — ratings, keepers, tags, notes and exposure survive.
- Lenses can be attached to cameras (form select + table column).
- Keyboard rating in roll detail: J/K or ↑↓ move, 1–5 rate, 0 clear, X toggle keeper, Esc deselect
  (inactive while a modal is open or focus is in an input).
- Frame lightbox: click the preview (or zoom) → fullscreen with ←/→ navigation, rating/keeper readout.
- Backups: `list_backups` + `restore_backup` Rust commands; BackupsModal lists snapshots with date
  and file counts, restores with confirmation (additive restore — files not in the backup are kept).
- Safety snapshots: deleting a camera/lens/chemistry item first writes a full snapshot of the
  affected JSON into `Snapshots\` (unrecoverable edits are now recoverable by hand).
- Lab costs: lab branch of the dev modal takes a € cost; roll header chip shows it; Stats adds it
  to development spend.
- Own icon: 1024px film-frame mark drawn programmatically (amber frame + sprocket holes on black),
  full icon set generated via `tauri icon` (.ico/.icns/pngs + mobile).
- CI: `cargo check` step replaced with `cargo test`.
- Verified after each chunk: `npm run build` green, `cargo test` 8/8 green.
- Not committed yet — commit + push (and optionally tag v0.2.0) on user decision.

### 2026-10-10 — Phase 12 — user-reported round 1 complete
- Light mode implemented for real: `:root[data-theme='light']` token override; filmstrip remains
  dark in light mode (deliberate — contact sheet on paper); accent contrast: default amber is
  swapped for a darker light-mode amber, custom user accents are kept as-is; theme persisted and
  applied at bootstrap; Settings theme toggle now functional.
- Trash: `empty_trash` command + "Delete all (N)" button with confirmation.
- Contact-sheet PDF: new `jspdf` dependency; `save_base64_file` + `read_file_base64` Rust commands
  (base64 crate added); `src/utils/contactSheet.ts` builds A4-landscape sheets (4×3 grid) with roll
  metadata header and per-frame labels; TIFF not embeddable by jsPDF — those frames render as
  placeholders and the count is reported in the completion alert.
- Rust additions verified by `cargo test` (8/8); frontend `npm run build` green.
- Note: two PowerShell-encoded files were touched this round; on-disk UTF-8 verified clean.

### 2026-10-10 — Full verification pass
- Added a Rust test suite (8 tests, all passing) by extracting command logic into `*_at(&Path)`
  functions: vault seeding, JSON read/write roundtrip, path-traversal rejection (`../`, `..\\`,
  nested), trash → list → restore roundtrip with origin prefixes, trash collision naming,
  permanent delete, unknown-origin trash handling, backup copying, scan-file extension filtering.
- Fixed: restoring a roll/session from Trash now calls `reloadData()` so the UI reflects it
  immediately (previously required an app restart).
- Fixed: removed a pointless `invoke("get_vault")` leftover in `createRoll`.
- Audited Settings/RollDetail/DevLog wiring end-to-end; verified on-disk UTF-8 integrity of all
  touched files (earlier "garbled text" was console rendering only).
- Honest scaffolded-not-implemented list: Light theme, "Copy into vault" import mode, scheduled
  automatic backups, Danger-zone index rebuild. Everything else is functional.

### 2026-10-16 — Phase 18 (v0.5) — reliability & polish pass
- Frontend write race fixed for good: `src/repo.ts` now owns a per-file write queue
  (`writeJsonQueued` with 200–250 ms coalescing, `flushQueuedWrites` before delete/vault-switch/
  backup/bundle-import). The store applies optimistic updates and queues the write; rapid frame
  edits collapse into a single disk write.
- Rust writes are atomic (unique `json.<uuid>.tmp` + rename; temp cleaned up if the write fails) —
  no more torn roll files on crash.
- RAW/DNG reality solved: `extract_embedded_jpeg` carves the largest embedded JPEG (FFD8…FFD9) out
  of a RAW container and feeds it through the regular thumbnail pipeline — real previews instead of
  placeholders everywhere, including the contact-sheet PDF. Verified with a generated DNG test file.
- Housekeeping automated: thumbnails pruned beyond 5000 files (oldest by mtime, cache key now
  includes mtime), backups capped at the 10 newest; both covered by tests.
- Fixes: natural sort for scan filenames (img2 < img10); calibration "adjusted" count is now
  percentage-based (>5% of stock time — the old raw-seconds check flagged long dev times wrongly);
  camera-busy guard centralized in the store (translated error); bundle import moves replaced files
  to Trash instead of deleting; `safe_join` rejects backslash paths; `importScans` merges frames
  per filename and preserves ratings/keepers/tags/notes/exposure/geometry.
- i18n: `deepl-translator.js` now also extracts `tGlobal(` strings (status/verdict/label helpers),
  its `--prune` no longer silently skips when nothing is missing, and the dictionary is back to
  404/404 with 0 missing — hand-written German for all new keys. Extractor unescaping verified
  against backslash-containing keys.
- Frontend tests introduced: vitest (`npm test`) with `calibration.test.ts` (parse/format/percent
  threshold) and `frames.test.ts` (merge semantics) — 17 tests. CI now runs on `main` pushes and
  includes `npm test`.
- Verified: `tsc` clean · `npm run build` green · `cargo test` 17/17 · `npm test` 17/17 ·
  `deepl-translator.js --check` → 0 missing.
- Known benign: two overlapping drains can write the same snapshot twice (idempotent content,
  atomic rename) — optimization deferred.

### 2026-10-27 — Phase 19 — placeholder & localization cleanup

- Removed the empty Settings "Danger zone" row (a "lands in a later phase" placeholder with no
  control behind it).
- Display fixes: maintenance records show translated labels instead of raw enum slugs; global
  search shows the translated roll status; gear condition values are translated for display while
  the stored values stay stable.
- Lab workflow: dev-log lab sessions take a lab name (add + edit) instead of hardcoding `"Lab"`,
  and applying a lab session preserves a roll's previously entered lab name and cost.
- Localization: wrapped the remaining hardcoded UI strings (dashboard alerts, `"loaded"`,
  `"Roll #"`, `"Frame"`, image `alt`, modal close label, save-error alerts, accent swatches, stats
  empty state/fallbacks/month labels) and added German for all new keys.
- Housekeeping: pre-delete snapshots now live in `.filmlogpro/snapshots/` and are pruned to the 100
  newest at vault open (new Rust test); roll numbers consult Trash so numbers are not reused after
  deleting the newest roll; deleting a dev session decrements the matching chemistry's used count.
- Docs: README screenshot/vault-layout wording fixed; Phase 2 and Phase 10 checkboxes corrected.
- Verified: `tsc` clean · `npm run build` green · `npm test` 17/17 · `cargo test` 19/19 ·
  `deepl-translator.js --check` 0 missing.
- Follow-up pass: comma-separated tag entry fixed (draft-then-commit field; typing `a, b` no longer
  eats the separator), search results translate session verdicts, "bake corrected JPEG" refuses to
  overwrite the source scan, queued writes are flushed before the window closes, and chemistry
  used-roll counts follow developer changes when a session is edited.
- Contact-sheet header metadata now wraps instead of running off the page; restoring a backup
  first snapshots the current vault (so an accidental restore can itself be undone) and reloads
  the in-memory state instead of leaving stale data on screen.
- Tooling: `cargo fmt --check` + `cargo clippy -D warnings` added to CI (codebase is clean);
  `npm audit fix` bumped transitive `dompurify` (critical advisory, not reachable from our jsPDF
  usage, but fixed anyway) — `npm audit` reports 0 vulnerabilities.
- Verified after follow-up: `tsc` clean · `npm run build` green · `npm test` 17/17 ·
  `cargo test` 19/19 · `cargo fmt --check` clean · `cargo clippy -D warnings` clean.

### 2026-10-27 — Phase 20 — data safety & hardening

- Vault loading no longer aborts on a single bad JSON file: bad rolls/sessions and unreadable
  gear/chemistry are moved to `.filmlogpro/quarantine/`, the rest loads, and a banner names the
  quarantined files. A vault that cannot open at all now reports the error on the Welcome screen.
- Failed disk writes raise a persistent banner with Retry instead of only logging to the console;
  the last snapshot per file is retained for retry.
- Desktop hardening: single-instance guard, window size/position persistence, app-exit flush
  (event-driven with timeout fallback), unused fs/os plugins removed, asset protocol disabled and
  CSP narrowed, extension allowlists on file-writing commands, source-overwrite guard on bake.
- Accessibility: clickable role=button controls are keyboard-operable (Enter/Space) and pressed
  states are exposed; modals trap Tab and restore focus.
- Data consistency: deleting a roll prunes session references; deleting a self-dev session reverts
  its rolls to `shot` and clears the dangling dev ref; session edits move chemistry usage between
  developers.
- Formatting/UX: Intl currency (German comma/€ suffix), plural-aware counts, parallel contact-sheet
  thumbnails (4 at a time), backup restore reloads state and takes an automatic pre-restore snapshot.
- Tests: frontend 24 (added store actions + currency), Rust 20 (added quarantine + restore snapshot).
- Verified: `tsc` clean · `npm run build` green · `npm test` 24/24 · `cargo test` 20/20 ·
  `cargo fmt --check` · `cargo clippy -D warnings` · `npm audit` 0 vulnerabilities.
