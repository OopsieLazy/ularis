# Handoff — current project state

> **Every agent/session must read this after `deepseek.md` and `docs/roadmap.md`.**
> Update this file at the end of every work chunk so the next agent can continue
> without chat history.

**Last updated:** 2026-12-18 (M2 completion / owner playtest session)
**Branch:** `main`
**Current milestone:** **M2 Notes, heatmap depth & accessibility — Done (verified)**
**Done milestones:** M0 Foundation, M1 Offline daily loop, M2 Notes/day detail/a11y
**Next milestone:** M3 Hosted web/PWA for phone — approved, not started
**Running app:** The final `target/debug/tabular-desktop.exe` was launched from a
clean local DB and left running for the owner's playtest (do not assume it is
safe to kill if you continue in a later session; relaunch with a build command).
**Blocking questions for owner:** none for M3 start; open non-blocking items in §4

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
| M2 close-out docs commit | README/ARCHITECTURE/UX/development/roadmap/ADR 0003/review/handoff, fresh screenshots, verify-tabular skill update |

### `tabular-core` (Rust) — working (46 unit tests + 2 doctests)

- **Tasks** (`task_repo.rs`): create (UUIDv7, ms-truncated UTC, validation),
  list (oldest first), toggle (transactional), update (title + optional notes),
  soft delete, restore, `list_day_summaries(year)` grouped by owning day.
- **Daily notes** (`day_note_repo.rs` + `domain/day_note.rs`):
  - `get_day_note(date) -> Option<DayNote>` — active notes only.
  - `save_day_note(date, body) -> Option<DayNote>` — non-empty bodies (≤ 10,000
    chars, formatting/Unicode preserved) UPSERT in a transaction and return the
    stored note; empty/whitespace bodies clear by **wiping `body` to `''`**,
    setting `deleted_at` + `updated_at`, returning `None`; clearing a never-saved
    day creates no row; saving again revives the row and keeps `created_at`.
- **Shared codec** (`storage/codec.rs`): `YYYY-MM-DD` dates, UTC RFC 3339 with
  millisecond precision (`now_utc()` truncates before returning), corrupt-data
  parsing errors. Used by both task and note repos so sync formats cannot drift.
- **Validation** (`validation.rs`): titles trimmed 1–200 chars, task notes ≤
  4,000, daily note body ≤ `DAY_NOTE_MAX_CHARS = 10_000` (whitespace allowed here;
  repository treats blank as clear).
- Errors unchanged: `Database`, `Migration`, `UnsupportedSchema`, `Validation`,
  `NotFound`, `CorruptData`. SQLite bundled; migration 0001; file-backed
  persistence tests for tasks and notes.

### `tabular-desktop` (Tauri 2) — working (5 unit tests)

- Window inner sizes: **1140 × 420** default (Day panel open) ↔ **820 × 304**
  when hidden; min 360 × 300. Defined in BOTH `lib.rs` (`WINDOW_WITH_PANEL` /
  `WINDOW_COMPACT`) and `tauri.conf.json` — keep in sync.
- Commands: `list_tasks`, `create_task`, `update_task`, `toggle_task`,
  `delete_task`, `restore_task`, `list_day_summaries`, **`get_day_note`**,
  **`save_day_note`**, `set_task_panel_open`. Thin wrappers over core; sanitised
  `CommandError`; capability still `core:default`; CSP unchanged.

### `apps/ui` (React 19 + TS 6 + Vite 8) — working (66 tests across 7 files)

- **Backend boundary (`src/data/`)**: `TaskBackend` now includes `getDayNote` /
  `saveDayNote`; `DayNote` + `DAY_NOTE_MAX_CHARS` in `types.ts`. Tauri adapter
  invokes `get_day_note` / `save_day_note` with `{date}` / `{date, body}`; demo
  adapter (plain browser/tests) mirrors tasks **and notes** in memory and remains
  badged **"Demo · not saved"** (copy explicitly mentions tasks and notes).
  `useTaskData` exposes `reportError`; task summary effect also refreshes on
  `todayIso` change; delayed list responses merge by id with in-flight mutations
  and the quick-add input is **never disabled** (only Add button during write).
- **App shell (`App.tsx`)**:
  - `useToday()` supplies `todayIso`/`currentYear`; state uses
    `pickedDate: string | null` (`null` = follow Today) and
    `viewedYear: number | null` (`null` = follow current year), so midnight
    rollover advances Today and New Year advances the viewed year while an
    explicitly opened past day stays put.
  - Header: brand, optional demo badge, year switcher, **Today** toggle
    (hide flushes note, resets pickedDate to Today, shrinks window; open widens).
  - Workspace: memoised `ContributionHeatmap` + optional `DayPanel`.
  - Selecting a heatmap day flushes the current note, sets picked date (today's
    date normalizes to `null`), opens the panel if hidden, and keeps focus on the
    grid cell so the next Tab enters panel controls.
- **DayPanel (`features/tasks/DayPanel.tsx`)** — replaces M1 `TodayPanel`:
  - Today view: quick-add, interactive task rows (checkbox, click-to-edit title,
    trash), Undo bar in normal flow, daily note section.
  - Day detail: `‹ Today` back pill (`aria-label="Back to today"`), formatted date
    heading, weekday + count subtitle, read-only task rows (`.task-state` box,
    sr-only Completed/Open prefix), same note section. Empty past day explains
    notes are still available.
  - Both views live in `#today-panel` (`<aside aria-labelledby="day-panel-title">`).
- **Notes (`features/tasks/useDayNote.ts`, `features/notes/DayNoteEditor.tsx`)**:
  - 500 ms debounce (`NOTE_AUTOSAVE_MS`), single promise-chain save queue, state
    keyed `{backend, date}`, retry/typing-after-error, load-error safety (textarea
    disabled, Try again, no overwrite), whitespace-clear handling, cleanup flush
    when date/unmount changes, explicit `flush()` on blur/collapse/day switch/
    panel hide/year change.
  - Editor is collapsed by default: note icon + "DAILY NOTE" + preview/prompt +
    chevron. Expanding mounts auto-focused textarea (3 rows, max 10,000) and a
    status row: "Loading…", "Notes save automatically", "Saving…", "Saved"
    (green), or sanitised error + Retry/Try again. Collapsed error copy:
    "Note unavailable — open to retry" / "Not saved — …".
- **Heatmap (`ContributionHeatmap.tsx`, `heatmap.ts`)**:
  - Real days are buttons with roving tabindex (exactly one `tabIndex=0`:
    focusDate if in year else today else Jan 1); week group `role="group"`
    "Days in {year}" + `aria-describedby` keyboard instructions.
  - Keys: arrows ±1 (Up/Down) / ±7 (Left/Right) days, Home Jan 1, End Dec 31;
    out-of-year clamps; recognised keys `preventDefault`; Tab untouched;
    Enter/Space native click opens day.
  - Aria label per day: `"Friday, December 18, 2026: 3 tasks completed (today)"`
    (or `no completed tasks`); today has `aria-current="date"`.
  - Today ink ring; selected non-today day gets green halo (`is-selected`);
    selecting today adds no halo.
  - Single `.heatmap-tooltip` positioned in `.heatmap-stage` on pointerover/focus,
    flips below top rows, clamps x, `aria-hidden`, hides on pointerout/blur/scroll
    /click/activation; pointer/keyboard handlers delegated on `.heatmap-weeks`;
    `DayCell` memoised; exported heatmap shallow-memoised (includes
    `onSelectDay` so the ref stays fresh); active cell scrolled into view via
    effect + guarded `ResizeObserver`.
  - `heatmap.ts` adds `weekdayNameOf`, `addDaysIso`, plus Weekday names; existing
    scoring/calendar helpers unchanged. TS `levelForCompleted` remains only for
    optimistic today recolour + demo/test backend.
- **Midnight rollover (`features/time/dayRollover.ts`, `useToday.ts`)**:
  DST-safe `millisecondsUntilNextLocalMidnight`, `nextLocalDayIso`; hook schedules
  timeout at midnight + 250 ms, resyncs on visibility/focus, no-ops duplicate
  same-date updates; tests use fake timers.
- **Styles (`styles.css`)**: open layout 420 height; panel header/back pill;
  note section/editor/status; tooltip/selected halo; readonly task rows; in-flow
  undo bar; `.workspace` stacks ≤ 920 px (panel 380 px, 400 px ≤ 640 px);
  `@media (pointer: coarse)` enlarges targets and sets 16 px input/textarea text;
  `text-decoration-skip-ink: none` on completed titles.
- **Tests**: 66 total across
  `heatmap.test.ts` (15), `backend.test.ts` (8), `ContributionHeatmap.test.tsx`
  (10), `useDayNote.test.tsx` (8), `rollover.test.tsx` (6), `App.test.tsx` (17),
  `a11y.test.tsx` (2 axe scans). Config additions: `@testing-library/user-event`,
  `axe-core` devDependencies; `testTimeout: 20_000` in `vite.config.ts`;
  `configure({ asyncUtilTimeout: 4000 })` in `src/test/setup.ts`.

### `tabular-server` (Axum) — unchanged from M0

- `/api/v1/health`, JSON 404 for unknown `/api/*`, static UI hosting with SPA
  fallback, startup DB migration, loopback-only default. **No task/note API,
  auth, or PWA assets yet** (M3 scope). 3 tests.

### Docs, screenshots, skills

- `docs/decisions/0003-m2-day-panel-notes-accessibility.md` (new, accepted +
  implemented); ADR 0002 amended (open height 420 via ADR 0003); ADR 0001
  verification refreshed.
- `docs/reviews/2026-12-18-m2-notes-accessibility-review.md` (senior review).
- README refreshed with real desktop screenshot (`docs/assets/today-panel.png`,
  captured via `PrintWindow` from seeded local DB, no demo badge) and phone-width
  browser-demo screenshot (`docs/assets/phone-view.png`, 360 × 780, demo badge
  visible, heatmap scrolled near today). `docs/assets/compact-heatmap.png`
  remains from M1 (compact 820 × 304 appearance unchanged when panel hidden).
- `.opencode/skills/verify-tabular/SKILL.md` updated to M2 counts, 1140 × 420 /
  820 × 304 outer sizes (1156 × 459 / 836 × 343 at 100% scale), note/day-detail
  smoke steps, `PrintWindow` tip, and clean-launch rule when leaving app running.
  Indexed in `docs/skills.md`.
- CI workflow still defined only; **not run on GitHub**.

## 2. Verification results (M2 final, 2026-12-18)

Environment: Windows 11, Node 20.20.2, npm 10.8.2, Rust 1.100.1, MSVC Build Tools
2022, WebView2 present.

| Command / check | Result |
| --- | --- |
| `npm run lint` | Pass (0 problems) |
| `npm run typecheck` | Pass (`tsc -b`) |
| `npm run test:ui` | **66 passed** / 7 files (breakdown above); axe scans report zero violations with `color-contrast` disabled; harmless jsdom canvas notice printed |
| `npm run build:ui` | Pass; JS 250.26 KB raw / **78.04 KB gzip**; CSS 17.58 KB raw / **4.31 KB gzip**; HTML 0.67 KB (budgets 100 KB / 20 KB) |
| `cargo fmt --all --check` | Pass |
| `cargo clippy --workspace --all-targets -- -D warnings` | Pass |
| `cargo test --workspace` | Pass: **46 core + 5 desktop + 3 server** unit tests, **2 core doctests** |
| `npm run check` | Passed end-to-end (UI then Rust) after final code; PowerShell pipes can surface axe's stderr notice as a non-zero pipeline status — verify with `cmd /c "npm run check"` if in doubt |
| Tauri `build --debug --no-bundle` | Pass after final code; `dist` hashes `index-Be-3ME3M.css`, `index-CWsJ9Xgj.js` |
| Real desktop render | Seeded throwaway DB with year of completed tasks + 2 today tasks (one done) + note; final binary launched at 1140 × 420 (outer 1156 × 459), captured cleanly with `PrintWindow(hwnd, hdc, 2)` → `docs/assets/today-panel.png`; no demo badge, real SQLite data shown |
| Headless Edge/CDP visual + interaction pass (production build, browser demo) | 1140 × 459: add tasks, complete one (1 of 2), open Daily note, type → "Saved"; Jan 1 day detail with hover tooltip; past-day note saved; Back to today; 820 × 304 compact no panel; 360 × 780 touch stacked layout without tooltip. Fresh 360 px load diagnostics: `scrollLeft 392` / max 404, active day `2026-12-18`, docWidth 360 = innerWidth, `pointer: coarse` true. Final phone screenshot generated from demo state with no lingering tooltip. |
| Owner playtest launch | After verification, seeded screenshot DB deleted; final binary launched from clean empty DB and **left running** (no demo badge; window title Tabular). Local data path: `%APPDATA%\com.tabular.desktop\tabular.db`. |
| Server | Unchanged; unit tests pass; no M2 server smoke needed |
| CI on GitHub | **Not run** |

**Not verified / known gaps**

- M2 note/day-detail flow was **not driven by native mouse/keys automation inside
  the Tauri window** (desktop session was occupied); verified via core/desktop/UI
  tests + headless production-build CDP pass, and the real Tauri window shown to
  render the seeded M2 UI via PrintWindow. Owner playtest covers native notes.
- Native screen-reader session and physical phone/touch test not done.
- `npm run dev:desktop` live hot-reload flow still not exercised.
- Linux build/runtime not exercised.
- Cold/warm startup and idle memory budgets not measured yet.
- PWA/API/auth/sync/installers/GitHub CI remote run — not started/observed.

## 3. How to pick up

```bash
npm install
npm run check
npm run dev:desktop                 # Tauri dev window (not yet smoke-tested)
npm run dev:ui                      # browser demo ("Demo · not saved")
npm run tauri --workspace @tabular/desktop -- build --debug --no-bundle
npm run build:ui && npm run server  # http://127.0.0.1:4173 (health + static UI)
```

Read in order: `deepseek.md` → `docs/roadmap.md` → `docs/ARCHITECTURE.md` →
this file → relevant ADR/review (`0003`, M2 review). Use the `verify-tabular`
skill before finishing code changes.

## 4. Owner decisions (status)

1. **Roadmap M1–M6: APPROVED**; sync elevated to M4. M0–M2 Done; M3 next.
2. **M1 layout (ADR 0002):** right-hand panel with header toggle — implemented;
   M2 extended it into the Day panel and raised open height to 420 (ADR 0003).
3. **Phone approach: CONFIRMED (2026-12-18, "yeah #3 good")** — v1 phone
   experience is the installable PWA served by the self-hosted backend. No native
   wrapper planned for v1; no new owner confirmation needed for M3.
4. **Open source: YES** — specific SPDX license + LICENSE file still to choose
   (MIT recommended); license fields remain absent.
5. **Agent skills:** rule active; `verify-tabular` maintained under
   `.opencode/skills/` and indexed in `docs/skills.md`.
6. **Commits:** owner wants a readable commit timeline on `main`; keep granular
   conventional commits.
7. **Git remote:** none configured; owner adds when ready to push.

## 5. Next step — Milestone 3 (approved, not started)

Suggested order when owner says continue:

1. **ADR 0004 for server API + auth before non-loopback exposure:** token/pairing
   design, loopback default, refusal/warning if binding non-loopback without auth,
   security headers/CSP for served UI, rate limiting, no secret logging. Decide
   WAL + connection-per-request or pool using `Database`/`tabular-core` (current
   `Database` owns one `Connection`; add an open-per-request or pool wrapper
   rather than sharing a Connection across threads).
2. **Server API (`crates/server`):** `/api/v1/tasks`, `/api/v1/days` or summaries,
   `/api/v1/notes` matching M1/M2 core semantics (including notes clear/revive,
   validation errors, soft deletes/restore). Consistent JSON errors, request size
   limits, auth middleware, integration tests. Reuse core functions; do not
   duplicate rules.
3. **HTTP adapter (`apps/ui/src/data/httpBackend.ts`):** implement `TaskBackend`
   over `fetch` including auth token storage/handling; `createBackend()` should
   choose Tauri → demo → HTTP based on runtime/config (remove "Demo" ambiguity for
   hosted deployments; keep browser demo only for local dev/tests or explicit
   demo mode). UI tests with mocked fetch.
4. **PWA:** manifest, 192/512 icons (reuse app icon), service worker app-shell
   caching + offline fallback screen, theme color, mobile install check.
5. **Mobile polish remaining:** real phone layout pass, heatmap scroll affordance
   on touch, any PWA safe-area tweaks.
6. **Ops docs:** Linux systemd unit + Windows hosting notes, env vars, LAN/VPN/
   reverse-proxy guidance, backup/restore of server DB. Measure web/PWA bundle
   budgets.
7. **Close-out:** run `verify-tabular`, update roadmap/HANDOFF, senior review,
   commits. Sync (M4) follows immediately after M3 per approved roadmap.

## 6. Gotchas and conventions

- **Never create files differing only in casing in one folder** (Windows/macOS).
  Grid component is `ContributionHeatmap.tsx`, helpers `heatmap.ts`.
- **Window sizes in two places:** `WINDOW_COMPACT = (820, 304)`,
  `WINDOW_WITH_PANEL = (1140, 420)` in `apps/desktop/src-tauri/src/lib.rs` and
  `width`/`height` in `tauri.conf.json`. Update both together.
- **Local dates for ownership:** `toLocalIsoDate`, `isoDate`/`addDaysIso`
  (UTC date math), `NaiveDate` in Rust. Never slice `toISOString()` for "today".
- **Timestamps:** core `now_utc()` truncates to milliseconds; SQLite text
  `YYYY-MM-DDTHH:mm:ss.sssZ`. Keep shared `storage/codec.rs` for task + note
  repos.
- **Heat levels:** authoritative `crates/core/src/heatmap.rs`; TS mirror only for
  optimistic today recolour + browser demo/tests.
- **Memo/ref trap:** do not give `ContributionHeatmap` a custom comparator that
  ignores `onSelectDay`; delegated click reads it through a ref updated by an
  effect. Unchanged DayCells still bail out via `memo`.
- **Never disable the quick-add input** (or note textarea for loading reasons
  other than failed load): disabling a focused input blurs it. Add button
  disables during writes; `useTaskData` merges delayed lists with pending
  mutations.
- **Selected halo vs today ring:** `isSelected` is only applied when the selected
  date is not `highlightDate`; selecting today adds no second halo.
- **Tooltip:** single element, `aria-hidden`; hidden on blur/pointerout/scroll/
  click. Every day button's `aria-label` must stay complete (weekday, date,
  count, today marker).
- **Note semantics:** validation `DAY_NOTE_MAX_CHARS = 10_000`; non-empty text
  preserved exactly; blank = clear (wipe body, soft-delete tombstone, return
  None); saving after clear revives same row/created_at; mirror any change in
  `demoBackend.ts`. UI: 500 ms debounce, single promise chain, keyed by
  `{backend,date}`, flush on blur/collapse/date switch/panel hide/year change,
  error stops auto-retry, load error disables editing.
- **Rollover state:** `pickedDate === null` follows Today; `viewedYear === null`
  follows current year. Task/summary effects depend on `todayIso`; summaries
  refetch so yesterday isn't stale. Note cleanup flush persists pending old-day
  draft. `useToday` timeout = midnight + 250 ms; focus/visibility resync handles
  sleep.
- **Tests & jsdom cost:** 365 role=button cells make unscoped `getByRole`
  expensive; scope with `within(panelQueries())` / `headerQueries()` in App
  tests. Axe scans need `testTimeout: 20_000`; `color-contrast` disabled there
  (+ harmless canvas notice). `useToday` tests use fake timers; `useDayNote`
  tests pass short `autosaveMs`.
- **CSS/contrast:** `--faint` ≥ `#687a6e`; quick-add and note inputs white for
  placeholder AA; coarse pointer targets 40–44 px / 16 px inputs; mobile page
  width must equal viewport at 360 px (heatmap scrolls in its own container).
- **Screenshots/native automation:** `PrintWindow(hwnd, hdc, 2)` captures clean
  Tauri window including occluded; never send synthetic keys unless Tabular is
  confirmed foreground. Browser-demo CDP screenshots honestly show
  "DEMO · NOT SAVED". Seed test DB by script only for screenshots, then delete
  before leaving a clean app running.
- **Generated/ignored:** `target/`, `node_modules/`, `apps/ui/dist/`,
  `apps/desktop/src-tauri/gen/`, `*.db*`, temp CDP scripts/screenshots outside
  repo.
- **Local data:** `%APPDATA%\com.tabular.desktop\tabular.db`; deleted after
  screenshot/verification and recreated empty for the playtest launch.
- **License fields remain absent** until owner picks SPDX license.
- **Skills:** project skills in `.opencode/skills/<name>/SKILL.md`; update
  `docs/skills.md` registry; reload counts/sizes in `verify-tabular` when they
  change.

## 7. Handoff update log

| Date | Work chunk | State after |
| --- | --- | --- |
| 2026-12-18 | Bootstrap: rules, ADR/architecture, workspaces, core + server + Tauri shell + heatmap preview, docs, review | M0 Done; M1–M6 awaiting owner approval |
| 2026-12-18 | Owner decisions recorded: roadmap approved v0.2, sync elevated to M4, right-hand Today panel ADR 0002, agent-skills rule + registry | M1 In progress |
| 2026-12-18 | M1 implementation: core task repository, desktop commands/state/window resize, UI adapters + Today panel + optimistic loop, preview removed, smoke passed, M1 review/handoff/screenshots, `verify-tabular` skill | **M1 Done**; M2 approved/not started |
| 2026-12-18 | PWA phone approach confirmed ("yeah #3 good"); M2 started | M2 In progress |
| 2026-12-18 | M2 implementation: core daily notes (clear/revive, codec, 46 tests), desktop note commands + 1140 × 420 window, UI Day panel/day detail/collapsible autosaving notes/keyboard heatmap + tooltip/rollover/touch+360 px pass/axe scans (66 UI tests), visual CDP + PrintWindow evidence, fresh screenshots, ADR 0003, M2 review, verify-tabular update; clean final binary launched and left running for owner playtest | **M2 Done**; M3 approved/not started |
