# Development guide

A beginner-friendly handbook for running, changing, and verifying Tabular.
Everything here is runnable from the repository root.

## 1. Toolchain

| Tool | Minimum | Verified with (2026-12-18) |
| --- | --- | --- |
| Node.js | 20.19 (Vite 8 requirement) | 20.20.2 |
| npm | 10 | 10.8.2 |
| Rust / Cargo | 1.92 (Tauri 2.13 + rusqlite 0.44 MSRV) | 1.100.1 |
| Git | any recent | 2.45.1 |

Platform prerequisites:

- **Windows:** Visual Studio 2022 Build Tools with the "Desktop development with
  C++" workload, plus WebView2 Runtime (preinstalled on current Windows 10/11).
  Icons generation and packaging use the Tauri CLI in `apps/desktop`.
- **Linux (desktop + server):** Tauri's Debian/Ubuntu packages, e.g.
  `libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev
  libayatana-appindicator3-dev librsvg2-dev libgtk-3-dev`. The server alone only
  needs a Rust toolchain and a C compiler for bundled SQLite.
- No Docker, database server, or global Tauri CLI is required; all tools are
  dev dependencies or Cargo dependencies.

## 2. First-time setup

```bash
git clone <repo-url> tabular
cd tabular
npm install          # installs UI + Tauri CLI and links workspaces
```

`npm install` creates `node_modules/` and uses the committed
`package-lock.json`. `cargo` downloads Rust crates on the first check/build.

## 3. Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev:ui` | Vite dev server at <http://localhost:1420> — in a plain browser the UI uses the in-memory demo backend and shows **"Demo · not saved"** |
| `npm run dev:desktop` | Runs Tauri dev: starts Vite, builds/launches the native window |
| `npm run build:ui` | Type-checks (`tsc -b`) and builds `apps/ui/dist` |
| `npm run preview:ui` | Serves the built UI with Vite preview |
| `npm run build:desktop` | Full Tauri build including installers (M4 verifies installers) |
| `npm run server` | Builds and starts Axum server on `127.0.0.1:4173` (debug) |
| `npm run server:release` | Same server, optimized release binary |
| `npm run lint` / `typecheck` / `test:ui` | Individual UI checks |
| `npm run check:ui` | Lint → typecheck → tests → production build |
| `npm run check:rust` | `cargo fmt --check` → clippy `-D warnings` → tests |
| `npm run check` | Both suites (the full gate) |

### Fast desktop build without installers (verified in M0–M2)

```bash
npm run tauri --workspace @tabular/desktop -- build --debug --no-bundle
# Binary: target/debug/tabular-desktop.exe (Windows) / target/debug/tabular-desktop (Linux)
```

This runs the UI production build, embeds `apps/ui/dist`, compiles the Tauri
shell, and writes the executable without invoking installer tooling.

### Server smoke test

```powershell
# Terminal: build the UI once, then start the server
npm run build:ui
npm run server
```

```bash
# Another terminal
curl http://127.0.0.1:4173/api/v1/health
# {"status":"ok","service":"tabular-server","version":"0.0.1"}
curl -I http://127.0.0.1:4173/
curl http://127.0.0.1:4173/api/v1/nope
# {"error":"not_found"} with HTTP 404
```

On Windows PowerShell use `Invoke-WebRequest -UseBasicParsing <url>`.

Server environment variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `TABULAR_BIND` | `127.0.0.1:4173` | Listen address. Keep it loopback until M3 auth exists. |
| `TABULAR_DB_PATH` | `tabular.db` (in current working directory) | SQLite file to open/create and migrate at startup. |
| `TABULAR_WEB_DIR` | `apps/ui/dist` (relative to current working directory) | Built UI folder to serve. |
| `RUST_LOG` | `info` | Tracing filter, e.g. `tabular_server=debug`. |

> Running the server from outside the repo root without setting
> `TABULAR_WEB_DIR` / `TABULAR_DB_PATH` will serve 404s or create `tabular.db`
> wherever you launched it. Set both variables explicitly for services.

## 4. Where data lives

- **Desktop app:** `tabular.db` inside the per-app data directory for
  `com.tabular.desktop`:
  - Windows: `%APPDATA%\com.tabular.desktop\tabular.db`
  - Linux: `~/.local/share/com.tabular.desktop/tabular.db`
- **Server:** wherever `TABULAR_DB_PATH` points.
- Neither file is committed (`*.db*` is ignored). Do not put test databases in
  the repository.

## 5. Verification expectations

Before claiming a code task is done, run the checks listed in `deepseek.md` §7
and update `docs/HANDOFF.md`. Latest full run (M2, 2026-12-18): `npm run check`
passed — **66 UI tests** across 7 files, **46 core + 5 desktop + 3 server** unit
tests, **2 doctests**. Additional M2 evidence:

- UI tests include `axe-core` scans of Today and day-detail views (zero
  violations; `color-contrast` disabled because jsdom has no paint engine),
  hook tests for note autosave/serialization/retry/date-switch flush, midnight
  rollover helper + `useToday` tests, heatmap keyboard/tooltip component tests,
  and a keyboard-only App flow from grid → day detail → note → save → reload.
  The axe scan prints a harmless jsdom "HTMLCanvasElement getContext not
  implemented" notice to stderr; it does not fail the run.
- Tauri `build --debug --no-bundle` succeeds with the embedded UI and real
  SQLite storage. The M2 binary opens at **1140 × 420** and hides to
  **820 × 304**.
- Production build + headless Edge/CDP visual pass (demo backend) at
  1140 × 459, 820 × 304, and 360 × 780 verified the Today note editor, saved
  status/preview, Jan 1 day detail, past-day note, custom tooltip, compact
  view, stacked mobile layout, and no horizontal page overflow at 360 px. A
  fresh 360 px load reports `scrollLeft = 392` (of max 404) with active day =
  today and `(pointer: coarse)` matched.
- M1 native desktop smoke (still valid for the task loop): add two tasks via
  keyboard, complete one, hide/reopen the panel (inner 820 × 304 ↔ 1140 × 340
  before the M2 height increase), relaunch and confirm persistence. The M2
  note/day-detail flow was not re-driven through native mouse/keys automation;
  it is covered by core/desktop/UI tests plus the headless-browser visual pass
  and is ready for owner playtesting in the running app.
- M0 server smoke confirmed `/api/v1/health` (200 JSON), `/` (200 HTML),
  `/some/client/route` (200 SPA fallback), `/api/v1/nope` (404 JSON), and DB
  creation/migration at startup. The server still has only this M0 surface.
- UI production bundle sizes: **78.04 KB gzip JS / 4.31 KB gzip CSS** (budgets
  in `deepseek.md` §5: 100 KB / 20 KB).

CI (`.github/workflows/ci.yml`) is defined to run the same UI and Rust checks on
pushes/PRs to `main`. It has not yet been exercised on GitHub; the first push
will confirm it.

### Manual desktop smoke checklist (Windows)

1. Run `npm run tauri --workspace @tabular/desktop -- build --debug --no-bundle`
   and launch `target/debug/tabular-desktop.exe`.
2. The window opens at **1140 × 420** with the Day panel on Today and the
   quick-add input focused. No "Demo" badge appears (real SQLite is active).
3. Type a task and press Enter. The row appears and the input stays focused.
   Type a second task and press Enter.
4. Check the first task. Its checkbox turns green, the title gets a line
   through, today's square gets the ink ring + level-1 green, and the footer
   reads "Today: 1 of 2 tasks done".
5. Expand **Daily note** at the bottom of the panel, type a sentence, and wait
   ~0.5 s → status shows **Saved**. Collapse the note → one-line preview shows
   your text.
6. Use the heatmap: Tab to today's square, then arrow keys move by day/week,
   Home/End jump to Jan 1/Dec 31, Enter opens the focused day. In day detail the
   header shows a `‹ Today` pill, the date, and a read-only task list + note.
   Type a note on that day, click `‹ Today`, and confirm the Today view returns.
7. Click the header **Today** toggle. The panel disappears and the window
   shrinks to 820 × 304. Click **Today** again to restore the panel and
   1140 × 420.
8. Close and relaunch. Tasks, notes (today and the other day), and checked state
   are still there. Clearing a note's textarea and waiting for Saved removes it.
9. Try editing a task title (click it, change, Enter), deleting a task (trash →
   Undo bar → Undo), and switching years.
10. Data is at `%APPDATA%\com.tabular.desktop\tabular.db`. To reset test data,
    close the app and delete that folder (it is not in the repo).

## 6. How to make common changes

### Add a database migration

1. Create `crates/core/migrations/000N_short_name.sql` (next number, forward-only;
   never edit a released migration).
2. Add a `Migration { version: N, name: "short_name", sql: include_str!(...) }`
   entry to `MIGRATIONS` in `crates/core/src/storage/migrations.rs`.
3. Update the migration tests (`fresh_database_gets_all_migrations_and_both_tables`
   asserts version 1; add focused tests for new constraints).
4. Run `cargo test -p tabular-core`.

### Add a UI feature

1. Put pure logic in `apps/ui/src/features/<feature>/<name>.ts` with a colocated
   `<name>.test.ts` (Vitest).
2. Keep components in `.tsx` files whose names do not differ only by case from
   another file in the same folder (Windows/macOS portability).
3. Use the CSS custom properties in `src/styles.css`; add new tokens there.
4. Preserve the compact layout, keyboard focus rings, and heatmap priority.
5. Run `npm run check:ui`.

### UI data flow (Milestones 1–2)

- Components never call `invoke` directly. They use `TaskBackend` methods
  through hooks:
  - `useTaskData` — today's tasks + yearly summaries + optimistic mutations;
  - `usePastDayTasks` — read-only tasks for a selected non-today day;
  - `useDayNote` — daily note load, 500 ms debounced autosave, serialized save
    chain, flush/retry/clear, keyed by `{backend, date}`;
  - `useToday` — local day tracking plus midnight rollover.
- `createBackend()` in `apps/ui/src/data/backend.ts` picks:
  - `tauriBackend.ts` inside Tauri (`__TAURI_INTERNALS__` present);
  - `demoBackend.ts` in a plain browser/test (clearly badged "Demo · not saved";
    tasks and notes live only in memory).
- JS argument names to Tauri commands are camelCase (`taskDate`) and map to
  snake_case Rust parameters (`task_date`). Command names stay snake_case.
- Milestone 3 adds an HTTP adapter implementing the same `TaskBackend`
  interface (tasks, summaries, notes, note save); no component rewrite needed.
- Heatmap cells/notes rely on delegated events + memoised `DayCell`s. Keep the
  exported `ContributionHeatmap`'s `onSelectDay` prop fresh: do not write custom
  memo comparators that ignore it (the delegated click handler reads it via a
  ref updated by an effect).

### Add a Tauri command

The current commands live in `apps/desktop/src-tauri/src/lib.rs` (task CRUD,
summaries, `get_day_note`, `save_day_note`, panel resize). To add another:

1. Put business logic in `crates/core`; commands only translate arguments and
   errors (`CommandError { code, message }`).
2. Register commands in `tauri::generate_handler![...]`.
3. Add matching methods to `TaskBackend` in `apps/ui/src/data/types.ts` and both
   adapters (`tauriBackend.ts`, `demoBackend.ts`). Add UI tests for both success
   and failure paths.
4. Add only the permissions/capabilities actually needed. Keep the production
   CSP tight. Custom app commands need no extra capability; plugins do.
5. If a command changes window size, update BOTH `tauri.conf.json` and the
   `WINDOW_*` constants in `lib.rs` so launch size and toggle size match
   (currently **1140 × 420** open, **820 × 304** hidden).
6. Run `cargo clippy --workspace --all-targets -- -D warnings` and
   `npm run tauri --workspace @tabular/desktop -- build --debug --no-bundle`.

### Change note or heatmap behaviour

- **Note semantics:** validation lives in `crates/core/src/validation.rs`
  (`DAY_NOTE_MAX_CHARS`), clear/revive/UPSERT logic in
  `storage/day_note_repo.rs`. Never clear a note by deleting the row — keep the
  tombstone and wipe `body` so sync parity and privacy both hold. Mirror any
  behaviour change in `apps/ui/src/data/demoBackend.ts`.
- **Note autosave timing:** `NOTE_AUTOSAVE_MS = 500` in
  `features/tasks/useDayNote.ts`. Saves must stay serialized (single promise
  chain) and be flushed on blur, collapse, day change, panel hide, and year
  change. Hook tests use a short debounce; add cases for failure/retry or
  stale-date writes if you touch the logic.
- **Heatmap keyboard/tooltip:** update
  `features/heatmap/ContributionHeatmap.tsx` plus its colocated tests
  (`Home`/`End`, ±1/±7 arrows, clamping, Enter/Space, tooltip show/hide, roving
  tabindex). Keep `aria-label`s complete because the tooltip is decorative
  (`aria-hidden`). Keep only one cell at `tabIndex=0`.
- **Rollover:** pure helpers in `features/time/dayRollover.ts`; timers/focus
  resync in `useToday.ts`. App uses `pickedDate === null` to mean "follow
  Today" and `viewedYear === null` to mean "follow current year"; preserve those
  meanings when editing App state.
- **Accessibility checks:** `src/a11y.test.tsx` runs axe-core on Today + day
  detail (`color-contrast` disabled in jsdom). If you add controls, extend that
  test and update measured contrast/CVD notes in `docs/ux.md`.

### Regenerate desktop icons

Edit `apps/desktop/app-icon.svg`, then from `apps/desktop`:

```bash
npm run tauri -- icon app-icon.svg
```

This writes desktop icons and mobile icon folders under
`apps/desktop/src-tauri/icons/`. The repo commits only desktop icon assets
(`android/` and `ios/` generated folders are removed because native mobile is
not planned yet). Remember XML comments cannot contain `--`.

### Add a server endpoint

Nest it under the `/api` router in `crates/server/src/lib.rs`, return JSON
errors (never SPA HTML), validate input at the boundary, call shared logic in
`tabular-core`, and add an integration test using `tower::ServiceExt::oneshot`.
Milestone 3 will introduce shared state (DB handle, auth) and must update this
guide.

## 7. Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| `TS1149: File name ... differs ... only in casing` | Two files in one folder differ only by case. Rename one (see `ContributionHeatmap.tsx`). |
| Tauri build fails looking for WebView2 / linker | Install Visual Studio Build Tools C++ workload (Windows) or WebKitGTK dev packages (Linux). |
| `npm run dev:ui` says port 1420 is in use | Another Vite/Tauri dev process is running. Stop it; `strictPort` refuses to silently pick another port. |
| Server returns 404 HTML page for `/` | `TABULAR_WEB_DIR` does not point at `apps/ui/dist`. Run `npm run build:ui` and set the variable. |
| Server API path returns the UI | It should not: `/api/*` is nested before the static fallback. Check you are running the current build. |
| Cargo warns about a newer schema version | Open the DB with a newer Tabular build or restore a backup; the core refuses to read unknown future schemas by design. |
| Fonts/colours look different | Only system fonts are used; rendering varies slightly by OS. Palette tokens live in `apps/ui/src/styles.css`. |
| `npm install` fails resolving a version | Check `package.json` against `npm view <pkg> versions`; versions were pinned to the tested set on 2026-12-18. Use the committed `package-lock.json`. |

## 8. Working agreements

- Read `deepseek.md` first, then `docs/HANDOFF.md` and `docs/roadmap.md`.
- Only build what the owner-approved roadmap allows; ask before adding
  dependencies, platforms, or scope.
- Document decisions in ADRs; update handoff and roadmap status.
- Do the senior-developer review after every code change.
