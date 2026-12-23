# ADR 0017 — Server scheduled JSON backups and corrupt-DB recovery guidance

- **Status:** Accepted and implemented (2026-12-23, v0.29.0)
- **Deciders:** Owner (approved server scheduled backups + corrupt-DB recovery
  guidance in the simple-improvements backlog / M6, asked to continue);
  Agent (design, env defaults, retention, tests)
- **Related:** `docs/roadmap.md` M6 / simple improvements backlog,
  `docs/maintenance-audit.md` (backup durability / server ops risk),
  `docs/hosting.md` §3/§7/§8/§9, `docs/backup-compatibility.md`,
  `crates/server/src/backup.rs`, `crates/server/src/main.rs`,
  `crates/server/src/lib.rs`, ADR 0014 (sync is not a backup)

## Context

Desktop already refreshes a rolling JSON backup on every launch
(`<app data>/backups/ularis-auto-YYYY-MM-DD.json`, 7 daily copies, v0.25.0).
The self-hosted server keeps all data in one SQLite file (`ULARIS_DB_PATH`) and
exposes manual JSON backup/restore (`GET`/`PUT /api/v1/backup`, v0.23.0), but
there was no built-in scheduled server backup and no written recovery procedure
for a corrupt or unopenable database. The maintenance audit ranked server
scheduled backups + corrupt-DB guidance as the top remaining data-loss risk.
Sync is explicitly not a backup because it converges rows rather than preserving
a restorable copy.

Constraints: no new runtime crates, offline/local-first, same schema-v4 JSON
snapshot format used by desktop/manual backups (so one restore path works),
safe by default (opt-in, private files, never prune manual files), simple cross-
platform configuration suited to systemd and Windows Task Scheduler, and no
silent data deletion/repair.

## Decision

### 1. Opt-in built-in server JSON backup scheduler

- New `crates/server/src/backup.rs` runs inside `ularis-server` only when
  `ULARIS_BACKUP_DIR` is set (unset/blank disables it; existing behavior is
  unchanged).
- Env configuration:
  - `ULARIS_BACKUP_DIR` — dedicated backup folder (created if missing).
  - `ULARIS_BACKUP_INTERVAL_HOURS` — whole number `1..=168`, default `24`.
  - `ULARIS_BACKUP_KEEP` — whole number `1..=365`, default `7`.
  Invalid values fail startup with exit code 2 and a clear message.
- The scheduler writes one backup immediately (Tokio interval first tick) and
  then every interval. Each file is a complete schema-v4 snapshot from
  `Database::export_sync_snapshot()` serialized as pretty JSON to
  `ularis-server-YYYY-MM-DDTHH-MM-SS-mmmZ.json` in UTC (Windows-safe,
  lexicographically sortable). It is the same format as `GET /api/v1/backup`
  and desktop backups.
- Writes use a private temp file plus rename (0600 file / new folder 0700 on
  Unix) so an interrupted write never leaves a half-written canonical backup.
  Pruning only touches canonical `ularis-server-<timestamp>.json` files older
  than the newest `ULARIS_BACKUP_KEEP`; manual, malformed, temp and unrelated
  files are never deleted.
- Failures (disk full, read-only folder, etc.) are logged with `tracing::warn!`
  and retried on the next tick; they never stop the HTTP server.
- Uses the existing `tokio` dependency with its `time` feature enabled in the
  workspace (`tokio` already drives the server); no new crates or permissions.

### 2. Restore paths stay shared

- While the server runs, a JSON backup is restored through the existing
  authenticated `PUT /api/v1/backup` route, the hosted UI's
  `Settings -> Backup -> Restore from a backup file`, or a documented `curl`
  command. Invalid/mismatched snapshots are rejected atomically without changing
  data. The route keeps its 4 MiB limit (raw SQLite file restore is the fallback
  for unusually large snapshots).
- Raw SQLite file copies with the server stopped remain documented as a simple
  full backup and restore path (no stale `-wal`/`-shm` sidecars).

### 3. Corrupt-database recovery guidance

- `docs/hosting.md` §7/§8/§9 gains step-by-step guidance for desktop and server
  corruption/open failures: stop the process, preserve the corrupt DB/file, keep
  backup folders safe (a desktop launch with a missing DB overwrites today's
  same-day auto backup with an empty one), start a fresh DB, restore the newest
  JSON backup via the UI/API (or replace the stopped DB file from a raw copy),
  verify data, and retain the corrupt file until confident.
- Server `Database::open` failure now prints a clear message naming the DB path,
  the underlying error, and `docs/hosting.md (Backups and restore)` before
  exiting with code 2 instead of a bare propagated error.
- Document that schema-newer-than-binary is refused by core; restore a matching
  backup or upgrade the server rather than editing migrations/schema by hand.

## Options considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| Built-in opt-in scheduler with env vars (chosen) | Works on systemd and Task Scheduler with no extra script; shares v4 snapshot format + existing restore; testable in-process; no new crates | Runs only while server runs; plaintext JSON; no off-machine/encryption | Best fit for small self-hosted server and maintenance burden |
| External cron/systemd timer script calling `/api/v1/backup` | Keeps server code smaller; OS handles scheduling | Extra script + token-in-env setup, two things to install/update/debug, platform-specific documentation | More moving parts; built-in loop reuses the same snapshot export and is easier to verify |
| Raw SQLite file copy only | Exact DB bytes, no JSON size cap | Needs stopping server or SQLite backup API; no retention/pruning; harder cross-platform scheduling | Serve as a documented manual backup, not the only scheduled option |
| SQLite online backup API / binary snapshots | Potentially faster/streaming | New dependency/API, binary files less portable to desktop `Settings -> Backup` | JSON snapshot already exists, is schema-versioned and fixture-tested |

## Consequences

- **Positive:** servers can keep automatic rolling schema-v4 backups with one
  env var; same restore dialog/API works for desktop and server snapshots;
  corrupt-DB recovery is documented with concrete commands and common pitfalls;
  config/retention/file-writing/security behaviors have automated tests.
- **Trade-offs / known limits:** backups are plaintext personal data (keep the
  folder private; no encryption/off-machine copy yet); the scheduler only runs
  while the server is running and takes a full snapshot each interval; frequent
  restarts create extra backups up to retention; JSON restore via the HTTP route
  is capped at 4 MiB (use raw SQLite copy or desktop restore for huge snapshots);
  there is no backup status in the API/UI yet (check the folder/logs); restore
  drills remain a manual maintenance task.
- **Follow-ups:** optional backup status endpoint/UI, off-machine/encrypted
  copies, per-IP limiter/tokens and other M6 backlog items remain separate.

## Verification

- New server lib tests: config defaults/overrides/invalid values; canonical
  filename parsing; schema-v4 JSON write, private Unix permissions, retention
  pruning that preserves manual/unrelated files, same-timestamp refresh and
  zero-retention rejection; scheduler writes an initial backup and continues on
  a short test interval.
- Full `npm run check` exit 0 at version 0.29.0 on Windows: 150 UI/15 files,
  77 core unit + 2 `backup_compat` integration, 14 desktop, 23 server lib + 1
  server main, 3 doctests; bundle budget PASS (unchanged UI hashes).
- Runtime smoke of debug server 0.29.0: with `ULARIS_BACKUP_DIR` set it wrote
  `ularis-server-2026-12-23T06-57-54-387Z.json` (schemaVersion 4) at startup;
  adding a task then `PUT /api/v1/backup` with that file restored the empty
  startup snapshot (task count 1 -> 0); `ULARIS_BACKUP_KEEP=0` exited 2 with
  configuration error; a corrupt DB file exited 2 with the recovery message.
- Rebuilt Windows v0.29.0 portable/NSIS artifacts, release:verify, and clean
  desktop release CDP smoke (no demo badge, Settings menu/Backup dialog, zero
  exceptions) recorded in the v0.29.0 review/handoff.
