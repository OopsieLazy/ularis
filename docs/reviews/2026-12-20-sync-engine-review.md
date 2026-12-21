# Senior-developer review — M4 Sync phase 1 (merge engine + `/api/v1/sync`)

- **Date:** 2026-12-20
- **Scope:** ADR 0014 phase 1: `SyncTask`/`SyncNote`/`SyncRoutine`/`SyncSnapshot`
  domain types, `export_sync_snapshot`/`merge_sync_snapshot` in core, server
  `POST /api/v1/sync`, route-specific body limit, tests
- **Verdict:** **Approved for phase 1.** Core/server merge is deterministic,
  symmetric, validated, and tested. Desktop settings/network client/auto-sync
  and remaining M5/M6 are explicitly still pending.

## Findings/resolutions

| Area | Finding/risk | Resolution |
| --- | --- | --- |
| Conflict symmetry | Row-by-row SQL `WHERE excluded.updated_at >` can break symmetry on equal timestamps and mixes server/client results. | Core builds union in Rust and chooses max under total derived ordering (`updated_at` first, fixed tiebreak), then atomically replaces tables. Tests prove `merge(A,B)==merge(B,A)`, idempotence, LWW, equal-timestamp tiebreak. |
| Routine occurrence collisions | Two devices lazily materialize same routine/day with different UUIDs; partial unique index would reject; naive LWW per id could leave duplicate active tasks or divergent ids. | Core first merges by id (handles same-id tombstone), then collapses active routine occurrences by `(routine_id, task_date)` to greater row; winner id propagates in both directions, loser row omitted and removed from DB. Test covers different-id completion conflict + weekday preservation. |
| Tombstones / notes | Deleted notes/tasks must propagate without resurrecting cleared notes body. | Export includes deleted_at rows; merge compares tombstones by updated_at; deleted note bodies sanitized empty; validation rejects active empty daily notes. Test verifies task/note tombstones disappear from ordinary queries after merge. |
| Validation / atomicity | Untrusted HTTP rows must not bypass title/notes/note/weekday rules or partially corrupt DB. | `sanitize_incoming` validates/normalizes all rows before load/merge; replace transaction atomic; invalid title/empty note tests show stored snapshot unchanged. |
| Body limits / auth | Full snapshot can exceed 128 KiB, but raising all endpoints weakens DoS guard. | Sync route has its own `DefaultBodyLimit` 4 MiB subrouter merged before auth/Origin layers; standard routes keep 128 KiB. Tests: >128 KiB sync snapshot accepted; oversized task body still 413; `/api/v1/sync` auth 401 without token, 200 with token; invalid JSON/validation maps to 400 JSON. |
| Maintainability/history | Need share rules with future desktop client and granular commits. | Pure `merge_snapshots` in core exposed via Database methods; server thin wrapper. Phase split into core commit + server commit + docs commit (good readable history), ADR 0014 records phase 2 network/client dependency decision clearly. |
| Docs/roadmap | M4 is now partially done; must not falsely mark complete. | Roadmap M4 In progress/phase 1 listed; ADR 0014 status In progress; HANDOFF/README/ARCH/development/skill review updated; phase 2 desktop pairing/settings/HTTP client/offline queue and remaining M5/M6 explicit. |

## Verification

`cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D
warnings`, `cargo test --workspace`: pass — **70 core + 6 desktop + 15 server**
unit tests + 3 doctests. No UI/desktop files changed in phase 1; prior UI full
check M3.9 (125 UI tests/12 files) remains latest for unchanged UI.

## Remaining gaps (honest)

- Desktop sync settings (URL/token/device name), network HTTP client (new
  dependency/capability to be approved/recorded), Sync now/auto-sync, status UI,
  and client-side server-snapshot merge via `merge_sync_snapshot` not built yet.
- LWW clock skew caveat, unbounded tombstone history, 4 MiB snapshot cap;
  no cursor/incremental sync; no manual conflict resolution UI.
- M5 Linux packaging/CI artifacts/versioning and M6 hardening/v1 still pending.
