# ADR 0027 — Projects with one-level subtasks and a focused accessible timeline

- **Status:** Accepted and implemented (v0.42.0, 2026-12-25)
- **Deciders:** Owner (asked for projects for larger tasks split into subtasks,
  using Gantt charts as a reference and researched IP-safe features; answered
  defining questions with "New Projects tab", "Normal tasks in a project",
  "One subtask level", "Focused timeline", "Routines first, then projects")
  and Agent (research, data model, core rules, lazy UI, tests, evidence)
- **Related:** `docs/roadmap.md` owner-directed v0.42.0 addition,
  `docs/projects.md` (research summary), `crates/core/migrations/0007_projects_and_timeline.sql`,
  `crates/core/src/storage/project_repo.rs`,
  `apps/ui/src/features/projects/`,
  `docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`

## Context

The owner wanted projects for larger tasks that can be split into subtasks,
with a Gantt-style visual reference, while keeping Ularis a calm solo
local-first app (no teams, accounts, network integrations, or plugins). The
initial JS budget was already tight (98.40 KB check / 99.56 KB Vite before
this change), so any new view must be lazy-loaded and original. The Gantt
method has a public-domain lineage (Henry Gantt; Wallace Clark's 1922 book;
Gantt did not patent or copyright the charts) and generic functional features
(timeline bars, milestones, progress, finish-to-start links, critical path,
baselines, resources) are ideas rather than protected expression. We avoid
copying another product's code, assets, visual trade dress, branding, or
proprietary formats and add no runtime dependency (see `docs/projects.md`).

## Decision

1. **Data model (migration 0007, sync/backup schema v7).**
   - New `projects` table: `id`, `title` (1–200 trimmed chars),
     `created_at`, `updated_at`, `deleted_at`.
   - `tasks` gains nullable `project_id`, `parent_task_id`, `end_date`
     (inclusive, `NULL` = single day), and `is_milestone` (0/1, default 0).
     Project tasks remain ordinary task rows: they appear in Today/day details
     on `task_date`, count on the heatmap by `task_date`, export, back up, and
     sync. Non-project tasks must keep the new fields empty/false; project tasks
     can't be routine occurrences.
   - New `project_dependencies` table: `id`, `project_id`,
     `predecessor_task_id`, `successor_task_id`, timestamps, `deleted_at`,
     with a unique partial index over active `(project_id, predecessor,
     successor)` edges. Only one dependency type is implemented:
     finish-to-start.
   - One subtask level: a parent must be an active top-level task in the same
     project, non-milestone, and subtasks cannot have children. Milestones are
     single-day tasks (`end_date = NULL`) and cannot own subtasks.

2. **Core rules (`project_repo`, mirrored in lazy demo/browser-local backends).**
   - Project CRUD: create, rename, list with top-level task counts/completed
     counts and earliest/latest task dates, get detail (tasks + dependencies),
     delete. Deleting a project soft-deletes it, detaches its active tasks
     (`project_id/parent/end_date/is_milestone` cleared) so they survive as
     ordinary tasks, and soft-deletes its dependencies.
   - Completion roll-up: when a task has active direct children, its
     `completed_at` is synced to "all children completed" (subtask toggles,
     creates, deletes, and restores update the parent). Toggling a parent
     toggles all direct children together. Leaf tasks keep normal toggle
     behavior. Parent progress is `done/total` from direct children.
   - Dependencies: adding rejects self-links, cross-project/missing tasks,
     duplicate active edges, and cycles (reachability check). After adding
     a dependency or editing a task's dates, the project schedule is
     normalized in topological order: each successor is pushed forward
     minimally to `predecessor.effective_end + 1 day`, preserving multi-day
     duration; dates never move earlier automatically. Removing a dependency
     leaves dates as they are.
   - Task dates: project task `end_date` must be null or >= `start_date`;
     milestones reject an end date. Generic task `delete_task` detaches active
     subtasks (keeping them as top-level tasks) and soft-deletes dependencies
     touching the removed task; project task transfer (`Move` dialog) is
     rejected because dates live in Projects. Generic task updates preserve
     project fields.

3. **Transport surfaces.** Tauri commands and Bearer-protected HTTP routes
   cover project CRUD, `GET /projects/{id}/tasks` detail, project task create/
   edit, and dependency add/remove; existing task toggle/delete/restore routes
   work for project tasks too. Tauri/HTTP/browser-local/demo/hosted-offline
   `TaskBackend` implementations match. Sync/backup v7 adds `projects` and
   `projectDependencies`, task project fields, and accepts/upgrades v6, v5, and
   v4 snapshots losslessly (new fields default null/false/empty); v3 and v8+
   reject atomically. Added `backup-v7.json` fixture with active/tombstone
   coverage; duplicate active dependency edges from concurrent devices collapse
   on merge like routine occurrences.

4. **UI: lazy Projects tab + table-first accessible timeline.**
   - A third header tab **Projects** opens a lazy `ProjectsBoard` chunk
     (`Suspense` loading line); the existing Tasks consistency board is also
     lazily loaded so the initial JS stays under budget (see consequences).
     Tab keyboard navigation and global shortcuts now cover three tabs
     (`1` Overview, `2` Tasks, `3` Projects; Home/End/Arrow wrap).
   - Layout: project list cards (title, percent, completed/top-level count,
     date span, progress bar) + workspace with project header (inline rename,
     inline delete confirmation explaining tasks stay as ordinary tasks), new
     task form (title, start, optional end, milestone checkbox, parent select
     for top-level non-milestone tasks), task table (tree order, subtask
     indentation, checkbox with parent roll-up, badge for milestone/subtask,
     dates, progress/status, inline edit form with dates/milestone and Escape
     cancel, two-step delete confirmation), dependencies form/list with
     predecessor/successor selects and remove buttons, and timeline.
   - Timeline: original inline SVG in Ularis's calm palette with month header,
     major/minor grid lines, bars (inclusive start→end, width proportional to
     days), progress fill, milestone diamonds, finish-to-start elbow arrows
     with arrowheads, Today dashed line when today falls inside the padded
     range, Week/Month zoom buttons (`aria-pressed`), horizontal scroll region,
     `role="img"` aria summary, per-row `<title>` tooltips, and a note when
     today is outside the range. The task table above is the accessible
     keyboard editor/list alternative; meaning is not color-only. Week zoom
     uses 24 px/day with a minimum two-week range; Month uses 9 px/day with a
     minimum 45-day range; short projects never collapse to empty space.
   - Project tasks keep their normal Today/day-detail behavior: they show a
     **Project** badge, hide the Move arrow (dates are edited in Projects), and
     can still be toggled/completed/edited for title/notes/waitingOn; project
     edits refresh Today/day detail/heatmap summaries.

## Options considered

| Option | Pros | Cons | Why chosen / not |
| --- | --- | --- | --- |
| New lazy Projects tab + normal task rows + focused timeline (chosen) | Preserves Today/heatmap/exports/backup/sync; one task system; explicit owner choices; original accessible UI; no dependency | New migration/schema bump; backend parity surface; some added CSS/JS (kept lazy) | Owner selected every recommended option; fits local-first calm scope |
| Projects as a separate task system | Isolated schedule model | Duplicates task logic, breaks heatmap/Today, larger sync/backup impact | Violates one-core/sync-ready principles |
| Full Gantt PM suite (resources, costs, baselines, critical path, multi-dependency types, drag) | More planning power | Heavy UI/logic, tests, bundle/time; clashes with solo calm app; more IP/patent surface to assess | Out of scope; research recorded in `docs/projects.md`; can revisit |
| Tasks tab with existing board | Fewer top-level tabs | Board already dense; projects need workspace/table/timeline; would clutter consistency cards | Dedicated lazy tab is clearer; compact header verified at 844 px |
| Initial JS budget workaround only (trim labels) | No extra lazy chunk | Still tight, fragile, Tasks board already big | Lazy-loading Tasks board alongside Projects gave 4+ KB headroom and clean split |

## Consequences

- **Positive:** projects/subtasks/milestones/dependencies work offline on
  desktop, hosted server, browser-local static PWA, hosted offline cache, and
  demo; old backups/snapshots restore losslessly; no runtime dependency; no
  telemetry/network surface; original accessible timeline/table; project tasks
  stay first-class daily tasks; initial JS drops to **95.72 KB check / 96.83 KB
  Vite** gzip (4.28 KB check / 3.17 KB Vite headroom) with CSS **10.43/10.54 KB**
  gzip (budget 20 KB), because both Projects and the Tasks consistency board
  are now lazy chunks.
- **Trade-offs / limits:** dependency model is finish-to-start only; dates
  push forward but never pull earlier automatically; deleting a parent from
  Today detaches subtasks and generic Undo restores only the parent task (no
  Undo for project deletion); project tasks are scheduled in Projects (Move
  arrow hidden); parent task dates don't auto-span subtask dates (progress
  does roll up); no resource/cost/baseline/critical-path views; task table and
  timeline require horizontal scrolling on narrow screens; `project` fields
  on non-project tasks are rejected in sanitize; localized date labels are
  fixed English short months like the rest of the UI.
- **Follow-ups / owners:** possible later end-date/lag/multi-dependency types,
  critical path/baselines, drag-in-timeline (with keyboard alternatives), or
  parent-date auto-span only if requested; no new dependencies without owner
  approval; Linux artifacts remain v0.24.0 until rebuilt on Linux/WSL.

## Verification

- Core: **87 unit tests** (new project CRUD/subtask/milestone/summary/roll-up,
  dependency shift/cycle/duplicate validation, and v6→v7 migration tests) +
  **7 backup-compat tests** (v4/v5/v6→v7 upgrades, v7 exact restore/fixture
  coverage, v4/v5/v6 merge acceptance + atomic rejection, project sync/merge
  with duplicate edge collapse). Server: **25 lib + 1 main** (new project HTTP
  routes test). Desktop: 14 tests; doctests 3.
- UI: **209 tests across 22 files** (new App lazy Projects tab workflow test,
  demo/browser-local/HTTP project tests, and 4 pure project/timeline helper
  tests); lint/typecheck pass.
- Bundle: `check:bundle` PASS — initial JS **95.72 KB** / 100 KB check (Vite
  96.83 KB, 4.28 KB / 3.17 KB headroom), CSS **10.43 KB** / 20 KB check (Vite
  10.54 KB), HTML 0.49 KB; lazy `ProjectsBoard` 7.00 KB gzip,
  `projectHelpers` 2.36 KB, `ConsistencyBoard` 3.63 KB, `schedule` 1.08 KB,
  `browserLocalBackend` 6.21 KB, `demoBackend` 2.93 KB, plus existing dialogs.
- Live Chrome smoke (`smoke-v042-browser.mjs`): demo project/subtask/
  dependency/timeline flow + parent roll-up + axe 0 (30 passes); compact 844 px
  header fits all three tabs without overflow; 360 px Projects reflows with
  internal timeline scroll and axe 0 (31 passes); browser-local v7 backup/
  offline reload; unreachable gate still offers browser-local — zero
  exceptions/errors.
- Release WebView2 smoke: fresh launch hashed entry only before Projects;
  Tauri project commands + lazy `ProjectsBoard`; timeline + Project badge in
  Today; axe 0 (29 passes); delete bar/default/menu axe 0 (26/28/28); relaunch
  persisted smoke + project task; zero exceptions/errors.
- Hosted `ularis-server` 0.42.0 smoke: online sync, offline write/reload,
  reconnect merge, axe 0 (28/28), schemaVersion 7; zero exceptions/errors.
- Windows artifacts: portable `release/Ularis/Ularis.exe` **17,586,688 bytes**
  SHA-256 `5a066af271191672193cc496fa7100299f162b720cd0d7f18aec751ed4cabfe8`
  (25/25 `SHA256SUMS.txt`, FileVersion/ProductVersion 0.42.0); NSIS
  `Ularis_0.42.0_x64-setup.exe` **6,697,868 bytes** SHA-256
  `38a52e1fd5d5ec9dd1a5ff003b4eea0a8ca9424c701b6d43c5707c99fd2c1392`
  (unsigned; old 0.41 removed); `release:verify` passed; `clean:debug` freed
  **7.47 GB**; clean release PID **27276** (106,496-byte schema-v7 DB; backups
  2026-12-24 89 B + 2026-12-25 617 B + 2026-12-26 768 B; legacy untouched).
  Linux v0.42 not rebuilt (WSL removed; v0.24 manifest 2/2).
