# FilmLogPro v1.0.1

FilmLogPro 1.0.1 is the first update after the v1.0.0 reset. It adds film expiry and storage tracking, roll-length progress, automatic film-stock reconciliation, lab development costs, optional external backups and stronger vault validation.

## Added

- **Roll expiry, storage & length:** rolls now take an optional expiry date, a storage location (shelf, fridge or freezer) and a roll length in frames.
  - Dashboard and roll detail flag film that is expired or expires within 60 days; rolls stored in the freezer pause expiry warnings.
  - Dashboard alerts also cover expiring tracked film stock.
  - Rolls with a length show frame progress (`x / 36 frames`) on roll cards and the roll detail screen.
- **Film-stock reconciliation:** loading a new roll or restoring one from Trash takes one roll from the matching tracked film stock; deleting a roll or moving it to another stock returns one. Deleted and restored rolls stay in sync with your inventory.
- **Lab development costs:** lab drop-off sessions record an optional cost per roll (€). The cost is saved on the session and applied to its linked rolls, so spend statistics reflect lab development.
- **External backup folder:** Settings now has an optional external backup folder. Every manual and scheduled vault backup is mirrored to that folder (for example an external drive or a cloud-synced folder) and rotated there; failures are reported.
- **Frame deletion snapshots:** deleting a frame saves a pre-delete snapshot of the roll in `.filmlogpro/snapshots` before removing it.
- **Vault validation:** roll, session, gear and chemistry JSON is validated when a vault loads. Invalid files are quarantined like corrupt JSON instead of breaking screens.
- **Bundle validation:** JSON bundle import validates the new optional roll and session fields (`expiry`, `storage`, `capacity`, `cost`), and exported bundles include `schemaVersion: 1`.

## Improved & fixed

- **Session editing:** development sessions can add or remove rolls while editing; added rolls are marked developed and removed rolls return to `shot`. Lab sessions update the lab cost on their linked rolls, and chemistry capacity is only consumed by self-developed sessions.
- **Frame editing:** tags, notes, file names and exposure overrides now commit on blur or Enter instead of writing the roll file on every keystroke.
- **Trash restore:** restoring a roll from Trash reconciles tracked film stock, matching the behavior for newly loaded rolls.
- **Command palette:** the keyboard-highlighted result scrolls into view, and the shortcut hint shows `⌘K` on macOS and `Ctrl K` elsewhere.
- **Dashboard & stats:** expiry, low-stock and chemistry alerts are unified on the dashboard, and statistics are computed in a single pass.
- **Translations:** German translations added for all new UI strings.

## Installers

- Windows x64: `FilmLogPro-1.0.1-windows-x64-setup.exe`
- macOS (Apple Silicon): `FilmLogPro_1.0.1_aarch64.dmg`
- Linux x64 (Debian/Ubuntu): `FilmLogPro_1.0.1_amd64.deb`

The macOS build is ad-hoc signed but not notarized; see the README for the first-launch "Open Anyway" step. Existing vaults remain compatible — the new roll and session fields are optional.
