# Senior-developer review — v0.25.0 automatic rolling local backups + debug cleanup

- **Date:** 2026-12-22
- **Scope:** v0.25.0 desktop automatic rolling JSON backups
  (`apps/desktop/src-tauri/src/lib.rs`), `get_backup_status` Tauri command,
  `TaskBackend.getBackupStatus` adapters, `BackupDialog` status section/CSS,
  desktop backup helper test + UI status test; `scripts/clean-debug.mjs` /
  `npm run clean:debug`; documentation and verification notes.
- **Verdict:** **Approved for the verified scope.** Automatic backups reuse the
  validated manual snapshot schema, run best-effort after DB open/migrate,
  retain seven newest dated auto files without touching manual/unrelated files,
  and show status/folder in Settings -> Backup. Debug cleanup is explicit and
  preserves deliverables. Limits (no server scheduler, no pre-open corrupt-DB
  recovery UI, Linux artifacts not rebuilt this chunk) are documented below.

## Findings / resolutions

| Area | Risk | Resolution |
| --- | --- | --- |
| Backup correctness | Automatic backups could capture partial data or diverge from manual restore format. | Reuses `Database::export_sync_snapshot()` (same validated `SyncSnapshot` schema v4 as manual `export_backup`), written after `Database::open` migrates/opens the DB. Tests assert schema version, task title/notes, and a same-day refresh captures new rows. |
| Retention safety | Pruning could delete manual backups, unrelated files, or path-traversal names. | Only canonical `ularis-auto-YYYY-MM-DD.json` names parse (`NaiveDate` round-trip check); status/pruning ignore everything else; test seeds manual/malformed/unrelated files and asserts they survive while oldest auto copies are removed. Invalid dates rejected. |
| Launch resilience | Disk full/read-only backup folder could stop the app from opening. | Automatic backup errors are logged with `eprintln!`; setup continues. Status remains informational; manual Backup dialog still loads. |
| Privacy | Snapshots contain plaintext tasks/notes/titles; backups could be world-readable on Unix. | Reuses `write_private_file` (0600 from creation + reassert on Unix; test checks mode); excludes tokens/sync settings because snapshot does not include them. Dialog/docs warn to keep backups private/not encrypted; host/demo transports return null and show no local path. |
| UI/accessibility | Status could be noisy, hidden, or break compact dialog. | Static text in existing modal, same hint/copy classes, path wraps via `overflow-wrap:anywhere`; lazy-loaded dialog remains 1.70 KB gzip; added App test checks text/folder and call count. No new interactive controls. |
| Cross-platform | Changing Tauri/backend contract could break HTTP/demo transports or TypeScript strictness. | `TaskBackend.getBackupStatus` implemented for Tauri/HTTP/demo (`null` outside desktop); `BackupDialog` handles null/rejected status by hiding the section; typecheck/lint/tests pass. |
| Debug growth | Repeated Tauri builds created ~42.4 GB under `target/` (duplicate hashed build-script outputs + debug artifacts + PDBs). | Added `scripts/clean-debug.mjs` (`npm run clean:debug`, `--dry-run`) removing `target/debug`, `target/release/build`, incremental cache, `*.pdb`, and legacy `tabular-*` files while preserving `release/`, final release executables, and `target/release/bundle` NSIS installer; documented recurring cleanup in maintenance/contributor/development docs. |
| Verification scope | Linux WSL was removed earlier by owner cleanup; rebuilding `.deb`/AppImage for every UI chunk is no longer available locally. | This chunk is verified on Windows (`npm run check`, portable/NSIS rebuild, CDP end-to-end). Linux source is cross-platform Rust but v0.25.0 Linux artifacts were **not** rebuilt; `release/linux/` stays at v0.24.0 and docs state this. Reinstall Linux/WSL or use Linux CI when Linux packaging is needed. |

## Verification evidence

- `npm run check` at version 0.25.0 on Windows: version metadata check + UI
  lint/typecheck/build + **146 UI tests / 15 files** (new automatic backup
  status App test) + Rust fmt/clippy/tests: **75 core + 14 desktop + 18 server
  lib + 1 server main + 3 doctests**.
- UI build: initial JS **97.07 KB gzip** (`index-Dpi9QTpF.js`, raw 321.29 KB,
  ~2.93 KB headroom vs 100 KB), lazy `BackupDialog-Dsi9XoPm.js` **1.70 KB**,
  `ShortcutsDialog-H_z5DmA2.js` 0.80 KB, `MoveTaskDialog-C5fKDNZb.js` 1.02 KB,
  `TagsDialog-rWw-BAhV.js` 3.18 KB, `ShareCardDialog-YK3PxmjR.js` 3.87 KB,
  `builders-Dp73U1xx.js` 4.40 KB; CSS **7.96 KB gzip** (`index-rECaZ3_K.css`),
  HTML 0.50 KB.
- Desktop helper test: seeds 9 old auto backups + manual/malformed/unrelated
  files; creates task; rolling backup writes `ularis-auto-2026-12-22.json`
  (schemaVersion 4, title/notes, Unix mode 0600), keeps newest 7 auto files
  (13-18 + 22), removes 10-12, preserves other files; same-day relaunch refresh
  captures second task; `backup_status` reports count 7/latest date/folder;
  rejects non-canonical dates.
- Runtime end-to-end on built `release/Ularis/Ularis.exe` (Windows, CDP):
  backed up clean `%APPDATA%\com.ularis.desktop` first; first launch PID 4844
  seeded task `Auto backup test task` via UI (zero exceptions); closed and
  relaunched PID 10384; refreshed
  `backups\ularis-auto-2026-12-22.json` (417 bytes) contained the task and
  schemaVersion 4; opened Settings -> Backup, status read
  `Automatic backups: 1 of 7 daily copies saved (latest 2026-12-22)` with
  folder path `%APPDATA%\com.ularis.desktop\backups` and zero exceptions;
  restored clean pre-smoke app data; final clean launch PID **26612**
  (`Ularis`, responding, 61,440-byte schema-v4 DB) created an 89-byte empty
  snapshot and was left running for owner playtest.
- Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe`
  **16,916,480 bytes** SHA-256
  `db9eb26ab4a42e3e76cc95f1bf4e64a0429d262c1c44855030c0adb158761eec`
  (FileVersion/ProductVersion 0.25.0, `SHA256SUMS.txt` **18/18 verified**),
  Desktop `Ularis.lnk` -> `release\Ularis\Ularis.exe` verified; NSIS
  `Ularis_0.25.0_x64-setup.exe` **6,536,349 bytes** SHA-256
  `8ca469ee440c26309aab264f19d506ce27c4b42a81026e538a89827d613c7800`
  (unsigned; old 0.24 installer removed).
- Earlier cleanup (owner request): removed `target/debug`,
  `target/release/build`, PDBs/stale Tabular artifacts reducing the repo
  directory from ~42.4 GB to ~323 MB; removed the WSL Ubuntu 24.04 distro
  (`CanonicalGroupLimited.Ubuntu_79rhkp1fndgsc`, 21.68 GB) after confirming it
  held only Ularis build/test data.
- `npm run clean:debug` tested live after the final check/build: dry-run then
  actual run freed **6.42 GB** (`target/debug` 4.80 GB, `target/release/build`
  1.61 GB, `ularis_desktop.pdb` 9.5 MB, empty incremental) reducing the repo
  from 6,900 MB to ~323 MB; portable `Ularis.exe`, `SHA256SUMS.txt` (18/18
  verified), Desktop shortcut target, NSIS installer, and `release/linux/`
  remained intact.

## Limits / follow-ups

- Automatic rolling backups are desktop-only; the self-hosted server still
  needs an owner-run backup/restore routine. A server scheduler and per-device
  auth remain follow-up work.
- Backups are unencrypted JSON (no tokens/settings). They live under
  `<app data>/backups/` and can be restored via Settings -> Backup after
  choosing the file there. Automatic backup occurs after DB open/migrate; a DB
  that fails to open cannot reach the UI, so pre-open corrupt-DB recovery
  guidance/automatic recovery remains follow-up.
- Same-day launches overwrite today's auto backup; up to 7 distinct days are
  retained. Manual backup files and older manual downloads are never pruned.
- v0.25.0 Linux `.deb`/AppImage were not rebuilt (WSL distro removed per owner
  cleanup). `release/linux/` still contains v0.24.0 artifacts; verify/rebuild
  on Linux when needed.
- Maintenance-audit follow-ups not in this chunk: schema/backup compatibility
  fixture + policy, bundle-budget/audit scripts, `bump-version`/artifact
  verifier, Node 22 LTS, clean-VM/real-Linux checks, signing/auto-update
  decisions, and the remaining approved UI backlog.
