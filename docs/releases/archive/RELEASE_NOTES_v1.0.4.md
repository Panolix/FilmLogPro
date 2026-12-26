# Release Notes — FilmLogPro v1.0.4

FilmLogPro 1.0.4 refreshes the application icon to the new 35mm canister-and-leader artwork.

## Changed

- **New app icon:** updated `src-tauri/icons/icon.png` (1024×1024 RGBA master), `public/icon.png` (256×256, also used by the sidebar, Welcome screen, boot screen and favicon), all Tauri PNGs (`32x32.png`, `64x64.png`, `128x128.png`, `128x128@2x.png`), Windows Store/MSIX logo PNGs (`Square*.png`, `StoreLogo.png`), `icon.icns`, and `icon.ico`.
- **macOS bundle:** rebuilt `icon.icns` with all 10 icon sizes (16–1024 px) so Finder, Dock and the app bundle render sharply on Retina displays.
- **Version:** synchronized to `1.0.4` across `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, and `src-tauri/Cargo.lock`.

## Notes

- Release builds are unsigned; on macOS, right-click the app and choose **Open** the first time you launch it.
