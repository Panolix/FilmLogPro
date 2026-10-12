# Release Notes — FilmLogPro v0.4.0

Fourth release — frame geometry, roll notes, bundle import, and a German interface.

## New

- **Frame geometry** — rotate (90° steps), mirror horizontally, and crop any frame. Stored
  non-destructively per frame and applied by the Rust pipeline everywhere: filmstrip, frame
  panel, lightbox, palette thumbnails and the contact-sheet PDF. Crop by dragging a rectangle
  directly on the image in the lightbox.
- **Save corrected copy** — bake rotation/mirror/crop into a full-resolution
  `<scan>-corrected.jpg` next to the original. The original scan is never modified.
- **Roll notes** — free-text context for the whole roll, editable in the roll form and shown on
  the roll detail page.
- **Bundle import** — Settings → Data → Import… restores a previously exported JSON bundle.
  An automatic backup of the current state is taken first; rolls, sessions, gear and chemistry
  are replaced by the bundle contents.
- **21 more built-in film stocks** (37 total) — Kentmere, Fomapan, Rollei, Ilford SFX,
  T-Max 100, T-Max P3200, UltraMax, ColorPlus, Pro Image, Fuji Pro 400H, Superia, C200,
  Lomography Color 400, Lomochrome Purple, Cinestill 50D, Vision3 500T, Agfa Vista.
- **Stats extras** — push/pull distribution and exposure-index distribution panels.
- **German interface** — full Deutsch translation of all 210 UI strings, hardcoded and offline.
  Switch in Settings → Darstellung → Sprache. English stays available.
- **Scan-format reality pass** — import filter accepts DNG and camera RAW extensions; the
  thumbnail pipeline (Rust-side decode with disk cache) renders TIFF scans correctly in the
  filmstrip, frame panel, lightbox, palette and contact-sheet PDF. DNG/RAW frames render as
  placeholders (no decodable preview).

## Fixes

- Settings import-mode row no longer crushes long labels.
- One loaded roll per camera — the roll form blocks a camera that already holds a roll.
- Restoring from Trash refreshes the UI immediately.

## Platforms

- Windows (MSI / NSIS setup)
- macOS (universal DMG — unsigned; right-click → Open on first launch)
- Linux (deb / rpm / AppImage)
