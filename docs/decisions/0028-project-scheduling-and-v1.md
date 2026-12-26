# ADR 0028 — Project working calendars, typed dependencies, baselines, critical path, resources/costs, drag editing, and v1.0.0 acceptance

- **Status:** Accepted and implemented (v1.0.0, 2026-12-26)
- **Deciders:** Owner (asked to fix the v0.42 project limits: finish-to-start
  only, calendar days, no resources/costs/baselines/critical path/drag,
  parent dates not auto-spanning subtasks; chose "all listed, lightweight",
  "per-project working weekdays default every day + non-working dates",
  "optional assignee + flat cost", and "tag v1.0.0 with owner-accepted known
  issues") and Agent (design/implementation/tests/docs/artifacts)
- **Related:** `docs/projects.md` (Gantt/IP research + updated rules),
  `docs/known-issues.md`, `crates/core/migrations/0008_project_scheduling.sql`,
  `crates/core/src/domain/project.rs`,
  `crates/core/src/storage/project_repo.rs`,
  `apps/ui/src/data/projectHelpers.ts`,
  `apps/ui/src/features/projects/ProjectsBoard.tsx`,
  `apps/ui/src/features/projects/projects.ts`,
  `docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md`

## Context

v0.42.0 shipped a focused Projects tab with one-level subtasks, milestones,
finish-to-start dependencies, and an SVG timeline but explicitly deferred
finish-to-start-only semantics, calendar-day scheduling, resources/costs,
baselines, critical path, drag editing, and parent-date auto-spanning. The
owner asked to close those gaps with lightweight solo local-first semantics
and to complete the final v1.0.0 tag. The app remains offline-first, MIT, no
accounts/telemetry, no new runtime dependency, initial JS <=100 KB gzip, CSS
<=20 KB gzip, and lazy-loaded project UI.

## Decision

1. **Per-project working calendar (migration 0008, schema/sync v8).**
   - `projects` gains `work_weekdays_mask` (7-bit ISO 1=Mon..7=Sun, default
     127 = every day), `non_working_dates` (JSON sorted unique dates, max 500),
     `currency` (trimmed <=12 chars, default empty), and `baseline_saved_at`.
   - Existing projects default to every day so dates do not change; the UI
     exposes Mon-Sun working-day checkboxes, non-working date list, and
     currency in a keyed Schedule & budget panel.
   - Working days drive dependency shift boundaries, working-day durations
     for multi-day bars, and critical-path float. Dependency shifts preserve
     working-day duration and only move dates forward; dates are never pulled
     earlier automatically. Changing settings normalizes forward only.

2. **Typed dependencies with lag.**
   - `project_dependencies` gains `dependency_type` (`FS`/`SS`/`FF`/`SF`,
     default `FS`) and `lag_days` (0..3650 working days, default 0).
   - FS: successor start >= next working day after predecessor end + lag.
     SS: successor start >= predecessor start + lag working days. FF:
     successor end >= predecessor end + lag working days. SF: successor end
     >= predecessor start + lag working days.
   - Adding/editing dates normalizes in topological order (push only,
     duration preserved, single-day/milestone stays single-day). Reject
     self/cross-project/missing/duplicate/cycle links and links involving
     parent summary tasks (summary dates are derived, so parent edges are
     ambiguous). Removing an edge leaves dates unchanged.

3. **Parent auto-span + roll-up.**
   - Parent completion still rolls up from direct children and parent toggle
     toggles direct children.
   - Parent task dates now derive from active direct children: start = min
     child start, end = max child effective end (single-day span stores
     `end_date = NULL`). Parent edit forms disable derived date/milestone
     inputs and explain why; create/update/delete/restore of children and
     dependency shifts re-derive parent dates. A parent with no children keeps
     explicit dates.

4. **Critical path (derived, not stored).**
   - Core computes zero-float leaf tasks and tight critical dependency links
     on the working calendar; `ProjectDetail` exposes `criticalTaskIds` and
     `criticalDependencyIds`. Demo/browser-local mirror the computation in
     `projectHelpers.ts`; `projects.ts` marks timeline rows/arrows and the UI
     shows **Critical** text badges, summary counts, and non-color-only
     highlights.
   - Summary parent tasks are excluded from the CPM graph; legacy edges
     touching parents are ignored by schedule normalization/critical path.

5. **Baselines.**
   - `POST /api/v1/projects/{id}/baseline` / Tauri
     `save_project_baseline` snapshots active task start and effective end
     dates into `baseline_start_date`/`baseline_end_date` and sets
     `baseline_saved_at`; clears previous baseline fields first (including
     tombstones, bumping timestamps).
   - `DELETE /api/v1/projects/{id}/baseline` / `clear_project_baseline`
     clears baseline fields and timestamp.
   - Timeline renders thin baseline bars beneath current bars; table details
     show baseline ranges; moving dates/metadata never changes the baseline.

6. **Lightweight assignee + flat cost.**
   - Tasks gain `assignee` (trimmed <=80, no control chars, empty default) and
     `cost_cents` (optional integer 0..1e12, default NULL); project currency
     is a plain label. UI adds assignee/cost fields to create/edit forms,
     shows chips in table Details, and shows total cost in project meta when
     any cost is set. No rates/time entries/resources workload/accounting.
   - Deleting a project clears assignee/cost/baseline/project fields on active
     detached tasks.

7. **Drag editing (pointer enhancement).**
   - Timeline bars support pointer move drag and left/right edge resize
     handles; milestones move; single-day tasks can be resized from the end;
     summary parent rows are not draggable. Drag preview is an overlay with a
     live-region announcement; release commits through the normal
     `updateProjectTask` API (so dependency push/parent derive/validation run).
   - The accessible task table remains the keyboard editor; drag is not the
     only input path. Keyboard shortcut/table workflow unchanged.

8. **Sync/backup v8 compatibility and v1.0.0 acceptance.**
   - `SYNC_SCHEMA_VERSION = 8`; `backup_v8` adds new project/task/dependency
     fields; restore/merge/import accept v8 and losslessly upgrade v7/v6/v5/v4
     (v7 keeps project/dependency rows and task project fields while defaulting
     new v8 fields; v6/v5/v4 keep existing project-field dropping behavior).
     v3 and v9+ reject atomically. Checked-in `backup-v8.json` fixture; active
     duplicate dependency-edge collapse retained.
   - Tag **v1.0.0** after verification with remaining non-code gaps documented
     as owner-accepted known issues in `docs/known-issues.md` (Linux artifacts
     remain v0.24.0, human live assistive-tech/external sessions deferred,
     unsigned installers, owner ops such as Cloudflare deploy/GitHub Release
     upload, hosted sync/off-device backup, QR pairing last).

## Options considered

| Option | Pros | Cons | Why chosen / not |
| --- | --- | --- | --- |
| All listed lightweight (chosen) | Closes every noted project limit in one coherent v1 schema; original implementation; no runtime deps; lazy UI keeps bundle budget | Larger v8 migration/sync surface; project chunks grow; needs thorough compatibility tests | Owner explicitly selected all listed, lightweight; manageable with focused core/UI rules and fixtures |
| Scheduling core only (skip resources/costs) | Smaller UI/table | Leaves part of owner request undone | Owner chose optional assignee + flat cost too |
| Full PM suite (resource leveling/rates, critical-path resource optimization, drag connectors, proprietary formats) | More planning power | Heavy, clashes with calm solo app; more patent/IP surface; not requested in detail | Out of scope; lightweight fields/lag/types/CPM/baseline/drag only |
| Keep v0.x and wait for Linux/human accessibility | No accepted-known-issues framing | Owner explicitly asked to complete final tag with accepted known issues | v1.0.0 tagged with explicit owner-accepted known issues; Linux remains a follow-up |

## Consequences

- **Positive:** working calendars, four dependency types with lag, auto-spanning
  parents, critical path, baselines, lightweight assignee/cost, and pointer drag
  all work offline across desktop/hosted/browser-local/demo with v8 syncing and
  lossless old backups. No new runtime dependency. Initial JS remains under
  budget (95.95 KB check / 97.05 KB Vite; CSS 11.04/11.17 KB).
- **Limits:** single currency label per project, flat task cost only; lag is
  non-negative working days (no lead/negative lag); no resource leveling,
  working-hour calendars, holidays beyond explicit dates, baselines per task
  created after save, multiple baselines, auto-span for summary parent edit
  dates (by design), dependency editing in place (remove/re-add to change type/
  lag), or drag connector drawing; drag is pointer-only with table keyboard
  alternative; legacy edges touching summary parents remain in data but are
  ignored for scheduling.
- **Follow-ups:** possible dependency edit UI, negative lag/leads, working
  hours, multiple baselines, drag connector creation, project Undo, Linux
  artifacts rebuild, human accessibility sessions, owner ops/release uploads.

## Verification

- `npm run check` exit 0 at **1.0.0**: version/Cargo.lock + UI lint/typecheck
  + **215 UI tests / 22 files** + production build + bundle PASS (95.95 KB JS /
  11.04 KB CSS check; Vite 97.05/11.17 KB; HTML 0.49 KB) + hub build/check
  PASS + Rust fmt/clippy/tests: **94 core + 8 backup-compat + 14 desktop + 25
  server lib + 1 server main + 3 doctests**.
- Live smoke evidence and Windows artifacts recorded in CHANGELOG 1.0.0,
  `docs/known-issues.md`, and
  `docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md`.
