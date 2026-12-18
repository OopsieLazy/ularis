# Handoff — current project state

> **Every agent/session must read this after `deepseek.md` and `docs/roadmap.md`.**
> Update this file at the end of every work chunk so the next agent can continue
> without chat history.

**Last updated:** 2026-12-18 (M1 completion session)
**Branch:** `main`
**Current milestone:** **M1 Offline daily loop — Done (verified)**
**Previous milestones:** M0 Foundation — Done
**Next milestone:** M2 Notes, heatmap depth & accessibility — approved, not started
**Blocking questions for owner:** none for M2; open non-blocking items in §4

---

## 1. What exists and works right now

### Commit timeline on `main` (no remote configured yet)

| Commit | Summary |
| --- | --- |
| `c2dcf6e` | `chore: bootstrap foundation and heatmap skeleton` (M0) |
| `9b619aa` | `docs: approve roadmap, add agent skills rule, plan right-hand task panel` |
| `dfa1d76` | `feat(core): add task repository and heatmap summaries` |
| `cdbe69a` | `feat(desktop): expose task commands and panel window sizing` |
| `be4c5c9` | `feat(ui): wire real tasks into the heatmap with a hideable Today panel` |
| final docs commit | M1 docs, screenshots (replacing M0 preview), review, handoff, first repo skill |

### `tabular-core` (Rust) — working

- Domain: `Task`, `DaySummary`, fixed heat levels (`heat_level_for`: 0, 1, 2–3,
  4–5, 6+ → levels 0–4).
- Validation (`validation.rs`): title trimmed then 1–200 Unicode chars; notes
  ≤ 4000 chars; same rules for every shell.
- Storage (`storage/task_repo.rs`), all methods on `Database`:
  - `create_task(title, notes, task_date)` — UUIDv7, millisecond-truncated UTC
    timestamps, starts open.
  - `list_tasks(task_date)` — active tasks, oldest first (`created_at, id`).
  - `toggle_task(id)` — transactional, flips completed_at, bumps updated_at.
  - `update_task(id, title, notes: Option<&str>)` — `None` preserves notes.
  - `delete_task(id)` — soft delete (`deleted_at` tombstone kept).
  - `restore_task(id)` — clears `deleted_at`, same id/state (Undo).
  - `list_day_summaries(year)` — grouped completed counts per owning day,
    omits quiet days, returns core `heatLevel`.
- Errors: `Database`, `Migration`, `UnsupportedSchema`, `Validation`, `NotFound`,
  `CorruptData`.
- SQLite: bundled, foreign keys on, busy timeout 5 s, migration 0001 (`tasks`,
  `day_notes`). DB file persists across reopen (tested).
- 33 unit tests + 2 doctests.

### `tabular-desktop` (Tauri 2) — working

- Window: **1140 × 340** default (Today panel open); `set_task_panel_open(false)`
  resizes to **820 × 304**; min 360 × 300, resizable.
- `setup`: opens/migrates `tabular.db` in app-data dir, stores
  `AppState { db: Mutex<Database> }` in Tauri managed state.
- Commands (thin, all validated): `list_tasks`, `create_task`, `update_task`,
  `toggle_task`, `delete_task`, `restore_task`, `list_day_summaries`,
  `set_task_panel_open`.
- `CommandError { code, message }`: validation/not-found messages are shown;
  storage/migration/schema/corrupt errors are logged to stderr and replaced by a
  generic safe message (tested).
- Capability remains `core:default`; CSP unchanged and proven inside the real
  WebView build.
- 5 unit tests; icon source `apps/desktop/app-icon.svg`.

### `apps/ui` (React 19 + TS 6 + Vite 8) — working

- Backend boundary (`src/data/`):
  - `types.ts`: `Task`, `DaySummary`, `TaskBackend` interface.
  - `backend.ts`: `createBackend()` → Tauri adapter if `__TAURI_INTERNALS__`,
    else demo adapter. `BackendError`, `toUserMessage` normalisation.
  - `tauriBackend.ts`: `invoke` calls (snake_case commands, camelCase args).
  - `demoBackend.ts`: in-memory mirror of core behaviour for browser dev/tests;
    UI shows amber **"Demo · not saved"** badge whenever active.
- Shell (`App.tsx`):
  - header: brand + tagline, optional demo badge, year switcher (2000–2100),
    **Today** toggle (`aria-pressed`, `aria-controls`);
  - workspace grid: heatmap card (hero) + optional 300 px Today panel, width
    1140 open / 820 closed; stacks below 920 px;
  - error banner (`role="alert"`) with Dismiss above workspace;
  - heatmap today square merged from live task completion count for instant
    optimistic recolouring; loaded years use core summaries.
- Today panel (`features/tasks/TodayPanel.tsx`):
  - heading + `December 18, 2026 · 1 of 2 done`; close button "Hide task panel";
  - quick-add input (max 200, autofocus, stays focused while adding; disabled
    only during initial load) + add button;
  - task rows: checkbox, click-to-edit title button, trash button;
  - inline edit: input + check Save; Enter/check saves, Escape cancels, empty
    error keeps editing; notes preserved;
  - delete: row disappears immediately; after soft-delete confirms, 6 s
    **"Task deleted. [Undo]"** bar overlays the bottom; Undo restores;
  - empty state: "Nothing here yet. / Add one small thing to start the day."
- State (`features/tasks/useTaskData.ts`): keyed async state (no setState in
  effect body), optimistic toggle + rollback, double-click guard, optimistic
  delete + post-confirm Undo, add waits for real UUID, inline edit rollback,
  error normalisation, undo timer cleanup.
- Heatmap: unchanged from M0 behaviour plus real data; pure helpers in
  `features/heatmap/heatmap.ts`; component `ContributionHeatmap.tsx`.
- **Preview fixture removed:** `src/data/preview.ts`, `preview.test.ts`, and the
  "Preview data" badge are gone.
- 29 UI tests: heatmap helpers 13, backend/errors 6, App integration 10.

### `tabular-server` (Axum) — unchanged from M0

- `/api/v1/health`, JSON 404 for unknown `/api/*`, static UI hosting with SPA
  fallback, startup DB migration, loopback-only default.
- Still **no task API, no auth, no PWA assets** (M3). 3 tests.

### Tooling and docs

- `deepseek.md` now includes §6 "Agent skills" (owner-approved): agents may
  create/update repo-scoped skills under `.opencode/skills/<name>/SKILL.md`.
- First repo skill: `.opencode/skills/verify-tabular/SKILL.md` (full gate,
  embedded build, real-SQLite smoke, evidence recording); indexed in
  `docs/skills.md`. OpenCode auto-discovered it.
- Docs current: README (with two M1 screenshots), ARCHITECTURE, UX, development
  guide (with manual desktop smoke checklist), roadmap (M0/M1 Done; M2–M6
  Approved - not started; sync at M4), ADR 0001 + amendment, ADR 0002, M0 + M1
  senior reviews.
- Screenshots: `docs/assets/today-panel.png` (open, real tasks),
  `docs/assets/compact-heatmap.png` (hidden panel). M0 preview image deleted.
- CI workflow defined; still **not run on GitHub**.

## 2. Verification results (final run: 2026-12-18, after last code change)

Environment: Windows 11, Node 20.20.2, npm 10.8.2, Rust 1.100.1, MSVC Build Tools
2022, WebView2 present.

| Command / check | Result |
| --- | --- |
| `npm run lint` | Pass (0 problems) |
| `npm run typecheck` | Pass |
| `npm run test:ui` | **29 passed** / 3 files (heatmap 13, backend 6, App 10) |
| `npm run build:ui` | Pass; JS 237.56 KB raw / **74.29 KB gzip**; CSS 12.63 KB raw / **3.37 KB gzip**; HTML 0.67 KB / 0.39 KB gzip (budgets 100 KB JS / 20 KB CSS) |
| `cargo fmt --all --check` | Pass |
| `cargo clippy --workspace --all-targets -- -D warnings` | Pass |
| `cargo test --workspace` | Pass: **33 core + 5 desktop + 3 server** unit tests, **2 core doctests** |
| `npm run tauri --workspace @tabular/desktop -- build --debug --no-bundle` | Pass after last code change |
| Live desktop smoke (automated mouse/keys + screenshots) | Added two tasks via keyboard (input kept focus); checked first → today square level 1, panel "1 of 2 done", footer "Today: 1 of 2 tasks done"; header Today toggle → outer 836 × 343 px (inner 820 × 304), panel gone; toggle again → outer 1156 × 379 px (inner 1140 × 340); closed + relaunched → both tasks and completion state persisted; final screenshots captured |
| Live desktop smoke bug found/fixed | Quick-add input was disabled during `isAdding`, which blurred it after the first add (second typed task was lost). Fixed: input stays enabled/focused; only Add button disables during the write. Re-smoke passed. |
| `tabular-server` | Unchanged from M0; tests pass; no new smoke run needed |
| CI on GitHub | **Not run** |

**Not yet verified / known gaps**

- Native-window automation did **not** drive inline edit, delete + Undo, or year
  switching in Tauri (covered by UI + core tests; checklist added to
  `docs/development.md`).
- `npm run dev:desktop` live hot-reload flow not exercised (only the built
  embedded-UI binary).
- Linux build/runtime not exercised.
- Performance budgets for cold/warm startup and idle memory not measured yet.
- PWA, server task API/auth, sync, installers, GitHub CI remote run — not done.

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
this file → relevant ADR/review. Use the `verify-tabular` skill before finishing
code changes.

## 4. Owner decisions (status)

1. **Roadmap M1–M6: APPROVED** (2026-12-18); sync elevated to M4. M1 is done.
2. **M1 layout: APPROVED & IMPLEMENTED** — right-hand hideable Today panel
   (ADR 0002).
3. **Phone approach:** owner said "unsure how to confirm". Agent proceeds with
   **installable PWA served by the self-hosted backend** as the default for M3;
   confirming just means the owner is happy with browser install → Add to Home
   Screen instead of an app-store app. Owner can still redirect before M3.
4. **Open source: YES.** Specific SPDX license + LICENSE file still to choose
   (agent recommends MIT); license fields remain absent until then.
5. **Agent skills:** rule added; `verify-tabular` created and auto-discovered.
6. **Commits:** owner wants a readable commit timeline on `main`; keep granular
   conventional commits.
7. **Git remote:** none configured; owner adds when ready to push.

## 5. Next step — Milestone 2 (approved, not started)

Suggested order once the owner says continue:

1. **Day notes in core + desktop:** `get_day_note(date)`, `save_day_note(date,
   body)` (upsert; clearing body soft-deletes), validate length (decide limit,
   e.g. 10,000 chars), tests. `day_notes` table already exists in migration 0001.
2. **Day detail UI:** selecting a heatmap day (click + keyboard) shows that
   day's tasks (read-only if not today, or allow edits/deletes by date) and its
   note editor. Decide with owner whether detail opens in the Today panel or a
   compact popover; keep heatmap the hero. Notes autosave with debounce and
   clear "Saved" status; never lose text on failure.
3. **Heatmap accessibility:** roving tabindex across day cells, arrow-key
   navigation (Left/Right week, Up/Down weekday, Home/End?), Enter/Space opens
   day, custom focus/hover tooltip, screen-reader day summary via live region.
   Replace native-only `title` tooltips.
4. **Midnight rollover:** helper + timer/visibility check that updates `today`
   when the local date changes while the window stays open, without losing
   input focus or edit state.
5. **Responsive/touch pass:** 360 px layout, 44 px touch targets on coarse
   pointers, heatmap initial scroll near today on narrow screens; audit
   `aria-live` verbosity.
6. **Close-out:** run `verify-tabular`, update roadmap/HANDOFF, write senior
   review, commit timeline.

## 6. Gotchas and conventions

- **Never create files that differ only in casing in one folder** (`heatmap.ts`
  vs `Heatmap.tsx`). The grid component is `ContributionHeatmap.tsx`.
- **Server SPA fallback uses `.fallback(...)`**, not `not_found_service`.
  `/api` stays a nested router with JSON 404.
- **Local dates for day ownership:** `toLocalIsoDate(date)` in UI, `NaiveDate`
  in Rust. Never slice `toISOString()` for "today".
- **Timestamps:** generated via `now_utc()` in `task_repo.rs` (truncated to ms)
  and formatted as `YYYY-MM-DDTHH:mm:ss.sssZ`. Do not use raw `Utc::now()` for
  stored timestamps or in-memory/DB equality will drift.
- **Heat thresholds:** authoritative in `crates/core/src/heatmap.rs`; TS copy
  in `heatmap.ts` only for optimistic re-colouring + browser demo/tests. Keep
  both identical.
- **Window sizes live in two places:** `WINDOW_COMPACT` / `WINDOW_WITH_PANEL`
  in `apps/desktop/src-tauri/src/lib.rs` and default `width`/`height` in
  `tauri.conf.json` (1140 × 340 open, 820 × 304 hidden).
- **Do not call `setState` synchronously in an effect body.** React hooks lint
  (`set-state-in-effect`) errors; `useTaskData` uses keyed state and sets state
  only in async callbacks. Keep that pattern.
- **Do not disable the quick-add input while adding** — disabling blurs it and
  breaks consecutive Enter-to-add. Disable the Add button instead.
- **Optimistic UI rules:** toggle rolls back to the exact pre-click snapshot;
  Undo bar appears only after `deleteTask` resolves; delete while editing
  clears edit mode first.
- **Tauri IPC:** JS args are camelCase (`taskDate`), Rust params snake_case
  (`task_date`); commands stay snake_case. Storage internals never cross IPC.
- **Mode badge honesty:** "Demo · not saved" must remain visible whenever the
  demo backend is active; never show it in Tauri/HTTP modes. No preview data.
- **CSS/contrast:** keep `--faint` at `#687a6e` or darker; quick-add input must
  stay white for placeholder AA contrast. Native `title` tooltips remain for
  heatmap cells until M2.
- **Tauri config paths** relative to `apps/desktop/src-tauri/`:
  `npm --prefix ../ui run ...`; `frontendDist: "../../ui/dist"`.
- **Generated/ignored:** `target/`, `node_modules/`, `apps/ui/dist/`,
  `apps/desktop/src-tauri/gen/`, `*.db*`.
- **Smoke tests create local data** at `%APPDATA%\com.tabular.desktop\tabular.db`.
  The M1 smoke data folder was removed after verification; if you run the app
  yourself, keep or delete it knowingly.
- **Screenshots:** outer window rect includes invisible resize borders (~8 px
  each side, ~8 px bottom on Windows 11). Crop to the inner content (open:
  8,0,1140,371 from a 1156 × 379 capture; compact: 8,0,820,335 from 836 × 343).
- **OpenCode skills:** project skills live in `.opencode/skills/<name>/SKILL.md`
  and are auto-discovered; update `docs/skills.md` registry when adding one.
- **License fields remain absent** until the owner picks the SPDX license.

## 7. Handoff update log

| Date | Work chunk | State after |
| --- | --- | --- |
| 2026-12-18 | Bootstrap: rules, ADR/architecture, workspaces, core + server + Tauri shell + heatmap preview, docs, review | M0 Done; M1–M6 awaiting owner approval |
| 2026-12-18 | Owner decisions recorded: roadmap approved v0.2, sync elevated to M4, right-hand Today panel ADR 0002, agent-skills rule + registry | M1 In progress |
| 2026-12-18 | M1 implementation: core task repository (33 tests), desktop commands/state/window resize (5 tests), UI backend adapters + Today panel + optimistic loop (29 tests), preview removed, live desktop smoke passed, M1 review/handoff/screenshots, `verify-tabular` skill | **M1 Done**; M2 approved/not started |
