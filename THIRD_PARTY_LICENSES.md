# Third-Party Components & Licenses

FilmLogPro itself is licensed under CC BY-NC-SA 4.0 (see `LICENSE`). The following
third-party components are used at runtime, bundled, or used to build the app.

## Fonts

### Inter
- Copyright © 2016 The Inter Project Authors (https://github.com/rsms/inter)
- License: SIL Open Font License, Version 1.1 — <https://openfontlicense.org>
- Distribution: `public/fonts/InterVariable.woff2` is bundled with the app;
  the license text is included as `resources/licenses/fonts-LICENSE.txt` in the installer.

## Engines & Frameworks

### Tauri
- License: MIT OR Apache-2.0 — <https://github.com/tauri-apps/tauri>
- Distribution: desktop shell and native installer runtime.

### React and React DOM
- License: MIT — <https://github.com/facebook/react>

### Zustand
- License: MIT — <https://github.com/pmndrs/zustand>

### Vite / TypeScript / Vitest
- Vite: MIT — <https://github.com/vitejs/vite>
- TypeScript: Apache-2.0 — <https://github.com/microsoft/TypeScript>
- Vitest: MIT — <https://github.com/vitest-dev/vitest>

### Tauri APIs and plugins
- `@tauri-apps/api` — MIT OR Apache-2.0 — <https://github.com/tauri-apps/tauri>
- `@tauri-apps/plugin-dialog`, `@tauri-apps/plugin-opener`, `@tauri-apps/plugin-store`
  — MIT OR Apache-2.0 — <https://github.com/tauri-apps/plugins-workspace>
- `tauri-plugin-single-instance`, `tauri-plugin-window-state`
  — MIT OR Apache-2.0 — <https://github.com/tauri-apps/plugins-workspace>

## Rust / JavaScript dependencies

All Rust crates and npm packages are pinned in `src-tauri/Cargo.lock` and
`package-lock.json`. Their licenses are listed in their respective package
metadata.

## Bundled license files

The Windows installer places these documents under
`<install dir>\resources\licenses\`:

- `LICENSE`
- `NOTICE`
- `COMMERCIAL.md`
- `CLA.md`
- `THIRD_PARTY_LICENSES.md`
- `fonts-LICENSE.txt`
