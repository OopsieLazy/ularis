# Senior-developer review — M3.7 day-specific scheduling & schedule heatmap markers

- **Date:** 2026-12-19
- **Reviewer perspective:** Senior developer reviewing the owner-directed M3.7
  implementation fresh (correctness, time/date semantics, data migration,
  security, performance/budgets, accessibility, maintainability, docs/roadmap)
- **Scope:** weekday recurring routines + future one-off task scheduling +
  secondary accessible schedule markers on the main heatmap; schema migration
  0003; core/desktop/server/UI/tests/docs; owner requests recorded in ADR 0009
  (implemented) and ADR 0010 (export plan, pending M3.8)
- **Verdict:** **Approved.** No blocking findings after fixes; next work is
  M3.8 exports then M4 sync (ADR 0011).

## 1. What was reviewed

- **Migration 0003 (`routine_weekdays.sql`):** adds `routines.weekdays_mask
  INTEGER NOT NULL DEFAULT 127 CHECK BETWEEN 1 AND 127`; old routines default
  to all seven days (daily) with identical history/behavior. Migration registry
  updated and schema version test expects 3.
- **Core (`domain/routine.rs`, `storage/routine_repo.rs`):** `Routine.weekdays:
  Vec<u8>` (ISO 1 = Monday … 7 = Sunday, sorted, serde default all days),
  mask/list validation/conversion helpers, `is_scheduled_on`, `mask_contains_date`;
  `create_routine_with_weekdays`; daily `create_routine` wrapper preserved;
  `materialize_on` filters by weekday mask and validates masks; stats account
  for selected weekdays only (scheduled day count arithmetic, current streak
  through previous scheduled occurrences with today grace when scheduled and
  open, best streak comparing previous scheduled date, last-30 scheduled
  window, heatmap day flags). New weekday core test plus validation test.
- **Desktop/server:** `create_routine` Tauri command and `POST
  /api/v1/routines` accept optional `weekdays` (`Option<Vec<u8>>` / serde default)
  and route through the new core method; omitted weekdays stay daily
  (backward-compatible existing tests). No new command/permission/plugin/route;
  server HTTP test verifies weekdays round-trip, Monday/Tuesday materialization
  and 400 validation.
- **UI data/types/demo/http/tauri:** `Routine.weekdays`, optional
  `CreateRoutineInput.weekdays`; HTTP omits the field when absent and sends
  array when provided; demo backend mirrors mask normalization, weekday
  materialization, schedule stats/streaks/mini-grid flags; tests cover weekday
  routine and future one-off task separation.
- **Tasks tab (`ConsistencyBoard`, `schedule.ts`, `useRoutineData`):** heading/
  copy renamed "Recurring tasks"; 7-button weekday picker (`role=group`,
  `aria-pressed`, full weekday labels, default all days daily, resets after
  add); `onAddRoutine(title, weekdays)` threads selection; card meta uses
  `formatWeekdaySchedule` ("Daily"/"Weekdays"/"Weekends"/"Mon, Wed, Fri");
  RoutineCard labels updated; hook exposes `refresh` for occurrence toggles.
- **Today panel (`DayPanel`, `useTaskData`):** quick-add date field defaults to
  today (`scheduleDate` null follows today), `min=today`, rejects past dates in
  the UI, creates task with chosen `taskDate`; today's list only receives tasks
  whose `taskDate === today`; polite status announces future date and resets the
  date after success; Routine badge replaces Daily; styles for compact date row
  and coarse-pointer sizing.
- **Main heatmap (`heatmap.ts`, `ContributionHeatmap`, `App`):**
  `ScheduleDayInfo`/`ScheduleCellState`/`scheduleCellStateFor`; App enables
  `useRoutineData` on Overview and derives per-day scheduled/completed routine
  counts from `RoutineHeatmap.days` plus live Today task list; cells get
  `data-schedule` dot (solid/half/hollow/faint-upcoming), extended aria label,
  tooltip schedule line and legend; toggling a routine occurrence refreshes
  routine data so markers/stats stay live. Green intensity scale unchanged.
- **Styles:** `--schedule-accent` teal-blue; corner dot pseudo-element with
  white halo and shape states; legend row; quick-add schedule row/date input/
  notice; weekday picker pills; Routine badge; coarse-pointer sizing.
- **Docs/roadmap:** ADR 0009 (implemented), ADR 0010 (export plan owned/approved,
  M3.8 pending, sync ADR 0011), review, roadmap M3.7/M3.8, README,
  ARCHITECTURE, UX, development, HANDOFF, verify-tabular skill, refreshed
  screenshots.

## 2. Findings and resolutions

| # | Area | Finding | Severity | Resolution |
| --- | --- | --- | --- | --- |
| 1 | Schedule stats correctness | A naive weekday implementation that keeps calendar-day streak/count formulas would count unscheduled Tue/Thu as missed and break Mon/Wed/Fri stats; today grace must only apply when today itself is scheduled. | High | Replaced day counts with `scheduled_days_between(mask, start, cutoff)` (full weeks × popcount + remainder); current streak walks previous scheduled dates and applies today grace only when today is scheduled and open; best streak compares `previous_scheduled_day(date) == prev`; last-30 counts scheduled occurrences. Added core + demo backend tests for Mon/Wed/Fri partial completion (3 scheduled, 2 done, 67%, current/best 2, then completing Friday extends to 3). |
| 2 | Migration/back-compat | Adding required weekdays could break existing databases/API clients/UI callers/tests. | High | Column has `DEFAULT 127` + CHECK; Rust serde/domain defaults all 7; desktop/server accept optional `weekdays` and fall back to `create_routine`; UI input optional; existing tests unchanged pass; fixture updated with weekdays; schema version test asserts 3. |
| 3 | Future one-off task visibility | Adding a future-dated task optimistically into Today would show a task scheduled for another day in Today, violating the owner's "only tasks scheduled for specific days" requirement. | High | `useTaskData.addTask(title, taskDate = today)` only inserts into today's list when `created.taskDate === todayIso`; DayPanel defaults date to today (null state follows midnight), validates not past, confirms future scheduling with polite status, resets date. App test verifies future task absent from Today, present in backend that date, and visible in read-only future day detail; selects date cell and ensures Today first state unaffected. |
| 4 | Heatmap accessibility / owner colour idea | A hue gradient based on weekday or colour-only schedule encoding could confuse multiple overlapping routines and fail colour-vision/colour-only rules; cells are 10–24 px. | Medium | Kept green adaptive intensity untouched; added teal-blue corner dot with white halo and shape states (solid/half/hollow/faint upcoming), `data-schedule` for CSS/tests, extended tooltip line, screen-reader label, legend "Scheduled" mark and updated caption. Documented rationale in ADR 0009/UX. Owner's requested two-tone/gradient look is present without colour-only meaning. |
| 5 | Live marker/stats freshness | Enabling routine data on Overview (previously loaded only on Tasks tab) means cached routine board would not update when a Today routine occurrence is toggled, leaving stale markers/stats (caught by existing App Tasks test failing after enabling on Overview). | High | Exposed `refresh` from `useRoutineData` (its reload function) and added App `handleToggleTask` that awaits `toggleTask` and refreshes routine data when `task.routineId !== null`; today's schedule counts also derive from live task list. Existing flow + new App marker test pass and toggle changes today cell from open→done. |
| 6 | UI fit / panel height | Adding a weekday picker to the Tasks toolbar and a date row to the Today quick-add could overflow/wrap badly at compact widths (820/300 px panel) or push the note out of the 340 px main area. | Medium | Styled weekday picker as compact 7×20×26 px pill buttons inside a 470 px max-width wrapping toolbar form; date row is 22 px with 112 px native date input. Real Tauri CDP verified Overview panel fits (quick-add 61 px, task region 153 px, note bottom 403 ≤ app bottom 414), Tasks toolbar heading 303 + add 470 fits inside 1070 px content with all 7 buttons pressed, compact 844×328 geometry/docWidth still exact. Coarse pointer sizes added (36 px date input/32 px weekday buttons, 16 px input text). |
| 7 | API/demo/schema parity | Core schedule rules duplicated in browser demo/HTTP adapters could drift (matches precedent for routines). | Medium | Demo mirrors normalization/materialization/stats/streaks with identical formula and tests; HTTP passes/omits weekdays correctly and test asserts body; server test verifies weekdays end-to-end. README/ARCHITECTURE/development document parity. |
| 8 | Security/budget | New exports plan could add deps; scheduling should not add permissions/plugins/network or blow budget. | Medium | No new Rust commands/plugins/permissions/CSP changes; only one migration column and client-side helpers. Bundle: JS 90.40 KB gzip (+1.58 KB; under 100 KB with ~9.6 KB headroom), CSS 6.77 KB gzip (+0.39 KB; under 20 KB), HTML 0.49 KB. ADR 0010 explicitly defers PDF lib/drag-out and requires owner approval before any dependency. |
| 9 | Tests/evidence | Only unit tests would not prove real layout, schedule marker rendering, or weekday picker. | High | `npm run check` passed after final code with **115 UI tests / 11 files** (6 new: backend weekday routine + future one-off, http weekdays body, heatmap schedule marker tooltip/aria, App weekday picker/marker toggle, App future date scheduling), **64 core + 5 desktop + 13 server + 3 doctests**; real Tauri debug build + seeded WebView2 CDP verified Overview date row/legend/today marker aria/Routine badge/panel fit, Tasks heading/cards/weekday picker fit, Compact 844×328 exact geometry, zero console errors; seeded desktop + hosted m3-visual screenshots refreshed; final clean binary launched from empty DB for playtest. |

## 3. Fresh-angle checklist

### Correctness
- Weekday mask bits map ISO Monday=bit0…Sunday=bit6 consistently in Rust and
  TypeScript (`isoWeekdayOf` converts JS Sunday=0 to 7); validation rejects
  empty/out-of-range; `scheduled_days_between` handles leap years and spans
  >1 week; stats tested for partial Mon/Wed/Fri; archive still soft-deletes
  open occurrences from archive date and preserves history; first occurrence
  skipped if start date not selected; materialization idempotent.
- Future task creation uses existing `task_date`; Today list filters by exact
  date; future day detail read-only until the date arrives; note flush/rollover
  unchanged; date input `scheduleDate=null` follows today across midnight.
- Heatmap marker states: done (all scheduled completed), partial (some),
  open (today none yet), missed (past none), upcoming (future). Today's counts
  use live tasks, past/future/year use routine day flags; summer/leap/year
  navigation keys untouched.

### Security / privacy
- No new commands/endpoints/permissions/plugins/network; only local SQLite
  migration column with CHECK; server route accepts bounded `Vec<u8>` validated
  against 1..7; no secrets logged; markdown/html export plan (ADR 0010)
  requires escaping and safe filenames before implementation; no telemetry.

### Performance
- Bundle remains under budgets: 90.40 KB gzip JS (≈9.6 KB headroom), 6.77 KB CSS,
  0.49 KB HTML. Overview now issues one small local routine-heatmap query per
  year/today key (existing endpoint; local SQLite; no new route) and routineData
  cached; no extra per-cell DOM beyond one CSS pseudo-element on scheduled days;
  `useMemo` maps keep renders scoped; `DayCell` memo still compares schedule
  props; no new runtime dependencies. Monitor budget during M3.8/M4/M6.

### Architecture
- Shared Rust core owns schedule rules/stats/migration; desktop and server only
  pass optional weekdays; shared React UI owns presentation/state; backend
  adapters share contract; browser demo mirrors behavior with tests. ADR 0009
  records schedule decision; ADR 0010 records export scope/format decisions;
  next free ADR for sync is 0011. No change to local-first/offline operation;
  future sync schema ready (weekdays field in routines rows).

### Accessibility/UX
- Weekday buttons are native buttons in labelled group with `aria-pressed` and
  full weekday accessible names; Add disabled when no days selected; date input
  has label/aria-label `Task date` and visible "DAY" label; future scheduling
  confirmed via `role="status"` polite region; Routine badge readable text.
- Heatmap schedule markers not colour-only: shape states + legend + tooltip +
  extended screen-reader day labels; contrast: teal-blue dot graphics on white/
  green with white halo, text tokens unchanged; 4 axe scans still pass zero
  violations (color-contrast disabled in jsdom) for Today, day detail, Tasks
  board, desktop frame; keyboard order/focus unchanged; coarse-pointer targets
  sized.
- Today panel still fits 340 px main height with date row; compact unaffected;
  phone 360 px hosted checks pass (docWidth 360 tasks/overview), refreshed
  screenshots show no clipping.

### Maintainability
- Pure schedule helpers (`schedule.ts`) and schedule mask helpers/unit tests;
  comments explain weekday/streak/grace and heatmap secondary marker; no dead
  code; labels renamed consistently; docs/ADR/review updated; migration
  forward-only with version bump; generated temp scripts outside repo. Known
  gaps (edit schedule, future task actions, one-off heatmap pre-indication,
  schedule editing) recorded honestly in ADR/handoff.

### Docs/roadmap
- v0.10 approval log records owner's 2026-12-19 answers (roadmap plan, both
  schedule types, export click/no-drag + recommended formats/overview, task+
  day note scope); M3.7 Done; M3.8 Approved next; M4 Sync next ADR 0011. README
  status/features/tests/build, ARCHITECTURE, UX, development, HANDOFF,
  verify-tabular skill, ADR 0009/0010, review, and refreshed screenshots reflect
  this state. Historical M3.6 review/ADR numbers kept as history.

## 4. Verification summary (final M3.7 code, 2026-12-19)

| Check | Result |
| --- | --- |
| `npm run lint` / `typecheck` | Pass |
| `npm run test:ui` | **115 passed** / 11 files (6 new M3.7 UI tests); 4 axe scans zero violations with color-contrast disabled |
| `npm run build:ui` | Pass; CSS 34.40 KB raw / **6.77 KB gzip**; JS 297.21 KB raw / **90.40 KB gzip**; HTML 0.99 KB / **0.49 KB gzip** (budgets met) |
| `cargo fmt --all --check` / `cargo clippy --workspace --all-targets -- -D warnings` | Pass |
| `cargo test --workspace` | Pass: **64 core + 5 desktop + 13 server** tests + **3 doctests** |
| `npm run check` | Pass end-to-end after final code |
| Tauri `build --debug --no-bundle` | Pass; embedded hashes `index-BWJUteHp.css`, `index-DrTvU3DY.js` |
| Live Tauri/WebView2 CDP runtime (seeded) | Overview Large 1164×444: app 1140×420, panel 300×340, quick-add 61 px, date input 112×23 px value 2026-12-19 labelled "Task date", task region 153 px, note bottom 403 ≤ panel bottom 414, `panelFits=true`, today schedule `done`, today aria includes "2 tasks completed; 2 scheduled recurring tasks, all completed (today)", schedule legend present, Routine badge, no overflow; Tasks tab: heading "Recurring tasks", 2 cards "Daily · …", 7 weekday buttons all pressed, add x647..1117 width 470 / heading x47..350 fit toolbar x47..1117 (`addFits=true`), no overflow; Compact 844×328 app 820×304, docWidth 844, today schedule done; zero console issues |
| Real screenshots | Seeded final Tauri `PrintWindow` Large/Compact captures + hosted m3-visual PWA screenshots refreshed (`today-panel.png` shows date row, schedule dots, legend, Routine badges; `tasks-consistency.png` shows Recurring tasks + weekday picker) |
| Owner playtest launch | Seeded DB deleted; final clean binary launched from empty local DB at 1164×444 Large/panel-open (PID in HANDOFF) and left running |
| CI on GitHub | **Not run** |

**Not verified / known gaps:** physical mouse drag/resize and Linux runtime;
native screen reader and physical phone install/touch; startup/memory/RSS
budgets; schedule editing/future-task actions/heatmap pre-indication for future
one-off tasks as listed in ADR 0009; M3.8 exports and M4 sync not implemented
yet; PDF generation intentionally deferred pending owner-approved approach.
