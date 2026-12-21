# ADR 0014 — M4 Sync: full-snapshot last-write-wins merge engine + authenticated server endpoint

- **Status:** Accepted and **In progress (phase 1 implemented 2026-12-20)** — core
  merge engine + server `/api/v1/sync` endpoint complete; desktop pairing
  settings/network client/UI and automatic offline queue are phase 2 (next).
- **Deciders:** Owner (roadmap M4 approved; "continue build" / "build the rest"
  instructions); Agent (snapshot shape, deterministic conflict rules, endpoint
  shape, phase split)
- **Related:** `docs/roadmap.md` M4, ADR 0005 (server auth), ADR 0009
  (weekday routines), ADR 0010 (exports), ADR 0013 (Phone host),
  `crates/core/src/domain/sync.rs`, `crates/core/src/storage/sync_repo.rs`,
  `crates/server/src/lib.rs`

## Context

Roadmap M4 elevates sync as the next priority so desktop and phone/server
databases converge without data loss. Existing schema already has client-side
UUIDv7 ids, UTC millisecond timestamps, `updated_at`, and soft-delete
`deleted_at` tombstones on tasks, daily notes, and routines. Missing pieces:
a deterministic merge algorithm shared by both shells, and an authenticated
server endpoint that applies it. Desktop has no settings screen or HTTP client
capability yet; that remains phase 2.

Design drivers: small personal dataset (hundreds/thousands of rows); no new
runtime dependencies in phase 1; deterministic, symmetric conflict resolution;
no silent resurrection of deleted rows; safe handling of lazy routine
occurrences created with different ids on different devices; strict input
validation at the server boundary; keep other API routes at 128 KiB body limit.

## Decision (phase 1)

1. **Full-snapshot sync, not cursors in v1.** A snapshot contains every row
   (active + tombstones) for tasks, notes, and routines: `SyncSnapshot { tasks,
   notes, routines }` with camelCase JSON. `Database::export_sync_snapshot()`
   returns canonical ordering; no per-device change-log table/migration is
   needed. Size cap for sync route is 4 MiB while ordinary routes stay 128 KiB.
2. **Deterministic symmetric merge in core (`merge_snapshots`):**
   - Row comparison order is total: `updated_at` first, then remaining fields
     in a fixed struct/derived order (ADR wire structs derive `Ord` with
     `updated_at` first). `merge(A,B) == merge(B,A)` and merge is idempotent.
   - Routines conflict by `id` (including weekday list/deleted tombstone).
     Notes conflict by `date`; tombstones win only when newer (deleted note
     bodies are sanitised to empty).
   - Tasks merge by `id` first (same-id tombstone vs active handles deletion);
     active recurring-task occurrences with the same `(routine_id, task_date)`
     but different ids collapse to the greater row, so the winner id propagates
     and the unique active-occurrence index cannot fail across devices.
   - Incoming rows are validated/normalized before merge: title 1–200, task
     notes ≤4000, daily-note body ≤10000 and active bodies non-empty, routine
     weekdays non-empty ISO 1–7; invalid input returns CoreError validation and
     leaves stored data untouched.
   - `Database::merge_sync_snapshot` loads existing rows, merges existing +
     incoming, and atomically replaces the three tables in one transaction
     (union of both sides; lost duplicate routine-occurrence loser rows are
     removed). Returns canonical merged snapshot. Shared by server and future
     desktop client so conflict rules cannot drift.
3. **Server endpoint `POST /api/v1/sync`:** protected by existing Bearer auth,
   rate-limit, Origin/Host guard, security headers/no-store; body is a
   `SyncSnapshot`, response is the merged canonical snapshot. Route-specific
   4 MiB body limit layer; ordinary CRUD routes retain 128 KiB (tested both
   oversized sync accepted and oversized task rejected). Invalid rows return
   JSON `400 {code:"validation"}`; storage errors sanitised/logged.
4. **Phase 2 (next, not yet implemented):** desktop sync settings surface
   (server URL, token, device name; local storage), Rust/network HTTP client
   (new dependency/capability to be recorded here once chosen, e.g. reqwest or
   Tauri HTTP plugin; Tauri currently has no network permission), manual
   "Sync now" + optional auto-sync when reachable, offline pending/error/synced
   status never blocking local logging, merge server snapshot into local
   desktop DB via `merge_sync_snapshot`, and simulated two-device tests through
   the real desktop client. Desktop/phone currently share the local DB only
   while the built-in Phone server (ADR 0013) is running.

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| Cursor vs snapshot | Full snapshot union merge | Per-row updated_at cursor + client change log | Snapshot is tiny for personal data, avoids new migration/cursor state, and is symmetric/idempotent; 4 MiB sync route cap added |
| Conflict policy | Row-level LWW by `updated_at` + deterministic field tiebreak | Field-level merge; CRDTs; manual conflict UI | Simple, predictable, testable; clock skew caveat documented; field-level/CRDTs much larger scope |
| Routine occurrence conflicts | Collapse active same `(routine_id,task_date)` different ids to greater row | Force deterministic occurrence IDs migration; reject duplicates | Avoids breaking existing schema/unique index during multi-device lazy materialization; winner id propagates symmetrically |
| Merge implementation | Shared Rust core pure merge + transactional table replacement | SQL upserts only; client-side merge duplicated | Symmetric total ordering easy to test in Rust; atomic and shared by shell/server; data volume small |
| Body limit | Route-specific 4 MiB for `/v1/sync`, keep 128 KiB elsewhere | Raise global limit; chunked pagination | Preserves strict limits on normal endpoints; pagination/cursors deferred |
| Phase split | Core + server now; desktop network/UI next | Block server until full client ready | Smaller verified commits/good history; network dependency decision isolated |

## Consequences

**Positive**

- Sync merge rules now exist once in core and are exposed via a tested,
  authenticated server endpoint; deterministic symmetry/idempotence, tombstone
  propagation, routine-occurrence collision handling, validation, and large
  snapshot support verified.
- No new dependencies/migrations/capabilities in phase 1; existing app/bundle
  behavior unchanged. Server can already accept snapshots from a script/future
  desktop client.
- Clean commit history: core engine commit, server endpoint commit, then docs.

**Negative / limits**

- LWW uses device timestamps; significant clock skew can make an older edit
  win. Ties resolve deterministically but user sees one value (no manual
  conflict merge UI). Documented caveat.
- Full snapshots rewrite all rows in one transaction; fine for personal data
  but not for very large multi-user datasets. 4 MiB cap yields JSON 413 on
  oversized sync.
- Tombstones are kept forever in snapshot (no purge policy yet).
- **Desktop client/settings/auto-sync not built yet**; no UI visibility of sync
  status from the app; phone/desktop data only converge via shared DB when
  Phone host runs or after phase 2. M5 Linux/CI and M6 hardening remain later.
- Actual cross-network two-device client test waits for phase 2; phase 1 tests
  simulate devices with core snapshots and HTTP endpoint calls.

## Verification

- `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D
  warnings`, `cargo test --workspace`: pass — **70 core + 6 desktop + 15 server**
  tests + 3 doctests.
  - Core tests: merge symmetric/idempotent/LWW/tiebreak; routine occurrence
    same routine/day different ids collapses to newer completion + preserves
    weekdays; tombstones propagate to active queries; invalid title/empty active
    note rejected atomically without changing stored snapshot.
  - Server test: `/api/v1/sync` requires auth (401), accepts empty snapshot,
    merges task+note, newer edit wins and older ignored, merged note visible via
    ordinary `GET /notes/{date}`, >128 KiB snapshot (400 tasks) accepted, invalid
    blank title returns 400 validation; existing oversized task body test still
    413.
- Existing UI/desktop checks unaffected (no UI/desktop changes this phase; last
  full `npm run check` was M3.9 with 125 UI/12 files; release portable app PID
  7372 remains running from prior build).
