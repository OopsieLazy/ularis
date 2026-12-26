# Senior review — v0.42.0 Projects + focused accessible timeline (2026-12-25)

## Scope

Owner request: projects for larger tasks split into subtasks, using Gantt
charts as a reference, with research into IP-safe features for a solo
local-first app. Owner answered defining questions with the recommended
choices: **new lazy Projects tab**, **project tasks are normal tasks**,
**one subtask level**, **focused timeline**, and **routines first then
projects**. v0.41.0 shipped finite routines; this review covers v0.42.0
projects/timeline (ADR 0027, research in `docs/projects.md`).

## Review findings (fresh angle)

- **Correctness:** migration 0007 adds projects/dependencies/task fields;
  v6→v7 DB upgrade tested, v4/v5/v6→v7 backup/sync upgrades tested with atomic
  rejection. One-level subtask and milestone invariants enforced in core and
  lazy demo/browser-local mirrors (parent same project/non-milestone; no
  subtask-of-subtask; no end date on milestones; no milestone parent; no
  routine occurrences as project tasks). Parent completion roll-up is
  transactional on subtask create/toggle/delete/restore and parent toggle.
  Dependency validation rejects self/cross-project/missing/duplicates/cycles;
  topological forward shifting preserves multi-day durations, never moves
  dates earlier, and handles cycles/missing endpoints defensively. Removing an
  edge leaves dates; deleting a parent detaches active subtasks and removes
  touching dependencies; deleting a project detaches active tasks as ordinary
  tasks (history/heatmap preserved). `transfer_task` rejects project tasks.
  Edge cases: forced e2e smoke confirmed parent rollup + dependency shift +
  task delete/project delete paths; UI/backends parity tests cover project CRUD,
  subtasks, milestones, cycle rejection, date pushing, and delete cleanup.
- **Security/privacy:** no new external requests, assets, accounts, or runtime
  dependencies; all project routes sit behind existing Bearer auth,
  Origin/Host guard, rate limit, body limits, and parameterized SQL. Project
  titles/task titles validated/trimmed/capped; arbitrary IDs parsed strictly;
  sync import sanitizes project/task/dependency fields and rejects invalid
  shapes atomically. No proprietary formats/imports, no copied Gantt code or
  assets (original SVG/CSS); public-domain/generic Gantt research recorded in
  `docs/projects.md` without claiming legal clearance. No telemetry.
- **Performance/budget:** initial JS **95.72 KB check / 96.83 KB Vite gzip**
  (`index-CpJQwUcH.js`; 4.28 KB / 3.17 KB headroom) and CSS **10.43/10.54 KB**
  gzip (9.57 KB headroom at 20 KB), HTML 0.49 KB. Both `ProjectsBoard`
  (7.00 KB gzip + shared `projectHelpers` 2.36 KB) and the Tasks
  `ConsistencyBoard` (3.63 KB) are lazy chunks; project data only fetched on
  the Projects tab, with local mutations reloading project detail and
  refreshing Today/day detail/summary in the background. Timeline SVG is
  inline geometry (no DOM per day) and small projects get min range padding.
  `npm run check` bundle gate passes.
- **Architecture:** rules live in `ularis-core` (`project_repo`, `task_repo`
  roll-up/delete hooks, sync v7); Tauri/HTTP/browser-local/demo/hosted-offline
  adapters share one `TaskBackend` contract and pure lazy project helpers for
  offline mirrors. Project tasks reuse `tasks` so Today, day detail, heatmap,
  exports, backup, and sync stay unified. Sync snapshot merge extends LWW by
  id with active duplicate dependency-edge collapse (symmetric). No UI-only
  business rules for validation/scheduling.
- **Accessibility/UX:** three-tab header uses ARIA tabs with Arrow/Home/End
  wrap; global shortcut `3` (shortcuts sheet updated). Projects tab is
  table-first: semantic table with caption/headers, labelled inputs/selects,
  checkbox names, real buttons, inline edit/confirm groups with Escape/cancel
  and focus returns where applicable. Timeline is `role="img"` with a full
  summary, per-row `<title>` tooltips, text/status badges, forced-colors
  overrides, and not color-only. Live Chrome axe 0 on project view desktop
  (30 passes), mobile 360 (31 passes), desktop WebView2 (29 passes). Compact
  844 px header fits all three tabs without overflow; 360 px projects/timeline
  reflow with internal horizontal timeline scroll and no page overflow; 24+ px
  desktop / 40–44 px coarse targets; inline date inputs are keyboard-friendly.
- **Maintainability:** focused modules (`domain/project.rs`,
  `storage/project_repo.rs`, `features/projects/projects.ts`,
  `ProjectsBoard.tsx`, `projectHelpers.ts`, `0007_projects_and_timeline.sql`);
  comments explain roll-up/dependency rules and IP/design boundaries; tests
  cover pure timeline geometry and behavior. Known scope limits are explicit
  (FS only, no auto-pull, no resources/costs/baselines/critical path, parent
  dates not auto-spanning children, restoring a deleted parent doesn't reattach
  detached subtasks, no Undo for project delete, dates inclusive calendar days).
- **Docs/roadmap:** new ADR 0027 + `docs/projects.md` research +
  `docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`; CHANGELOG 0.42.0;
  backup-compatibility v7 conversion section + fixture; README/ARCHITECTURE/UX/
  development/install/release/maintenance-audit/product-research/roadmap/
  HANDOFF/portable README updated.

## Verification evidence

- Full `npm run check` exit 0 at **0.42.0** (after `cargo fmt --all`):
  version check; UI lint/typecheck/**209 tests / 22 files**; production build;
  `check:bundle` PASS (95.72 KB JS / 10.43 KB CSS check); hub build + check
  PASS; `cargo fmt --check`, clippy `-D warnings`, workspace tests: **87 core +
  7 backup-compat + 14 desktop + 25 server lib + 1 server main** + 3 doctests.
- Browser Chrome smoke (`smoke-v042-browser.mjs`): demo Projects flow (project,
  task, subtask, dependency, timeline bars/today line, parent rollup, axe 0
  30 passes); compact 844 header (three tabs fit); 360 mobile Projects internal
  timeline scroll + axe 0 31 passes; browser-local v7 backup + offline reload;
  unreachable gate offers browser-local; zero exceptions/errors.
- Release WebView2 smoke (`smoke-v042-desktop.mjs`): fresh launch hashed entry
  only before Projects; Tauri project commands (`list_projects`,
  `create_project`, `create_project_task`, `get_project_detail`) + lazy
  ProjectsBoard chunk; timeline + Project badge in Today; axe 0 29 passes;
  delete bar/default/menu axe 0 26/28/28; relaunch persisted
  `Smoke v042 desktop` + `Smoke project task`; zero exceptions/errors.
- Hosted `ularis-server` 0.42.0 smoke (`smoke-v042-hosted.mjs`): health
  version 0.42.0 authRequired true; online sync, offline write/reload,
  reconnect merge; axe 0 28/28; schemaVersion 7; zero exceptions/errors.
- Artifacts: portable `release/Ularis/Ularis.exe` **17,586,688 bytes** SHA-256
  `5a066af271191672193cc496fa7100299f162b720cd0d7f18aec751ed4cabfe8`
  (25/25 SHA256SUMS, FileVersion/ProductVersion 0.42.0); NSIS
  `Ularis_0.42.0_x64-setup.exe` **6,697,868 bytes** SHA-256
  `38a52e1fd5d5ec9dd1a5ff003b4eea0a8ca9424c701b6d43c5707c99fd2c1392`
  (unsigned; old 0.41 removed); `release:verify` passed; `clean:debug` freed
  **7.47 GB**; clean release left running PID **27276** (106,496-byte schema-v7
  DB; backups 2026-12-24 89 B + 2026-12-25 617 B + 2026-12-26 768 B; legacy
  untouched); Linux v0.42 not rebuilt (WSL removed; v0.24 manifest 2/2).

## Blocking issues

None. Non-blocking follow-ups: possible later dependency types/lag, critical
path/baselines, parent-date auto-spanning, drag interactions with keyboard
alternatives, and project Undo if requested; Linux artifacts remain a future
Linux/WSL build task.
