# Release Notes — FilmLogPro v0.6.0

The audit release: FilmLogPro is now a leaner, safer logbook. The built-in scan thumbnail,
image-editing and contact-sheet subsystem is gone; the app focuses on logging, development,
chemistry, gear and stats, and leaves image editing to Lightroom and lab tools.

## Focused scope

- Removed the scan/RAW thumbnail pipeline, crop/rotate/bake editor, lightbox and contact-sheet
  PDF export.
- Rolls now have a **scan folder link** with Reveal in Explorer/Finder and optional **XMP sidecar
  export** for Lightroom metadata sync.
- Frames can be added manually; ratings, keepers, tags, notes and exposure overrides remain.
- Dropped the `image`, `base64` and `jspdf` dependencies — smaller installers and frontend bundle.

## Reliability & data safety

- Fixed a write-queue race that could start two concurrent drains for the same JSON file.
- Quarantine now only happens for genuinely corrupt JSON; transient I/O errors no longer replace
  data with an empty file.
- Session roll updates run in parallel instead of waiting 250 ms per roll.
- Deleting a camera or lens clears dangling references on rolls.
- Bundle import skips the backup on an empty vault and uses atomic JSON writes.
- Vault switching rolls the backend back if loading the new vault fails.
- Added a React Error Boundary and a proper boot gate before the Welcome screen.
- `formatTime` no longer renders `1:60`.

## UI/UX

- In-app toast notifications and confirmation dialogs replace all native alert/confirm prompts.
- Dev log + Chemistry merged into **Darkroom** with Sessions / Chemistry / Film stock tabs; the
  sidebar is down to 6 items.
- Command-palette frame results open the roll and focus/scroll to the frame.
- Dashboard alert keys and i18n fixes; Settings trimmed (no density or scan-import mode).
- New near-black palette, WCAG-safe secondary text, consolidated type scale, tighter heading
  tracking, sticky topbar edge, button states and 120 ms motion with reduced-motion support.

## Notes

- Vault JSON remains compatible; existing rolls, sessions, gear and chemistry open as-is. Legacy
  frame `geometry` data is preserved but no longer used.
- Existing `.filmlogpro/thumbs` caches are no longer read or generated and can be deleted manually.
- Windows / macOS (universal) / Linux installers below; the macOS build is unsigned — use
  right-click → Open on first launch.
- Verification: 21 frontend tests, 14 Rust tests, `tsc`/Vite build, `cargo fmt --check` and
  `cargo clippy -D warnings` are green.

## Removed

- Scan import (reference/copy modes), thumbnails, RAW previews, crop/rotate/bake, lightbox and
  contact-sheet PDF export. Use your existing Lightroom/lab workflow for images.
