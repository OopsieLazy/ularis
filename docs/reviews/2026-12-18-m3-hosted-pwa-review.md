# Senior-developer review — M3 hosted web/PWA + adaptive heat/per-task consistency

- **Date:** 2026-12-18
- **Reviewer perspective:** Senior developer seeing the combined diff fresh
  (correctness, security, performance, architecture, accessibility/UX,
  maintainability, docs)
- **Scope:** commits `fbb034b`, `f63f72d` plus the follow-up M3/API/PWA UI
  commits and docs close-out — adaptive heat scale, daily routines/per-task
  consistency (migration 0002, core, desktop, UI Tasks tab), hosted server
  API/auth/security (`crates/server`), HTTP transport + token gate, PWA
  manifest/service worker/offline page/icons, hosting docs, tests.
- **Verdict:** **Approved.** All blocking/high findings found during
  implementation, visual/CDP passes, and this review were fixed before
  completion. Remaining limits are documented below and in ADR 0004/0005.

## 1. What was reviewed

- **Core (`crates/core`):** `heatmap.rs` adaptive scale (`heat_scale`,
  `heat_level_for`), `domain/routine.rs` + `storage/routine_repo.rs` (create,
  rename, archive, materialize, `list_day_tasks`, `list_routine_heatmaps`,
  `get_routine_heatmap`, stats), migration
  `0002_routines_and_task_links.sql`, `Task.routine_id`, exports/tests;
  `storage/migrations.rs` and task repo compatibility.
- **Desktop (`apps/desktop/src-tauri/src/lib.rs`):** routine commands
  (`list_routine_heatmaps`, `create_routine`, `rename_routine`,
  `archive_routine`), `list_tasks` switching to `list_day_tasks` so daily
  occurrences materialize.
- **Server (`crates/server`):** `lib.rs` (AppState/Mutex DB + `spawn_blocking`,
  auth config/constant-time compare/rate limiter, Origin/Host guard, security
  headers/CSP, JSON error/extractor layer, body limit, `/api/v1` routes for
  tasks/days/notes/routines, JSON 404, static SPA hosting) and `main.rs`
  (env config, loopback/auth startup gate, failure exit), Cargo additions
  (`chrono`, `uuid` workspace versions), 12 tests.
- **UI (`apps/ui`):** `data/types.ts` (routine types, backend mode `'http'`,
  extended `TaskBackend`), `httpBackend.ts` (+ tests), `tauriBackend.ts`,
  `demoBackend.ts` (routines/consistency/adaptive summaries/notes),
  `backend.ts` runtime selection, `Root.tsx` (+ tests), `main.tsx` PWA SW
  registration, `App.tsx` tabs/routines/adaptive peak/focus, `useRoutineData`,
  `ConsistencyBoard.tsx`, `RoutineHeatmap.tsx`, `DayPanel.tsx` routine badge/no
  edit-delete, `useTaskData.ts` refreshTasks, `heatmap.ts` adaptive helpers +
  yearPeak, `styles.css` tabs/board/cards/cells/badges/token gate/mobile rules,
  `a11y.test.tsx`, `App.test.tsx`, `backend.test.ts`, `httpBackend.test.ts`,
  `Root.test.tsx`, PWA assets `manifest.webmanifest`, `sw.js`, `offline.html`,
  icons, `index.html`.
- **Docs:** ADR 0004/0005, `hosting.md`, `ARCHITECTURE.md`, `ux.md`,
  `development.md`, `roadmap.md`, README, this review, `HANDOFF.md`,
  `verify-tabular` skill, screenshots `today-panel.png` (real desktop),
  `server-overview.png`, `tasks-consistency.png`, `token-gate.png`,
  `phone-view.png`, `tasks-phone.png`.

## 2. Findings and resolutions

| # | Area | Finding | Severity | Resolution |
| --- | --- | --- | --- | --- |
| 1 | Correctness / adaptive heatmap | `buildHeatmapWeeks` always recomputed levels with the default fixed table (`yearPeak = 0`), discarding the adaptive counts App prepared. The heatmap would have stayed effectively fixed despite passing helper tests. Caught during fresh review before visual pass. | **Blocker** | Added an explicit `yearPeak` parameter to `buildHeatmapWeeks`; App now computes the year's peak (including live today) and passes it; added helper test for peak 10 → peak 20 lightening and an App integration test (past day 10 completed, today 2 → today level 1, not fixed level 2). Confirmed via seeded server/CDP levels: Dec 1=4, Dec 5=3, Dec 10=2, today=1. |
| 2 | Security / CSRF | Loopback no-token mode allows state-changing `POST` endpoints (`/toggle`, `/restore`, etc.) with no body/custom headers, which are CORS "simple requests". A malicious website visited while the local server runs could fire cross-origin POSTs at a guessed localhost port even though it cannot read responses. | **High** | Added `reject_cross_origin` middleware on `/api`: when `Origin` is present its host must match the `Host` header, else JSON 403 `forbidden`. No-Origin CLI clients remain allowed; reverse proxies must preserve `Host` (documented). Integration test covers cross-site reject, missing Host reject, same-origin pass, and no-Origin pass. |
| 3 | Auth UX / stale token loop | `Root` treated any stored token as good without validating it, and normal API 401s did not clear it. After token rotation/removal the app mounted and showed repeated 401 errors with no way back to the token gate except manually clearing site storage. | **High** | `Root` now validates a saved token with `/auth/check` on load; invalid tokens are cleared and the gate is shown with an explanatory message. `httpBackend.request` clears stored token on any 401 and gives a reload/re-enter message. New `Root.test.tsx` (5 tests) covers no-auth, gate wrong/right token, stale saved token, valid saved token, and unreachable/retry. `storeToken` now reports blocked localStorage clearly and `clearStoredToken`/`getServerAuthInfo` handle storage/non-JSON failures safely. |
| 4 | Responsive / mobile header | After adding the Overview/Tasks tabs, the header actions row (`tabs + year nav + Today`) overflowed at 360 px (measured `innerWidth`/`scrollWidth` 377 px; Today button clipped). Caught in the 360 px CDP pass. | **High** | `.header-actions` gets `max-width: 100%` so its existing wrap rule actually constrains it; Today wraps below cleanly. Re-verified 360 px Overview and Tasks: `document.scrollWidth = 360 = window.innerWidth`, `(pointer: coarse)` true. |
| 5 | UX / phone routine grid | On a 360 px phone the mini consistency grid was wider than its card (7 px cells), so it opened scrolled to January and showed an empty-looking strip with a scrollbar; the recent consistency story was hidden. Stats labels also truncated ("CURRENT STR…"). Caught in visual pass. | **Medium** | At ≤ 640 px, routine cells shrink to 4 px / 1 px gap (53–54 weeks fit in the card, ~265–270 px) and labels get a smaller height; stat `<dt>` wraps instead of truncating; `RoutineHeatmap` also scrolls to the newest weeks as a fallback if a tiny screen still overflows. Re-verified phone screenshot: full-year grid visible, labels readable, no page overflow. |
| 6 | Correctness / stale UI task list after routine mutations | Creating/renaming/archiving a routine changes today's task list (new occurrence/renamed title/removed open occurrence), and switching back to Overview could briefly show stale data. | Medium | `useTaskData` exposes `refreshTasks`; App calls it after successful routine create/rename/archive before resolving the mutation; `useRoutineData` is keyed by `{backend, year, today}`, loads only on the Tasks tab, and reloads after mutations. App tests cover Today occurrence appearing with DAILY badge and title update after rename/archive removal. |
| 7 | Accessibility / focus | Returning from Tasks to Overview remounted `DayPanel` and auto-focused quick-add, stealing focus from the keyboard-activated tab; the `autoFocus` input also caused a recomputation/jump. | Medium | Added `autoFocusQuickAdd` state: true on launch/panel open, false when returning via the Overview tab; `DayPanel` forwards it to `autoFocus`. Tablist handles ArrowLeft/Right/Home/End with roving tabindex; App tests cover tab switching and keyboard navigation; axe scan covers Tasks board with routine cards (3 scans total, zero violations). |
| 8 | Correctness / server auth and errors | Malformed JSON/query/missing media type/oversized body could produce Axum's default plain-text rejections; unknown API paths could fall back to SPA HTML; auth config too-short tokens lacked a clear error; server non-loopback without token needed to be impossible rather than a warning. | High | Custom `ApiJson`/`ApiQuery` extractors map to JSON `{code,message}`; JSON 404 fallback on nested API; body limit 128 KiB; `AppState::new` rejects tokens < 16 trimmed chars; `main.rs` refuses non-loopback bind without a token with exit code 2 before binding; storage/corruption errors logged server-side and replaced with generic 500. Server tests cover validation, malformed JSON, missing query, bad/missing UUID, JSON 404, oversized JSON body (413 `payloadTooLarge`), notes, routines, auth, rate limit, and Origin/Host guard. Live smoke confirmed 0.0.0.0 without token refuses to start. |
| 9 | Architecture / peer contract drift | New core `Routine`/`RoutineDay`/`RoutineStats` types, migration 2, `list_day_tasks` materialization, and adaptive `DaySummary.heatLevel` must behave identically in desktop, server, demo adapter, and TS helpers; HTTP adapter route/body shapes must match server. | High | All shells call `tabular-core`; demo adapter mirrors formulas with a dedicated routine consistency test; server integration test exercises the full routine flow over HTTP; `httpBackend.test.ts` asserts URLs/methods/bodies/headers/errors; server smoke + CDP E2E ran the real built UI against the debug server with token gate, task/note/routine create and reload persistence. |
| 10 | UX / seeded desktop screenshot | Refreshing the desktop screenshot via `PrintWindow` first captured the console host window (993 × 519 black console) instead of the Tauri window (`MainWindowHandle` pointed at console host); app window was 1156 × 459 outer. | Low (capture process) | Enumerated visible windows for the process and selected class `Tauri Window` / title `Tabular`; re-captured clean real desktop (`docs/assets/today-panel.png`, outer 1156 × 459 = 1140 × 420 inner + frame) and removed the seeded local DB after capture. |
| 11 | Docs / spec drift | Several docs/README/roadmap/architecture/UX/skill still described fixed thresholds, M2 as current, "M3 not started", no server API/auth/PWA, old test counts/build sizes, no hosting guide. ADR 0004 draft accidentally contained a stray phrase (fixed before commit). | Medium | Added ADR 0004/0005, `hosting.md`, this review; rewrote HANDOFF; updated roadmap (owner-directed adaptive/routine work + M3 Done), architecture, UX, development, README, skill counts/sizes/smoke steps. |
| 12 | Packaging / mobile overflow | `RoutineHeatmap` was implemented without a ref scroller; adding responsive CSS alone risked tiny screens still opening at January. Also TS lint flagged an unused `year` prop passed to `ConsistencyBoard`. | Low | Added `useEffect` scroll-to-end fallback; removed unused prop and verified lint/typecheck/tests/build all pass. |

## 3. Fresh-angle checklist

### Correctness
- **Adaptive scoring:** Rust authoritative (`heat_scale` floor 8, integer
  cross-multiplied 25/50/75% bands); TS mirror matches; `list_day_summaries`
  computes year peak; UI merges live today then passes peak to
  `buildHeatmapWeeks`. Tests cover floor/edges/peak/large counts and App-level
  peak lightening. Seeded server smoke showed expected 4/3/2/1 levels.
- **Routines:** migration 2 uses partial unique index `(routine_id, task_date)
  WHERE routine_id IS NOT NULL AND deleted_at IS NULL`; materialization is
  idempotent `INSERT OR IGNORE` inside transaction; `create_routine` creates
  routine + start occurrence atomically; rename updates routine + non-deleted
  occurrences transactionally; archive rejects before start, returns idempotent
  for already archived, soft-deletes open occurrences on/after date and keeps
  completed history. Daily year grids return 365/366 days. Stats computed in core
  with half-up rounding, archived current streak 0, today grace, 30-day clip.
  Demo backend mirrored and tested (60%, 75% archive, validation/notFound).
- **Dates/times:** all local ownership uses `NaiveDate`/`YYYY-MM-DD`; UTC
  timestamps use shared codec; `today` passed from shell into routine queries so
  server timezone cannot shift streaks.
- **Notes/errors:** server reuses core `save_day_note` clear/revive (blank →
  null, non-blank preserved exactly) and `get_day_note` null; HTTP `PATCH` with
  omitted `notes` preserves existing; malformed transport inputs map to JSON
  validation errors; unknown entities → 404 notFound.
- **PWA/offline:** SW ignores `/api/*`, non-GET, cross-origin; navigation
  network-first with cached shell fallback then `offline.html`; static cache-
  first; verified active/controlling and offline reload shows unreachable copy,
  back online mounts app. Root validates stored tokens and clears stale ones.
- **Edge cases:** archived routine excludes its archive date; a soft-deleted
  routine occurrence is recreated as open on next day list (documented; UI hides
  delete on routine rows); `autoFocusQuickAdd` prevents focus theft; header wrap
  fixes 360 px overflow.

### Security / privacy
- **Server:** token required on every API route except public health; non-
  loopback without token refused at startup; token trimmed and min 16 chars;
  constant-time compare for equal lengths; 401/429 JSON; failure count limited
  10/60 s; no token logging; request bodies limited 128 KiB; parameterized SQL
  only (core); JSON-only errors; unknown API paths JSON 404; SPA fallback only
  for non-API.
- **Web hardening:** strict CSP no inline scripts, self-only connect/img/font/
  manifest/worker, `frame-ancestors 'none'`; nosniff; no-referrer; DENY frame;
  Permissions-Policy; API `Cache-Control: no-store`; no CORS; Origin/Host guard
  blocks cross-site simple POSTs; static fallback returns 200 index as intended
  for SPA routes (unknown `/api` never HTML).
- **Client tokens:** stored in browser-local localStorage only; never in URL,
  logs, error messages, or bundle; stale/invalid token cleared on load/401 with
  gate; localStorage failure produces clear retryable message. CSP limits
  third-party/XSS surface. No telemetry; no new runtime JS dependencies.
- **Hosting docs:** recommends private HTTPS/reverse proxy/VPN, explains
  token rotation, loopback vs LAN, Host preservation, backups, no public
  internet exposure, plain HTTP LAN warning (token in cleartext; no SW/install).
- **Residual risk:** shared single token and global rate limiter; localStorage
  XSS read if CSP bypassed; plain HTTP LAN insecure for token; no per-IP rate
  limit; no accounts/multi-user (out of scope v1). All documented in ADR 0005
  and hosting docs.

### Performance
- Production build **83.34 KB gzip JS / 5.79 KB gzip CSS / 0.49 KB gzip HTML**
  (budgets 100 KB JS / 20 KB CSS). Growth from M2 (~5 KB JS gz) is routine/
  HTTP/token-gate UI + adaptive helpers; no runtime dependency added.
- Tasks tab lazy-loads routine queries only when active; Overview startup adds
  no routine request. Routine cards use non-interactive decorative grids (no
  per-cell handlers/tab stops), year days computed once. Board DayCells still
  memoised; heatmap updates remain optimistic.
- Server DB calls are short and off the async runtime via `spawn_blocking`;
  mutex serialises personal traffic. No per-request connection churn. Routine
  stats query one indexed completed-dates set + range counts; year grid computed
  in memory (365/366 iterations). Request body limit caps memory abuse.
- **Not measured yet:** desktop cold/warm startup, idle desktop memory, server
  idle RSS; required in M6 (budgets recorded in `deepseek.md`; no change
  requested).

### Architecture
- Core remains single source of domain/storage rules; desktop commands and HTTP
  handlers are thin wrappers; UI components never touch SQL/invoke/fetch
  directly (through `TaskBackend`). New `httpBackend` implements the same
  interface; no component rewrites. Runtime selection explicit: Tauri → HTTP;
  dev/demo → demo (badged); production browser → HTTP.
- ADR 0004 records adaptive/per-task decisions and archive/materialization
  trade-offs; ADR 0005 records API/auth/state/PWA decisions including why Mutex
  + `spawn_blocking` and no WAL/pool. Hosting ops documented. Migration 0002 is
  forward-only and keeps one-off tasks (`routine_id NULL`) unchanged. Sync-ready
  shape preserved (UUIDv7, UTC timestamps, `deleted_at`, routines table).
- **Consistency note:** server GET `/tasks?date=` materializes routine rows as a
  side effect; intentional idempotent completeness trade-off documented in ADR
  0005. No background jobs/cron needed.

### Accessibility / UX
- Header tablist: ARIA roles/tab ids/`aria-selected`/`aria-controls`, roving
  tabindex, arrows/Home/End, focus retained on returned tab; Today toggle only
  on Overview. Tasks board heading hierarchy h2 → h3 card titles, articles
  labelled by title ids, form labels on inputs/buttons, two-step archive
  confirmation is inline `role="group"`, error banner `role="alert"`.
  `RoutineHeatmap` is a single `role="img"` with an informative summary; native
  `title` gives mouse cell details without 365 tab stops. Today routine rows
  have DAILY badge and no per-copy edit/delete controls.
- Axe scans: 3 (Today+note, day detail+note, Tasks board with routine cards)
  zero violations with `color-contrast` disabled in jsdom; contrast unchanged
  from measured M2 palette plus new badge/gate tokens — new badge uses existing
  accent-strong/light tint pair documented (green on pale green), gate text uses
  existing ink/muted tokens; no new low-contrast text identified. Keyboard tests
  cover tabs arrow navigation and existing app flows.
- Responsive: 360 px overview and tasks verified `scrollWidth = innerWidth =
  360`, coarse pointer true, header wraps Today cleanly, full-year mini grids
  visible with 4 px cells, stat labels wrap; 1140×459 screenshots for desktop
  server and real desktop window (1156×459 outer). Tokens gate locks/retries
  with alert and disabled button until non-empty.
- Limitations: physical phone home-screen install/touch and native screen
  reader still not done; token gate visually uses a custom password input
  (standard label + autoComplete off).

### Maintainability
- Beginner-readable module headers explain why on adaptive scale, routine
  materialization/archive, token/rate limit/Origin guard, SW caching strategy,
  runtime transport selection. No dead code/TODO introduced.
- Tests substantial: 89 UI across 9 files (heatmap 18, backend 10, httpBackend 8,
  Heatmap component 10, note hook 8, rollover 6, App 21, Root 5, axe 3); Rust 62
  core + 5 desktop + 12 server + 3 doctests. Clippy `-D warnings`, fmt, ESLint,
  TypeScript strict clean. Full `npm run check` passed after final code.
- Server Cargo added already-workspace `chrono`/`uuid` (lock updated). No
  secrets/local DB/test artifacts committed; temp scripts stay in `%TEMP%`.
- Docs updated and cross-linked; screenshots refreshed; skill updated.

### Docs/roadmap
- Roadmap records owner-directed adaptive/routine addition and M3 Done with
  delivered/exit-criteria evidence; approval log updated; M4 next. Handoff
  covers commits, verification table, not-verified gaps, how to pick up, owner
  decisions, gotchas, and clean playtest launch. README/ARCHITECTURE/UX/
  development/hosting/ADRs consistent with final sizes/tests/behavior.
- Open non-blocking follow-ups listed: M4 sync (includes routines/routine_id),
  M5 packaging, M6 budgets/backup/export/a11y/security, license decision, CI
  remote not run, Linux runtime not exercised, physical phone test.

## 4. Verification summary (final code, 2026-12-18)

| Check | Result |
| --- | --- |
| `npm run lint` / `typecheck` | Pass (0 errors/warnings) |
| `npm run test:ui` | **89 passed** / 9 files |
| `npm run build:ui` | Pass; 270.72 KB raw / **83.34 KB gzip JS**; 28.18 KB raw / **5.79 KB gzip CSS**; HTML 0.99 KB / 0.49 KB gzip |
| `cargo fmt --all --check` | Pass |
| `cargo clippy --workspace --all-targets -- -D warnings` | Pass |
| `cargo test --workspace` | Pass: **62 core + 5 desktop + 12 server** unit tests, **3 core doctests** |
| `npm run check` | Pass end-to-end after final CSS/UI test edits |
| Tauri `build --debug --no-bundle` | Pass (final UI hashes embedded); real desktop window 1156 × 459 outer captured via `PrintWindow` (`Tauri Window` class) |
| Server live smoke | Health authRequired true/false, 401 without token, 200 with token, non-loopback without token exits config error, static manifest/SW/icon MIME + CSP, task/toggle/note/routine HTTP flow |
| Headless Edge/CDP + debug server (token + seeded DB) | Gate wrong/right token, stored token, adaptive 4/3/2/1, two routine cards with expected stats, 360×459/360×780 layout no overflow, service worker active/controls, offline cached shell unreachable copy, online remount |
| Screenshots | `today-panel.png` real desktop seeded; `server-overview.png`, `tasks-consistency.png`, `token-gate.png`, `phone-view.png`, `tasks-phone.png` from real server/CDP |
| Owner playtest launch | Local DB cleaned after screenshot; final debug binary launched from empty DB and left running for playtest |

**Not verified / known gaps:** physical phone PWA install/touch, HTTPS
reverse-proxy deployment on real Linux host, Linux desktop/server runtime, CI
on GitHub, native screen-reader session, cold/warm startup and memory/RSS
budgets, `npm run dev:desktop` hot-reload flow, native Tauri mouse/keyboard
automation for new tabs/routines (covered by tests + real desktop render + CDP).
