# Release Notes — FilmLogPro v1.0.3

FilmLogPro 1.0.3 fixes the in-app brand mark so the app displays its real icon everywhere inside the UI.

## Fixed

- **In-app icon/brand mark** — the sidebar, Welcome screen and boot screen previously rendered a hand-drawn CSS approximation (an amber box with `box-shadow` bars) instead of the actual FilmLogPro icon. They now display the real film-frame app icon from `public/icon.png` via the updated `.logo-mark` styling.
- **Favicon** — `index.html` now references the app icon as the favicon.

## Packaging

- Windows: per-user NSIS `.exe` installer only, published as `FilmLogPro-1.0.3-windows-x64-setup.exe`.
- Linux: `.deb`, `.rpm` and `.AppImage` packages built locally on Ubuntu under WSL.
- `SHA256SUMS.txt` covers all published installers for this release.

## Verification

- 24 frontend unit tests, 15 Rust tests
- `tsc` + Vite production build
- `cargo fmt --check` and `cargo clippy --all-targets -- -D warnings`
- Translation check: 0 missing German strings
