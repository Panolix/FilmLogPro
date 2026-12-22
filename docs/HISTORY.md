# FilmLogPro — Historical Notes

> **Historical / superseded archive.** This file consolidates the earlier FilmLogPro planning log,
> status/handoff notes, audit follow-ups, and historical design-mockup notes. It describes
> intermediate states and features that were later removed or changed, and is kept for history
> only. For current behavior and release information, see [README](../README.md),
> [RELEASE_NOTES_v1.0.2.md](../RELEASE_NOTES_v1.0.2.md), and
> [THIRD_PARTY_LICENSES.md](../THIRD_PARTY_LICENSES.md).

## Timeline

- **October 2026 — foundations:** Tauri 2 + React/TypeScript desktop app with a local JSON vault
  (`Rolls/`, `Dev Sessions/`, `gear.json`, `chemistry.json`), Gear (cameras, lenses, maintenance),
  Rolls with manual frame logging, Dev sessions with personal calibration, Chemistry/Film stock
  inventory, Dashboard/Stats, English/German UI, command palette, JSON bundle export/import and CSV
  export.
- **v0.1.0:** first tagged release — Trash/restore and purge, roll exposure defaults, richer data
  safety and UI polish.
- **v0.2.0 – v0.5.1:** edit-everything flows, XMP sidecar export, rolling backups/restore,
  pre-delete snapshots, multi-vault switching, scheduled auto-backup, system theme, accessibility
  and modal focus trapping, write-queue coalescing, atomic vault writes, quarantine of corrupt JSON,
  and expanded frontend/Rust tests. This era also included a scan-import/thumbnail pipeline,
  frame lightbox, crop/rotate/bake editing and contact-sheet PDF export (all later removed).
- **v0.6.0 — scope reduction & reliability audit:** removed the scan/RAW thumbnail pipeline,
  crop/rotate/bake editor, lightbox, contact-sheet PDF export and their `image`/`base64`/`jspdf`
  dependencies; kept a lightweight scan-folder link with **Reveal** and optional **XMP sidecar
  export** for Lightroom. Merged Dev log + Chemistry into the **Darkroom** screen with
  Sessions / Chemistry / Film stock tabs, replaced native alerts/confirms with in-app feedback,
  added the React Error Boundary, and hardened vault loading, writes, bundle import and vault
  switching. Suite integrations (DarkroomPro, FilmGrainPro, City Frame) were removed; FilmLogPro
  became fully standalone.
- **v1.0.0 — stable release:** UI polish/design tokens, six-item sidebar, tabbed Darkroom,
  cross-platform reveal wording, busy states and reduced-motion support, and a cleaner release
  scope centered on manual frame logging, development calibration, chemistry/stock, backups and
  stats.
- **v1.0.1 — post-1.0 audit maintenance release:** validated bundles before backup, persisted roll
  notes on creation, started the auto-backup timer on first vault selection, flushed queued writes
  before crash reload, focused Cancel on danger confirms, typed frame exposure updates, added
  manual frame file-name input with blur-trimmed exposure fields, improved command-palette
  keyboard/ARIA behavior, fixed Dashboard/Stats/Chemistry/Rolls/DevLog edge cases, and cleaned up
  unused CSS/icons plus translations.
- **v1.0.2 — release hardening:** standardized Windows distribution on a per-user NSIS `.exe`
  only (no MSI), publisher `Panagiotis Smponias`, installer/uninstaller icon and license page,
  bundled license/font resources, Start Menu folder with app + Uninstall shortcuts, legacy `pano`
  registry and WiX/MSI migration hooks, standardized Windows release asset naming and
  `SHA256SUMS.txt`, local `npm run release:windows` packaging, and consolidated historical docs.
- **v1.0.3:** replaced the CSS-drawn in-app brand mark with the real FilmLogPro icon across the
  sidebar, Welcome and boot screens, and added the icon as the favicon.
- **v1.0.4:** refreshed the app icon with the new 35mm canister-and-leader artwork across the
  Tauri/Windows Store PNGs, macOS `.icns` (all 10 sizes) and Windows `.ico` set.
- **v1.0.5 — reliability, catalog & packaging:** fixed backup/trash restore edge cases, bundle
  import validation + rollback, write-queue retry/flush ordering, session field clearing,
  chemistry usage consistency and XMP sidecar safety; replaced the DeepL script with a static
  hardcoded German dictionary; added more film stocks including Kodak Vision3 (ECN-2);
  macOS is now Apple Silicon (arm64) only; Windows installer bundles the WebView2 offline
  installer; refreshed dependencies (Tauri 2.13.1, Vite 8, React 19.3, TypeScript 5.9) and
  added lint/quality gates.
- **v1.0.0 (reset):** baseline release after the version reset, with installer-only release assets.
- **v1.0.1:** roll expiry/storage/length and frame progress, film-stock reconciliation on
  load/delete/restore, per-roll lab costs, editable session roll lists, optional external backup
  folder, pre-delete snapshots for frame deletion, frontend vault validation/quarantine and
  bundle validation/schema version; dashboard expiry alerts and single-pass stats.
- **v1.0.6:** ad-hoc signs the macOS `.app` bundle during `tauri build` so downloaded
  DMGs have a valid bundle signature (fixes Gatekeeper reporting the app as damaged);
  README documents the first-launch "Open Anyway" step for the non-notarized build.

## Historical design mockups

The original pre-1.0 HTML design mockups were removed from the current tree (preserved in Git
history). They do not reflect the current v1.x UI or feature set: scan import, contact-sheet/lightbox
workflows, the old separate Dev log and Chemistry screens, and external DarkroomPro/FilmGrainPro/
City Frame integrations shown there were later removed or changed.

## Where to look instead

- Current user documentation: [README.md](../README.md)
- Current release notes: [RELEASE_NOTES_v1.0.1.md](../RELEASE_NOTES_v1.0.1.md)
- Older versioned release notes: [`docs/releases/`](releases/) (pre-reset `v0.1.0–v1.0.6` history; public release line starts at `v1.0.0` in the repository root)
- Third-party and font licenses: [THIRD_PARTY_LICENSES.md](../THIRD_PARTY_LICENSES.md)
- License, attribution and commercial terms: [LICENSE](../LICENSE), [NOTICE](../NOTICE),
  [COMMERCIAL.md](../COMMERCIAL.md), [CLA.md](../CLA.md)
