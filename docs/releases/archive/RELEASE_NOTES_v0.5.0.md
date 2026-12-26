# Release Notes — FilmLogPro v0.5.0

Fifth release — the reliability & polish pass: safer writes, real RAW previews, self-maintaining
caches, and a fully verified German interface.

## New

- **RAW/DNG previews** — scans that carry an embedded JPEG preview (most DNG and camera RAW files)
  now render real thumbnails in the filmstrip, frame panel, lightbox, command palette and the
  contact-sheet PDF — no more placeholder boxes. The largest embedded preview is carved out and
  cached like any other thumbnail.
- **Self-maintaining caches** — the thumbnail cache is capped (oldest entries are pruned beyond
  5000 files) and vault backups are capped at the 10 most recent. No manual cleanup ever needed.
- **Natural filename order** — scans import and display in human order (`img2` before `img10`)
  instead of raw string order; matching metadata is carried over per filename.
- **Unit tests for the frontend** — a vitest suite covers the calibration math and the frame-merge
  logic. CI now runs it on every push and pull request (plus the full typecheck, build and Rust
  tests on all three platforms).
- **Full German coverage, verified** — every UI string, tooltip, placeholder, alert, the contact
  sheet and its PDF are translated; the translation checker now also covers non-hook code paths
  (`tGlobal`). `deepl-translator.js --check` reports 0 missing (404 strings).

## Fixes

- **Write safety** — all JSON edits (rolls, gear, chemistry, dev sessions) now go through a
  per-file write queue: rapid edits (rating frames with 1–5, toggling keepers) coalesce into one
  disk write and can never interleave. Deleting a roll, switching vaults, importing a bundle and
  taking backups flush pending writes first.
- **Atomic JSON writes** — writes now go to a unique temp file and are renamed into place; a crash
  can no longer leave a half-written roll behind, and failed writes clean up their temp file.
- **Camera busy guard moved into the store** — creating or editing a roll onto a camera that
  already holds a loaded roll is rejected consistently everywhere (previously only the roll form
  checked).
- **Calibration "adjusted" count** — "my time differs from stock by > 5%" is now actually computed
  as a percentage of the stock time (it compared raw seconds before, so long times were flagged
  wrongly).
- **Bundle import safety** — imported bundles now move replaced files to the vault Trash instead
  of deleting them; the bundle version label comes from the app version automatically.
- **Path safety** — `safe_join` rejects backslashes in vault-relative paths (Windows-style
  traversal strings can no longer sneak past on non-Windows systems).
- **mtime-aware thumbnails** — re-scanning or editing a file on disk invalidates its cached
  thumbnail automatically.

## Notes

- The vault format is unchanged — existing vaults open as-is. Backups taken by v0.5.0 prune
  older-than-10 only when a new backup is written.
- Windows / macOS (universal) / Linux installers below; the macOS build is unsigned — use
  right-click → Open on first launch.
