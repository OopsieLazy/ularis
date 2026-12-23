# Senior-developer review — v0.29.0 server scheduled backups + corrupt-DB guidance

- **Date:** 2026-12-23
- **Scope:** v0.29.0 server scheduled JSON backups (`crates/server/src/backup.rs`,
  env config/validation in `main.rs`, scheduler wiring, startup error hint),
  tokio `time` feature, tests, documented corruption/recovery procedures in
  `docs/hosting.md`, ADR 0017, version bump/artifacts, and runtime smokes.
- **Verdict:** **Approved for the verified scope.** The server can now write
  rolling schema-v4 JSON backups on an opt-in schedule using the existing
  snapshot/restore path, with config validation, private atomic writes, safe
  pruning, and automated tests; corrupt-DB recovery is documented and surfaced
  in startup errors. Limits (plaintext/on-host JSON, 4 MiB API restore cap,
  no status UI/off-machine sync/encryption) are documented below.

## Findings / resolutions

| Area | Risk | Resolution |
| --- | --- | --- |
| Data safety / backup cadence | Losing the server SQLite file or not having a restorable copy when the server is down/corrupt. | Opt-in `ULARIS_BACKUP_DIR` starts an immediate backup then repeats every `ULARIS_BACKUP_INTERVAL_HOURS` (default 24, range 1–168); `ULARIS_BACKUP_KEEP` (default 7, range 1–365) prunes only canonical `ularis-server-<UTC-ms>.json` files. Sync remains explicitly non-backup. |
| Format / restore compatibility | A second backup format could drift from desktop/manual restore. | Backups serialize the existing `Database::export_sync_snapshot()` (schema v4) as pretty JSON; smoke proved a scheduled file restores through `PUT /api/v1/backup`; desktop/backup-compat v4 fixture remains unchanged. No migration or schema bump. |
| File safety / privacy | Partial/corrupt files, world-readable task/note data, or pruning manual backups. | Temp file + rename; files 0600 and newly created folder 0700 on Unix; canonical filename parser ignores manual/malformed/temp files; same-timestamp rewrite refreshes safely; zero retention rejected before writing. Windows rename handled when a same-timestamp file exists. |
| Server stability / config | A bad config or transient disk error should not silently disable backups or crash the API. | Invalid `ULARIS_BACKUP_INTERVAL_HOURS`/`ULARIS_BACKUP_KEEP` fail startup with exit 2 and a precise message; backup failures log `server backup failed; will retry` and keep the server running; `MissedTickBehavior::Skip` avoids catch-up bursts; backup export runs on `spawn_blocking` under the DB mutex. |
| Corrupt DB recovery | Users may panic/delete data incorrectly, or overwrite the last good auto backup after a crash. | `docs/hosting.md` §7/§8/§9 documents detection, preserving the corrupt file, saving backup folders before a desktop relaunch (today's auto backup can be overwritten by an empty snapshot), server fresh-DB + JSON restore, raw SQLite restore, schema-newer refusal, and restore drills. Server `Database::open` failures now print path + error + `docs/hosting.md (Backups and restore)` and exit 2. |
| Dependencies / budget | New crates or UI bundle growth for a server-only feature. | Only the existing workspace `tokio` feature `time` is enabled; no new crate/lockfile package, no UI change (bundle hashes/sizes unchanged from v0.28.0). |
| Docs drift | README/roadmap/maintenance audit/hosting/architecture would still describe server backups as missing. | Updated CHANGELOG/README/ARCHITECTURE/development/release/install/maintenance-audit/product-research/roadmap/HANDOFF, ADR 0017, and `docs/hosting.md` env table/systemd/Task Scheduler/backup/recovery/troubleshooting sections. |

## Verification evidence

- Full `npm run check` exit 0 at version **0.29.0** on Windows:
  - version/Cargo.lock/Cargo workspace/Tauri/package-lock/CHANGELOG checks pass
  - UI lint/typecheck/build unchanged: **150 UI tests / 15 files**; initial JS
    **97.77 KB gzip** (`index-C6-J8F_6.js`), CSS **8.02 KB**
    (`index-B76EYM4G.css`, check 7.94 KB), HTML 0.50 KB; `check:bundle` PASS
    (JS 96.62 KB / 3.38 KB headroom; CSS 7.94 KB)
  - Rust fmt/clippy clean; **77 core unit + 2 core `backup_compat` integration +
    14 desktop + 23 server lib + 1 server main + 3 doctests**. New server tests:
    `backup_config_uses_defaults_overrides_and_rejects_invalid_values`,
    `backup_file_name_and_parser_are_canonical`,
    `server_backup_writes_schema_v4_json_private_and_prunes_old_files`,
    `scheduler_writes_an_initial_backup_and_keeps_running`.
- Runtime smoke of debug `ularis-server.exe` 0.29.0 (temp DB/web/backups outside
  repo, cleaned afterwards):
  - `/api/v1/health` → `{"status":"ok","service":"ularis-server","version":"0.29.0","authRequired":false}`
  - with `ULARIS_BACKUP_DIR` + interval 1h + keep 3, startup produced
    `ularis-server-2026-12-23T06-57-54-387Z.json` (89 bytes; schemaVersion 4,
    empty arrays)
  - created task `Server backup smoke` (GET tasks count 1), then
    `PUT /api/v1/backup` with the scheduled file → schemaVersion 4 restore,
    tasks count 0 (valid restore input, atomically replaces data)
  - `ULARIS_BACKUP_KEEP=0` → exit 2, stderr
    `configuration error: ULARIS_BACKUP_KEEP must be between 1 and 365 (got 0).`
  - corrupt DB (`this is not a sqlite database`) → exit 2, stderr
    `could not open database ...: database error: file is not a database. Restore from a backup or see docs/hosting.md (Backups and restore).`
- Desktop release v0.29.0 CDP smoke on clean appdata (backed up/restored):
  title `Ularis — daily consistency tracker`, no demo badge, Today empty Dec 23
  2026, Settings menu items all present, Backup dialog opened and closed, zero
  exceptions; final clean app left running **PID 32020** with 61,440-byte
  schema-v4 DB and 89-byte auto backups for 2026-12-22 + 2026-12-23.
- Rebuilt Windows artifacts; `npm run release:verify` passed:
  - portable `release/Ularis/Ularis.exe` **16,977,408 bytes**, SHA-256
    `519c7a1317e2df0af24ca4de338a9960295082720886790bf1de39daaddf1931`
    (18/18 checksums, FileVersion/ProductVersion 0.29.0), Desktop `Ularis.lnk`
    verified
  - NSIS `Ularis_0.29.0_x64-setup.exe` **6,549,207 bytes**, SHA-256
    `838b749738afd6cc3709b891f74b83a851c8d302bfd70a93a460cf5f3222c076`
    (unsigned; old 0.28 installer removed)
  - `npm run clean:debug` freed **7.69 GB**; Linux manifest v0.24 2/2 verified
    with expected no-v0.29 note.
- ADR: `docs/decisions/0017-server-scheduled-backups-and-corrupt-db-recovery.md`.

## Limits / follow-ups

- Automatic server backups are plaintext JSON on the same host and only run
  while the server is running; they are not encrypted and not copied off-machine.
  Keep the backup folder private and copy it off-host periodically.
- Restoring through the HTTP `PUT /api/v1/backup` route keeps its 4 MiB body
  limit; very large snapshots need a stopped-server raw SQLite file restore or
  desktop restore.
- No backup status endpoint/UI, metrics, or restore-drill automation yet; check
  the folder and logs (`scheduled server backups enabled`, `server backup written`,
  `server backup failed`).
- v0.29.0 Linux `.deb`/AppImage not rebuilt (WSL removed); `release/linux/`
  keeps v0.24.0 packages.
- Remaining M6/backlog: measured performance budgets, manual screen-reader/
  contrast evidence, native-mobile vs PWA decision, reminders/tray/quick-add
  hotkey, waiting-on/delegated-to, QR pairing, offline phone writes, CSV daily
  notes/import, Node 22 LTS, browser-local IndexedDB static hub/app site, OpenCode
  agent integration, periodic restore drill/signing/auto-update decisions.
