# Handoff — current project state

> **Every agent/session must read this after `deepseek.md` and `docs/roadmap.md`.**
> Update this file at the end of every work chunk so the next agent can continue
> without chat history.

**Last updated:** 2026-12-18
**Branch:** `main`
**Current milestone:** M0 Foundation — **Done** (verified)
**Next milestone:** M1 Offline daily loop — **Proposed, awaiting owner approval**
**Blocking questions for owner:** see §4

---

## 1. What exists and works right now

- **Operating rules:** `deepseek.md` (authoritative), `AGENTS.md` entry pointer.
- **Git repository:** initialized on `main`, conventional-commit history starts
  with the bootstrap commit. No remote configured.
- **Workspaces:**
  - npm workspaces: `apps/ui` (`@tabular/ui`), `apps/desktop` (`@tabular/desktop`)
  - Cargo workspace: `crates/core`, `crates/server`,
    `apps/desktop/src-tauri` (`tabular-desktop`)
- **`tabular-core` (Rust):**
  - `Task` and `DaySummary` models (camelCase JSON, UUIDv7-ready, chrono dates).
  - `heat_level_for(completed)` fixed scoring 0..4 with tests.
  - `Database::open` / `open_in_memory`: configures foreign keys + busy timeout,
    runs numbered migrations in a transaction, refuses newer schemas.
  - Migration `0001_initial_schema.sql`: `tasks`, `day_notes`, active-date index,
    `updated_at` index. No task CRUD repository yet (M1).
- **`tabular-server` (Rust/Axum):**
  - `GET /api/v1/health` → `{"status":"ok","service":"tabular-server","version":"0.0.1"}`.
  - Unknown `/api/*` → `404 {"error":"not_found"}`.
  - Static hosting of `TABULAR_WEB_DIR` with SPA fallback (HTTP 200).
  - Env config: `TABULAR_BIND` (default `127.0.0.1:4173`),
    `TABULAR_DB_PATH` (default `tabular.db`), `TABULAR_WEB_DIR`
    (default `apps/ui/dist`), `RUST_LOG`.
  - Opens/migrates the DB at startup. No task API/auth/PWA yet (M3/M5).
- **Desktop (`apps/desktop`, Tauri 2):**
  - Window 820 × 304 default (min 360 × 300), title "Tabular".
  - Capability `default`: `core:default` only.
  - Production CSP + looser dev CSP for Vite HMR.
  - Startup creates app-data dir and opens/migrates `tabular.db`; handle is
    dropped after setup until M1 stores it in state.
  - Icons generated from `apps/desktop/app-icon.svg` (desktop assets committed;
    generated `android/`/`ios/` folders removed).
- **UI (`apps/ui`, React 19 + TS 6 + Vite 8 + Vitest 4):**
  - Polished compact shell: brand, "Preview data" badge, year switcher
    (2000–2100), `ContributionHeatmap` (53/54 weeks, Sunday-first, month and
    weekday labels), today ring, hover tooltip, today stat, colour legend.
  - Pure helpers in `src/features/heatmap/heatmap.ts` with full tests.
  - **Scaffold-only preview data** in `src/data/preview.ts`; highlighted "today"
    is pinned to 3 tasks so the default screen is positive.
  - No task list, notes UI, Tauri invoke, or API calls yet.
- **Docs:** `README.md`, `docs/ARCHITECTURE.md`, `docs/roadmap.md` (M1–M6 draft),
  `docs/ux.md`, `docs/development.md`, ADR template + ADR 0001, this handoff,
  senior review `docs/reviews/2026-12-18-foundation-review.md`, screenshot
  `docs/assets/skeleton-preview.png`.
- **CI:** `.github/workflows/ci.yml` defined (UI + Rust jobs); **not yet run on
  GitHub**.

## 2. Verification results (last run: 2026-12-18)

All run from the repo root on Windows 11, Node 20.20.2, npm 10.8.2, Rust
1.100.1, MSVC Build Tools 2022, WebView2 present.

| Command / check | Result |
| --- | --- |
| `npm run lint` | Pass (ESLint 10 flat config, 0 problems) |
| `npm run typecheck` | Pass (TypeScript 6.0.3, `tsc -b`) |
| `npm run test:ui` | **22 passed** across 3 files (`heatmap.test.ts` 13, `preview.test.ts` 5, `App.test.tsx` 4 — check counts if editing) |
| `npm run build:ui` | Pass; JS **224.80 KB raw / 70.51 KB gzip**, CSS **6.39 KB raw / 2.15 KB gzip**, HTML 0.67 KB (budgets: 100 KB JS / 20 KB CSS gzip) |
| `cargo fmt --all --check` | Pass |
| `cargo clippy --workspace --all-targets -- -D warnings` | Pass, no warnings |
| `cargo test --workspace` | Pass: **14** core + **3** server + **1** doctest; desktop crate compiles with 0 tests |
| `npm run tauri --workspace @tabular/desktop -- build --debug --no-bundle` | Pass; built `target/debug/tabular-desktop.exe` |
| Desktop runtime smoke | Launched exe; window title "Tabular", outer rect 836 × 343 px; process stayed alive; DB created at `%APPDATA%\com.tabular.desktop\tabular.db`; screenshot re-captured to `docs/assets/skeleton-preview.png`. Test data dir removed afterwards. |
| Server runtime smoke | Started built server with temp DB; `/api/v1/health` 200 JSON, `/` 200 HTML, `/some/client/route` 200 containing `#root`, `/api/v1/nope` 404 `{"error":"not_found"}`, DB file created. |
| CI on GitHub | **Not run** — workflow syntax/config prepared only |

**Not yet verified (by design):** `npm run dev:desktop` live Tauri dev flow
(only the built embedded-UI binary was launched), installer builds
(NSIS/MSI/AppImage/deb), Linux build/run, startup/memory budgets, PWA
install/offline, server auth, sync.

## 3. How to pick up

```bash
npm install
npm run check                     # full UI + Rust gate
npm run dev:ui                    # browser preview (port 1420)
npm run dev:desktop               # native Tauri dev window
npm run tauri --workspace @tabular/desktop -- build --debug --no-bundle
npm run build:ui && npm run server  # http://127.0.0.1:4173
```

Read in this order: `deepseek.md` → `docs/roadmap.md` → `docs/ARCHITECTURE.md`
→ this file → the relevant ADR/review.

## 4. Owner decisions needed before M1 starts

1. **Approve or edit roadmap M1–M6** (`docs/roadmap.md`). They are currently
   marked *Proposed*. M1 should not begin until the owner confirms the order and
   scope (or edits them in the approval log).
2. **Phone approach:** confirm installable PWA served by the self-hosted backend
   is acceptable for v1 (vs. spending time on a native mobile wrapper early).
3. **M1 layout:** how today's task list + quick-add should fit the compact
   heatmap-first window (slim input bar with expandable today panel vs. always
   visible lower panel vs. popover/drawer). Heatmap must stay the hero.
4. **Sync appetite/timing:** Milestone 5 sync is useful but sizeable; confirm it
   belongs after packaging (M4) or say if desktop-only + hosted web without sync
   should ship earlier.
5. **Project license:** intentionally unset; owner must choose before public
   release.
6. **Git remote:** no remote configured; owner can add one when ready to push.

## 5. Suggested next action (once M1 is approved)

Start Milestone 1 in this order:

1. Core repository/service methods + tests: `create_task`, `list_tasks(date)`,
   `toggle_task`, `update_task`, `delete_task`, `list_day_summaries(year)`;
   validate titles (trimmed 1–200), notes; UUIDv7 + UTC timestamps; soft delete.
2. Desktop managed state + Tauri commands wrapping core; structured errors.
3. UI: declare the Tauri invoke transport, replace preview with real heatmap
   data, add approved quick-add/today panel, optimistic toggle recolouring,
   delete with undo, tests.
4. Delete `apps/ui/src/data/preview.ts` and the "Preview data" badge; update
   tests/docs/screenshot.
5. Run `npm run check`, `tauri build --debug --no-bundle`, desktop persistence
   smoke (add task → restart → still there → square colour matches level).
6. Write senior review + update roadmap/HANDOFF.

## 6. Gotchas and conventions

- **Never create files that differ only in casing in one folder** (we hit
  `Heatmap.tsx` vs `heatmap.ts` on Windows). The grid component is
  `ContributionHeatmap.tsx`.
- **Server SPA fallback must use `.fallback(...)`**, not `not_found_service`
  (the latter forces 404 even when serving `index.html`). `/api` stays a nested
  router with its own JSON 404.
- **Use local calendar dates for day ownership.** `toLocalIsoDate(date)` in UI;
  `NaiveDate` in Rust. Never slice `toISOString()` for "today".
- **Heat thresholds are fixed** and live authoritatively in
  `crates/core/src/heatmap.rs`; the TS helper mirrors them only for preview.
- **UI bundle is intentionally tiny:** plain CSS tokens in `src/styles.css`, no
  UI/icon/chart libraries. Justify any runtime dependency.
- **Design tokens:** `--faint` was darkened to `#687a6e` for AA contrast on
  white (4.57:1); don't revert it. Heat palette tokens map 1:1 to `data-level`
  attributes and the brand mark.
- **Preview badge must remain visible** whenever preview data is shown; never
  hide it at breakpoints.
- **Tauri config paths** are relative to `apps/desktop/src-tauri/`:
  `beforeDevCommand`/`beforeBuildCommand` use `npm --prefix ../ui run ...`;
  `frontendDist` is `../../ui/dist`.
- **Generated/ignored:** `target/`, `node_modules/`, `apps/ui/dist/`,
  `apps/desktop/src-tauri/gen/`, `*.db*`. Do not commit them.
- **Icons:** regenerate with `npm run tauri --workspace @tabular/desktop -- icon
  app-icon.svg` from repo root (CLI runs in `apps/desktop`); XML comments cannot
  contain `--`. `tauri icon` also creates `icons/android` and `icons/ios`; those
  were removed for now because M0 commits only desktop icons.
- **Do not run `tauri build` without `--no-bundle` yet** if you want a fast
  check; full installer bundling is Milestone 4 and needs WiX/NSIS downloads.
- **License fields are intentionally absent.** Do not add one without the owner.
- **Smoke tests may create local data:** server smoke used
  `%TEMP%\tabular-smoke\smoke.db`; desktop smoke created
  `%APPDATA%\com.tabular.desktop\tabular.db`. The desktop test folder was removed
  after verification; if you re-run it, clean up or keep it as real local data
  knowingly.

## 7. Handoff update log

| Date | Work chunk | State after |
| --- | --- | --- |
| 2026-12-18 | Bootstrap: rules, ADR/architecture, workspaces, core + server + Tauri shell + heatmap UI, docs, review, initial verification | M0 Done; M1–M6 awaiting owner approval |
