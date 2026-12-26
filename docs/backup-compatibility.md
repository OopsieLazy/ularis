# Backup & sync schema compatibility policy

- **Status:** Active (introduced v0.26.0, 2026-12-22)
- **Applies to:** manual JSON backups (`Settings -> Backup`),
  automatic rolling desktop backups (`<app data>/backups/ularis-auto-*.json`),
  scheduled server JSON backups (`ULARIS_BACKUP_DIR` -> `ularis-server-*.json`,
  v0.29.0), `/api/v1/backup`, and `/api/v1/sync`.
- **Current snapshot schema:** `SYNC_SCHEMA_VERSION = 8`
  (`crates/core/src/domain/sync.rs`), matching SQLite schema v8 (project
  working weekdays/non-working dates/currency/baseline timestamp, task
  assignee/cost/baseline fields, dependency type/lag added v1.0.0/ADR 0028).
  Schema v7, v6, v5, and v4 snapshots are still accepted and upgraded to v8
  on restore/merge/import (v7 adds v8 scheduling defaults while keeping
  projects/dependencies/task project fields; v6 adds empty projects/
  dependencies; v5 also routine `endDate = null`; v4 also `waitingOn = ""`).

## Why this exists

All backup/sync transports share one `SyncSnapshot` JSON format: full rows for
tasks (including notes, `waitingOn` metadata, and routine links), daily notes,
routines (weekdays and optional end date), and day tags, plus soft-delete
tombstones, projects (working calendar/currency/baseline timestamp), and
typed/lagged project dependencies. The current format is v8. Restore/merge/
import accept v8, v7 (v8 metadata defaults), v6 (empty project lists + null/
false task project fields), v5 (also routine `endDate = null`), and v4 (also
`waitingOn = ""`); any other `schemaVersion` is rejected before rows change
so old or future data is never silently misread.

## Rules

1. **Never silently reinterpret or discard old data.** Snapshots from every
   released schema version stay recognizable. If a conversion is not available,
   restoring/syncing an old snapshot must fail clearly with an "update Ularis"
   message, leaving the current database untouched.
2. **Keep checked-in fixtures.** `crates/core/tests/fixtures/backup-v4.json`
   (pre-`waitingOn`), `backup-v5.json` (pre-`endDate`), `backup-v6.json`
   (pre-projects), `backup-v7.json` (pre-v1 scheduling), and `backup-v8.json`
   (current) are loaded by `crates/core/tests/backup_compat.rs`. Do not regenerate old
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
   `tasks.waiting_on` with an empty default; migration 0006 adds
   `routines.end_date` nullable; migration 0007 adds `projects`,
   `project_dependencies`, and nullable/defaulted task project fields;
   migration 0008 adds project working calendar/currency/baseline, task
   assignee/cost/baseline, and dependency type/lag.
   Browser-local IndexedDB stores load/upgrade saved v4/v5/v6/v7 snapshots the
   same way and write canonical v8 snapshots; older/future store versions are
   rejected.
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

## v5 → v6 conversion (implemented v0.41.0, ADR 0026)

- **Accepted input:** `schemaVersion: 6` directly; `schemaVersion: 5` and
  `schemaVersion: 4` on manual backup restore, automatic desktop/server backup
  restore, `/api/v1/backup`, `/api/v1/sync` merges, and browser-local
  IndexedDB startup/import.
- **Conversion:** set `schemaVersion = 6`; for v5 default every routine's
  `endDate = null` (any value in a fake v5 payload is ignored). For v4 also
  default every task's `waitingOn = ""`. All other rows/fields are preserved
  exactly.
- **Outputs:** every export/backup/sync response and browser-local persisted
  snapshot is v6 with routine `endDate` present (null for ongoing).
- **Rejected atomically:** `schemaVersion` 3 or earlier and 7 or later return a
  validation error and leave existing data untouched.
- **Sync peers:** v0.41 clients/servers accept v5/v4 merge input, but a v0.40
  peer receiving a v6 response rejects it with a schema-version validation
  error; update both sides together. Backups/restores remain lossless and
  automatic.
- **Tests:** `backup_compat.rs` covers v4→v6, v5→v6, v6 exact restore,
  active/tombstone + endDate/waitingOn coverage, merge acceptance of v4/v5,
  and atomic rejection; `browserLocalBackend.test.ts` covers v4 store/v5
  fixture/v6 fixture import and exports canonical v6.

## v6 → v7 conversion (implemented v0.42.0, ADR 0027)

- **Accepted input:** `schemaVersion: 7` directly; `schemaVersion: 6`, `5`,
  and `4` on manual backup restore, automatic desktop/server backup restore,
  `/api/v1/backup`, `/api/v1/sync` merges, and browser-local IndexedDB
  startup/import.
- **Conversion:** set `schemaVersion = 7`; every task gets
  `projectId = null`, `parentTaskId = null`, `endDate = null`,
  `isMilestone = false`. For v6 this is the only change; v5 also defaults
  routine `endDate = null`; v4 also defaults task `waitingOn = ""`.
  Projects/projectDependencies are empty for all older versions (fake fields in
  old payloads are ignored). All other rows/fields are preserved exactly.
- **Outputs:** every export/backup/sync response and browser-local persisted
  snapshot is v7 with `projects` and `projectDependencies` arrays and task
  project fields present.
- **Merge rule:** duplicate active dependency edges for the same
  `(project_id, predecessor_task_id, successor_task_id)` created with
  different IDs on concurrent devices collapse to the greatest row (like
  routine occurrences), so the unique active-edge index stays valid.
- **Rejected atomically:** `schemaVersion` 3 or earlier and 8 or later return a
  validation error and leave existing data untouched.
- **Sync peers:** v0.42 clients/servers accept v6/v5/v4 merge input, but a
  v0.41 peer receiving a v7 response rejects it with a schema-version
  validation error; update both sides together. Backups/restores remain
  lossless and automatic.
- **Tests:** `backup_compat.rs` covers v4→v7, v5→v7, v6→v7, v7 exact restore,
  active/tombstone + project/dependency/milestone/waitingOn coverage, merge
  acceptance of v4/v5/v6, atomic rejection, and project sync/edge collapse;
  `browserLocalBackend.test.ts` covers v4/v5/v6 fixture imports and v7
  project fixture import, exporting canonical v7.

## v7 → v8 conversion (implemented v1.0.0, ADR 0028)

- **Accepted input:** `schemaVersion: 8` directly; `schemaVersion: 7`, `6`, `5`,
  and `4` on manual backup restore, automatic desktop/server backup restore,
  `/api/v1/backup`, `/api/v1/sync` merges, and browser-local IndexedDB
  startup/import.
- **Conversion:** set `schemaVersion = 8`. For a project row add
  `workWeekdays = [1,2,3,4,5,6,7]`, `nonWorkingDates = []`, `currency = ""`,
  `baselineSavedAt = null`. For each task add `assignee = ""`,
  `costCents = null`, `baselineStartDate = null`, `baselineEndDate = null`.
  For each dependency add `dependencyType = "FS"`, `lagDays = 0`.
  Projects/dependencies/task project fields are preserved from v7; in v6 and
  older they remain dropped/defaulted as before. All other rows/fields are
  preserved exactly; fake v8 fields in old payloads are ignored.
- **Outputs:** every export/backup/sync response and browser-local persisted
  snapshot is v8 with all new fields present.
- **Merge rule:** active duplicate dependency edges for the same
  `(project_id, predecessor_task_id, successor_task_id)` still collapse to the
  greatest row so the unique active-edge index stays valid.
- **Rejected atomically:** `schemaVersion` 3 or earlier and 9 or later return a
  validation error and leave existing data untouched.
- **Sync peers:** v1.0.0 clients/servers accept v7/v6/v5/v4 merge input, but a
  v0.42 peer receiving a v8 response rejects it with a schema-version
  validation error; update both sides together. Backups/restores remain
  lossless and automatic.
- **Tests:** `backup_compat.rs` covers v4/v5/v6/v7→v8 upgrades, v8 exact
  restore, active/tombstone/calendar/metadata/baseline/typed-dependency
  coverage, merge acceptance of v4/v5/v6/v7, atomic rejection, and project
  sync/edge collapse; `browserLocalBackend.test.ts` covers v4-v7 fixture
  upgrades, v8 fixture import, canonical v8 export, and persistence.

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
