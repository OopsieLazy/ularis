# Projects & focused timeline — research, scope, and design (v1.0.0, ADR 0027 + 0028)

## Owner direction

On 2026-12-25 the owner asked to continue with an addition:

> recurring tasks (like if i want record a new video everyday for a week)
> simple and easy to add, and projects for larger tasks to be split into (use
> gnatt charts as a reference --> research into features that could be
> included into tabular without infringing, again this is a solo
> (offline/online-local app) not hack/interfaceable).

Finite recurring tasks shipped first as **v0.41.0** (ADR 0026). Owner answers
for projects/timeline:

1. **New lazy Projects tab** (third top-level tab; compact 844 px header still
   fits all three tabs).
2. **Project tasks are normal tasks** linked to a project with a date range;
   they appear in Today/day detail on their start date (`task_date`), can be
   checked off there or in the project view, and count on the heatmap like any
   task.
3. **One subtask level** (Project -> tasks -> subtasks); parent progress/status
   rolls up from direct children.
4. **Focused timeline** (not a full PM suite).
5. **Routines first, then projects** (two releases, separate tests/reviews/
   artifacts).

v0.42.0 shipped the initial Projects/timeline scope. On 2026-12-26 the owner
asked to fix the remaining known project limits (finish-to-start only, calendar
days, no resources/costs/baselines/critical path/drag editing, parent dates not
auto-spanning subtasks) and complete the final tag. Owner answers (ADR 0028):

1. **All listed, lightweight**.
2. **Per-project working weekdays (default every day) + explicit non-working
   dates**.
3. **Optional assignee + flat cost** in one plain project currency label.
4. **Tag v1.0.0 with owner-accepted known issues** (recorded in
   `docs/known-issues.md`).

## Gantt feature research (generic landscape)

Common features in mature Gantt/PM tools (Microsoft Project, ProjectLibre,
OpenProject, GanttProject, TeamGantt, Smartsheet, ClickUp, etc.):

| Feature | What it is | v1.0.0 status |
| --- | --- | --- |
| Timeline bars | Start/end/duration bars on a calendar axis | **Yes** (inclusive start->end, week/month zoom, drag move/resize) |
| Milestones | Zero-duration marker | **Yes** (diamond on one date, drag move) |
| Progress/status | Open/done, percent complete | **Yes** (leaf done/open; parent done/total roll-up) |
| Dependencies | FS, SS, FF, SF, lag | **Yes** (all four types + 0-3650 working-day lag; cycle/parent/duplicate rejection; minimal forward push) |
| Hierarchy/WBS | Summary tasks and nested subtasks | **One subtask level**; parent progress and dates auto-span direct children |
| Critical path | Longest chain driving project end | **Yes** (derived zero-float leaf tasks + tight links; Critical text badges/timeline highlight; no resource-constrained path) |
| Baselines | Saved planned vs actual comparison | **Yes** (one snapshot per project; timeline baseline bars + table ranges) |
| Resources/workload/leveling | Assignees, capacity, overload detection | Lightweight **assignee label only**; no capacity/leveling |
| Costs/rates/materials | Budget tracking | Lightweight **flat task cost + project currency total**; no rates/materials/accounting |
| Working-day calendars/holidays | Skip weekends/holidays, constraints/deadlines | **Yes** (per-project working weekdays default every day + explicit non-working dates <=500; no working hours) |
| Drag/drop resizing, connector drawing | Direct pointer manipulation | **Yes** for bar move/resize + milestone move; no drag connector drawing (dependency form/list) |
| Resource calendars, WBS coding, reports/printing, filters | PM reporting | Out of scope/later |
| Collaboration/comments/attachments/real-time | Multi-user team features | Out of scope by product (solo, offline/local-first) |

## IP / infringement boundaries

This is engineering research, not legal advice; it records the practical
boundaries used for Ularis.

- **Public-domain method:** Henry Gantt's charts (c. 1910-1915) and Wallace
  Clark's 1922 book popularised the chart; Gantt did not patent or copyright
  the charts and shared examples for others to use and adapt. The generic name
  "Gantt chart" is descriptive.
- **Copyright:** protects specific expression (code, artwork, text, unique
  visual assets), not the idea/function of timeline bars, milestones,
  dependencies, progress, working calendars, baselines, or critical path.
  Ularis implements **original** code, CSS, and SVG from first principles in
  its own calm paper/green design. No code, screenshots, icons, copy, or assets
  are copied from another product.
- **Trademarks/trade dress:** do not use another product's name/logo or mimic
  its distinctive UI look. Ularis docs use the generic term "Gantt-style"/
  "timeline" descriptively; the product surface is named **Projects**.
- **Patents:** conventional dependency scheduling (FS/SS/FF/SF with lag),
  working-day date arithmetic, zero-float critical path, baseline snapshots,
  and simple drag date editing are decades-old generic techniques; specific
  software patents can still cover novel interactions/algorithms, so Ularis
  implements straightforward original forms (forward-only minimal date push,
  table-first editor, simple SVG bars/handles) and avoids novel or copied
  interactions. No claim of legal clearance is made.
- **Formats/dependencies:** no proprietary project formats (e.g. `.mpp`) and
  no third-party Gantt library/runtime dependency; data stays in Ularis's
  SQLite/JSON backup/sync schema. `serde_json` was already a workspace crate
  (used by server/desktop) and is now also a direct core dependency for the
  project non-working-date JSON column; no new third-party runtime crate.

## Data model & rules (implemented v0.42/v1.0.0, migrations 0007 + 0008, sync schema v8)

- `projects`: `id`, `title`, `created_at`, `updated_at`, `deleted_at`, plus
  v1.0.0 `work_weekdays_mask` (default 127 = Mon-Sun), `non_working_dates`
  (JSON sorted unique ISO dates, max 500), `currency` (trimmed <=12 chars or
  empty), `baseline_saved_at` (UTC timestamp or NULL).
- `tasks` additions: `project_id`, `parent_task_id`, `end_date` (inclusive,
  nullable), `is_milestone` (0/1), plus v1.0.0 `assignee` (trimmed <=80,
  empty default), `cost_cents` (optional integer 0..1e12), `baseline_start_date`
  / `baseline_end_date` (baseline snapshot dates, nullable).
- `project_dependencies`: `id`, `project_id`, `predecessor_task_id`,
  `successor_task_id`, `dependency_type` (`FS`/`SS`/`FF`/`SF`, default `FS`),
  `lag_days` (0..3650 working days, default 0), timestamps, `deleted_at`;
  unique active pair index `(project_id, predecessor_task_id, successor_task_id)`.
- **Validation/shape:** non-project tasks must leave project/assignee/cost/
  baseline fields empty/null/false; project tasks can't be routine
  occurrences; milestones have no end date and no subtasks; one subtask level
  only; baseline start/end must both be set or both absent with end >= start;
  working weekdays non-empty/unique 1..7; non-working dates valid/sorted unique
  <=500; currency <=12/no controls; assignee <=80/no controls; cost/lag ranges
  enforced in core and TS mirrors.
- **Parent dates/progress:** parent completion rolls up from direct children;
  toggling a parent toggles all direct children; parent dates auto-span active
  direct children (start = min child start, end = max child effective end,
  single day -> end NULL); parent edit date/milestone inputs are disabled while
  derived; parent done/total progress in project/timeline. Parents are not
  dependency endpoints; legacy edges touching parents are ignored by schedule
  normalization/critical path.
- **Dependencies/calendar:** FS = successor start >= next working day after
  predecessor end + lag; SS = successor start >= predecessor start + lag;
  FF = successor end >= predecessor end + lag; SF = successor end >=
  predecessor start + lag. Reject self/cross-project/missing/duplicate/cycles
  and parent endpoints. Adding a dependency or editing dates normalizes in
  topological order: minimal forward push preserving working-day duration,
  dates never pull earlier automatically; removing an edge leaves dates.
  Changing project working calendar/non-working dates normalizes forward only.
- **Critical path:** core computes early/late dates in working days over leaf
  tasks; zero-float tasks and tight links populate derived
  `ProjectDetail.criticalTaskIds` / `criticalDependencyIds`; demo/browser-local
  mirror the same algorithm; summary parent tasks are excluded.
- **Baselines:** save snapshots active task start/effective-end dates and sets
  `baseline_saved_at`; clears previous baseline fields first (including
  tombstones, bumping timestamps); clear resets all baseline fields and
  timestamp; moving dates/metadata never alters baseline snapshots.
- **Deleting:** deleting a project soft-deletes it, detaches active tasks as
  ordinary tasks (clears project/parent/end/milestone/assignee/cost/baseline
  fields), and soft-deletes dependencies. Deleting a parent task detaches active
  subtasks as top-level tasks and removes dependencies touching it; restoring a
  task restores the row (not deleted edges/detached parent links); child
  delete/restore re-derives parent dates.
- **Sync/backup:** v8 snapshots add v1.0.0 project/task/dependency fields and
  upgrade v7/v6/v5/v4 losslessly (v7 keeps projects/dependencies/task project
  fields with new defaults; older versions default as before); older/future
  versions reject atomically; duplicate active dependency edges collapse on
  merge; checked-in `backup-v8.json` fixture covers active/tombstone/calendar/
  metadata/baseline/typed-dependency rows.

## UI/UX (implemented v0.42-v1.0.0)

- **Lazy Projects tab** (`apps/ui/src/features/projects/`, default export lazy
  chunk) plus lazy Tasks consistency board; initial JS 95.95 KB check / 97.05
  KB Vite gzip and CSS 11.04/11.17 KB (budgets 100 KB JS / 20 KB CSS).
- **Projects layout:** project cards list + workspace; create project form;
  inline rename/delete confirmation (tasks stay as ordinary tasks); keyed
  **Schedule & budget** panel (Working days Mon-Sun checkboxes, non-working
  date input/chips, Currency, baseline status, Save settings); add task form
  with title, start, optional end, milestone checkbox, parent select, optional
  assignee/cost; accessible **task table** with checkboxes, milestone/subtask/
  summary/critical badges, dates, Details (assignee/cost/baseline), progress/
  status, inline edit (dates/assignee/cost/milestone/Escape cancel/two-step
  delete; parent dates disabled with "Follows subtasks"); **Dependencies**
  section with predecessor/successor selects, FS/SS/FF/SF type select, lag
  input, list meta and Remove.
- **Timeline:** original inline SVG (bars/progress, milestone diamonds,
  elapsed/padded grid, month header, typed dependency elbow arrows, baseline
  bars beneath current bars, critical highlights, Today dashed line when in
  range, `role="img"` summary, per-row tooltips, Week/Month zoom with
  `aria-pressed`, horizontal scroll region, note when today is outside range).
  Week = 24 px/day, min 2-week range; Month = 9 px/day, min 45-day range.
  Pointer drag moves bars / resizes edges with overlay preview + polite live
  status; parent summary rows are not draggable; table remains keyboard path.
- **Daily integration:** project tasks on Today/day detail show a **Project**
  badge, hide the Move arrow (dates are edited in Projects), and still support
  completion, title/notes/waiting-on edits; project changes refresh Today/day
  detail/heatmap summaries.
- **Accessibility:** table-first editing, real labels/aria names, 24+ px
  desktop / 40-44 px coarse targets, keyboard-accessible controls, Escape
  cancel/focus returns in inline edit/confirm groups, non-color-only statuses
  (Critical/text badges/tooltips/aria), forced-colors overrides for timeline/
  baseline/critical/drag/badges, compact 844 header fits 3 tabs and 360 mobile
  reflows with internal timeline scroll. Live axe 0 on project views desktop/
  mobile/WebView2.

## Explicit limits / accepted issues

- Dependencies support FS/SS/FF/SF with non-negative working-day lag 0..3650;
  no negative lag/leads, in-place dependency type/lag editing (remove/re-add),
  or drag connector drawing.
- Working calendars use whole weekdays + explicit non-working dates; no
  working hours/half-days/per-resource calendars or automatic holiday imports.
- One baseline snapshot per project; tasks created after save have no baseline
  until re-saved; no multiple baselines/report export. Parent dates derived
  while children exist; baseline stores active task dates only.
- Resources/costs are lightweight solo metadata (assignee + flat cost +
  project currency); no rates, time tracking, leveling, catagory budgets, or
  accounting. Critical path does not account for resources.
- Deleting a parent task from Today detaches subtasks; Undo restores the parent
  only. Project delete has inline confirmation and no Undo.
- Dates are inclusive calendar days; timeline month labels are fixed English
  short months. Project metadata is not yet in task/day Markdown/CSV exports.
- Linux v1.0.0 artifacts not rebuilt (WSL removed; local Linux artifacts
  remain v0.24.0) — owner-accepted known issue in `docs/known-issues.md`; human
  live assistive-tech sessions, clean-VM checks, unsigned installers and owner
  ops also accepted there.
- Release evidence (v1.0.0): Windows portable 17,991,680 B SHA-256
  `c6b713b0aafc054a4bb90be242f7ed2ad95e9ed1032ae774edb9e3aaf3ef6463`,
  NSIS 1.0.0 6,787,602 B SHA-256
  `98ab94db2f096e152a89194eb489480f7114bf0458989a0a2ac56e447dbefd66`,
  `release:verify` passed, `clean:debug` freed 10.69 GB, clean release PID
  27684 (schema-v8 DB 106,496 B); see
  `docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md` and
  `docs/known-issues.md`.
