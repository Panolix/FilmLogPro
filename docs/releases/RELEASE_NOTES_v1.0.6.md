# Release Notes — FilmLogPro v1.0.6

FilmLogPro 1.0.6 fixes the macOS packaging so the app bundle is properly ad-hoc code-signed and no longer reported as "damaged" by Gatekeeper. It includes all changes from v1.0.5.

## Fixed in 1.0.6

- **macOS bundle signing:** `tauri build` now ad-hoc signs the `.app` bundle (`signingIdentity: "-"`), sealing `Info.plist` and resources with a valid signature. Previously the arm64 executable was only linker-signed, which made downloaded builds fail Gatekeeper's bundle validation ("app is damaged").
- **First launch on macOS:** the app is ad-hoc signed but not notarized with an Apple Developer ID. On first launch allow it via **System Settings → Privacy & Security → Open Anyway** (or right-click the app → **Open**); terminal alternative: `xattr -cr /Applications/FilmLogPro.app`.

## Included from 1.0.5

### Fixed

- **Backup restore:** pre-restore snapshots no longer rotate away the backup being restored; restoring the oldest backup when the list is full now works and never deletes the chosen backup.
- **Trash restore:** restoring a file with a name collision now keeps a valid `.json` filename, so restored rolls and sessions stay visible in the app.
- **Bundle import:** validates bundle structure, required fields and IDs before touching the vault, and rolls back to the pre-import snapshot if writing fails.
- **Unsaved writes:** write retries no longer stop at the first still-failing file or drop the remaining queued files; pending and failed writes are flushed before export, import, backup restore, trash restore and vault switching.
- **Session editing:** dilution, temperature, times, agitation and notes can now be cleared properly.
- **Chemistry counts:** deleting a roll updates chemistry usage; deleting sessions clears stale references; invalid status transitions are ignored.
- **XMP sidecars:** frame file names are sanitised, invalid/duplicate names are reported, and missing folders raise an error instead of silently skipping.
- **Dates & inputs:** local calendar dates are used instead of UTC, and numeric inputs are validated across rolls, sessions, chemistry and film stock.
- **UI & vault layer:** light-theme accent fix, confirmations before removing stock or chemistry, frame deletion, keyboard-shortcut guard behind dialogs, modal Escape stacking, command-palette accessibility, surfaced read/export errors, synced JSON writes and a longer exit flush timeout.

### Changed

- **Static German translations:** the DeepL helper script was removed; `src/i18n.ts` is now a hand-maintained, hardcoded dictionary with a test ensuring full coverage.
- **Film catalog:** added popular black-and-white, C-41 and E-6 stocks plus **Kodak Vision3 50D, 200T, 250D and 500T** with a new ECN-2 process type.
- **macOS:** Apple Silicon (arm64) only — Intel Macs are no longer supported.
- **Packaging:** Windows installer now bundles the WebView2 offline installer, and all runtime assets (frontend, fonts, icons, license documents) are embedded so no runtime downloads are required.
- **Tooling & dependencies:** ESLint + React hooks lint gate, release quality gate, `npm audit` in CI, gitleaks allowlist, and refreshed dependencies (Tauri 2.13.1, Vite 8, React 19.3, TypeScript 5.9, latest compatible Rust crates).

### Notes

- macOS builds are ad-hoc signed and not notarized; see the first-launch instructions above.
- The Windows installer is larger than v1.0.4 because the WebView2 offline installer is now included.
