# Handoff — current project state

> **Every agent/session must read this after `deepseek.md` and `docs/roadmap.md`.**
> Update this file at the end of every work chunk so the next agent can continue
> without chat history.

**Last updated:** 2026-12-19 (M3.5 auto-fit Large heatmap + Large/Compact
toggle completion / owner playtest session)
**Branch:** `main`
**Current milestone:** **M3.5 Auto-fit Large heatmap + Large/Compact toggle —
Done (verified)**, an owner-directed follow-up on top of **M3 Hosted web/PWA
for phone — Done (verified)** and **M2.5 Adaptive heat & per-task consistency —
Done (verified)**
**Done milestones:** M0 Foundation, M1 Offline daily loop, M2 Notes/day
detail/a11y, M2.5 Adaptive heat & routine consistency (owner-directed), M3
Hosted web/PWA, M3.5 Heatmap auto-fit & size toggle (owner-directed)
**Next milestone:** M4 Sync — approved, not started (ADR **0007** first; ADR
0006 was used by the sizing follow-up)
**Running app:** The final `target/debug/tabular-desktop.exe` was rebuilt from
the final M3.5 UI (embedded hashes `index-lYXzbby9.css` /
`index-BdHKZp2O.js`), launched from a clean empty local DB, and left running
for the owner's playtest (do not assume it is safe to kill if you continue in a
later session; relaunch with a build command). Local DB path:
`%APPDATA%\com.tabular.desktop\tabular.db`.
**Blocking questions for owner:** none for M4 kickoff, but M4's sync ADR
(**0007**) needs owner input on topology/conflict expectations before
implementation (see §5).

---

## 1. What exists and works right now

### Commit timeline on `main` (no remote configured yet)

| Commit | Summary |
| --- | --- |
| `c2dcf6e` | `chore: bootstrap foundation and heatmap skeleton` (M0) |
| `9b619aa` | `docs: approve roadmap, add agent skills rule, plan right-hand task panel` |
| `dfa1d76` | `feat(core): add task repository and heatmap summaries` |
| `cdbe69a` | `feat(desktop): expose task commands and panel window sizing` (M1) |
| `be4c5c9` | `feat(ui): wire real tasks into the heatmap with a hideable Today panel` |
| `528e89d` | `fix(ui): keep quick-add placeholder contrast at AA` |
| `97875cb` | `docs: complete M1 review, handoff, and real desktop screenshots` |
| `3c27bbc` | `docs: confirm PWA phone approach and start Milestone 2` |
| `757a11a` | `feat(core): add daily note storage with soft-delete clear and revive` |
| `d5b0294` | `feat(desktop): expose daily note commands and roomier open window` |
| `10b42a3` | `feat(ui): add day notes, day detail, and keyboard-accessible heatmap` |
| `81992aa` | `docs: complete M2 review, handoff, walkthrough docs, and fresh screenshots` |
| `fbb034b` | `feat(core): add recurring routines, consistency stats, and adaptive heat scale` (M2.5) |
| `f63f72d` | `feat(desktop): expose routine consistency commands and materialize daily occurrences` (M2.5) |
| `433a6b4` | `feat(ui): add adaptive Tasks consistency tab, HTTP transport, token gate, and PWA shell` (M2.5 + M3 UI/PWA) |
| `9b34a13` | `feat(server): add token-protected task/note/routine API, security middleware, and PWA host` (M3) |
| `39bab54` | `docs: record M2.5/M3 decisions, hosting guide, review, screenshots, and handoff` |
| `eb91dcb` | `feat(ui): auto-fit large heatmap and add Large/Compact size toggle` (M3.5 owner-directed) |
| M3.5 close-out docs commit | ADR 0006, roadmap v0.6, README/ARCHITECTURE/UX/development/handoff, 2026-12-19 sizing review, refreshed real desktop + hosted screenshots, verify-tabular skill update |

### `tabular-core` (Rust) — working (62 unit tests + 3 doctests)

- **Adaptive heat scale** (`crates/core/src/heatmap.rs`):
  `HEAT_BASELINE_PEAK = 8`, `heat_scale(year_peak) = max(peak, 8)`,
  `heat_level_for(completed, year_peak)` with integer 25/50/75% bands
  (≥75%→4, ≥50%→3, ≥25%→2, any >0→1; 0→0). Floor 8 preserves the original
  fixed thresholds for years with peak ≤8. `list_day_summaries(year)` computes
  the year's peak, returns adaptive `heatLevel` per day, groups by `task_date`,
  and omits quiet days (UI fills zero squares); corrupt data → `CorruptData`.
- **Tasks** (`task_repo.rs`): create (UUIDv7, ms-truncated UTC, trimmed 1–200
  title validation), pure `list_tasks(date)` oldest-first
  (`created_at ASC, id ASC`), transactional toggle, update (title + optional
  notes; `None` preserves notes), soft delete, restore, optional task notes
  ≤4,000 chars. `Task` includes `routine_id: Option<Uuid>`.
- **Daily notes** (`day_note_repo.rs` + `domain/day_note.rs`):
  `get_day_note(date) -> Option<DayNote>`; `save_day_note(date, body)` validates
  ≤10,000 chars, preserves non-empty formatting, clears blank bodies by wiping
  `body` + soft-delete tombstone returning `None`, and revives the same row
  (keeping `created_at`) on save; clearing a never-saved day creates no row.
- **Routines** (`domain/routine.rs`, `storage/routine_repo.rs`, migration
  `0002_routines_and_task_links.sql`):
  - `Routine { id, title, start_date, archived_on, timestamps }` daily
    recurring definitions; `tasks.routine_id` links occurrences; partial unique
    index `(routine_id, task_date)` prevents duplicate active occurrences.
  - `create_routine(title, start_date)` validates title, inserts routine +
    materializes start day atomically. `rename_routine(id, title)` updates
    routine and every non-deleted occurrence transactionally.
    `archive_routine(id, on_date)` rejects before start, is idempotent if
    already archived, sets exclusive `archived_on = on_date`, soft-deletes open
    occurrences on/after `on_date`, preserves completed history; archive is
    permanent (no unarchive).
  - `materialize_routine_tasks(date)` idempotently inserts open task rows for
    scheduled routines (`start_date <= date < archived_on`; NULL active).
    `list_day_tasks(date)` = materialize + pure `list_tasks(date)` (desktop
    command and HTTP `GET /tasks?date=` use this); `list_routines()`;
    `list_routine_heatmaps(year, today)`; `get_routine_heatmap(id, year,
    today)` returns every day of the year (`scheduled`, `completed`) +
    `RoutineStats { scheduledDays, completedDays, consistencyPercent,
    currentStreak, bestStreak, last30ScheduledDays, last30CompletedDays }`.
  - Stats definitions: scheduled inclusive from start through today (or
    `archived_on - 1` when archived); completed = scheduled days with non-deleted
    completed occurrence; percent rounded half-up; current streak counts
    consecutive days ending today (today earns grace if still open; archived = 0);
    best streak within scheduled span; rolling 30-day window clipped to span.
- **Shared codec** (`storage/codec.rs`): `YYYY-MM-DD` dates, UTC RFC 3339 with
  ms precision (`now_utc()` truncated); used by task/note/routine repos.
- **Validation** (`validation.rs`): shared title (trim 1–200), task notes
  ≤4,000, daily note ≤10,000 (`DAY_NOTE_MAX_CHARS`).
- Errors: `Database`, `Migration`, `UnsupportedSchema`, `Validation`, `NotFound`,
  `CorruptData`. SQLite bundled; migrations 0001 + 0002; file-backed
  persistence tests for tasks, notes, routines.

### `tabular-desktop` (Tauri 2) — working (5 unit tests)

- Window inner sizes: **1140 × 420** default (Day panel open) ↔ **820 × 304**
  when hidden; min 360 × 300. Defined in BOTH `lib.rs` (`WINDOW_WITH_PANEL` /
  `WINDOW_COMPACT`) and `tauri.conf.json` — keep in sync. Windows outer at 100%:
  1156 × 459 open / 836 × 343 hidden.
- Commands: `list_tasks` (now calls `Database::list_day_tasks` so daily
  occurrences materialize), `create_task`, `update_task`, `toggle_task`,
  `delete_task`, `restore_task`, `list_day_summaries`, `get_day_note`,
  `save_day_note`, `list_routine_heatmaps`, `create_routine`, `rename_routine`,
  `archive_routine`, `set_task_panel_open`. Thin wrappers over core; sanitised
  `CommandError`; capability still `core:default`; CSP unchanged. The debug exe
  owns a visible console window as well as the `Tauri Window` class main window.

### `apps/ui` (React 19 + TS 6 + Vite 8) — working (98 tests across 9 files)

- **Backend boundary (`src/data/`)**:
  - `types.ts`: `Task.routineId`, routine types (`Routine`, `RoutineDay`,
    `RoutineStats`, `RoutineHeatmap`, `CreateRoutineInput`,
    `RenameRoutineInput`), `BackendMode = 'tauri' | 'demo' | 'http'`, extended
    `TaskBackend` (tasks, summaries, notes, routine methods, panel toggle).
  - `backend.ts` runtime selection: Tauri (`__TAURI_INTERNALS__`) →
    `tauriBackend`; Vite dev or `?demo=1` → `demoBackend`; production browser →
    `httpBackend`.
  - `tauriBackend.ts`: IPC adapter including routine commands; `setTaskPanelOpen`.
  - `httpBackend.ts`: same-origin `/api/v1` fetch for every backend method
    matching server routes/bodies/camelCase; bearer token from
    `localStorage['tabular.authToken']` when present; `fetchServerAuthInfo`,
    `checkToken`, `getStoredToken`, `storeToken` (clear storage error),
    `clearStoredToken`; error mapping to `BackendError` codes/messages incl.
    401 clearing stored token with reload/re-enter guidance, 429, network, and
    non-JSON fallback; 204 handling. Tests in `httpBackend.test.ts` (8).
  - `demoBackend.ts`: in-memory badged **"Demo · not saved"** adapter mirrors
    task CRUD/undo, note clear/revive, routine materialization/stats/archive,
    and adaptive summaries. Tests in `backend.test.ts` (10).
- **Root token gate (`Root.tsx`, `Root.test.tsx` 5 tests):** production HTTP
  mode probes `/api/v1/health`; if `authRequired` and no saved token → token
  gate (password input, Unlock button disabled when empty/busy, inline
  `role="alert"` error on wrong token); if saved token → validates with
  `/api/v1/auth/check`, clears and explains if stale; unreachable → friendly
  retry screen. Tauri/dev/demo render `<App />` directly. Token never logged or
  placed in URLs.
- **PWA shell:** `main.tsx` registers `/sw.js` only when production and not
  Tauri; `public/manifest.webmanifest`, `public/sw.js` (precache shell/offline;
  navigations network-first cached shell fallback then `offline.html`; static
  same-origin GET cache-first; never caches `/api/*`, non-GET, cross-origin),
  `public/offline.html`, `public/icons/icon-192.png` + `icon-512.png`;
  `index.html` manifest/theme/apple-touch-icon/description links.
- **App shell (`App.tsx`):**
  - Header: brand, ARIA Overview/Tasks `tablist` (roving tabindex,
    ArrowLeft/Right/Home/End, `aria-controls`, `aria-selected`), optional demo
    badge, year switcher, **Large/Compact** heatmap-size toggle (`role="group"
    aria-label="Heatmap size"`, two `aria-pressed` buttons) and **Today** toggle
    — both only on Overview.
  - **M3.5 sizing state (ADR 0006):** `heatmapSize: 'large' | 'compact'`
    (default large) + remembered `panelOpen`; `panelVisible = panelOpen &&
    heatmapSize === 'large'`. Compact flushes note, resets picked date to Today,
    hides DayPanel, leaves `panelOpen` memory, and requests
    `setTaskPanelOpen(false)` (820 × 304). Large restores `panelOpen` and
    requests `setTaskPanelOpen(panelOpen)`. Today toggle uses
    `aria-pressed={panelVisible}`; from Compact it calls `openPanel()` which
    switches to Large + panel open + window true. Selecting a heatmap day while
    hidden/Compact also opens in Large. Tasks tab widens (`true`); returning to
    Overview requests `compact ? false : panelOpen`; size/Today toggles hidden
    on Tasks. Size switch sets `autoFocusQuickAdd(false)` so focus stays on the
    header toggle. Not persisted across launches.
  - Tabs: Overview = heatmap + optional DayPanel; Tasks = full-width
    ConsistencyBoard. Switching to Tasks flushes note and asks desktop window
    to widen (`setTaskPanelOpen(true)`); returning restores Compact false or
    Large panel state and disables quick-add autofocus (`autoFocusQuickAdd=false`)
    so focus stays on the tab. Tasks-mode `useRoutineData` loads only while
    active.
  - Adaptive heatmap: merges loaded summaries with live today's completed
    count, computes `yearPeak`, passes to `buildHeatmapWeeks(year, heatmapDays,
    yearPeak)`; footer annual/today stats; legend unchanged.
  - Routine mutations call `refreshTasks()` after board reload so Today
    reflects created/renamed/archived occurrences.
  - Existing M2 state preserved: `useToday` midnight rollover,
    `pickedDate`/`viewedYear` follow semantics, note flush on day switch/panel
    hide/year change/tab switch, panel open/close window sizing.
- **Tasks tab (`features/routines/`):**
  - `ConsistencyBoard.tsx`: heading "Daily tasks", quick-add input + "+" button
    ("Add a daily task to track…"), loading/empty states, two-column card grid
    (single column ≤640/phone). Cards: h3 title + ARCHIVED pill, meta line
    `Daily · X% all-time (completed/scheduled days)`, stat boxes Last 30 days /
    Current streak / Best streak, rename/archive icon buttons, inline rename
    input (Enter/Save, Escape cancels), two-step inline archive confirmation
    (`role="group"`, "Stop tracking future days? History stays visible.").
  - `RoutineHeatmap.tsx`: full-year mini grid reusing `buildHeatmapWeeks(year,
    [])` + `monthLabels`; cell states done/done-today/missed/today/future/off;
    native `title` tooltips; single `role="img"` summary label; useEffect
    scrolls to newest weeks as tiny-screen fallback; responsive 4 px/1 px cells
    at ≤640 px fit the year.
  - `useRoutineData.ts`: keyed `{backend, year, today}`, loads only when
    `enabled`, create/rename/archive call backend + reload board before
    resolving, reports safe errors via shared banner.
- **DayPanel / tasks:** today's routine occurrences show small **DAILY** badge
  and no per-copy edit/delete buttons (checkbox toggle still works); routine
  title click doesn't enter inline edit; ordinary row behaviour unchanged; day
  detail past tasks read-only; `autoFocusQuickAdd` prop controls quick-add
  autofocus; `useTaskData.refreshTasks` added; note autosave/rollover unchanged.
- **Heatmap helpers (`heatmap.ts`):** `HEAT_BASELINE_PEAK=8`, `heatScale`,
  adaptive `levelForCompleted(completed, yearPeak=0)`, `buildHeatmapWeeks(year,
  days=[], yearPeak=0)` recomputes levels with explicit peak; comments updated.
  `levelForCompleted` remains TS mirror for demo/optimistic rendering. M3.5
  adds `HeatmapSize`, `HEATMAP_WEEKDAY_RESERVE=32`, `HEATMAP_MIN_CELL=10`,
  `HEATMAP_MAX_CELL=24`, `HeatmapFitMetrics`, pure `fitHeatmapMetrics(
  availableWidth, weekCount)` (gaps 2–6 targeting 22% gap/cell, floor to
  0.01 px, fallback 10/3 below fitted min).
- **ContributionHeatmap sizing:** accepts `size?: 'large' | 'compact'`
  (default large); `useFittedCellMetrics` layout effect measures
  `.heatmap-stage` and follows with guarded ResizeObserver; applies inline
  `--cell`/`--gap` on figure in Large only; `data-size` attr; active-cell
  visibility effect includes fit/size; keyboard/tooltip/aria markup unchanged.
- **Styles (`styles.css`):** new `.view-tabs`/`.view-tab`/`.tab-panel`,
  `.size-toggle`/`.size-toggle-button` (green-tint active via accent-strong on
  #e7f2e9; hidden on Tasks; 36 px coarse), `.consistency-board`/toolbar/add
  form/empty state/routine grid/card/title/archived badge/stats/confirm/
  actions/months/weeks/cell states/badge, `.task-title--routine`,
  `.gate-screen/card/form/input/button/hint/error` token gate; heatmap
  weekday/month font sizes + month height use `clamp()` based on `--cell`
  (default 10 px unchanged). Mobile: header-actions `max-width: 100%` wrap
  (at 360 px two action rows: tabs+year, then Large/Compact+Today), consistency
  single column, routine cells 4 px/1 px + stat label wrap, 36 px tabs/size
  buttons/38 px actions/44 px add/gate controls/16 px input text under coarse
  pointer; hidden compact mode preserved. Existing tokens/heatmap/tooltip/note
  styles intact.
- **Tests (98 across 9 files):** `heatmap.test.ts` (21: adaptive floor/bands/
  peak/ranges/calendar/buildHeatmapWeeks yearPeak + 3 fit metrics fallback/
  boundary/fill/leap/cap), `backend.test.ts` (10), `httpBackend.test.ts` (8),
  `ContributionHeatmap.test.tsx` (12: existing 10 + data-size/no-inline-compact
  and mocked 754 px fit `--cell:11.66px`/`--gap:2px`), `useDayNote.test.tsx`
  (8), `rollover.test.tsx` (6), `App.test.tsx` (25: existing 21 + 4 size-toggle
  state-machine tests default/Compact↔Large restore, Today-from-Compact,
  hidden-panel memory + day selection, Tasks round-trip), `a11y.test.tsx`
  (3 axe scans, zero violations with color-contrast disabled), `Root.test.tsx`
  (5). Config unchanged from M2 (`@testing-library/user-event`, `axe-core`;
  testTimeout 20s; async query timeout 4s).

### `tabular-server` (Axum) — working (12 integration tests)

- **State/DB:** `AppState { db: Arc<Mutex<Database>>, auth: AuthState }`.
  Handlers call `with_db` → `tokio::task::spawn_blocking` acquires the std mutex
  and runs the core closure; poisoned lock logged/500; single serialized SQLite
  connection; no pool/WAL in M3 (ADR 0005).
- **Routes under `/api/v1`:** public `GET /health` (`status`, `service`,
  `version`, `authRequired`); protected `GET /auth/check` (`{ok:true}`);
  `GET /tasks?date=` (`list_day_tasks` materializes routines), `POST /tasks`
  (201), `PATCH /tasks/{id}` (omitted/null notes preserves), `DELETE
  /tasks/{id}` (204), `POST /tasks/{id}/toggle`, `POST /tasks/{id}/restore`,
  `GET /days?year=`, `GET /notes/{date}` (note or JSON null), `PUT
  /notes/{date}` `{body}` (blank clears → null), `GET /routines?year=&today=`,
  `POST /routines` `{title,startDate}` (201), `PATCH /routines/{id}`
  `{title}`, `POST /routines/{id}/archive` `{onDate}`. Unknown `/api` routes =
  JSON 404.
- **Auth/security (`lib.rs`, `main.rs`):** `TABULAR_AUTH_TOKEN` trimmed ≥16
  chars or startup config error; loopback without token allowed; **non-loopback
  without token refused before bind with exit code 2**; Bearer auth on every API
  route except `/api/v1/health`; constant-time compare for equal-length bytes
  (early return on length mismatch documented); failure counter 10 per 60 s →
  429 even with valid token, success resets; no token logging; no CORS;
  `reject_cross_origin` requires matching `Origin` host and `Host` header when
  Origin present, else JSON 403 `forbidden` (no-Origin CLI allowed; proxies must
  preserve Host); `ApiJson`/`ApiQuery` map malformed JSON/query/media-type/
  oversized (128 KiB DefaultBodyLimit → 413 `payloadTooLarge`) to JSON errors;
  core validation/notFound mapped via `ApiError`; storage/corruption/migration
  errors logged server-side and replaced with generic 500. `security_headers`
  sets strict CSP (`default-src 'self'; script-src 'self'; style-src 'self'
  'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self';
  manifest-src 'self'; worker-src 'self'; base-uri 'self'; form-action 'self';
  frame-ancestors 'none'`), nosniff, no-referrer, X-Frame-Options DENY,
  Permissions-Policy, and API `Cache-Control: no-store`.
- **Static hosting:** ServeDir `TABULAR_WEB_DIR` with SPA `index.html` 200
  fallback; serves manifest/SW/icons/offline page; API never falls back to HTML.
- **Env:** `TABULAR_BIND` default `127.0.0.1:4173`, `TABULAR_DB_PATH` default
  `tabular.db`, `TABULAR_WEB_DIR` default `apps/ui/dist`, `TABULAR_AUTH_TOKEN`
  optional/required non-loopback, `RUST_LOG` default info. Cargo added
  workspace `chrono` + `uuid` only (`Cargo.lock` updated 2 lines).
- **Tests (12):** health public/auth state; unknown API JSON 404; static SPA
  fallback + security headers; token length/config + constant-time compare;
  protected routes bearer + auth/check + no-store; rate-limit lockout/reset;
  cross-origin Origin/Host guard (evil, missing Host, same-origin, no-Origin);
  task CRUD/toggle/summary/update-preserves-notes/delete/restore flow; validation
  + malformed JSON/query/id/404; oversized JSON body 413; notes save/load/clear;
  routine full HTTP flow (create/materialize/toggle/board stats/rename/archive/
  no future occurrence).

### Docs, screenshots, skills

- New ADRs: `docs/decisions/0004-adaptive-heat-and-routine-consistency.md`,
  `docs/decisions/0005-m3-server-api-auth-pwa.md`, and (M3.5, 2026-12-19)
  `docs/decisions/0006-heatmap-auto-fit-size-toggle.md`; `docs/hosting.md`
  (build, env, token generation, Linux systemd unit/hardening, Windows Task
  Scheduler wrapper, Caddy/nginx HTTPS reverse proxy + Tailscale/VPN, phone
  install steps, backups/restore, upgrades, troubleshooting).
- Rewritten/updated: `docs/ARCHITECTURE.md` (M3.5 auto-fit/size-toggle state
  flow, M2.5/M3, data model 0002, adaptive scoring, server routes/auth/security,
  PWA SW flow, folder map, runtime flows, open decisions), `docs/ux.md`
  (Large/Compact sizing section + header controls, Tasks board, token gate,
  adaptive scale, phone layout, 3 axe scans, copy, contrast token row),
  `docs/development.md` (M3.5 counts/sizes/evidence, sizing smoke checklist,
  fit helper/state guidance, troubleshooting, server/PWA smoke, env, extending
  commands/endpoints/migrations), `docs/roadmap.md` (v0.6, owner-directed M2.5
  + M3.5 sections, M3 Done with delivered/exit evidence, approval log),
  `README.md`, this handoff.
- Senior reviews: `docs/reviews/2026-12-18-m3-hosted-pwa-review.md` (M2.5 + M3)
  and `docs/reviews/2026-12-19-heatmap-sizing-review.md` (M3.5).
- Screenshots (`docs/assets/`, refreshed 2026-12-19 with dynamic local date):
  - `today-panel.png` — real desktop app, final M3.5 build, seeded throwaway
    local DB (then cleaned), 1156 × 459 outer via `PrintWindow` on `Tauri
    Window` class, shows Overview/Tasks tabs, Large/Compact + Today header
    controls, auto-fit adaptive heatmap (11.66 px cells filling card width),
    Today panel with 2 completed DAILY routine rows + note preview, no demo
    badge.
  - `server-overview.png` — built UI served by real debug server at 1140 × 459
    after token unlock, seeded adaptive history 10/5/3 one-off days + routines
    (dynamic local date 2026-12-19); shows new header controls + fitted grid,
    no demo badge.
  - `tasks-consistency.png` — server UI Tasks tab at 1140 × 459 with Exercise
    (83% all-time 40/48 days, Last 30 83% 25/30, 11-day current/best streak) and
    Read 10 pages (69% all-time 20/29, 69% 20/29, 3-day streaks).
  - `phone-view.png` — refreshed hosted PWA at 360 × 780, real server data,
    Overview + Today panel, header wraps two action rows (tabs+year, then
    Large/Compact+Today), no demo badge, `docWidth=innerWidth=360`.
  - `tasks-phone.png` — hosted PWA Tasks board at 360 × 780, stacked cards,
    full-year mini grids visible, labels wrap, no horizontal overflow.
  - `token-gate.png` — hosted UI token unlock screen at 1140 × 459 (unchanged
    visually, rewritten by seeded run).
  - `compact-heatmap.png` remains from M1 (historical compact appearance; new
    Compact mode uses 10 px cells + 820 × 304 window with new header controls).
- `.opencode/skills/verify-tabular/SKILL.md` updated to M3.5 counts/sizes,
  Large/Compact + auto-fit sizing checks, server/PWA/token smoke steps,
  `Tauri Window` PrintWindow capture gotcha, 360 px token/routine/offline
  checks, clean-launch rule. Indexed in `docs/skills.md` (row description
  unchanged).
- CI workflow still defined only; **not run on GitHub**.

## 2. Verification results (M3.5 final, 2026-12-19)

Environment: Windows 11, Node 20.20.2, npm 10.8.2, Rust 1.100.1, MSVC Build Tools
2022, WebView2 present, headless Edge via CDP. Local system date rolled to
2026-12-19 during this work; UI tests derive today dynamically, and seeded
screenshots use dynamic local dates.

| Command / check | Result |
| --- | --- |
| `npm run lint` | Pass (0 problems) |
| `npm run typecheck` | Pass (`tsc -b`) |
| `npm run test:ui` | **98 passed** / 9 files (heatmap 21, backend 10, httpBackend 8, heatmap component 12, note hook 8, rollover 6, App 25, Root 5, axe 3); 3 axe scans zero violations with `color-contrast` disabled; harmless jsdom canvas notice printed |
| `npm run build:ui` | Pass; CSS 29.05 KB raw / **5.88 KB gzip**; JS 272.40 KB raw / **83.90 KB gzip**; HTML 0.99 KB raw / **0.50 KB gzip** (budgets 100 KB / 20 KB JS/CSS met) |
| `cargo fmt --all --check` | Pass |
| `cargo clippy --workspace --all-targets -- -D warnings` | Pass |
| `cargo test --workspace` | Pass: **62 core + 5 desktop + 12 server** unit tests, **3 core doctests** |
| `npm run check` | Passed end-to-end after final M3.5 code (UI → Rust). PowerShell pipes can surface axe's stderr notice as non-zero pipeline status — verify with `cmd /c "npm run check"` if in doubt |
| Tauri `build --debug --no-bundle` | Pass after final M3.5 code; embedded hashes `index-lYXzbby9.css`, `index-BdHKZp2O.js`; binary `target/debug/tabular-desktop.exe` |
| Headless Edge/CDP sizing check (`?demo=1`, 2026-12-19) | 1140 × 459 Large: cell 11.66 px / gap 2 px, rendered 11.656 px square, stage 754, inner 753.78, `scrollWidth=clientWidth=758` (no h-scroll), `docWidth=innerWidth=1140`, panel open, `largePressed=true`; Compact: resolved 10 px / 3 px with no inline vars, panel hidden, `compactPressed=true`; 1400 wide Large 12.56/3; 800 wide Large 10.84/2 with no horizontal page overflow; 360 phone large & compact 10/3 internal scroll (722/318), `docWidth=innerWidth=360`, `(pointer: coarse)` true |
| Real desktop render | Seeded throwaway local DB via server HTTP API (dynamic local date 2026-12-19: Exercise 83% 40/48, Read 10 pages 69% 20/29), launched final M3.5 binary, enumerated visible windows and selected class `Tauri Window` / title `Tabular` (avoid console host), `PrintWindow(hwnd, hdc, 2)` → outer 1156 × 459 → `docs/assets/today-panel.png`; visually confirmed Large/Compact + Today controls, auto-fit grid, Overview/Tasks tabs, Today DAILY routine rows + note preview, no demo badge; stopped app and deleted seeded local DB afterwards |
| Live server smoke + hosted CDP rerun (token mode, seeded temp DB, dynamic Dec 19) | Token gate shown/wrong token rejected/right token unlocks + stored, no demo badge; adaptive levels Dec 1=4, Dec 5=3, Dec 10=2, today=1; Tasks cards Exercise 83% 40/48 (25/30 last30, 11-day current/best) and Read 10 pages 69% 20/29 (20/29, 3-day), grid `role="img"`; 360 × 780 Tasks & Overview both `docWidth=innerWidth=360`, coarse true, full-year mini grids visible; service worker ready/active + controls page; offline reload via network emulation shows cached shell + "could not reach its server" copy; back online mounts app. Live server smoke earlier in M3 (unchanged server) confirmed loopback/token health, non-loopback no-token exit code 2, manifest/sw/icon MIME, CSP/headers, 401/200 bearer, task/note/routine HTTP flows. |
| Owner playtest launch | Seeded screenshot DB deleted; final M3.5 binary launched from clean empty local DB and **left running** (no demo badge; window title Tabular) |
| CI on GitHub | **Not run** |

**Not verified / known gaps**

- Native Tauri clicking of the new **Large/Compact** header buttons to observe
  the physical window resize was not automated; UI tests assert the
  `setTaskPanelOpen(false/true)` call sequences, the desktop resize command is
  unchanged/compiled, and the real M3.5 window rendered the new controls. Owner
  playtest covers the native click. Earlier native Tauri mouse/keyboard
  automation for tabs/routines is also covered by tests + CDP + render only.
- Physical phone install-to-home-screen and real-device touch/PWA test not done
  (headless Edge mobile emulation + localhost SW pass used). HTTPS reverse proxy
  deployment on a real Linux host not exercised; plain LAN HTTP cannot
  register SW/install by browser rule (documented in `hosting.md`).
- Trade-off accepted by owner: Large square-cell auto-fit fills card **width**
  only; vertical whitespace remains at 420 px height (filling height would need
  rectangular cells ~25 px tall, horizontal zoom/pan, or a layout change).
- On phones/narrow cards below the fitted minimum the grid stays at the original
  10 px cells with internal horizontal scrolling, so Large and Compact look the
  same in the grid there; Compact still hides the Day panel. In browser tabs
  Compact cannot physically resize the browser window (existing Today-toggle
  behavior); desktop window shrinks to 820 × 304.
- Size preference is session state (defaults to Large on relaunch, like panel
  visibility).
- Native screen-reader session not done.
- `npm run dev:desktop` live hot-reload flow still not exercised.
- Linux build/runtime not exercised.
- Cold/warm startup and idle desktop memory + server RSS budgets not measured
  yet (M6; no measurements claimed).
- Password-manager/autofill behavior of token input not manually tested;
  localStorage-disabled storage path unit-tested.
- Sync (M4) not started; desktop and server keep separate DBs.

## 3. How to pick up

```bash
npm install
npm run check
npm run dev:desktop                 # Tauri dev window (not yet smoke-tested)
npm run dev:ui                      # Vite dev: badged in-memory demo (?demo=1 explicit)
npm run tauri --workspace @tabular/desktop -- build --debug --no-bundle
npm run build:ui && npm run server  # http://127.0.0.1:4173 (health + UI + /api/v1)
# token/LAN/phone hosting: read docs/hosting.md first
```

Read in order: `deepseek.md` → `docs/roadmap.md` → `docs/ARCHITECTURE.md` →
this file → relevant ADR/review (`0004`, `0005`, M3 review) → `docs/hosting.md`
if touching server/PWA. Use the `verify-tabular` skill before finishing code
changes.

## 4. Owner decisions (status)

1. **Roadmap M1–M6: APPROVED**; sync at M4. M0–M3 + owner-directed M2.5/M3.5
   Done; M4 Sync next (approved, not started).
2. **Owner-directed M2.5 (2026-12-18 prompt):** adaptive GitHub-like heat
   colour scaling + Tasks tab with per-task consistency heatmaps — requested
   directly ("Go"), implemented and verified (ADR 0004; roadmap v0.5 approval
   log).
3. **Owner-directed M3.5 (2026-12-19 prompt):** owner approved current build
   and requested scaling the GitHub-style heatmap large within the white card
   plus a toggle for smaller heatmap/window. Focused answers selected **auto-fit
   square cells** filling card width (vertical whitespace accepted) and a
   separate **Large / Compact** toggle where Compact hides panel + shrinks
   desktop window to 820 × 304 while Large restores prior window/panel state;
   Today toggle stays as is. Implemented and verified (ADR 0006; roadmap v0.6
   approval log).
4. **M1/M2 layout (ADR 0002/0003):** right-hand Day panel with Today toggle;
   M2 extended into Today + read-only day detail + collapsible daily note and
   raised open height to 420. M2.5 adds Overview/Tasks tabs (Tasks full-width);
   M3.5 adds Large/Compact size toggle (Compact also uses 820 × 304 and
   remembers panel state).
5. **Phone approach: CONFIRMED + implemented (2026-12-18, "yeah #3 good")** —
   v1 phone experience is the installable PWA served by self-hosted backend, no
   native wrapper planned for v1 (ADR 0005).
6. **Open source: YES** — specific SPDX license + LICENSE file still to choose
   (MIT recommended); license fields remain absent.
7. **Agent skills:** rule active; `verify-tabular` maintained under
   `.opencode/skills/` and indexed in `docs/skills.md`.
8. **Commits:** owner wants a readable commit timeline on `main`; granular
   conventional commits used.
9. **Git remote:** none configured; owner adds when ready to push.

## 5. Next step — Milestone 4 Sync (approved, not started)

Per roadmap M4, **write ADR 0007 first and get owner agreement on conflict
expectations before implementing** (ask focused questions if ambiguity changes
data shape/UX/sync semantics). ADR **0006** is already used by the M3.5 heatmap
sizing decision.

1. **ADR 0007 — sync topology/auth/conflict policy:** server is authoritative or
   merge peer? Per-device last-write-wins vs row versioning/field-level merge?
   How are tombstones purged? Clock-skew assumptions and deterministic tiebreak?
   Pairing/desktop credentials (reuse `TABULAR_AUTH_TOKEN` or per-device token?)
   and transport (HTTPS/VPN; never public internet). Document limits honestly.
2. **Server sync API:** authenticated push/pull with cursors, validation, idempotent
   retries, transactional writes; must include tasks (incl. `routine_id`),
   day_notes, and **routines** rows. Tombstones already exist; client-generated
   UUIDv7 + UTC timestamps + soft deletes are in place. Decide whether sync
   changes `updated_at` conflict rules and whether `archive`/materialization
   stats stay derived per device from synced rows.
3. **Desktop pairing/sync client:** local-only settings surface for server URL +
   token + device name; manual "Sync now" and optional automatic sync when
   reachable + local changes; clear status (synced/pending/offline/error) that
   never blocks local logging; offline queue/replay with idempotent server
   writes. Keep desktop fully usable with server off/misconfigured. Remember
   current UI is one shared React app and Tauri has no network permission/plugin
   today — a new network capability/plugin requires owner decision + ADR per
   `deepseek.md` §2/§4.
4. **Tests:** simulated two-device create/edit/delete/conflict on tasks, notes,
   routines; offline queue replay; auth failure; schema version mismatch; no
   silent data loss in tested scenarios. Update `docs/hosting.md` sync/backup
   notes, roadmap, handoff, review.
5. **Do not start M5/M6 scope early** without owner approval; M4 is elevated
   priority in the approved roadmap.

## 6. Gotchas and conventions

- **Never create files differing only in casing in one folder** (Windows/macOS).
  Grid component is `ContributionHeatmap.tsx`, helpers `heatmap.ts`.
- **Window sizes in two places:** `WINDOW_COMPACT = (820, 304)`,
  `WINDOW_WITH_PANEL = (1140, 420)` in `apps/desktop/src-tauri/src/lib.rs` and
  `width`/`height` in `tauri.conf.json`. Update both together. Opening Tasks
  asks shell for with-panel size; returning to Overview restores
  `compact ? false : panelOpen`. **M3.5 sizing state:** `heatmapSize` defaults
  `'large'`, `panelVisible = panelOpen && heatmapSize === 'large'`; Compact
  hides panel/flushes note/resets picked date/requests false but keeps
  `panelOpen` memory; Large restores `panelOpen` (true/false); Today toggle
  shows `aria-pressed={panelVisible}` and from Compact calls `openPanel()`
  (Large + panel true + window true); selecting a day from Compact also opens
  in Large; size/Today toggles render only on Overview; size switch sets
  `autoFocusQuickAdd(false)` so focus stays on header toggle. Size preference is
  session-only (not persisted).
- **Auto-fit geometry (M3.5):** `fitHeatmapMetrics(availableWidth,
  weekCount)` in `heatmap.ts` reserves 32 px weekday column+gap, tries gaps
  2–6 targeting 22% gap/cell, caps cell 10–24 px, floors to 0.01 px, falls
  back to 10 px/3 px + existing scroll below fitted minimum. `ContributionHeatmap`
  accepts `size='large'|'compact'`, measures `.heatmap-stage` in layout effect +
  guarded ResizeObserver, applies inline `--cell`/`--gap` on `<figure>` ONLY in
  Large; `data-size` attr; compact relies on CSS-root 10/3. Keep helper
  constants synced with `--weekday-width`/gap CSS. At 1140×420 panel open cells
  are ~11.66 px/2 px (not ~13 due weekday reserve + gaps); vertical whitespace
  remains by owner decision. Phones below ~666 px fitted width use 10/3 scroll
  fallback, so Large/Compact grids look identical there (Compact hides panel).
- **Local dates for ownership:** `toLocalIsoDate`, `isoDate`/`addDaysIso`
  (UTC date math), `NaiveDate` in Rust. Never slice `toISOString()` for "today".
  Routine queries receive caller `today` so server timezone cannot shift streaks.
- **Timestamps:** core `now_utc()` truncates to milliseconds; SQLite text
  `YYYY-MM-DDTHH:mm:ss.sssZ`. Keep shared `storage/codec.rs` for repos.
- **Adaptive heat:** authoritative `crates/core/src/heatmap.rs`; TS mirror only
  for optimistic today recolour + demo/tests. **Always pass `yearPeak` to
  `buildHeatmapWeeks(year, days, yearPeak)`** — omitting it uses fixed default 0
  and silently discards adaptive levels (regression already caught once; App
  passes peak incl. live today). `heat_level_for`/`levelForCompleted` ratios use
  integer cross-multiplication. Floor is 8; bands 25/50/75%; 0 is always 0.
- **Routines:** occurrences are ordinary `tasks` with `routine_id`; lazy
  materialize via `list_day_tasks` (shell-facing command/API GET) while raw
  `list_tasks` stays pure. Partial unique index `(routine_id, task_date)` active
  rows. Archive is permanent, exclusive `archived_on` (archiving today makes
  today unscheduled); open occurrences from archive date soft-deleted, completed
  history kept. Rename updates non-deleted occurrences too. Today UI hides
  per-copy edit/delete for routine rows and shows DAILY badge. Stats/grid
  computed in core (`get_routine_heatmap`).
- **Server/auth/security:** `TABULAR_AUTH_TOKEN` trimmed ≥16 chars; non-loopback
  without token refuses to start (exit 2); public `GET /api/v1/health` only.
  Keep constant-time compare, rate-limit 10/60 s (success resets), no token
  logging/URLs, no CORS, Origin/Host guard for cross-site CSRF, 128 KiB body
  limit, JSON `{code,message}` errors, strict headers/API no-store. Reverse
  proxies must preserve original `Host` (nginx `$http_host`, Caddy default).
  Test with `cargo test -p tabular-server`; live smoke per verify skill.
- **HTTP adapter/UI auth:** `httpBackend.ts` routes/bodies must stay in sync with
  server; token stored only in `localStorage['tabular.authToken']`; 401 clears it
  with reload/re-enter instruction; `Root` validates saved token on load and
  clears stale ones; wrong token stays on gate with alert; unreachable shows
  retry. Production browser always uses HTTP; demo only Vite dev/`?demo=1`
  (badged). Tauri uses IPC and no SW.
- **PWA/service worker:** registered only production non-Tauri; never cache
  `/api/*`, non-GET, cross-origin; navigations network-first with cached shell
  fallback then `offline.html`; static same-origin GET cache-first; bump
  `SHELL_CACHE` when shell strategy changes; SW/install require HTTPS or
  localhost (plain LAN HTTP online-only). Index.html links manifest/icons.
- **UI tabs/focus:** Overview/Tasks ARIA tablist with roving tabindex; Today
  toggle only on Overview; Tasks load uses `useRoutineData` keyed by
  `{backend,year,today}` only when active; returning via tab sets
  `autoFocusQuickAdd=false` so focus stays on tab; `Tasks` mutation reloads
  board then calls `refreshTasks()` so Today isn't stale. Header actions wrap
  (`max-width:100%`) at 360 px; routine grids 4 px/1 px ≤640 px, stat labels
  wrap.
- **Memo/ref trap:** do not give `ContributionHeatmap` a custom comparator that
  ignores `onSelectDay`; delegated click reads it through a ref updated by an
  effect. Unchanged DayCells bail out via `memo`.
- **Never disable quick-add input** (or note textarea for loading reasons other
  than failed load): disabling a focused input blurs it. Add button disables
  during writes; `useTaskData` merges delayed lists with pending mutations.
- **Selected halo vs today ring:** `isSelected` only applied when selected date
  is not `highlightDate`; selecting today adds no second halo.
- **Tooltip:** single element, `aria-hidden`; hidden on blur/pointerout/scroll/
  click. Every day button's `aria-label` must stay complete (weekday, date,
  count, today marker).
- **Note semantics:** `DAY_NOTE_MAX_CHARS = 10_000`; non-empty preserved
  exactly; blank = clear (wipe body, tombstone, return None); re-save revives
  same row/created_at; mirror in `demoBackend.ts` and server uses core. UI 500 ms
  debounce, single promise chain, keyed `{backend,date}`, flush on blur/collapse/
  date switch/panel hide/year change/switch Tasks; load error disables editing.
- **Rollover state:** `pickedDate === null` follows Today; `viewedYear === null`
  follows current year. Task/summary effects depend on `todayIso`; summaries
  refetch so yesterday isn't stale. Note cleanup flush persists pending old-day
  draft. `useToday` timeout midnight + 250 ms; focus/visibility resync.
- **Tests & jsdom cost:** 365 role=button cells make unscoped `getByRole`
  expensive; scope with `within(panelQueries())`/`headerQueries()` in App tests.
  Axe scans need `testTimeout: 20_000`; color-contrast disabled there (+ harmless
  canvas notice). `useToday` tests fake timers; `useDayNote` tests short
  `autosaveMs`. `Root.test.tsx` mocks `./App` and `./data/backend` mode.
  `ContributionHeatmap.test.tsx` mocks `HTMLElement.prototype.getBoundingClientRect`
  (754 px for `.heatmap-stage`) to assert inline fit vars; jsdom has no
  `ResizeObserver` so component guards it and defaults to CSS 10/3. Test suite
  is **98 UI tests across 9 files** (heatmap 21, backend 10, httpBackend 8,
  heatmap component 12, note hook 8, rollover 6, App 25, Root 5, axe 3).
- **CSS/contrast:** `--faint` ≥ `#687a6e`; quick-add/note/gate inputs white for
  placeholder AA; coarse pointer targets 36–44 px / 16 px inputs; at 360 px
  `document.scrollWidth === innerWidth === 360` on Overview and Tasks in both
  Large/Compact (header actions wrap two rows: tabs+year, then Large/Compact +
  Today; fixed 377 px overflow regression; routine grid responsive fit fixed
  blank Jan scroller). Active size-toggle button uses existing accent-strong on
  `#e7f2e9` mint pair (7.20:1); `.size-toggle-button` is 36 px high under
  coarse pointer. Heatmap month/weekday label fonts + month-row height clamp
  from 10 px defaults up to 11.5/11/16 px based on `--cell`.
- **Server DB/log:** one serialized `Mutex<Database>` via `spawn_blocking`; no
  pool/WAL yet; never run two server processes on same DB file. Storage errors
  logged server-side, never leaked. Tokens never logged.
- **Screenshots/native automation:** `PrintWindow(hwnd, hdc, 2)` captures clean
  Tauri window including occluded. **Debug exe also has visible console window;
  `MainWindowHandle` may return `ConsoleWindowClass` (black 993×519 capture) —
  enumerate visible windows of pid and pick class `Tauri Window` / title
  `Tabular` (expected outer 1156 × 459).** Never send synthetic keys unless
  Tabular is confirmed foreground. Browser-demo/dev screenshots honestly show
  "DEMO · NOT SAVED"; production server screenshots show real seeded data with
  no demo badge (note in docs that data is seeded throwaway). Temp CDP seed/check
  scripts use dynamic local date for today/relative routine patterns while
  keeping Dec 1/5/10 one-off peak days for adaptive-level checks; `m3-seed.cjs`
  yields stable Exercise 83% 40/48, 25/30 last30, 11-day streak and Read 10 pages
  69% 20/29, 20/29, 3-day streak screenshots.
- **Generated/ignored:** `target/`, `node_modules/`, `apps/ui/dist/`,
  `apps/desktop/src-tauri/gen/`, `*.db*`, temp CDP scripts/screenshots outside
  repo. Service worker cache name `SHELL_CACHE = 'tabular-shell-v1'`.
- **Local data:** desktop `%APPDATA%\com.tabular.desktop\tabular.db`; deleted
  after seeded screenshots, recreated empty for final playtest launch. Server
  data at `TABULAR_DB_PATH`; smoke always uses temp DB outside repo.
- **License fields remain absent** until owner picks SPDX license.
- **Skills:** project skills in `.opencode/skills/<name>/SKILL.md`; update
  `docs/skills.md` registry; reload counts/sizes/tests in `verify-tabular` when
  they change.

## 7. Handoff update log

| Date | Work chunk | State after |
| --- | --- | --- |
| 2026-12-18 | Bootstrap: rules, ADR/architecture, workspaces, core + server + Tauri shell + heatmap preview, docs, review | M0 Done; M1–M6 awaiting owner approval |
| 2026-12-18 | Owner decisions recorded: roadmap approved v0.2, sync elevated to M4, right-hand Today panel ADR 0002, agent-skills rule + registry | M1 In progress |
| 2026-12-18 | M1 implementation: core task repository, desktop commands/state/window resize, UI adapters + Today panel + optimistic loop, preview removed, smoke passed, M1 review/handoff/screenshots, `verify-tabular` skill | **M1 Done**; M2 approved/not started |
| 2026-12-18 | PWA phone approach confirmed ("yeah #3 good"); M2 started | M2 In progress |
| 2026-12-18 | M2 implementation: core daily notes (clear/revive, codec, 46 tests), desktop note commands + 1140 × 420 window, UI Day panel/day detail/collapsible autosaving notes/keyboard heatmap + tooltip/rollover/touch+360 px pass/axe scans (66 UI tests), visual CDP + PrintWindow evidence, fresh screenshots, ADR 0003, M2 review, verify-tabular update; clean final binary launched and left running for owner playtest | **M2 Done**; M3 approved/not started |
| 2026-12-18 | Owner-directed adaptive heat + Tasks/routine consistency (M2.5) and M3 hosted server/PWA: migration 0002/core routines/adaptive scale, desktop commands, Tasks UI/tabs/adaptive rendering, HTTP transport + Root token gate + stale-token handling, PWA manifest/SW/offline/icons, Axum API/auth/Origin guard/rate limit/headers, 360 px header and mini-grid fixes, 89 UI / 62 core / 12 server + 3 doctests, real seeded server + CDP + desktop screenshots, ADR 0004–0005, hosting guide, review, roadmap v0.5, README/architecture/UX/development, skill update, fresh screenshots, clean final binary launched and left running for owner playtest | **M2.5 + M3 Done**; M4 Sync approved/not started |
| 2026-12-19 | Owner-directed M3.5 auto-fit Large heatmap + Large/Compact toggle (ADR 0006): pure `fitHeatmapMetrics` helper + layout-effect/ResizeObserver sizing, App `heatmapSize` state remembering `panelOpen`, header segmented control, CSS clamp/toggle/coarse/phone rules, 9 new UI tests (98 total), headless Edge sizing checks at 1140/1400/800/360, hosted seeded server/CDP rerun + refreshed screenshots, real Tauri rebuild + `PrintWindow` seeded screenshot, ADR 0006 + roadmap v0.6 + sizing review + architecture/UX/development/README/skill/handoff updates, clean final binary launched and left running for owner playtest | **M3.5 Done**; M4 Sync next (ADR 0007) |
