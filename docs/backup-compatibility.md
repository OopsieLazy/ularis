# Backup & sync schema compatibility policy

- **Status:** Active (introduced v0.26.0, 2026-12-22)
- **Applies to:** manual JSON backups (`Settings -> Backup`),
  automatic rolling desktop backups (`<app data>/backups/ularis-auto-*.json`),
  scheduled server JSON backups (`ULARIS_BACKUP_DIR` -> `ularis-server-*.json`,
  v0.29.0), `/api/v1/backup`, and `/api/v1/sync`.
- **Current snapshot schema:** `SYNC_SCHEMA_VERSION = 5`
  (`crates/core/src/domain/sync.rs`), matching SQLite schema v5
  (`tasks.waiting_on`, added v0.33.0/ADR 0021). Schema v4 snapshots are still
  accepted and upgraded to v5 on restore/merge/import.

## Why this exists

All backup/sync transports share one `SyncSnapshot` JSON format: full rows for
tasks (including notes, `waitingOn` metadata, and routine links), daily notes,
routines (weekdays), and day tags, plus soft-delete tombstones. The current
format is v5. Restore/merge/import accept v5 and the previous v4 (upgrading v4
by defaulting `waitingOn` to empty); any other `schemaVersion` is rejected
before rows change so old or future data is never silently misread.

## Rules

1. **Never silently reinterpret or discard old data.** Snapshots from every
   released schema version stay recognizable. If a conversion is not available,
   restoring/syncing an old snapshot must fail clearly with an "update Ularis"
   message, leaving the current database untouched.
2. **Keep checked-in fixtures.** `crates/core/tests/fixtures/backup-v4.json`
   (pre-`waitingOn`) and `crates/core/tests/fixtures/backup-v5.json` (current)
   are loaded by `crates/core/tests/backup_compat.rs`. Do not regenerate old
   fixtures in place to hide a breaking change. Add a new `backup-vN.json`
   fixture for each new wire schema.
3. **When bumping `SYNC_SCHEMA_VERSION`:**
   - Add the new SQLite migration (forward-only) and update the snapshot domain
     types/schema version.
   - Decide and record an explicit strategy in this file:
     - **Preferred for user backups:** accept the previous supported schema on
       restore/sync via an explicit, tested converter (old -> current), so old
       manual and automatic backups keep restoring.
     - **Allowed for incompatible clients:** reject unsupported versions with a
       clear error; never partially merge/replace rows.
   - Add tests for: (a) old fixture -> current conversion/restore, (b) current
     round-trip, (c) invalid/unsupported version atomic rejection, and (d)
     tombstones/defaulted new fields.
   - Update the fixture coverage assertions so every table still has active and
     tombstone examples where applicable.
   - Note the compatibility impact in `CHANGELOG.md`, `docs/HANDOFF.md`, and
     release notes. Existing users must be told whether old backups still
     restore.
4. **Deprecation window.** Keep an old-version fixture and its converter for at
   least **two subsequent schema bumps** (or a documented major-version
   deprecation note) before removal. Removal requires an owner-visible changelog
   note and a migration path from the last supported version.
5. **Sync peers.** Desktop/server sync rejects mismatched `schemaVersion` today.
   A schema bump must either support the previous version during a transition or
   clearly instruct users to update both sides before syncing; never assume
   bidirectional compatibility without tests.
6. **SQLite database migrations are separate.** Forward-only DB migrations live
   in `crates/core/migrations/`; if a migration changes exported fields, the JSON
   snapshot schema and fixture rules above still apply. Migration 0005 adds
   `tasks.waiting_on` with an empty default, matching the v4?v5 JSON upgrade.
   Browser-local IndexedDB stores load/upgrade saved v4 snapshots the same way
   and write canonical v5 snapshots; older/future store versions are rejected.
7. **Privacy unchanged.** Backup/snapshot JSON contains plaintext task/note data
   (tombstones included), no sync settings, and no tokens. Keep backups private;
   encryption remains a future optional feature.

## v4 ? v5 conversion (implemented v0.33.0, ADR 0021)

- **Accepted input:** `schemaVersion: 4` snapshots on manual backup restore,
  automatic desktop/server backup restore, `/api/v1/backup` and `/api/v1/sync`
  merges, browser-local IndexedDB startup/import.
- **Conversion:** set `schemaVersion = 5` and every task's `waitingOn = ""`
  (any v4 snapshot cannot legitimately carry a waiting-on value; values in a
  fake v4 payload are ignored). All other rows/fields are preserved exactly.
- **Outputs:** every export/backup/sync response and browser-local persisted
  snapshot is v5 with `waitingOn` present.
- **Rejected atomically:** `schemaVersion` ?3 or ?6 returns a validation error
  and leaves existing data untouched.
- **Sync peers:** v0.33 clients/servers accept v4 merge input, but a v0.32 peer
  receiving a v5 response rejects it with a schema-version validation error;
  update both sides together. Backups/restores remain lossless and automatic.
- **Tests:** `backup_compat.rs` covers v4?v5 restore/merge defaults, v5 exact
  restore, active/tombstone + waitingOn coverage, and atomic rejection;
  `browserLocalBackend.test.ts` covers v4 store load + v5 fixture import and
  validation.

## Quick checklist for maintainers

- If `crates/core/tests/backup_compat.rs` fails on the fixture schema assertion:
  stop, implement the conversion/decision above, then add tests/fixtures.
- Run `npm run check` before release; the fixture integration test runs with
  `cargo test --workspace`.
- Manual restore UI lives in `Settings -> Backup`; automatic rolling desktop
  backups and scheduled server JSON backups use the same validated
  `restore_sync_snapshot` path after file selection/API upload (the HTTP restore
  route keeps its 4 MiB limit; raw SQLite file restore is documented for larger
  snapshots).
