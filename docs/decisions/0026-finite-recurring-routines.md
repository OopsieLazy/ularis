# ADR 0026 — Finite recurring routines with an optional end date

- **Status:** Accepted and implemented (2026-12-25, v0.41.0)
- **Deciders:** Owner (asked for simple recurring tasks like "record a new video
  every day for a week"; answered defining questions with "End date + presets")
  and Agent (design, migration, compatibility policy, tests, evidence)
- **Related:** `docs/roadmap.md` owner-directed v0.41.0 addition, ADR 0009
  (weekday schedules), ADR 0016 (weekday schedule editing), ADR 0021
  (`waitingOn` + schema v5), `docs/backup-compatibility.md`,
  `crates/core/migrations/0006_routine_end_date.sql`,
  `apps/ui/src/features/routines/ConsistencyBoard.tsx`,
  `docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md`

## Context

Routines (migration 0002, weekday mask in migration 0003) repeat on chosen
weekdays from `start_date` until the user archives them. They handle ongoing
habits like "Exercise every day", but not short finite plans like "Record a new
video every day for one week". The owner asked for simple, easy-to-add finite
recurring tasks as the first half of a new direction (second half: projects +
a focused accessible timeline in v0.42.0).

Constraints: local-first; no new runtime dependency; calm/compact UI; keep the
initial JS budget (only ~2.4 KB headroom before this change); preserve all
existing routine history/streaks; keep desktop, hosted server, browser-local,
and demo behavior aligned; follow the backup/sync compatibility policy when
bumping the schema.

## Decision

1. **Optional inclusive end date on routines (schema v6).**
   - Migration `0006_routine_end_date.sql` adds
     `routines.end_date TEXT NULL CHECK (... YYYY-MM-DD ...)`. Existing rows
     stay `NULL` (ongoing), so all existing routines/history are unchanged.
   - `Routine.end_date` / JSON `endDate` is `Option<NaiveDate>` (ISO date or
     null). `Routine::is_scheduled_on` requires `date <= end_date` when present.
   - `Database::create_routine_with_schedule(title, start_date, weekdays,
     end_date)` is the shared creation path; existing `create_routine` and
     `create_routine_with_weekdays` wrappers keep ongoing behavior.
     Validation rejects an end date before the start date and a finite window
     in which none of the selected weekdays occurs.
   - Materialization filters `end_date IS NULL OR date <= end_date`. Consistency
     stats cut off at `min(today, end_date, archived_on - 1)`. A routine is
     active for current-streak purposes only while today <= end_date; after
     that its current streak is 0 (like archived) while completed history,
     consistency percent, best streak, and last-30-day stats stay intact.
   - Ended routines cannot be rescheduled (`set_routine_weekdays` rejects once
     today is past `end_date`). Editing an end date later and an occurrence
     count alternative are explicitly out of scope for v0.41.0; users can still
     archive early to stop an ongoing routine before its end date.

2. **Sync/backup schema v6 with lossless v4/v5 upgrades.**
   - `SyncRoutine` gains `endDate` and `SYNC_SCHEMA_VERSION` becomes **6**.
   - Restore/merge/import accepts v6 directly, upgrades **v5** by defaulting
     routine `endDate` to null, and keeps the existing **v4** upgrade (task
     `waitingOn = ""` plus routine `endDate = null`). v3 and earlier or v7+
     are rejected atomically before rows change.
   - Added `crates/core/tests/fixtures/backup-v6.json` (active finite routine
     with `endDate`, deleted routine tombstone, existing task/note/tag active +
     tombstone coverage). v4/v5 fixtures stay checked in unchanged.
   - Browser-local IndexedDB snapshots parse schema 4/5/6, default `endDate` to
     null for 4/5, validate v6 end dates, and always export canonical v6.
     Hosted-offline cache seed and server/desktop backup paths use v6 via core.

3. **Transport/API surface.**
   - Tauri `create_routine` accepts optional `endDate`; HTTP
     `POST /api/v1/routines` accepts optional `endDate` (`camelCase` body);
     Tauri/HTTP/browser-local/demo `TaskBackend.createRoutine` accept optional
     `endDate` and return `endDate` on routines. Existing callers that omit it
     keep ongoing routines.

4. **UI: one compact repeat picker with presets.**
   - Tasks-tab quick-add keeps the title input and 7-button weekday picker and
     adds a **Repeat** select (`Ongoing`, `1 week`, `2 weeks`, `1 month`,
     `Custom end date…`) plus a date input when Custom is selected. Add is
     disabled for a missing/past custom date, no selected weekday, or a finite
     window containing no selected weekday.
   - Presets: `1 week` = start + 6 days (7 inclusive calendar days, so daily
     creates 7 occurrences); `2 weeks` = start + 13 days; `1 month` = one
     calendar month's worth of days (clamped month-end math, end = start + 1
     month − 1 day); Custom is inclusive and must be today or later.
   - Cards show `· ends <short date>` while active and a muted **ENDED** badge,
     `· ended <short date>`, no rename/schedule/archive actions, and `—` for
     current streak once `today > endDate`. Future days in the mini grid come
     from core `scheduled` flags, so days after the end date are unscheduled.

## Options considered

| Option | Pros | Cons | Why chosen / not |
| --- | --- | --- | --- |
| Optional inclusive `endDate` + presets (chosen) | Simple mental model ("until this day"), works with any weekday subset, one shared routine/history/grid, easy LWW sync field | New migration/schema bump/fixture; end date fixed at creation | Best fit for owner's "record a video every day for a week" and existing routine cards |
| Repeat N times (occurrence count) | Matches "7 times" wording; no calendar math in UI | Needs weekdays/span count materialization logic; ambiguous for weekday subsets; harder to show in meta/stats | More complexity than needed; date-based plan is clearer for calendar-bound goals |
| One-off task copies | No schema/routine changes | No shared routine card, streak, consistency grid, or edit/archive | Loses the routine feature that makes recurring tasks useful |
| Editable end date / per-date schedule history | More flexible finite plans | Extra API/UI/history semantics; weekday edits already documented as whole-span | Defer; archive early covers stopping; can add with a separate ADR if requested |

## Consequences

- **Positive:** finite recurring plans are first-class routines with the same
  Today occurrences, schedule markers, consistency grid, and sync/backup
  behavior; old routines/backups upgrade losslessly; desktop/server/browser/
  demo parity; no runtime dependency.
- **Trade-offs / limits:** end date is set at creation (not editable); ended
  routines hide rename/schedule/archive actions and have no current streak;
  `Set routine weekdays` after the end date is rejected; old v0.40 sync peers
  receiving v6 reject the snapshot with a clear message (update both sides);
  initial JS budget headroom shrinks to 1.60 KB check (0.44 KB Vite) and CSS
  headroom is 11.46 KB. Future UI should stay lazy/small.
- **Follow-ups / owners:** optional end-date editing or occurrence-count
  semantics only if requested; Projects + focused timeline next (v0.42.0);
  Linux artifacts remain v0.24.0 (WSL removed).

## Verification

- Core: 82 unit tests (including new finite routine materialization/stats/
  validation tests and a v5 DB migration test) + 5 `backup_compat` tests (v4/v5
  upgrade, v6 exact restore, v6 active/tombstone coverage, atomic rejection).
- Server: 24 lib + 1 main tests (new finite routine HTTP test). Desktop: 14
  tests; doctests: 3.
- UI: 200 tests across 21 files (new 1-week quick-add test, ended-card test,
  demo finite routine test, browser-local v6 fixture/finite routine tests, HTTP
  endDate request test).
- `npm run check` components at 0.41.0: version check pass; UI lint/typecheck/
  200 tests/build/bundle pass; hub build/check pass; `cargo fmt --check` +
  clippy `-D warnings` + all Rust tests pass. Bundle check: JS **98.40 KB** /
  100 KB check (Vite 99.56 KB, 1.60 KB / 0.44 KB headroom), CSS **8.54 KB** /
  20 KB check (Vite 8.63 KB).
- Live smokes: browser demo/browser-local/gate (axe 0 28/28, v6 backup, offline
  reload), release WebView2 (delete/undo, Tauri backup schemaVersion 6, menu,
  axe 0 26/28/28, relaunch), hosted server 0.41.0 (online/offline/reconnect,
  axe 0 28/28, sync schema 6) all zero exceptions.
