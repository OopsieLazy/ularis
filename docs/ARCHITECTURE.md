# Architecture

> **Status:** Accepted for the Milestone 0 skeleton (see
> [`decisions/0001-architecture.md`](decisions/0001-architecture.md)).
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
   │ Tauri commands (Milestone 1)│              │ and browsers                     │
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

1. **Desktop (primary):** a standalone Tauri window about 820 × 304 px with the
   heatmap and minimal controls. It uses a local SQLite file and needs no server.
2. **Phone / browser:** open the self-hosted server from a phone on the same
   network (or via the owner's VPN/reverse proxy). The server hosts the same UI
   and, from Milestone 3, the API. It can be installed to the home screen as a PWA.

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
| Size (M0 build) | ~70.5 KB gzipped JS, ~2.2 KB gzipped CSS, no web fonts |

Responsibilities:

- Render the compact shell: header (brand, preview state, year switcher),
  heatmap card, and footer (today's stat + legend).
- Keep all rendering logic for both desktop and web in one place.
- From Milestone 1, call the core through a thin data-access module that speaks
  Tauri commands on desktop and HTTP on the web. Components never run SQL.

Key files:

| Path | Purpose |
| --- | --- |
| `src/App.tsx` | Layout, year state, preview wiring (replaced in M1) |
| `src/features/heatmap/ContributionHeatmap.tsx` | The grid component |
| `src/features/heatmap/heatmap.ts` | Pure scoring/calendar helpers (tested) |
| `src/data/preview.ts` | **Temporary** deterministic preview data (delete in M1) |
| `src/styles.css` | Design tokens + all layout/styling |
| `src/features/heatmap/heatmap.test.ts` | Calendar/scoring unit tests |
| `src/App.test.tsx` | Shell rendering/accessibility tests |

> **Filename warning:** the grid component is `ContributionHeatmap.tsx`, not
> `Heatmap.tsx`. A file called `Heatmap.tsx` next to `heatmap.ts` differs only in
> case and breaks TypeScript on Windows/macOS. Keep filenames unique ignoring
> case.

### 3.2 `apps/desktop` — standalone Tauri shell

| Item | Value |
| --- | --- |
| Stack | Tauri 2.13 (Rust), WebView2 on Windows, WebKitGTK on Linux |
| Window | 820 × 304 logical px default, minimum 360 × 300, resizable |
| Local data | `tabular.db` in the OS app-data folder for `com.tabular.desktop` |
| UI permissions | `core:default` only — no shell, fs, or network plugins |

Current startup flow (Milestone 0):

1. Tauri creates the main window and loads the embedded `apps/ui/dist`.
2. `setup` resolves the app-data directory, creates it, and opens
   `tabular.db` through `tabular_core::Database::open`, which runs migrations.
3. If the database cannot be opened, startup fails before showing a broken
   window. The handle is dropped after setup until Milestone 1 stores it in
   managed state.

Security posture:

- `capabilities/default.json` grants only core window permissions to the
  `main` window. Add permissions only when a feature truly needs them.
- Production CSP (`app.security.csp`) allows only self-hosted assets, Tauri IPC
  (`ipc:` / `http://ipc.localhost`), and inline styles (needed for grid
  positioning). `devCsp` is looser because Vite injects an inline React Refresh
  script during development; it is not used in release builds.
- Icons are generated from `apps/desktop/app-icon.svg` with `tauri icon`.

Planned for Milestone 1: store `Mutex<Database>` in Tauri state and expose
commands such as `list_tasks`, `create_task`, `toggle_task`, `delete_task`, and
`get_heatmap`. Errors cross the boundary as structured, user-safe values.

### 3.3 `crates/core` — shared domain + storage

Everything that must behave identically on desktop and server lives here.

| Module | Responsibility |
| --- | --- |
| `domain::Task` | Task shape: UUID, title, notes, local `taskDate`, UTC timestamps |
| `domain::DaySummary` | One heatmap square: date, completed count, heat level |
| `heatmap` | Fixed scoring rule `heat_level_for(completed)` → 0..4 |
| `storage::Database` | Opens SQLite, enables foreign keys/busy timeout, migrates |
| `storage::migrations` | Forward-only embedded SQL migrations via `PRAGMA user_version` |
| `error::CoreError` | Typed errors: database, failed migration, newer-schema refusal |

Design rules:

- **SQLite is bundled** through `rusqlite` (`bundled` feature), so Windows and
  Linux builds do not depend on a system SQLite library.
- **Migrations are embedded** with `include_str!` and run in a transaction
  together with the version bump. A failed migration rolls back completely.
- **Newer databases are refused.** If `user_version` is higher than this build
  knows, `UnsupportedSchema` is returned rather than risking silent misreads.
- **All SQL stays in core.** Shells call repository/service methods that arrive
  in Milestone 1; they never receive a raw `rusqlite::Connection`.
- **Soft deletes** (`deleted_at`) and **client-generated UUIDv7 IDs** exist from
  day one so later sync can distinguish "deleted here" from "never existed" and
  create rows offline without ID collisions.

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
immediately, then binds the listener. **Milestone 0 has no mutating API and no
auth because it only serves static files on loopback.** Milestone 3 must add
authentication before documenting any non-loopback exposure, plus security
headers, request limits, and PWA assets.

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

**Heat scoring (fixed, mirrored in Rust and TypeScript preview)**

| Completed tasks | Level |
| --- | --- |
| 0 | 0 |
| 1 | 1 |
| 2–3 | 2 |
| 4–5 | 3 |
| 6+ | 4 |

Rust (`crates/core/src/heatmap.rs`) is authoritative. From Milestone 1 the UI
receives `heatLevel` from core; the TypeScript copy in `heatmap.ts` exists for
preview/tests only and must stay identical until then.

## 5. Folder map

```
.
├── apps/
│   ├── desktop/                 Tauri 2 shell
│   │   ├── app-icon.svg         Icon source for `tauri icon`
│   │   └── src-tauri/
│   │       ├── capabilities/    Tauri v2 permissions (default: core only)
│   │       ├── icons/           Generated platform icons (committed)
│   │       ├── src/             main.rs launcher + lib.rs setup
│   │       ├── tauri.conf.json  Window, CSP, build hooks, bundle metadata
│   │       └── Cargo.toml
│   └── ui/                      Shared React UI (desktop + web/PWA)
│       ├── public/              favicon.svg
│       ├── src/                 App, features/heatmap, data/preview, tests
│       ├── index.html
│       └── vite.config.ts       Vite + Vitest config (port 1420 for Tauri)
├── crates/
│   ├── core/                    Domain + SQLite
│   │   ├── migrations/          Numbered forward-only SQL files
│   │   └── src/                 domain, heatmap, storage, error
│   └── server/                  Axum API + static host
├── docs/                        Architecture, roadmap, ADRs, UX, handoff, reviews
├── .github/workflows/ci.yml     Planned CI pipeline (not yet run remotely)
├── Cargo.toml                   Rust workspace + shared dependency versions
├── package.json                 npm workspaces + root commands
├── deepseek.md                  Operating rules (read first, every turn)
└── README.md
```

## 6. Planned runtime flows

### Milestone 1 — desktop task loop

```
React UI ──invoke("create_task", {title})──▶ Tauri command
                                              │ validates via core
                                              ▼
                                 Database (INSERT, UUIDv7, UTC now)
                                              │ returns Task JSON
              ◀──{id,title,taskDate,...}──────┘
UI updates today's list + heatmap cell immediately (optimistic)
```

Reads for the grid use `list_day_summaries(year)`: one grouped SQL query
returning `date`, `completed`, `heat_level` for every day with data; the UI
fills quiet days with zero. Toggling a task updates `completed_at`, `updated_at`,
and recomputes that day's summary from completed counts.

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
| Phone delivery | Installable PWA from the self-hosted server (default; owner was unsure how to confirm, can still redirect); native wrappers are a later decision | Milestone 3 |
| Roadmap approval | Approved v0.2 on 2026-12-18: M1 in progress; Sync elevated to M4; Packaging M5; Hardening M6 | Approved |
| M1 layout | Right-hand "Today" panel with header toggle; window widens when open, returns to 820 × 304 when hidden | Approved (ADR 0002) |
| Server auth model | Loopback only in M0; auth required before LAN exposure | Milestone 3 |
| Sync conflict policy | Not designed; all prerequisites (UUID/timestamps/tombstones) exist | Milestone 4 |
| Project license | Owner confirmed open source on 2026-12-18; specific SPDX license (MIT recommended) and LICENSE file still pending | Before public release |
