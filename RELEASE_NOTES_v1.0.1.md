# Release Notes — FilmLogPro v1.0.1

FilmLogPro 1.0.1 is a maintenance release addressing the post-1.0.0 audit findings, with data-safety fixes, UI corrections and cleanup.

## Data safety & reliability

- **Bundle import validates first** — malformed or incomplete bundle files are rejected before any backup is created or vault files are touched.
- **Roll notes are saved on creation** — notes entered in the New Roll dialog now persist instead of being dropped.
- **Auto-backup timer starts on first vault selection** — switching or choosing a vault now starts the hourly timer immediately.
- **Crash reload flushes writes** — the Error Boundary's “Reload app” action flushes queued writes before reloading.
- **Danger confirmations focus Cancel** — destructive dialogs no longer auto-focus the destructive action.
- **Frame exposure typing** — `updateFrame` now types exposure overrides correctly.

## UI & workflow fixes

- **Manual frame logging** — Aperture/Shutter fields allow spaces while typing and trim on blur; the frame editor now has a File name field for manual XMP sidecar linking.
- **XMP sidecar button** — only shown when at least one frame has a linked file name.
- **Keyboard & accessibility** — command palette closes with Escape from anywhere, handles empty results safely and exposes listbox/option roles; segmented toggles use native buttons.
- **Dashboard & rolls** — recent keepers open the clicked frame; roll cards update when gear is renamed; copy and pluralization updated for manually logged frames.
- **Stats & chemistry** — donut center matches the assigned-roll total with a seamless gradient; exhausted chemistry items count toward “Near exhaustion”; costs heading references Darkroom.
- **Dev sessions** — lab roll verdicts default to “Lab ok”.
- **Darkroom tabs** — only the active tab panel is mounted.
- **Cleanup** — removed unused `IconChemistry` and dead `.toggle`/`.dot` CSS; light-mode hover borders use a theme token; welcome hint uses a cross-platform folder example.

## Verification

- 24 frontend unit tests, 15 Rust tests
- `tsc` + Vite production build
- `cargo fmt --check` and `cargo clippy --all-targets -- -D warnings`
- Translation check: 0 missing German strings
