# ADR 0016 — Recurring routine weekday schedule editing

- **Status:** Accepted and implemented (2026-12-22, v0.28.0)
- **Deciders:** Owner (approved "recurring routine schedule editing/moving" in
  the simpler-improvements backlog on 2026-12-21; asked to continue on
  2026-12-22); Agent (design, migration-free rules, tests)
- **Related:** `docs/roadmap.md` M6 / simple improvements backlog, ADR 0009
  (weekday schedules, which deferred editing), `crates/core/src/storage/routine_repo.rs`,
  `crates/server/src/lib.rs`, `apps/desktop/src-tauri/src/lib.rs`,
  `apps/ui/src/features/routines/ConsistencyBoard.tsx`,
  `apps/ui/src/features/routines/useRoutineData.ts`

## Context

Routines can be created for all days or selected ISO weekdays (migration 0003
`routines.weekdays_mask`, sync schema v4), renamed, and archived permanently.
ADR 0009 deliberately deferred changing a routine's weekday schedule after
creation, so the only way to change days was to archive and create a new
routine (losing the streak/consistency link). The owner approved schedule
editing in the backlog.

Constraints: local-first calm UI; existing schema v4 / sync snapshot format
must not change for this small increment; validation and business rules belong
in `ularis-core`; desktop, hosted server, and demo must behave the same; don't
break the 100 KB initial JS budget.

## Decision

1. **Reuse the existing weekday mask; no migration or sync schema bump.**
   `weekdays_mask` is already part of the v4 backup/sync schema, and sync
   already carries routine `updated_at`, so editing weekdays is a normal
   last-write-wins routine update. `SYNC_SCHEMA_VERSION` stays **4** and the
   v4 fixture/policy is unchanged.
2. **One core rule, `Database::set_routine_weekdays(id, weekdays, today)`.**
   - Validates non-empty ISO weekdays 1–7 via existing `weekdays_to_mask`.
   - Rejects archived routines with a validation error (UI hides the action).
   - Updates `weekdays_mask` and `updated_at`.
   - Soft-deletes **open** occurrences the new mask no longer includes (all
     dates, not just future ones) so day lists never show a routine task on a
     day it is no longer scheduled; completed occurrence rows stay as history
     and completed tasks in the main heatmap are untouched.
   - Materializes `today`'s open occurrence when the new schedule includes
     today; updates are transactional and idempotent through the existing
     `INSERT OR IGNORE` partial unique index.
   - The mask applies to the routine's whole span, so historical consistency
     stats/grid recalculate from the new weekdays (documented trade-off; there
     is no per-date schedule history).
3. **Transport surfaces match rename/archive:** Tauri command
   `update_routine_schedule(id, weekdays, today)`; HTTP
   `PATCH /api/v1/routines/{id}/schedule` with `{ weekdays, today }`
   (Bearer-protected like every API route); `TaskBackend.updateRoutineSchedule`
   implemented by Tauri, HTTP, and in-memory demo adapters. `today` is supplied
   by the shell (never read from the core clock) for deterministic tests and
   matching `archive_routine(on_date)`.
4. **UI:** an **Edit schedule** calendar button on active routine cards opens
   an inline Mon–Sun weekday picker (shared component with quick-add),
   `Save schedule` / `Cancel`; Enter submits, Escape cancels, zero selected
   weekdays disables Save; unchanged selection simply closes. On success
   `useRoutineData` reloads the consistency board, then App refreshes Today's
   tasks. No new runtime dependency and the picker logic stays in the existing
   routines chunk.

## Options considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| Add per-date schedule history (`schedule_changed_on` + old masks) | Edits only affect new days; historical stats never change | New migration, sync schema v5, fixture/version policy work, more complex heatmap/stats queries | Larger than needed for the backlog item; can be added later with an ADR + schema policy |
| Store an override per occurrence instead of editing the routine | Could leave past stats untouched | Duplicates occurrence state, breaks single-mask model, sync/API growth | Not simpler for users or maintainers |
| Editing also changes `start_date`/archive state | More general move | Start/archive changes are destructive to history; archive is intentionally permanent | Out of scope; only weekdays were requested |
| Core reads system UTC date instead of caller `today` | Fewer arguments | Timezone-dependent, untestable around midnight | Existing archive pattern already passes the caller's local date |

## Consequences

- **Positive:** users can move a routine to new weekdays without losing its
  consistency history; no schema migration, sync schema change, dependency, or
  bundle-budget pressure; core/server/desktop/demo parity tested.
- **Trade-offs / known limits:** changing weekdays recalculates past scheduled
  days/consistency percentages because the routine has one mask; completed
  occurrences on deselected weekdays remain visible in day details but no
  longer count as scheduled for the routine; missed open occurrences on
  deselected days are soft-deleted (tombstones kept for sync). Moving a single
  routine occurrence to another date remains unsupported (one-off tasks can be
  moved).
- **Follow-ups:** if users need change-effective-from-a-date semantics, add a
  schema-v5 ADR with explicit conversion/policy tests; reminders/tray/other
  backlog items remain separate.

## Verification

- Core unit tests: rescheduling materializes today when newly scheduled,
  soft-deletes open past/today occurrences that are no longer due, preserves
  completed history, rejects empty/out-of-range weekdays, missing IDs, and
  archived routines.
- Server HTTP test: `PATCH /api/v1/routines/{id}/schedule` moves Friday to
  Sat/Sun (Friday open occurrence removed, Saturday created), moves back and
  recreates Friday's occurrence, rejects empty weekdays/bad dates, rejects
  archived routines.
- Demo/HTTP adapter tests + App test: inline schedule edit updates card meta,
  removes/restores Today's occurrence and heatmap schedule marker, Escape
  cancels, zero browser exceptions in release portable CDP smoke.
- `npm run check` exit 0; sync schema version remains 4 with existing
  `backup_compat` tests passing.
