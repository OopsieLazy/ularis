# ADR 0009 — Day-specific scheduling (weekday routines + future one-off tasks) and schedule heatmap markers

- **Status:** Accepted and implemented (2026-12-19) — owner-directed M3.7
- **Deciders:** Owner (requested a day-to-day tracker showing tasks on their
  specific days with "both" weekday routines and future one-off tasks, plus
  optional heatmap colour/gradient; approved the agent's plan and recommended
  accessible treatment); Agent (schema, semantics, UI, verification)
- **Related:** `docs/roadmap.md` M3.7, ADR 0004 (routines/adaptive heat),
  ADR 0006 (heatmap sizing), `crates/core/migrations/0003_routine_weekdays.sql`,
  `crates/core/src/domain/routine.rs`,
  `crates/core/src/storage/routine_repo.rs`,
  `apps/ui/src/features/routines/`, `apps/ui/src/features/tasks/`,
  `apps/ui/src/features/heatmap/`
- **Amendment (v0.28.0, 2026-12-22):** weekday schedules are now editable
  after creation through `Database::set_routine_weekdays` + Settings-independent
  routine card inline weekday picker; see ADR 0016 for occurrence/stat rules.
- **Amendment (v1.2.0, 2026-12-29):** the singleton teal-blue schedule dot is
  centered in its heatmap cell (was bottom-right corner) per owner request; the
  states, halo, tooltip/legend/aria semantics, and compact 10 px compatibility
  are unchanged. If additional marker dots are ever added to one cell they
  should be laid out together rather than overlapped.
- **Supersedes/extends:** extends ADR 0004's daily-only routine schedule; keeps
  existing daily routines and their history unchanged via migration default.
  Next free ADR number after 0009 + 0010 (exports) is **0011** for M4 sync.

## Context

Owner request: include a day-to-day tracker that shows only tasks scheduled for
specific days, for the case where someone only does X on Y days, and optionally
use a different heatmap colour / gradient. Focused questions: schedule **both**
weekday recurring routines and one-off tasks scheduled for future dates; the
agent's plan/recommendation was chosen for roadmap ordering and accessible
heatmap treatment.

Current behavior before this ADR: routines are daily from `start_date` until
`archived_on`; `tasks.task_date` already supports arbitrary local dates, but the
Today quick-add only creates tasks for today and there is no UI to pick future
dates. The main heatmap encodes completed-task count only with green intensity.
The Tasks tab's consistency grid is binary done/missed/future/off.

## Decision

### 1. Weekday schedules on routines (schema + core rules)

- Migration **0003** adds `routines.weekdays_mask INTEGER NOT NULL DEFAULT 127
  CHECK (weekdays_mask BETWEEN 1 AND 127)`: 7 bits, bit 0 = Monday … bit 6 =
  Sunday; 127 = every day. Existing routines become daily with identical
  behavior/history.
- Domain `Routine` exposes `weekdays: Vec<u8>` in JSON (`[1..7]`, ISO 1 = Monday
  … 7 = Sunday, sorted unique; all seven = "daily"). Helpers in core validate
  non-empty/1–7, convert mask ↔ list, and check scheduled dates. Migration keeps
  backward-compatible create endpoints: existing requests without `weekdays`
  default to daily; new requests may send `weekdays`.
- `create_routine_with_weekdays(title, start_date, weekdays)` stores the mask and
  materializes the start date only if that weekday is selected; later occurrences
  materialize lazily on matching days as before. `create_routine` remains the
  all-days convenience wrapper.
- `is_scheduled_on(date)` = within `start_date..archived_on` **and** selected
  weekday. Materialization, archive clean-up, and consistency stats all use the
  same rule.
- **Stats/streak semantics:** scheduled days count only selected weekdays;
  current streak walks consecutive *scheduled occurrences* (unscheduled days are
  skipped, e.g. Mon/Wed/Fri completions yield streak 3), with today grace only
  when today is scheduled and unfinished; best streak uses the same immediate
  previous scheduled date rule; last-30 counts schedule occurrences in the
  rolling window. Percent = completed/scheduled rounded half-up as before.
- APIs/UI: `CreateRoutineInput` gains optional `weekdays`; desktop command
  `create_routine` and HTTP `POST /api/v1/routines` accept optional `weekdays`
  (no new endpoints/commands/permissions; CSP/bundle budgets unchanged).
  `Routine` responses include `weekdays`.

### 2. Future one-off tasks use the existing `task_date`

- No schema change: `tasks.task_date` already represents a local calendar day.
- Today's quick-add gets a compact date field (defaults to today, `min=today`;
  invalid past dates are rejected in the panel) that lets the user schedule a
  one-off task for a future day. Today's list shows only tasks whose `task_date`
  is today (existing semantics), including routine occurrences materialized only
  on scheduled weekdays; a future task appears in that future day's detail
  (currently read-only until it becomes Today) and becomes a normal Today task
  when that date arrives. A polite status line confirms the scheduled date and
  the date input resets to Today after a successful add.

### 3. Tasks tab weekday picker & schedule labels

- The Tasks tab form is renamed "Recurring tasks" and includes a compact 7-button
  weekday picker (Mon–Sun, all selected by default = daily; `aria-pressed`,
  full weekday accessible names). Adding a routine sends the selected weekdays;
  empty selection disables Add and is validated in backend/demo/core.
- Cards show a schedule label ("Daily", "Weekdays", "Weekends", or "Mon, Wed,
  Fri") before the consistency meta line. Today occurrences show a `Routine`
  badge (replacing the daily-only `Daily` badge) because a routine may not run
  every day. Existing auto-materialized occurrence rules keep Today showing only
  tasks scheduled for that day.
- Schedule is fixed at creation in M3.7 (no schedule-editing UI yet); the schema
  supports a future edit command without migration.

### 4. Accessible secondary schedule marker on the main heatmap

- The green heat-intensity scale (adaptive completed count) remains the primary
  encoding and is unchanged.
- Overview now also loads routine heatmap data (`useRoutineData` enabled on both
  tabs; refreshed after toggling a routine occurrence so markers/stats stay
  live). For each day with scheduled routines, the main heatmap cell gets:
  - a small teal-blue (`--schedule-accent`) corner dot (`data-schedule` state:
    solid = all scheduled routines done, half = some done, hollow = missed/open,
    faint hollow = upcoming), plus white halo so it reads over green levels;
  - extended accessible button label (`N scheduled recurring tasks, …`) and
    tooltip line with scheduled/completed wording; today's counts come from the
    live task list so toggling updates immediately;
  - a footer legend ("Scheduled" dot) alongside Less→More, and updated sr-only
    figure caption.
- This deliberately avoids a colour-only gradient: shapes, tooltip text,
  legend, and screen-reader labels carry the schedule meaning, while the accent
  dot adds a visible second tone across scheduled days. Owner's "cool gradient"
  idea is satisfied by the two-tone pattern without breaking CVD/AA rules.
- No new backend method: schedule flags are derived from the already-loaded
  `RoutineHeatmap.days` (scheduled/completed per routine) plus live Today tasks.

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| Weekday storage | 7-bit mask column default 127, JSON list 1..7 | Text CSV / separate table of routine weekdays | Mask is compact, constraints enforceable, migration default is one column; JSON list is easy for UI/API |
| Streak semantics | Consecutive scheduled occurrences, skip off days, today grace if today scheduled | Consecutive calendar days only | Mon/Wed/Fri routine should reward each scheduled occurrence; calendar-only would break on built-in off days |
| Schedule editing | Fixed at creation now; schema ready for edit later | Add edit-schedule command/UI now | Keeps M3.7 small; owner asked for scheduling, not editing; history semantics can be designed separately |
| Future one-off tasks | Existing `task_date` + date input in Today quick-add | Separate "scheduled tasks" table / upcoming view | No schema churn, sync-ready; day detail already loads any date; future editability can be added later |
| Heatmap colour idea | Keep green count scale + accessible teal-blue secondary dot (solid/half/hollow/upcoming) with legend/tooltip/aria | Recolour cells by weekday/hue gradient; separate per-weekday palettes | Multiple routines overlap and colour-only meaning fails accessibility/CVD; secondary marker is calm and honest |
| Weekday data refresh | Load routine heatmaps on both tabs; refresh after routine toggles | New schedule-summary endpoint | Avoids new command/route for tiny data; local query is small; bundle/tests stay lean |

## Consequences

**Positive**

- Users can create recurring tasks for specific weekdays (daily remains the
  default) and schedule one-off tasks for future dates; Today/heatmap/lists show
  tasks for their actual scheduled days.
- Existing databases migrate in place (default all-days) with identical daily
  behavior and history; API stays backward-compatible; no new Rust commands,
  permissions, plugins, network calls, or storage tables beyond one column.
- Heatmap adds schedule context accessibly without overloading green intensity
  or colour alone; tooltips/aria/legend explain exact counts.
- Sync-ready data model; M4 sync's future ADR is now **0011** (0010 is exports).

**Negative / trade-offs / known limits**

- Schedule cannot be edited or stopped per-weekday after creation (archive stops
  the whole routine from a date); changing schedule later needs a new command +
  history rules.
- Future one-off tasks are visible read-only in future day detail until that day
  becomes Today (cannot rename/delete future scheduled tasks yet).
- The main schedule dot marks recurring-routine schedules; future one-off tasks
  are not pre-indicated on the heatmap until their day (no year-wide future
  one-off task query).
- Overview now loads routine heatmaps on launch (small local SQLite query; adds
  ~0 data to bundle beyond helper/UI; measured bundle still under budget). If
  startup profiling shows cost, add a lightweight schedule-summary query later.
- Weekday schedule labels are English short names consistent with the existing
  English-only UI.

## Verification

- Core: migration 0003 applied/checked (`migrations.rs` test expects v3);
  weekday routine test covers materialization skips, Mon/Wed/Fri stats/streak
  (fasting today grace then completion extends), heatmap flags, validation
  empty/out-of-range; Rust tests **64 core + 5 desktop + 13 server + 3
  doctests** pass; fmt/clippy clean.
- Server: new HTTP test posts `weekdays: [1,3,5]`, verifies response `weekdays`,
  Monday occurrence/Tuesday empty, and empty-weekday 400 validation.
- UI: demo backend tests for weekday routine + future one-off task; HTTP backend
  test for weekdays request body; ContributionHeatmap test for partial/missed/
  upcoming markers, aria, tooltip; App tests for weekday picker + schedule
  marker live toggle and future-task date scheduling/read-only detail. **115 UI
  tests across 11 files** pass; `npm run check` passes end-to-end; build CSS
  34.40 KB raw / 6.77 KB gzip, JS 297.21 KB raw / **90.40 KB gzip**, HTML
  0.99 KB / 0.49 KB gzip (100/20 budgets met, ~9.6 KB JS headroom).
- Tauri debug build embeds final assets; real WebView2 CDP on seeded DB verified
  Overview Large 1164×444: quick-add date row fits (panel fits, task region 153
  px, note at bottom), date input value/aria, today schedule `done` with aria
  "2 tasks completed; 2 scheduled recurring tasks, all completed (today)",
  schedule legend present, Routine badge, no overflow; Tasks: heading
  "Recurring tasks", 2 cards "Daily · …", 7 weekday buttons all pressed, form
  + heading fit toolbar, no overflow; Compact 844×328 still exact geometry
  (docWidth 844), no console errors. Real screenshots refreshed.
