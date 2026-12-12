# Release Notes — FilmLogPro v1.0.0

FilmLogPro 1.0 is the stable release of the local-first analog photography logbook. It combines
the v0.6.0 audit release with the 1.0 UI polish pass: a leaner scope, stronger data safety, and a
more consistent, easier-to-navigate desktop interface.

## Highlights

- **Focused scope** — the built-in scan thumbnail pipeline, crop/rotate/bake editor, lightbox and
  contact-sheet PDF export are gone. Rolls link to a scan folder with **Reveal**, and optional
  **XMP sidecar export** keeps Lightroom metadata in sync. Frames can be added manually for
  ratings, keepers, tags, notes and exposure overrides.
- **Smaller installers** — dropped `image`, `base64` and `jspdf`; the frontend bundle and platform
  installers are noticeably leaner.
- **Data safety** — fixed the JSON write-queue race, restricted quarantine to genuinely corrupt
  JSON, parallelized session roll updates, cleared dangling gear references, made bundle import
  atomic, skipped empty-vault backup failures, and rolled the backend back if a vault switch fails.
- **Crash resilience** — React Error Boundary, boot gate before Welcome, in-app toast notifications
  and confirmation dialogs replacing all native alert/confirm prompts.
- **Darkroom** — Dev log + Chemistry are now one screen with **Sessions / Chemistry / Film stock**
  tabs, keyboard-accessible tab semantics, tab-local stats, and a shopping list alongside stock.
- **Navigation** — six sidebar items in workflow order: Dashboard, Rolls, Darkroom, Gear, Stats,
  Settings. Count badges include explicit units for screen readers and tooltips.
- **Settings** — Vault and Appearance on the left; Backup, Data and About on the right. Backup is a
  first-class section, and cross-platform “Reveal” replaces the Windows-only wording.
- **Design system** — tokenized type, spacing and radius scales; Inter preloaded; disciplined
  400/500/600 weights; tighter heading line-heights; native controls follow the theme; wide tables
  scroll instead of clipping; long topbar content truncates or wraps cleanly.
- **Interaction polish** — button size/icon variants, clear modal close control with an Esc hint,
  busy states for CSV/backup/trash operations, reduced-motion support.

## Verification

- 21 frontend tests, 14 Rust tests
- `tsc` + Vite production build
- `cargo fmt --check` and `cargo clippy --all-targets -- -D warnings`
- Translation check: 0 missing German strings

## Notes

- Vault JSON is unchanged; existing 0.5.x/0.6.x vaults open as-is. Legacy frame `geometry` data is
  preserved but unused.
- Existing `.filmlogpro/thumbs` caches are no longer read or generated and can be deleted.
- Windows MSI/NSIS, macOS universal DMG and Linux deb/rpm/AppImage installers are attached.
- macOS builds are unsigned — use right-click → Open on first launch.

## Known limitations

- Windows/macOS installers are currently unsigned (and macOS is not notarized), so SmartScreen or
  Gatekeeper warnings may appear.
- There is no in-app auto-updater yet; update by downloading the latest installer from Releases.
- Vault JSON has no schema-version field or migration framework yet. The 1.0 format is stable and
  unknown keys are preserved.
- The dark theme is the primary 1.0 target. The light theme remains available but did not receive a
  dedicated 1.0 visual-QA pass.
- There is not yet an end-to-end or visual-regression test suite for the desktop UI.
