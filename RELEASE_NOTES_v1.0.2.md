# Release Notes — FilmLogPro v1.0.2

FilmLogPro 1.0.2 standardizes the Windows installer, licensing/resources, repository metadata and documentation, and consolidates historical docs.

## Windows installer & release assets

- **Per-user NSIS `.exe` only** — MSI output is removed everywhere so duplicate per-machine/per-user installs cannot occur.
- **Stable publisher & branding** — Publisher is now `Panagiotis Smponias`; the installer and uninstaller use the app `icon.ico`, show the license page, and register homepage/ARP URLs.
- **Start Menu layout** — `Programs\FilmLogPro\` contains the app shortcut and `Uninstall FilmLogPro` shortcut; the desktop shortcut remains optional.
- **Clean upgrades & migration** — Legacy `pano` registry installs are detected and migrated; legacy WiX/MSI installs (v1.0.0/v1.0.1 publisher `pano`) are detected, uninstalled and replaced; legacy root Start Menu shortcuts and publisher registry keys are cleaned up.
- **Standardized release assets** — Local `npm run release:windows` builds the per-user NSIS installer and writes `release-assets/FilmLogPro-<version>-windows-x64-setup.exe` plus `SHA256SUMS.txt`. The release workflow uploads those canonical assets and removes old-named Windows assets.

## Licensing & bundled resources

- Standardized copyright to `© 2025-2026 Panagiotis Smponias` across LICENSE, NOTICE, app metadata and the Settings About panel.
- Added `THIRD_PARTY_LICENSES.md` and the Inter SIL OFL 1.1 license file.
- All license/legal/font documents (`LICENSE`, `NOTICE`, `COMMERCIAL.md`, `CLA.md`, `THIRD_PARTY_LICENSES.md`, `fonts-LICENSE.txt`) are bundled under `resources/licenses/` in the installer.
- Added full package/Cargo/Tauri metadata (description, author, license, repository, homepage, publisher, category, short/long descriptions).

## Documentation & repository metadata

- README updated with Installation, Windows SmartScreen warning, macOS Gatekeeper instructions, Node.js 20.19+, current Darkroom/Trash/backups/import features, local `release:windows` flow, updated project structure and Documentation links.
- Consolidated historical planning and design-mockup notes into `docs/HISTORY.md` with a historical/superseded banner; removed the redundant standalone stale docs.
- Set repository description, homepage and topics on GitHub.

## Verification

- 24 frontend unit tests, 15 Rust tests
- `tsc` + Vite production build
- `cargo fmt --check` and `cargo clippy --all-targets -- -D warnings`
- Translation check: 0 missing German strings
- `npm run release:windows` built and packaged the canonical Windows NSIS installer + `SHA256SUMS.txt`
