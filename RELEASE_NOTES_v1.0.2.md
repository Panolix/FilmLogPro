# FilmLogPro v1.0.2

Maintenance and code-organization release.

## Changed
- Split `src-tauri/src/lib.rs` into focused `vault`, `trash`, `backup`, `bundle`, and `sidecar` modules with no behavior or output changes.
- Expanded `npm run lint` to cover `scripts/`, `vite.config.ts`, and `eslint.config.js` with `--max-warnings=0`, and added `--locked` to cargo commands in CI and release workflows.
- Updated `README.md` and `docs/HISTORY.md`, archived pre-reset `RELEASE_NOTES_v1.0.6.md` under `docs/releases/`, and removed unused mobile icon assets.

## Installers
- Windows x64: `FilmLogPro-1.0.2-windows-x64-setup.exe`
- macOS Apple Silicon: `FilmLogPro_1.0.2_aarch64.dmg`
- Linux x64 (Debian/Ubuntu): `FilmLogPro_1.0.2_amd64.deb`
