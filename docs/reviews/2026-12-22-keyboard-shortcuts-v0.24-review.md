# Senior-developer review — v0.24.0 keyboard shortcuts + maintenance audit

- **Date:** 2026-12-22
- **Scope:** global single-key shortcuts (`N`, `T`, `1`, `2`, `?`, `Esc` for the
  shortcut sheet), lazy `ShortcutsDialog` (`features/help/ShortcutsDialog.tsx`),
  Settings menu `Shortcuts` item, CSS, App shortcut test; maintenance audit
  `docs/maintenance-audit.md` + public `CONTRIBUTING.md`; version 0.24.0;
  rebuilt artifacts and clean running release app.
- **Verdict:** **Approved for the verified scope.** Shortcuts are guarded
  against typing/dialog/menu conflicts, lazy-loaded (budget remains under 100 KB
  gzip), covered by an App test and real CDP smoke; maintenance risks and
  streamlining steps are documented for owner review.

## Findings / resolutions

| Area | Risk | Resolution |
| --- | --- | --- |
| Input conflicts | Single-key shortcuts could steal typed characters from quick-add, task title/notes, daily note, date inputs, or comboboxes. | Handler ignores modifier combos, key repeat, `<input>`/`<textarea>`/`<select>`/`contentEditable` targets, open dialogs, and open Settings menu. App test asserts `2`/`t` keyed in quick-add do not switch tabs. |
| Focus/UX | `N` could open Today but leave focus elsewhere; hidden/Compact panel must become visible; shortcut help needs discoverability. | `N` switches to Overview, resets to Today, opens the panel (Large) when hidden, and focuses `.quick-add-input`; `T` returns to Today; sheet opens via `?` outside inputs and via Settings → Shortcuts (meta `?`); Escape/backdrop/Close closes. |
| Dialog interception | `?` could open a second sheet over an existing dialog or interfere with Settings Escape handling. | Handler closes active shortcut sheet on Escape first, then returns early if any `[role="dialog"]` or Settings menu is open. |
| Bundle budget | Eager shortcut logic/dialog could eat the remaining ~3 KB headroom. | `ShortcutsDialog` is a lazy chunk (0.80 KB gzip); initial JS is 97.03 KB gzip (~2.97 KB headroom); CSS 7.90 KB / 20 KB. |
| Maintenance audit | Human upkeep risks (schema/backup compatibility, manual release steps, Node/EOL toolchain, no automatic CI/audits, backups, flaky tests, Linux/Windows clean-VM gaps, docs volume, bus factor) were undocumented. | Added `docs/maintenance-audit.md` (inventory, risk/problem matrix, recurring calendar, prioritized streamlining) and `CONTRIBUTING.md` (public contributor gate/release basics/reporting). No runtime behavior changed by the audit. |
| Packaging/version | Version bump/artifacts/Desktop shortcut could drift. | Version 0.24.0 synced across manifests/Cargo/Tauri/locks/CHANGELOG; `npm run version:check` passes; portable/NSIS/Linux rebuilt; Desktop `Ularis.lnk` verified -> `release\Ularis\Ularis.exe`. |

## Verification evidence

- `npm run check` exit 0 at version 0.24.0 on Windows + Linux WSL Ubuntu 24.04:
  **145 UI tests/15 files** (new shortcut test: hide panel -> `2` Tasks -> `n`
  opens Today + focuses quick-add -> `?` sheet -> Escape -> input ignores
  `2`/`t` -> Settings menu item + Close) + **75 core + 13 desktop + 18 server
  lib + 1 server main + 3 doctests**.
- Build: initial JS **97.03 KB gzip** (`index-D8-KQiUh.js`, raw 321.17 KB,
  ~2.97 KB headroom), lazy `ShortcutsDialog-CWADrD6K.js` 0.80 KB,
  `BackupDialog-DEWEe_E7.js` 1.47 KB, `MoveTaskDialog-TPUAtDJN.js` 1.02 KB,
  `TagsDialog-DiucF0ho.js` 3.18 KB, `ShareCardDialog-B3ZD4XJz.js` 3.87 KB,
  `builders-BORzhhUa.js` 4.40 KB, CSS **7.90 KB gzip** (`index-DfAAH2rj.css`),
  HTML 0.49 KB.
- Real release portable CDP runtime (PID 30564, **left running** for owner
  playtest, title `Ularis`, responding, clean 61,440-byte schema-v4 DB, no
  sync-settings/phone token): hidden panel -> key `2` selected Tasks -> key `N`
  made panel visible, selected Overview, and focused `.quick-add-input`; `?`
  opened `Keyboard shortcuts` dialog containing the `N` description; Escape
  closed; Settings menu item opened the sheet and Close closed it; zero page
  exceptions.
- Rebuilt artifacts: portable `release/Ularis/Ularis.exe` **16,849,920 bytes**
  SHA-256 `af54c00bd2b451725af2f81213fdcea431011d49f6d9ff4c29257af4c58c40a7`
  (`SHA256SUMS.txt` 18/18 verified, FileVersion 0.24.0); Desktop `Ularis.lnk`
  target verified; NSIS `Ularis_0.24.0_x64-setup.exe` **6,524,190 bytes**
  SHA-256 `b8f243f91a255273748dc7a00f9b66f1b08d8003e9f88d5aefe586c54e202297`
  (unsigned; old 0.23 installer removed). Linux WSL
  `Ularis_0.24.0_amd64.deb` **7,449,200 bytes** SHA-256
  `468a016cdfdbd38583d4943320c85b3f4980d3624e8731da9c44753ce279f9a8`,
  `Ularis_0.24.0_amd64.AppImage` **85,502,456 bytes** SHA-256
  `1379f92773f43b3ffa9626541ffeee9abe1938d003c8e7e7d0dc2a4da54e5491` in
  git-ignored `release/linux/` with SHA256SUMS; Linux full `npm run check`
  exit 0 (145 UI/15 files) and `.deb` Xvfb+openbox launch smoke (`Ularis`
  1164x444 + 61,440-byte DB) passed.

## Limits / follow-ups

- `?` is intentionally ignored while focus is inside a text field (typing beats
  shortcuts); use the Settings → Shortcuts item in that case. Shortcuts have no
  user remapping/customization and only work while the app window is focused.
- v0.24.0 NSIS installer was rebuilt but not re-installed; real Linux
  compositor/frameless/resize and clean-VM package install remain manual M5
  checks.
- Maintenance audit items (rolling backups, schema/backup compatibility fixture
  + policy, automated bundle-budget/audit scripts, `bump-version`/artifact
  verifier scripts, Node 22 LTS move, clean-VM/real-Linux checks, release
  signing/auto-update decisions) are recommendations/next work, not implemented
  in v0.24.0 except the documented calendar/risks and `CONTRIBUTING.md`.
- Remaining approved feature backlog: browser-local IndexedDB/static hub,
  reminders/tray/quick-add hotkey, QR pairing, waiting-on/delegated-to field,
  offline phone writes, routine schedule editing, rolling/scheduled backups,
  a11y/perf pass; OpenCode agent integration remains future.
