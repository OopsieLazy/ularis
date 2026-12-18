# Architecture

> **Status:** Current through **Milestone 2 (Notes, heatmap depth & accessibility,
> 2026-12-18)**; architecture accepted in
> [`decisions/0001-architecture.md`](decisions/0001-architecture.md), M1 layout in
> [`decisions/0002-m1-task-panel-layout.md`](decisions/0002-m1-task-panel-layout.md),
> and M2 day-panel/notes/accessibility decisions in
> [`decisions/0003-m2-day-panel-notes-accessibility.md`](decisions/0003-m2-day-panel-notes-accessibility.md).
> Parts marked **Planned** are not implemented yet; their milestone is noted.

## 1. What we are building

Tabular is a local-first daily task tracker wrapped around a GitHub-style
contribution heatmap. Each completed task makes that day's square greener. It is
designed to be left open all day, stay out of the way, and make consistency feel
rewarding — especially for people with ADHD.

**Hard constraints**

- Small, fast to start, minimal UI where the heatmap is the hero.
- Works offline; logging a task never waits on a network request.
- Runs as a standalone **Windows/Linux desktop app** (Tauri), **not** just a
  browser tab.
- Has a **phone-friendly web/PWA** served by a small self-hosted
  **Linux/Windows server**.
- Data stays on hardware the owner controls. No accounts, telemetry, or
  third-party analytics.

**Non-goals for v1**

- Team collaboration, shared boards, or social feeds.
- GitHub syncing of commits/issues.
- Cloud-hosted accounts or subscriptions.
- Punishing streak mechanics. Empty days are shown neutrally, never shamed.

## 2. System at a glance

```
                        ┌──────────────────────────────────────────────┐
                        │  apps/ui  — shared React + TypeScript UI     │
                        │  (heatmap, quick-add, today's tasks, notes)  │
                        └───────────────┬──────────────────────────────┘
                                        │ built once into apps/ui/dist
                 ┌──────────────────────┴───────────────────────┐
                 │                                              │
   ┌─────────────▼───────────────┐              ┌───────────────▼──────────────────┐
   │ apps/desktop (Tauri 2)      │              │ crates/server (Axum)             │
   │ Windows / Linux standalone  │              │ Self-hosted on Linux / Windows   │
   │                             │              │                                  │
   │ UI embedded in the binary   │              │ Serves apps/ui/dist to phones    │
   │ Tauri commands (M1, live)   │              │ and browsers                     │
   │            │                │              │ /api/v1/* JSON API               │
   │            ▼                │              │            │                     │
   │   crates/core (shared)      │              │            ▼                     │
   │            │                │              │   crates/core (shared)           │
   │            ▼                │              │            │                     │
   │   SQLite (local file)       │              │   SQLite (server file)           │
   └─────────────────────────────┘              └──────────────────────────────────┘
                 ▲                                              ▲
                 │          Planned Milestone 4: sync          │
                 └──────────── HTTPS/JSON, opt-in ─────────────┘
```

Two ways to use Tabular, sharing one UI and one rulebook:

1. **Desktop (primary):** a standalone Tauri window. With the hideable Day
   panel open (launch default) it is 1140 × 420 px; hiding the panel returns it
   to 820 × 304 px (heatmap + header only). It uses a local SQLite file and needs
   no server.
2. **Phone / browser:** open the self-hosted server from a phone on the same
   network (or via the owner's VPN/reverse proxy). The server hosts the same UI
   and, from Milestone 3, the API. It can be installed to the home screen as a
   PWA — the owner confirmed this v1 phone approach on 2026-12-18.

A desktop app and a server can later sync with each other (Milestone 4, elevated
in priority by the owner on 2026-12-18) so the same history appears everywhere.
Sync is an enhancement; the desktop never depends on it.

## 3. Components

### 3.1 `apps/ui` — shared interface

| Item | Value |
| --- | --- |
| Stack | React 19, TypeScript 6, Vite 8, plain CSS (no UI framework) |
| Tests | Vitest + Testing Library + jsdom |
| Output | `apps/ui/dist` (embedded in Tauri; served by Axum) |
| Size (M2 build) | ~78.0 KB gzipped JS, ~4.3 KB gzipped CSS, no web fonts |

Responsibilities (Milestone 2):

- Render the compact shell: header (brand, optional demo badge, year switcher,
  Today-panel toggle), heatmap card with footer, and the hideable right-hand
  **Day panel** (Today view or selected-day detail) with its collapsible daily
  note editor (ADR 0002/0003).
- Keyboard-accessible heatmap: 365+ day buttons with roving tabindex, arrow /
  Home / End navigation, one custom hover/focus tooltip, screen-reader
  instructions and today/selected markers.
- Track the local day with `useToday` so midnight rollover refreshes Today's
  tasks, note, and heatmap highlight without losing focus.
- Keep all rendering logic for desktop and web in one place.
- Talk to the core only through `TaskBackend` (`src/data/types.ts`). Runtime
  selection lives in `src/data/backend.ts`:
  - Tauri window → `tauriBackend.ts` (`invoke` commands in Rust);
  - plain browser tab / tests → `demoBackend.ts`, a clearly badged in-memory
    "Demo · not saved" transport (the hosted HTTP transport arrives in M3).
- Components never run SQL and never call `invoke` directly.

Key files:

| Path | Purpose |
| --- | --- |
| `src/App.tsx` | Layout, follow-today / picked-date / year / panel state; composes heatmap + Day panel |
| `src/features/heatmap/ContributionHeatmap.tsx` | Memoised keyboard heatmap, delegated events, roving tabindex, custom tooltip |
| `src/features/heatmap/heatmap.ts` | Pure scoring/calendar helpers, weekday names, day arithmetic, optimistic level helper |
| `src/features/tasks/DayPanel.tsx` | Today view (quick-add, task rows, edit, delete + Undo) and read-only day detail |
| `src/features/tasks/useTaskData.ts` | Today's tasks + summaries, optimistic mutations, rollback, undo timer, merge-on-refresh |
| `src/features/tasks/usePastDayTasks.ts` | Keyed read-only task fetch for a selected non-today day |
| `src/features/tasks/useDayNote.ts` | Note load/autosave (500 ms debounce), serialized saves, flush/retry/clear |
| `src/features/notes/DayNoteEditor.tsx` | Collapsible "Daily note" row, textarea, status/retry, collapsed preview |
| `src/features/time/dayRollover.ts`, `useToday.ts` | DST-safe midnight helpers and focus/visibility-aware day tracking |
| `src/data/types.ts` | `Task`, `DaySummary`, `DayNote`, `TaskBackend`, `DAY_NOTE_MAX_CHARS` |
| `src/data/tauriBackend.ts` | Desktop IPC adapter (tasks, summaries, notes, panel toggle) + runtime detection |
| `src/data/demoBackend.ts` | In-memory browser-demo/test adapter, including note clear/revive |
| `src/data/errors.ts` | `BackendError` + user-safe error normalisation |
| `src/styles.css` | Design tokens, layout, tooltip, note editor, touch/coarse-pointer rules |
| `src/**/*.test.ts(x)`, `src/a11y.test.tsx` | 66 tests across 7 files (helpers, hooks, heatmap component, App flows, axe scans) |

The M0 preview fixture (`src/data/preview.ts`) and its "Preview data" badge
were removed in M1; no placeholder data ships in the app.

> **Filename warning:** the grid component is `ContributionHeatmap.tsx`, not
> `Heatmap.tsx`. A file called `Heatmap.tsx` next to `heatmap.ts` differs only in
> case and breaks TypeScript on Windows/macOS. Keep filenames unique ignoring
> case.

### 3.2 `apps/desktop` — standalone Tauri shell

| Item | Value |
| --- | --- |
| Stack | Tauri 2.13 (Rust), WebView2 on Windows, WebKitGTK on Linux |
| Window | 1140 × 420 default with Day panel open; 820 × 304 when hidden; min 360 × 300, resizable |
| Local data | `tabular.db` in the OS app-data folder for `com.tabular.desktop` |
| UI permissions | `core:default` only — no shell, fs, or network plugins |

Current startup flow (Milestone 2):

1. Tauri creates the main window (1140 × 420 default) and loads the embedded
   `apps/ui/dist`.
2. `setup` resolves the app-data directory, creates it, and opens
   `tabular.db` through `tabular_core::Database::open`, which runs migrations.
3. The connection is stored in Tauri managed state as `AppState { db:
   Mutex<Database> }` and lives for the whole app session. If opening or
   migrating fails, startup stops before a broken window is shown.

Commands exposed to the UI (all thin wrappers over `tabular_core::Database`):

| Command (JS arg names) | Core call | Notes |
| --- | --- | --- |
| `list_tasks({ date })` | `list_tasks(NaiveDate)` | Active tasks for a local day, oldest first |
| `create_task({ title, notes, taskDate })` | `create_task` | Returns the new task with UUIDv7 + timestamps |
| `update_task({ id, title, notes })` | `update_task` | `notes: null` preserves existing notes |
| `toggle_task({ id })` | `toggle_task` | Returns task with new `completedAt` |
| `delete_task({ id })` | `delete_task` | Soft delete (tombstone kept) |
| `restore_task({ id })` | `restore_task` | Undo a soft delete |
| `list_day_summaries({ year })` | `list_day_summaries(i32)` | Grouped completed counts + heat levels |
| `get_day_note({ date })` | `get_day_note(NaiveDate)` | Active note for the day, or `null` |
| `save_day_note({ date, body })` | `save_day_note(NaiveDate, &str)` | Upsert (or clear/wipe when blank); returns the stored note or `null` |
| `set_task_panel_open({ open })` | window API | Resizes to 1140 × 420 (open) or 820 × 304 (closed) |

`CommandError { code, message }` is returned to JS on failure. Validation and
not-found messages are user-facing; database/corruption/migration errors are
logged to stderr and replaced with one generic "not saved" message so internal
paths or SQL details never reach the UI. `parse_date` / `parse_task_id` reject
malformed transport values before calling core.

> Window sizes are defined in two places that must stay in sync:
> `WINDOW_COMPACT` / `WINDOW_WITH_PANEL` in
> `apps/desktop/src-tauri/src/lib.rs` and the default `width`/`height` in
> `tauri.conf.json`.

Security posture:

- `capabilities/default.json` grants only core window permissions to the
  `main` window. Add permissions only when a feature truly needs them.
- Production CSP (`app.security.csp`) allows only self-hosted assets, Tauri IPC
  (`ipc:` / `http://ipc.localhost`), and inline styles (needed for grid
  positioning). `devCsp` is looser because Vite injects an inline React Refresh
  script during development; it is not used in release builds.
- Icons are generated from `apps/desktop/app-icon.svg` with `tauri icon`.

The window toggle is cosmetic: if `set_task_panel_open` fails, the panel still
opens/closes in the current window (documented in ADR 0002). URL/file access
stays out of the UI's reach; adding desktop features never means widening the
capability list unless an ADR justifies it.

### 3.3 `crates/core` — shared domain + storage

Everything that must behave identically on desktop and server lives here.

| Module | Responsibility |
| --- | --- |
| `domain::Task` | Task shape: UUID, title, notes, local `taskDate`, UTC timestamps |
| `domain::DaySummary` | One heatmap square: date, completed count, heat level |
| `domain::DayNote` | One local date's note: `date`, `body`, UTC timestamps |
| `heatmap` | Fixed scoring rule `heat_level_for(completed)` → 0..4 |
| `validation` | `validate_title` (trim, 1–200), `validate_notes` (≤ 4000), `validate_day_note_body` (≤ 10,000 chars, formatting preserved) |
| `storage::Database` | Opens SQLite, enables foreign keys/busy timeout, migrates |
| `storage::migrations` | Forward-only embedded SQL migrations via `PRAGMA user_version` |
| `storage::codec` | Shared SQLite date (`YYYY-MM-DD`) and UTC timestamp (ms RFC 3339) encoding |
| `storage::task_repo` | Task CRUD, soft delete/restore, toggle, yearly summaries |
| `storage::day_note_repo` | `get_day_note`, `save_day_note` upsert + soft-delete clear/revive |
| `error::CoreError` | Typed errors: database, migration, schema, validation, not-found, corrupt data |

Design rules:

- **SQLite is bundled** through `rusqlite` (`bundled` feature), so Windows and
  Linux builds do not depend on a system SQLite library.
- **Migrations are embedded** with `include_str!` and run in a transaction
  together with the version bump. A failed migration rolls back completely.
- **Newer databases are refused.** If `user_version` is higher than this build
  knows, `UnsupportedSchema` is returned rather than risking silent misreads.
- **All SQL stays in core.** Shells call `Database` methods and never receive a
  raw `rusqlite::Connection`.
- **Soft deletes** (`deleted_at`) and **client-generated UUIDv7 IDs** exist from
  day one so later sync can distinguish "deleted here" from "never existed" and
  create rows offline without ID collisions. `restore_task` clears `deleted_at`
  for the UI's Undo action.
- **Timestamps are millisecond-truncated before returning.** SQLite stores
  RFC 3339 strings with millisecond precision; truncating `Utc::now()` to match
  means the in-memory returned `Task` equals what is read back later.
- **Stable list order:** `list_tasks` orders by `created_at ASC, id ASC`.
  Completing a task never reorders it, so rows don't jump under the user's
  cursor. `update_task(id, title, None)` preserves notes.
- **Year summaries count by owning day:** `list_day_summaries(year)` groups
  completed, non-deleted tasks by `task_date`; quiet days are omitted (UI fills
  zero-squares). Corrupt stored dates surface as `CoreError::CorruptData` rather
  than being dropped.
- **One active daily note per date:** `day_notes.date` is the primary key.
  `save_day_note` validates length (≤ 10,000 chars), preserves non-empty text
  exactly, and runs in a transaction. An empty/whitespace-only body **clears**
  the note: its row keeps a `deleted_at` tombstone and bumped `updated_at`, but
  `body` is wiped to `''` so cleared text does not linger in SQLite. Saving again
  revives that row (keeping `created_at`) with one
  `INSERT … ON CONFLICT(date) DO UPDATE … RETURNING` statement. Clearing a day
  with no note is a no-op and creates no row.

### 3.4 `crates/server` — self-hosted API + web host

| Item | Value |
| --- | --- |
| Stack | Axum 0.8, Tokio, tower-http, tracing |
| Default bind | `127.0.0.1:4173` (loopback only) |
| Current routes | `GET /api/v1/health`, static UI hosting with SPA fallback, JSON 404 for unknown `/api/*` |
| Environment | `TABULAR_BIND`, `TABULAR_DB_PATH`, `TABULAR_WEB_DIR`, `RUST_LOG` |

Request handling order:

1. `/api/*` is matched by the nested API router. Unknown API paths return
   `404 {"error":"not_found"}` so clients never parse HTML as JSON.
2. Everything else is served from `TABULAR_WEB_DIR` by `ServeDir`.
3. Missing files fall back to `index.html` with HTTP 200 so client-side routes
   survive refresh. (`not_found_service` would force 404 on the fallback; do not
   use it here.)

Server startup opens and migrates the database so configuration mistakes fail
immediately, then binds the listener. **The server currently has no mutating API
and no auth; it only serves health + static files on loopback (through M2).**
Milestone 3 adds the task/note API and must add authentication before documenting
any non-loopback exposure, plus security headers, request limits, and PWA assets.

## 4. Data model (migration 0001)

```
tasks
  id            TEXT PK            UUIDv7 generated on the device
  title         TEXT NOT NULL      trimmed length 1..200 (CHECK)
  notes         TEXT NOT NULL      default '', optional detail
  task_date     TEXT NOT NULL      local day 'YYYY-MM-DD' (CHECK glob)
  completed_at  TEXT NULL          UTC ISO-8601 when completed; NULL = open
  created_at    TEXT NOT NULL      UTC ISO-8601
  updated_at    TEXT NOT NULL      UTC ISO-8601, bumped on every change
  deleted_at    TEXT NULL          soft-delete tombstone for future sync

day_notes
  date          TEXT PK            local day 'YYYY-MM-DD'
  body          TEXT NOT NULL      free-form note for that day
  created_at    TEXT NOT NULL
  updated_at    TEXT NOT NULL
  deleted_at    TEXT NULL

indexes
  idx_tasks_active_date ON tasks(task_date) WHERE deleted_at IS NULL
  idx_tasks_updated_at  ON tasks(updated_at)
```

**Date and time invariants**

- A day's square is tied to the **local calendar date** stored in `task_date`
  (`YYYY-MM-DD`). It never depends on when a UTC timestamp happens to cross
  midnight.
- `heat_level_for` counts completed, non-deleted tasks whose `task_date` is that
  day. `completed_at` records the exact UTC moment for audit/sync.
- UI code must derive "today" from local date parts (`toLocalIsoDate`), never
  `new Date().toISOString().slice(0, 10)` (which is UTC and wrong after local
  evening in western time zones).

**Heat scoring (fixed, mirrored in Rust and TypeScript)**

| Completed tasks | Level |
| --- | --- |
| 0 | 0 |
| 1 | 1 |
| 2–3 | 2 |
| 4–5 | 3 |
| 6+ | 4 |

Rust (`crates/core/src/heatmap.rs`) is authoritative. Loaded heatmap data uses
the `heatLevel` returned by core in `DaySummary`. The TypeScript copy in
`heatmap.ts` (`levelForCompleted`) is used only for (a) optimistic recolouring
of today's square while a toggle is in flight and (b) the in-memory browser
demo/test backend; the two copies must stay identical (both are unit-tested).

## 5. Folder map

```
.
├── apps/
│   ├── desktop/                 Tauri 2 shell
│   │   ├── app-icon.svg         Icon source for `tauri icon`
│   │   └── src-tauri/
│   │       ├── capabilities/    Tauri v2 permissions (default: core only)
│   │       ├── icons/           Generated platform icons (committed)
│   │       ├── src/             main.rs launcher + lib.rs (state + task commands)
│   │       ├── tauri.conf.json  Window, CSP, build hooks, bundle metadata
│   │       └── Cargo.toml
│   └── ui/                      Shared React UI (desktop + web/PWA)
│       ├── public/              favicon.svg
│       ├── src/
│       │   ├── App.tsx          Shell, follow-today/year/panel state, heatmap + Day panel
│       │   ├── data/            TaskBackend contracts (tasks, notes), Tauri + demo adapters, errors
│       │   ├── features/heatmap/  Keyboard grid + tooltip + pure calendar/scoring helpers
│       │   ├── features/tasks/    DayPanel, task hooks, useDayNote, past-day task loader
│       │   ├── features/notes/    Collapsible DayNoteEditor
│       │   ├── features/time/     Midnight rollover helpers + useToday
│       │   └── styles.css       Design tokens + all layout
│       ├── index.html
│       └── vite.config.ts       Vite + Vitest config (port 1420 for Tauri)
├── crates/
│   ├── core/                    Domain + SQLite
│   │   ├── migrations/          Numbered forward-only SQL files
│   │   └── src/                 domain, heatmap, validation, storage, error
│   └── server/                  Axum health API + static host (M3 adds task API)
├── docs/                        Architecture, roadmap, ADRs, UX, skills, handoff, reviews
├── .opencode/skills/            Repo-scoped agent skills (indexed in docs/skills.md)
├── .github/workflows/ci.yml     CI pipeline (defined; not yet run remotely)
├── Cargo.toml                   Rust workspace + shared dependency versions
├── package.json                 npm workspaces + root commands
├── deepseek.md                  Operating rules (read first, every turn)
└── README.md
```

## 6. Runtime flows

### Milestone 1 — desktop task loop (implemented)

```
Page load
  └─ createBackend(): Tauri window → tauriBackend; plain browser → demoBackend
       │
       ├─ listTasks(today) ────────────▶ tasks + panel (oldest first)
       └─ listDaySummaries(viewedYear) ─▶ heatmap cells from core heatLevel
                                          (today's square merged with live task state)

Add:    quick-add ──createTask({ title, taskDate: today })──▶ core INSERT
                 ◀── Task (UUIDv7, timestamps) ── appended to list; draft cleared only on success

Toggle: checkbox ──optimistic completedAt update──▶ square + footer recolour immediately
                 └─ toggleTask(id) ──▶ core UPDATE ──▶ replace with authoritative Task
                      on failure: roll back to pre-click snapshot + error banner

Edit:   click title ──inline input──▶ Enter / Save ──updateTask(id, title, notes)──▶ core UPDATE
                                    Escape cancels; blank titles are rejected and input stays open

Delete: trash ──optimistic removal──▶ deleteTask(id) (soft delete) ──▶ 6 s "Task deleted · Undo"
        Undo ──restoreTask(id)──▶ original id + completion state restored

Panel:  header Today toggle / panel close ──setTaskPanelOpen(open)──▶ window 1140×420 ↔ 820×304
```

- The quick-add input is never disabled: disabling a focused input blurs it.
  The Add button disables only during the short write. Tasks created while an
  initial/day-rollover list request is still pending are merged with that
  response instead of being overwritten.
- Loaded data is tagged with its key (backend + year, backend + day), so a slow
  response from a previous year/day can never overwrite the current one.
- **Rapid double-toggles are ignored** while a task's toggle is in flight.
- Delete is optimistic, but the Undo bar only appears after the soft delete is
  confirmed, avoiding an undo/delete race. The bar sits in normal flow between
  the list and the note section (it never covers the editor).
- `useTaskData` keeps today's mutations in one hook; `DayPanel` is presentational.

### Milestone 2 — notes, day detail, keyboard heatmap (implemented)

```
Heatmap day button (click / Enter / Space)
  └─ onSelectDay(date) ── App pickedDate = null (Today) or explicit date
       ├─ open panel if hidden
       ├─ flush current day's note first
       └─ activeDate drives: DayPanel view, DayNoteEditor, useDayNote, usePastDayTasks

Day detail (activeDate !== todayIso)
  └─ usePastDayTasks.listTasks(activeDate) ──▶ read-only task rows + count
       Back to today ── pickedDate = null; flush note; Today view returns

Daily note (useDayNote keyed by { backend, date })
  load getDayNote(date) ──▶ draft / savedBody
  typing ──▶ changeBody; 500 ms debounce ──▶ enqueue saveDayNote(date, body)
  single promise chain (ordered saves) ──▶ Saved / save-error + Retry
  blur, collapse, day switch, hide panel, year change ──▶ flush()
  empty or whitespace body ──▶ core clears (tombstone + wiped body) ──▶ null

Midnight (useToday)
  timeout at next local midnight + 250 ms; resync on focus/visibilitychange
  todayIso changes ──▶ Today view follows (pickedDate null, viewedYear null)
       tasks + summaries refetch keyed by todayIso; note hook loads new day
       and flushes any pending draft for the old day; quick-add keeps focus

Keyboard heatmap (ContributionHeatmap)
  one tab stop (activeDate) · arrows ±1/±7 days · Home Jan 1 · End Dec 31
  delegated handlers on the week group · DayCell memoised
  focus/hover ──▶ single positioned tooltip; hidden on blur/leave/scroll/click
  ResizeObserver / active change ──▶ active cell scrolled into view
```

- Window sizing, focus rules, note semantics, and keyboard model are recorded in
  ADR 0003. The phone layout stacks the panel at ≤ 920 px; coarse pointers get
  larger targets and 16 px input text. Fresh 360 px loads initialize the
  heatmap scroller near today.

### Milestone 3 — hosted web/PWA

```
Phone browser ──HTTP──▶ Axum
                         ├── /            apps/ui/dist (PWA assets)
                         ├── /api/v1/*    JSON API ──▶ tabular-core ──▶ SQLite
                         └── auth check   (required before non-loopback use)
```

The UI selects its transport at runtime: inside Tauri it calls `invoke`; in a
browser it calls `/api/v1`. Endpoint shapes and auth are decided by ADRs in
Milestone 3 (see roadmap).

### Milestone 4 — sync (proposed, not designed in detail yet)

- Both sides already store UUIDv7 IDs, UTC `updated_at`, and `deleted_at`.
- A sync ADR must settle authentication/pairing, conflict resolution, cursors,
  and whether the server is a dumb relay or owns state before code is written.
- Local-first remains true: offline edits queue locally and reconcile later.

## 7. How to extend safely

- **Add a table/column:** create `crates/core/migrations/000N_name.sql`, append
  it to `MIGRATIONS` in `storage/migrations.rs`, update migration tests. Never
  edit an already-released migration.
- **Add a rule (e.g., title validation):** put it in `crates/core`, test it
  there, and have both shells call it. Do not duplicate it in React.
- **Add a Tauri command:** keep it thin — parse/validate input, call core, map
  errors. Register it with `invoke_handler`. Do not add permissions/plugins
  unless required.
- **Add a UI feature:** pure helpers go in the feature folder with colocated
  tests; use design tokens in `styles.css`; keep the 820 × 304 compact layout
  and the heatmap's priority.
- **Add an endpoint:** nest under `/api/v1`; validate input; return JSON errors;
  add an integration test; document auth requirements.

## 8. Open architecture decisions (owner input needed)

| Topic | Current position | Needed by |
| --- | --- | --- |
| Phone delivery | Installable PWA from the self-hosted server — **confirmed by owner 2026-12-18**; no native wrapper planned for v1 | Milestone 3 |
| Roadmap approval | Approved v0.2/v0.3; **M1 and M2 Done**, M3 next; Sync at M4; Packaging M5; Hardening M6 | Approved |
| M1/M2 layout | Right-hand Day panel: Today + read-only day detail + collapsible daily note; window 1140 × 420 open, 820 × 304 hidden | **Implemented** (ADR 0002 + 0003) |
| Server auth model | Loopback only so far; auth required before LAN exposure | Milestone 3 |
| Sync conflict policy | Not designed; all prerequisites (UUID/timestamps/tombstones) exist, including note tombstones | Milestone 4 |
| Web client transport | The `TaskBackend` interface now includes tasks, summaries, and notes; HTTP adapter + auth token flow not designed yet | Milestone 3 |
| Project license | Owner confirmed open source on 2026-12-18; specific SPDX license (MIT recommended) and LICENSE file still pending | Before public release |
