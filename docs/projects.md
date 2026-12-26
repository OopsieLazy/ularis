# Projects & focused timeline — research, scope, and design (v0.42.0, ADR 0027)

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
3. **One subtask level** (Project → tasks → subtasks); parent progress/status
   rolls up from direct children.
4. **Focused timeline** (not a full PM suite).
5. **Routines first, then projects** (two releases, separate tests/reviews/
   artifacts).

## Gantt feature research (generic landscape)

Common features in mature Gantt/PM tools (Microsoft Project, ProjectLibre,
OpenProject, GanttProject, TeamGantt, Smartsheet, ClickUp, etc.):

| Feature | What it is | Fits first solo Ularis release? |
| --- | --- | --- |
| Timeline bars | Start/end/duration bars on a calendar axis | **Yes** (inclusive start→end, week/month zoom) |
| Milestones | Zero-duration marker | **Yes** (diamond on one date) |
| Progress/status | Open/done, percent complete | **Yes** (leaf done/open; parent done/total roll-up) |
| Dependencies | Finish-to-start (FS), start-to-start (SS), finish-to-finish (FF), start-to-finish (SF), lag | **Simple FS only** with cycle rejection and minimal forward date push; other types/lag later if requested |
| Hierarchy/WBS | Summary tasks and nested subtasks | **One subtask level**; parent roll-up |
| Critical path | Longest chain driving project end | Later (documented, not in first release) |
| Baselines | Saved planned vs actual comparison | Later |
| Resources/workload/leveling | Assignees, capacity, overload detection | Out of scope for solo local-first first release |
| Costs/rates/materials | Budget tracking | Out of scope |
| Working-day calendars/holidays | Skip weekends/holidays, constraints/deadlines | Out of scope initially (calendar-day inclusive dates) |
| Drag/drop resizing, connector drawing | Direct pointer manipulation | Out of scope initially; keyboard-friendly date inputs/table first |
| Resource calendars, WBS coding, reports/printing, filters | PM reporting | Out of scope/later |
| Collaboration/comments/attachments/real-time | Multi-user team features | Out of scope by product (solo, offline/local-first) |

## IP / infringement boundaries

This is engineering research, not legal advice; it records the practical
boundaries used for Ularis.

- **Public-domain method:** Henry Gantt's charts (c. 1910–1915) and Wallace
  Clark's 1922 book popularised the chart; Gantt did not patent or copyright
  the charts and shared examples for others to use and adapt. The generic name
  "Gantt chart" is descriptive.
- **Copyright:** protects specific expression (code, artwork, text, unique
  visual assets), not the idea/function of timeline bars, milestones,
  dependencies, progress, or critical path. Ularis implements **original**
  code, CSS, and SVG from first principles in its own calm paper/green design.
  No code, screenshots, icons, copy, or assets are copied from another product.
- **Trademarks/trade dress:** do not use another product's name/logo or mimic
  its distinctive UI look. Ularis docs use the generic term "Gantt-style"/
  "timeline" descriptively; the product surface is named **Projects**.
- **Patents:** generic dependency scheduling/critical path/resource leveling
  are decades-old techniques; specific software patents can still cover novel
  interactions/algorithms, so the first release sticks to conventional
  finish-to-start constraints and minimal forward shifting, avoiding novel or
  copied interaction patterns. No claim of legal clearance is made.
- **Formats/dependencies:** no proprietary project formats (e.g. `.mpp`) and
  no third-party Gantt library/runtime dependency; data stays in Ularis's
  SQLite/JSON backup/sync schema.

## Data model & rules (implemented v0.42.0, migration 0007, sync schema v7)

- `projects` (`id`, `title`, `created_at`, `updated_at`, `deleted_at`).
- `tasks` additions: `project_id`, `parent_task_id`, `end_date` (inclusive,
  nullable), `is_milestone` (0/1 default 0).
- `project_dependencies` (`id`, `project_id`, `predecessor_task_id`,
  `successor_task_id`, timestamps, `deleted_at`) with unique active edge index.
- Non-project tasks must leave the new fields empty/false; project tasks can't
  be routine occurrences; milestones have no end date and no subtasks; one
  subtask level only.
- Parent completion rolls up from direct children; toggling a parent toggles
  all direct children; parent `done/total` progress in project/timeline.
- Finish-to-start dependencies reject self/cross-project/missing/duplicate/
  cycles; adding a dependency or editing task dates pushes successors forward
  minimally (`pred end + 1 day`), preserving multi-day duration; dates never
  pull earlier automatically; removing an edge keeps dates.
- Deleting a project soft-deletes it, detaches active tasks as ordinary tasks
  (history/heatmap stay), and soft-deletes its dependencies. Deleting a parent
  task detaches active subtasks as top-level tasks and removes dependencies
  touching it; restoring a task restores the row (not deleted edges/detached
  parent links).
- Sync/backup: v7 snapshots add `projects`/`projectDependencies` plus task
  fields; v6/v5/v4 upgrade losslessly; older/future versions reject atomically;
  duplicate active dependency edges from concurrent devices collapse on merge;
  checked-in `backup-v7.json` fixture covers active/tombstone rows.

## UI/UX (implemented)

- **Lazy Projects tab** (`apps/ui/src/features/projects/`, default export lazy
  chunk) plus lazy Tasks consistency board; initial JS drops to ~95.7 KB
  check / ~96.8 KB Vite gzip (budget 100 KB); CSS ~10.4/10.5 KB (budget 20 KB).
- **Projects layout:** project cards list + workspace; create project form;
  inline rename/delete confirmation (tasks stay as ordinary tasks); add task
  form with title, start, optional end, milestone checkbox, parent select;
  accessible **task table** with checkboxes, milestone/subtask badges, date
  ranges, progress/status, inline edit (dates/milestone/Escape cancel/two-step
  delete); **Dependencies** section with predecessor/successor selects and
  remove buttons.
- **Timeline:** original inline SVG (bars/progress, milestone diamonds,
  elapsed/padded grid, month header, dependency elbow arrows, Today dashed line
  when in range, `role="img"` summary, per-row tooltips, Week/Month zoom with
  `aria-pressed`, horizontal scroll region, note when today is outside range).
  Week = 24 px/day, min 2-week range; Month = 9 px/day, min 45-day range.
- **Daily integration:** project tasks on Today/day detail show a **Project**
  badge, hide the Move arrow (dates are edited in Projects), and still support
  completion, title/notes/waiting-on edits; project changes refresh Today/day
  detail/heatmap summaries.
- **Accessibility:** table-first editing, real labels/aria names, 24+ px
  desktop / 40–44 px coarse targets, keyboard-accessible controls, Escape
  cancel/focus returns in inline edit/confirm groups, non-color-only statuses
  (text badges/tooltips/aria), forced-colors overrides for timeline geometry,
  compact header fits 844 px and mobile 360 px reflows with internal timeline
  scroll. Live Chrome axe 0 on project view desktop/mobile.

## Explicit limits / future options

- Finish-to-start dependencies only; no lag/SS/FF/SF, resources, costs,
  baselines, critical path, working-day calendars, or drag editing yet.
- Parent task dates are explicit (not auto-spanned from subtasks); parent
  progress/status rolls up.
- Deleting a parent task from Today detaches subtasks; Undo restores the parent
  only. Project delete has an inline confirmation and no Undo.
- Dates are inclusive calendar days; warning when a week runs past 8 tasks? no,
  nothing special; the timeline uses fixed English short month labels.
- Linux v0.42 artifacts not rebuilt (WSL removed; local Linux artifacts remain
  v0.24.0).- Release evidence (v0.42.0): Windows portable 17,586,688 B SHA-256
  `5a066af271191672193cc496fa7100299f162b720cd0d7f18aec751ed4cabfe8`,
  NSIS 0.42.0 6,697,868 B SHA-256
  `38a52e1fd5d5ec9dd1a5ff003b4eea0a8ca9424c701b6d43c5707c99fd2c1392`,
  `release:verify` passed, clean release PID 27276 (schema-v7 DB 106,496 B);
  see `docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`.
