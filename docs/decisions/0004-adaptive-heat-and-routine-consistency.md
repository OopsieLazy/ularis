# ADR 0004 — Adaptive heat scale and per-task routine consistency

- **Status:** Accepted and implemented (2026-12-18), owner-directed addition
  alongside Milestone 3 (sometimes called "M2.5")
- **Deciders:** Owner (direct request in the 2026-12-18 prompt: adaptive
  GitHub-like colour scaling and a per-task consistency tab); Agent (formulas,
  schema, UI details)
- **Related:** `docs/roadmap.md`, `docs/ARCHITECTURE.md`, `docs/ux.md`,
  `crates/core/src/heatmap.rs`, `crates/core/src/storage/routine_repo.rs`,
  `crates/core/migrations/0002_routines_and_task_links.sql`
- **Supersedes:** the fixed heat thresholds originally described in M0/M2
  (1→1, 2–3→2, 4–5→3, 6+→4) for years whose peak exceeds 8.

## Context

The owner asked two related questions/requests on 2026-12-18:

> "does the heat map algo take into account current, total, and most comments
> per day to calculate what is the best colour gradient for overall timeline.
> kinda how when beginning 5-10 commits are darker green but if you start
> averaging higher commits per day those previous ones get lighter. Pretty good
> so far, have a similar tab to the git one but for individual tasks, the
> heatmap showing each individual task and if you are actually completing the
> task consistently. Go"

The previous heatmap used permanent fixed thresholds. That is predictable, but
it means a heavy year saturates at level 4 and a new higher-volume habit does
not change how older, smaller days read. The owner explicitly wants the GitHub
contribution-graph behaviour: colour bands relative to the year's busiest day
so earlier smaller days lighten as the yearly peak grows.

Separately, "individual tasks" could have meant many things (arbitrary tasks,
projects, tags, weekly schedules, or daily habits). Their examples and Ularis's
"consistency is the game" positioning point at **daily recurring tasks** ("did
I actually do Exercise every day?"). This ADR records the simplest faithful
version: one consistency grid per daily task, with binary done/missed cells.

## Decision

### 1. Adaptive overall heat scale

Keep the five levels and the same green palette; change how a count maps to a
level:

```text
scale = max(yearPeak, 8)        # 8 = HEAT_BASELINE_PEAK (low-volume floor)

completed = 0                   → level 0
completed > 0 and < 25% scale   → level 1
>= 25% and < 50% scale          → level 2
>= 50% and < 75% scale          → level 3
>= 75% scale                    → level 4 (the peak day is always 4)
```

- **The floor of 8 keeps low-volume years identical to the old fixed table**
  (1→1, 2–3→2, 4–5→3, 6+→4). Once a day exceeds 8, the year's busiest day drives
  the gradient; for example, 5 tasks is level 3 at peak 10 and level 2 at peak
  20, and 10 is level 4 at peak 10 but level 3 at peak 20.
- **Ratios use integer cross-multiplication** (`count * 4 >= scale * 3`, etc.),
  so there is no floating-point rounding drift.
- **Authoritative implementation is Rust** (`heat_scale`, `heat_level_for` in
  `crates/core/src/heatmap.rs`). `list_day_summaries(year)` computes the year's
  peak and returns each day's `heatLevel`. The TypeScript mirror in
  `apps/ui/src/features/heatmap/heatmap.ts` (`heatScale`, `levelForCompleted`)
  exists for optimistic live recolouring of today and the in-memory browser
  demo; both are unit-tested.
- **Today's live count participates in the peak.** The UI merges the current
  task list into the year's counts and passes the resulting peak to
  `buildHeatmapWeeks(year, days, yearPeak)`. `yearPeak` defaults to `0` for
  standalone calendar tests, but the App always passes the real year peak so
  the adaptive levels are not overwritten by fixed recomputation.
- Totals (footer annual count/active days, today's task count) are still shown,
  but they do not drive colour bands — the year's peak does. The scale is
  scoped to the displayed calendar year, not all-time.

### 2. Daily recurring tasks ("routines") and per-task grids

- **One new core concept: `Routine`** with `title` (same trimmed 1–200-character
  validation as tasks), `start_date`, optional `archived_on` (exclusive end),
  UTC timestamps, and a UUIDv7 id. Only daily schedules are supported; weekly or
  custom cadence is deliberately out of scope.
- **Migration `0002_routines_and_task_links.sql`** adds the `routines` table
  and a nullable `tasks.routine_id` column plus indexes. A partial unique index
  guarantees at most one active occurrence per `(routine_id, task_date)`.
- **Occurrences are ordinary task rows.** `materialize_routine_tasks(date)`
  lazily inserts one open task per routine scheduled on that date
  (`start_date <= date < archived_on`, with `archived_on IS NULL` meaning still
  active). `list_day_tasks(date)` materializes then calls the pure
  `list_tasks(date)`; the desktop command and HTTP `GET /tasks?date=` both use
  it. Completing a routine is therefore the normal task toggle and contributes
  to the overall heatmap too; the raw `list_tasks` stays side-effect free for
  internal callers and tests.
- **Rename** updates the routine and every non-deleted occurrence (including
  completed history), inside a transaction. **Archive** is permanent in v1:
  `archived_on = on_date`, open occurrences on/after `on_date` are soft-deleted,
  completed history stays, and no new occurrences are generated from that date
  onward. Archiving on `on_date` makes `on_date` itself unscheduled (so an
  archived-today routine does not count today as a missed day).
- **Consistency stats are computed in core** (`get_routine_heatmap`) so every
  shell and the API agree:
  - `scheduledDays`: inclusive calendar days from `start_date` through today
    (or `archived_on - 1` when archived), clipped to at least 0.
  - `completedDays`: scheduled days with a non-deleted completed occurrence.
  - `consistencyPercent`: rounded percentage (half-up) of completed/scheduled.
  - `currentStreak`: consecutive completed scheduled days ending today; if
    today is still open, the run ending yesterday counts (today has grace until
    it is over); always 0 for archived routines.
  - `bestStreak`: longest consecutive calendar-day completed run within the
    scheduled span.
  - `last30ScheduledDays` / `last30CompletedDays`: rolling 30-day window ending
    today, clipped to the scheduled span.
  - Every day of the requested year (365/366) is returned with `scheduled` and
    `completed` flags, so the UI never infers schedules.
- **`get_routine_heatmap` is binary, not intensity-scaled:** green = completed,
  pale grey-green = scheduled and missed, outlined pale = future scheduled day,
  outline/ink ring = today still open, transparent = not scheduled. There is no
  adaptive intensity per routine because each day is simply done or not done.

### 3. Tasks tab UI

- Header gains a two-tab pill (ARIA `tablist`, roving tabindex,
  ArrowLeft/Right/Home/End): **Overview** (heatmap + Day panel, and the Today
  toggle) and **Tasks** (per-task consistency board). The tab is hidden on no
  screen; it sits between the brand and year switcher.
- **Tasks board (`ConsistencyBoard`)** shows a toolbar with "Daily tasks"
  heading, short explanation, and a quick-add input (creates a daily routine
  starting today; Enter or "+" submits, draft clears only on success). Cards
  are two-column on wide screens, one column on phones:
  - title + "Archived" pill when archived;
  - rename button (inline input, Enter saves, Escape cancels) and archive
    button with a two-step inline confirmation ("Stop tracking future days?
    History stays visible.") — no browser `confirm` dialogs;
  - meta line with all-time consistency ("83% all-time (40/48 days)");
  - three stats: Last 30 days (percent + completed/scheduled), Current streak,
    Best streak (archived shows "—" for current streak);
  - compact `RoutineHeatmap` grid (7 px cells, 2 px gap on desktop; 4 px / 1 px
    on ≤ 640 px phones so the full 53/54-week year fits without horizontal
    scrolling; a tiny-screen fallback starts scrolled to the newest weeks).
- `RoutineHeatmap` is non-interactive for assistive tech: one `role="img"` with
  a summary label ("Consistency for Exercise in 2026: 40 of 48 scheduled days
  completed (83%)…") and native `title` tooltips per square for mouse users; it
  does not add 365 extra tab stops per card.
- In the Today task list, routine occurrences display a small **DAILY** badge,
  can be checked off normally, and do not expose per-copy edit/delete controls
  (rename/archive lives on the Tasks tab). Past-day detail stays read-only.
- Opening the Tasks tab flushes any pending note and asks the desktop shell to
  widen to the with-panel size (the board needs full width even if the Day panel
  was hidden); returning to Overview restores the previous panel-open window
  state. Returning to Overview via the tab keeps keyboard focus on the tab
  instead of auto-focusing quick-add.
- Routine data loads only while the Tasks tab is active (`useRoutineData`), so
  Overview startup does no routine queries. State is keyed by
  `{backend, year, today}` and mutations re-fetch before resolving.

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| Adaptive vs fixed heat | Year-peak scale with floor 8 and 25/50/75% bands | Keep fixed table; or global all-time peak | Owner explicitly asked for GitHub-like lightening; floor 8 keeps low-volume users' familiar thresholds and avoids punishing new users; all-time scope would change past years when a new year starts (year scope is predictable) |
| Peak value | Busiest day in the displayed year, including live today | Average/day or total commits | Owner specifically described "most commits per day" / averaging higher causing older days to lighten; 25/50/75% bands are easy to explain |
| Per-task tracking model | Daily routines lazily materialized as ordinary tasks with `routine_id` | Separate occurrences table; project/tag system; arbitrary task list | Reusing `tasks` keeps toggle/soft-delete/notes/overall heatmap/search semantics in one place; daily habits match "consistently"; projects/tags can be proposed later |
| Routine stats location | Core `get_routine_heatmap` + shared domain types | Compute stats in React from 365 day flags | Multiple shells + HTTP API must agree; core is authoritative per the project's "one core, multiple shells" architecture principle |
| Archive semantics | Permanent `archived_on` exclusive, soft-delete open occurrences | Hard delete; unarchive toggle | Preserves completed history and sync tombstones; unarchiving would turn the gap into retroactive missed days |
| Mini-grid interaction | Decorative `role="img"` + title per cell | 365 focusable buttons per routine | One tab stop per card, not hundreds; stats and card labels carry exact numbers for screen readers |
| Phone fit | Responsive 4 px cells fitting the whole year; fallback scroll to latest | Horizontal scroll from January | A blank Jan–Aug grid on phone hid the recent consistency story; 4 px cells still show pattern and exact stats are beside them |
| Routine occurrence edits | Toggle only in Today; rename/archive on Tasks tab | Full edit/delete per occurrence | A daily task's identity belongs to the routine; per-copy delete would be recreated by materialization anyway and confuse history |

## Consequences

**Positive**

- The overall heatmap now gives the GitHub-like relative gradient the owner
  asked for, while a new/light user still sees the original 1/2/3/4 bands.
- One routine definition drives Today occurrences, past-day detail, overall
  completion counts, and the Tasks consistency grid; no duplicate task model.
- Consistency math lives in core with unit tests, so desktop and the hosted
  server behave identically.
- Tasks tab is keyboard-accessible, axe-clean in tests, responsive at 360 px,
  and does not increase Overview startup queries.
- Existing databases upgrade automatically via migration 0002; existing
  one-off tasks have `routine_id = NULL` and behave unchanged.

**Negative / trade-offs**

- Only daily recurring routines exist; there is no weekly/monthly schedule or
  custom cadence yet.
- Archiving is irreversible in the UI (history remains visible; archived cards
  stay muted at the end of the board).
- Routine occurrences contribute to the overall daily heatmap as well as their
  own grid, so completing a routine raises the day's count/peak. This is
  intentional ("tasks done today") but worth remembering when reading overall
  intensity.
- Adaptive colour means an old day's shade can change when a new yearly peak is
  recorded. The tooltip/aria label and footer/legend always give the exact count;
  the colour is relative, not a permanent score.
- `buildHeatmapWeeks` takes an explicit `yearPeak`; callers that omit it get the
  fixed low-volume table. App passes the real peak (covered by tests).
- Deleting a routine occurrence through the API does not stop it from being
  recreated on the next day-list materialization, because the routine is still
  scheduled. The UI hides per-occurrence delete for routine rows.

**Follow-ups**

- Consider weekly/custom schedules or a "pause" (vs permanent archive) only with
  owner approval.
- M4 sync must include `routines` rows and `tasks.routine_id`; both already use
  UUIDv7 ids, UTC timestamps, and soft deletes (`routines.deleted_at` exists).
  Migration 0002 adds the necessary shape.

## Verification

- Core: 62 unit tests + 3 doctests (adaptive heat bands, floor, peak day,
  boundary rounding, large counts; routine CRUD/materialization/archive/rename,
  consistency stats, migration 0002, file persistence).
- Desktop: 5 tests; `list_routine_heatmaps`, `create_routine`, `rename_routine`,
  `archive_routine` commands compiled; `list_tasks` materializes via
  `list_day_tasks`.
- Server: 12 tests include over-HTTP routine create → materialize → toggle →
  consistency board → rename → archive flow (plus auth, rate limit, Origin/Host
  guard, JSON errors, body-size 413, notes, and static security headers).
- UI: 89 tests across 9 files, including adaptive helper/App tests, demo
  backend routine consistency test, Tasks tab add/rename/archive + keyboard tab
  tests, and an axe scan with routine cards.
- Real seeded server + headless Edge/CDP pass confirmed adaptive levels
  (Dec 1 peak 10 → level 4; Dec 5 count 5 → level 3; Dec 10 count 3 → level 2;
  today 2 completed → level 1), Tasks cards "83% all-time (40/48 days)" /
  "69% all-time (20/29 days)", and 360 px layout with no horizontal overflow.
  Axe coverage for the Tasks board with routine cards is in `src/a11y.test.tsx`.
