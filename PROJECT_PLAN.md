# FilmLogPro — Project Plan & Savelog

> Living document. Updated at every step. Sections: Vision / Architecture / Data model / Phases / Status log.
> Last updated: 2026-10-10 (v0.1.0 feature-complete: trash/restore, exposure defaults, release notes draft)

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
- **License**: CC BY-NC 4.0 (family convention).
- **Author**: Panagiotis Smponias — cityframe-photography.com

## 2. Stack & Conventions (matching existing apps)

| Layer     | Choice                                           | Precedent     |
|-----------|--------------------------------------------------|---------------|
| Shell     | Tauri 2 (Rust backend)                           | TeacherPro, DarkroomPro |
| Frontend  | React 19 + TypeScript + Vite                     | TeacherPro    |
| State     | zustand                                          | TeacherPro    |
| Styling   | Vanilla CSS design system (black + film-amber #ffb366, Inter variable) | DarkroomPro / mockups |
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
├── Exports\                     contact sheets, CSV, year reports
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
- [ ] **Phase 2 — Vault system hardening**: settings persistence, backup command, trash/restore UI,
  vault stats, error surfaces
  - [x] Settings persistence via plugin-store (vault path remembered across restarts)
  - [x] `backup_vault` command — copies all vault JSON into `.filmlogpro\backups\backup-<ts>\`
  - [x] Safe deletion via `trash_file` (restorable, timestamped)
  - [x] Trash browse/restore/purge UI in Settings (`list_trash` / `restore_from_trash` /
    `delete_permanent`; trash files carry their origin folder prefix so restore lands correctly)
  - [ ] Scheduled automatic backups (toggle exists, scheduler not implemented)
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
- [ ] **Phase 10 — Release pipeline** ← *pipeline in place, first release pending*
  - [x] scripts/sync-version.mjs (from TeacherPro) + `npm run sync:version`
  - [x] .github/workflows/release.yml — tag-driven, builds Windows MSI + macOS universal DMG +
    Linux deb/rpm/AppImage via tauri-action matrix
  - [x] .github/workflows/ci.yml — frontend build + cargo check on ubuntu/windows/macos
  - [x] README.md, LICENSE (CC BY-NC 4.0)
  - [ ] First tagged release v0.1.0 (user decision) + screenshots for README

## 6. Status log

### 2026-10-10 — Phase 1 complete — scaffold builds green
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
  (frontend + cargo check on 3 OS), README.md, LICENSE (CC BY-NC 4.0).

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
