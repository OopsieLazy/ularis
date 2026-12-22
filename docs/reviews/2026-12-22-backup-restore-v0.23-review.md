# Senior-developer review — v0.23.0 portable JSON backup & restore

- **Date:** 2026-12-22
- **Scope:** `Database::restore_sync_snapshot` (core sync snapshot validation +
  exact replace), server `GET`/`PUT /api/v1/backup` (auth + 4 MiB route limit),
  desktop Tauri `export_backup`/`import_backup` commands, `TaskBackend`
  `exportBackup`/`importBackup` across Tauri/HTTP/demo adapters, lazy
  `BackupDialog` via `Settings -> Backup`, App refresh after restore, CSS, tests,
  version 0.23.0, docs/artifact evidence.
- **Verdict:** **Approved for the verified scope.** Backup/restore closes the
  M6 portable backup requirement for desktop and self-hosted server modes and
  was verified end-to-end in the real release portable app.

## Findings / resolutions

| Area | Risk | Resolution |
| --- | --- | --- |
| Destructive restore | Importing a file could silently overwrite all tasks/notes/routines/day tags, or partially apply invalid data. | Dialog uses a two-step flow: choose `.json` file -> show filename + explicit "Restoring replaces ALL current data" warning -> click `Restore backup`. Core `restore_sync_snapshot` checks schema version, validates/sanitizes all rows first, then replaces all four tables in one transaction; invalid rows/schema mismatches return 400 validation and leave existing data unchanged (core + server tests). |
| Backup completeness/format | A backup could miss year-export data, tombstones, routines, or day tags; format could drift from sync wire format. | Backup is the existing `SyncSnapshot` (`schemaVersion: 4`, tasks incl. notes/completion/tombstones, day notes, routines, day tags) exported by core; exact restore preserves tombstones and all fields. Server route shares the sync route body limit/auth/origin middleware. |
| Security | Backup endpoints must require auth and not leak secrets/tokens. | Both routes sit under the protected `/api/v1` router (Bearer auth, rate limit, Origin/Host guard, security headers, 4 MiB limit); unauthenticated GET/PUT return 401. Backups contain user tasks/notes/routines/day tags but not auth tokens, sync settings, or the phone-host token; docs note backups are plain JSON and should be kept private. Desktop command validates `serde_json` shape and returns a safe validation message. |
| UI/runtime | Dialog errors, file input state, demo mode, or stale hooks after restore could confuse or show old data. | Backup menu item is hidden in the non-persistent demo; dialog shows busy/error/status roles, accepts JSON files, reports invalid JSON/bad shape, and disables actions while busy. After successful import App calls `refreshTasks`, `refreshSummaries`, `refreshRoutineData`, `refreshPastDay`, and `reloadNote`; real release CDP verified export -> add extra task -> restore file -> restored task present, extra task gone, zero exceptions. |
| Bundle budget | New UI could push initial JS over 100 KB. | Dialog is a lazy `BackupDialog` chunk (1.46 KB gzip); initial JS is 96.71 KB gzip (~3.29 KB headroom), CSS 7.80 KB gzip, builders/ShareCard/Tags/MoveTask remain lazy. |
| Versioning/packaging | Version/lockfile drift or stale desktop shortcut/artifacts. | Version 0.23.0 aligned across manifests/Cargo/Tauri/locks/CHANGELOG; `npm run version:check` passes; portable/NSIS/Linux rebuilt; Desktop `Ularis.lnk` verified pointing at `release\Ularis\Ularis.exe` (0.23.0). |

## Verification evidence

- `npm run check` exit 0 at version 0.23.0 on Windows and Linux WSL (Ubuntu
  24.04): version check + **144 UI tests/15 files** (+ backup dialog test;
  4 axe scans) + **75 core + 13 desktop + 18 server lib + 1 server main + 3
  doctests**.
  - Core: `restore_sync_snapshot_replaces_database_exactly_and_rejects_invalid`
    (source task/note/routine/day-tag snapshot restored over old target data,
    exact export equality, old rows gone, invalid blank title/schema mismatch
    rejected atomically, empty snapshot wipes all rows including routine/tag).
  - Server: `backup_endpoint_exports_and_restores_snapshot_atomically` (401
    unauth GET/PUT; seeded task/note/day tag exported; mutations after backup
    undone by PUT restore; invalid title + schema 999 rejected 400 validation
    without changing restored snapshot).
  - UI: HTTP adapter backup mapping test; App backup dialog test (export
    download filename/content, selected file pending confirmation, restore calls
    `importBackup` and refreshes tasks, invalid JSON alert, close).
- Build: initial JS **96.71 KB gzip** (`index-hbENe9ki.js`, raw 319.90 KB,
  ~3.29 KB headroom), lazy `BackupDialog-DOf3Xg-m.js` 1.46 KB,
  `builders-Df6tU1G_.js` 4.40 KB, `ShareCardDialog-DN9-JTux.js` 3.87 KB,
  `TagsDialog-CloVfSqO.js` 3.18 KB, `MoveTaskDialog-BYe2bfrE.js` 1.02 KB, CSS
  **7.80 KB gzip** (`index-BuHvllx3.css`), HTML 0.49 KB.
- Real release portable CDP end-to-end (PID 30740, stopped; app-data DB backed
  up/restored to clean 61,440 bytes): added `Backup smoke task`, opened
  `Settings -> Backup`, downloaded `ularis-backup-2026-12-22.json` (413 bytes
  containing task + `schemaVersion: 4`), added `Should vanish task`, re-opened
  dialog, selected backup via file input, clicked `Restore backup`, confirmed
  `Backup restored.` message, `Backup smoke task` present and `Should vanish
  task` gone, zero exceptions; test download removed.
- Rebuilt artifacts:
  - Portable `release/Ularis/Ularis.exe` **16,850,432 bytes** (FileVersion/
    ProductVersion 0.23.0, SHA-256
    `7e42f76f9c32827274fa2f275d447c2ab6fa1b215ffbe8c48ebabc97dd5856f3`),
    `SHA256SUMS.txt` **17/17 verified**; Desktop shortcut
    `C:\Users\<user>\Desktop\Ularis.lnk` -> `...\release\Ularis\Ularis.exe`.
  - NSIS `Ularis_0.23.0_x64-setup.exe` **6,519,256 bytes** SHA-256
    `4557c7cd466cd3f56c167ffa20a16f7f5b648be696fd7b6ed9612b21d6a86563`
    (unsigned; old 0.22 installer removed).
  - Linux WSL `Ularis_0.23.0_amd64.deb` **7,447,378 bytes** SHA-256
    `b14b8e70b9a5b0fecf1580aab183bfb23bf9ff28d80e9065f9fb479fef94d802`,
    `Ularis_0.23.0_amd64.AppImage` **85,506,552 bytes** SHA-256
    `634245f8bf9ac3c20229334fb05bfaeb088b25a4d727cdac4a89b9c9bb7c4fb3` in
    git-ignored `release/linux/` with SHA256SUMS; `.deb` Xvfb+openbox launch
    smoke `Ularis` 1164x444 + 61,440-byte schema-v4 DB.

## Limits / follow-ups

- Backups are **plain JSON** (not encrypted) and contain personal tasks/notes;
  keep backup files private. They exclude sync settings/tokens.
- Restore is whole-data replace only (no partial merge UI; sync/merge remains
  the merge path). Max upload follows the 4 MiB sync limit on the server;
  desktop local restore is not capped by HTTP.
- Backup is hidden in the in-memory demo; static/browser-local IndexedDB mode
  is still future. No scheduled/rolling backups yet (remaining backlog idea).
- NSIS v0.23.0 was rebuilt but not re-installed; Linux real compositor and
  clean-VM package install remain manual M5 checks. Remaining approved
  improvements (IndexedDB/static hub, reminders/tray/hotkey, QR pairing,
  waiting-on/delegated-to, keyboard shortcuts, offline phone writes, routine
  editing, rolling backups, a11y/perf) and OpenCode integration remain future.
