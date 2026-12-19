# Tabular

**Small wins, one square at a time.**

Tabular is a local-first daily task tracker built around a GitHub-style
contribution heatmap. Finish a task, your day's square gets greener. Leave a
short note about the day, click any square to revisit it, and keep the whole
thing running in a compact desktop window or installable web app on your phone.
It is designed to be small, fast, calm, and gently motivating — especially for
people with ADHD.

> **Project status: Milestone 3 (hosted web/PWA for phone), owner-directed M2.5
> (adaptive heat & per-task consistency), M3.5 (auto-fit Large heatmap +
> Large/Compact toggle), M3.6 (remembered layout + custom rounded desktop
> widget frame), and M3.7 (day-specific scheduling + heatmap markers) complete —
> 2026-12-19.**
> The desktop app stores tasks, daily notes, and recurring tasks in local
> SQLite. The self-hosted Rust server exposes the same core through a
> token-protected `/api/v1` API, serves the shared UI with PWA manifest/service
> worker/offline shell, and refuses to bind non-loopback without an access
> token. The heatmap auto-fits square cells to the white card in the default
> **Large** mode, and a separate **Large / Compact** toggle switches to the
> small 10 px grid + heatmap-only compact window (restoring the prior
> panel/window state on Large). Both the heatmap size and Today panel state are
> remembered across relaunches, and the desktop app now wears a frameless
> rounded widget window with header-integrated minimize/maximize-restore/close
> controls on the same top line as the other buttons and a clean rounded card
> border/inset hairline/shadow. Recurring tasks can run daily or on chosen
> weekdays, one-off tasks can be scheduled for future dates, and the heatmap
> adds accessible teal-blue dots marking scheduled routine days alongside the
> green completion scale. **Next: M3.8 click-to-export task/day notes +
> printable HTML year overview (approved, ADR 0010), then M4 Sync** (ADR 0011).
> Roadmap: M0–M3 + M2.5/M3.5/M3.6/M3.7 done; M3.8–M6 approved/not started. See
> [`docs/roadmap.md`](docs/roadmap.md).

![Tabular desktop app with the Day panel open beside the adaptive contribution heatmap](docs/assets/today-panel.png)

<p align="center">
  <img src="docs/assets/tasks-consistency.png" width="520" alt="Tabular Tasks tab showing per-recurring-task consistency cards with schedule labels, weekday picker, all-time percentage, last 30 days, streaks, and compact full-year heatmaps" />
  <img src="docs/assets/phone-view.png" width="220" alt="Tabular hosted PWA at 360 px phone width with the heatmap above the Today panel" />
</p>

_Top: real desktop app (Tauri + local SQLite, seeded temporarily for the
screenshot, `PrintWindow` capture composited over a neutral backdrop to show
the transparent rounded margins) with the frameless rounded card, logo left and
all controls on one top line — Overview/Tasks tabs, year switcher, Large/Compact
+ Today toggles, and integrated Minimize/Maximize/Close pill — Large auto-fit
adaptive heatmap with teal-blue scheduled-routine dots and legend, and Today
panel with the quick-add date row and ROUTINE occurrences. Bottom left:
the Tasks consistency board served by the real hosted server; bottom right: the
hosted PWA at 360 px phone width. The unchanged browser/PWA header has no
desktop window-control pill or card frame. See also the refreshed Compact widget
capture (`docs/assets/compact-heatmap.png`), token gate, and phone Tasks board
in [`docs/assets/`](docs/assets/)._

## What works today

- **Standalone desktop app (Windows; Linux build target):** Tauri 2 window with
  an embedded local SQLite database. No browser tab and no server required.
  Opens as a frameless rounded widget window (**1164 × 444** logical with the
  12 px transparent shadow margin; **844 × 328** compact / panel-hidden; min
  384 × 324), preserving the approved **1140 × 420** (panel open) / **820 × 304**
  (compact) content working geometry.
  - **Rounded widget frame with header-integrated controls (M3.6, ADR 0008
    amended):** transparent window with a floating paper card (rounded 22 px,
    soft CSS drop shadow), inset hairline/ring border, and no separate title
    rail or notches. The existing header is the draggable title row: logo left,
    then tabs/year/Large-Compact/Today, then a matching pill of circular
    Minimize / Maximize↔Restore / Close buttons on the same line with the same
    spacing/styling; drag the brand/empty header area to move and double-click
    it to maximize. Invisible edge/corner drag-resize handles keep the frameless
    window resizable; maximized mode fills the work area edge-to-edge.
    Browser/PWA keeps normal browser chrome with no window-control pill. Desktop
    window permissions are limited to five window actions; CSP unchanged.
- **Heatmap is the hero:**
  - 53/54 Sunday-first week columns, month + weekday labels, five-step green
    scale, today ink ring, annual stats, and a green halo on a selected past day.
  - **Auto-fit Large heatmap + Large/Compact toggle (M3.5, ADR 0006):** in
    Large mode square cells grow to fill the white card width (up to 24 px cap,
    proportional 2–6 px gap) and follow window/panel resizes; on phones/narrow
    cards below the fitted minimum they stay at 10 px and the grid scrolls
    internally. **Compact** switches to fixed 10 px cells, hides the Day panel,
    and shrinks the desktop window to the compact footprint; **Large** restores
    the prior panel/window state. The Today panel toggle remains separate.
  - **Remembered layout (M3.6, ADR 0007):** Large/Compact and Today panel
    open/closed are saved per browser/WebView2 profile in localStorage
    (`tabular.layout`) and restored on relaunch; Compact or panel-hidden
    desktop launches restore the compact window footprint automatically. Invalid
    or blocked storage falls back to Large + panel open; selected year/day,
    note editor, and active tab still reset each launch.
  - **Adaptive GitHub-like colour scale:** relative to the displayed year's
    busiest day with a low-volume floor of 8 (`scale = max(yearPeak, 8)`;
    ≥75%→4, ≥50%→3, ≥25%→2, any>0→1). A new/light year keeps the original
    1 / 2–3 / 4–5 / 6+ bands; as the peak rises above 8, earlier smaller days
    lighten (5 tasks is level 3 at peak 10 and level 2 at peak 20). Exact counts
    always appear in tooltips/aria labels and footer totals.
  - **Schedule marker (M3.7, ADR 0009):** days with scheduled recurring tasks
    get a small teal-blue corner dot alongside the green fill — solid = all
    scheduled routines completed, half = some done, hollow = missed/open, faint
    hollow = upcoming — plus a tooltip line, extended aria labels, and footer
    `Scheduled` legend. Shape/tooltip/legend carry meaning so colour is never
    the only cue.
  - **Keyboard accessible:** the grid is one tab stop; ArrowLeft/Right move by
    week, ArrowUp/Down by day, Home/End jump to Jan 1/Dec 31, Enter/Space opens
    the focused day. Year boundaries clamp without scrolling the page.
  - **Custom tooltip** on hover and keyboard focus (weekday + full date + task
    count), replacing native `title`; flipping below top rows, clamped inside
    the card, hidden on blur/leave/scroll/selection.
- **Today view (right-hand Day panel):**
  - quick-add: type a task, press Enter (focus stays for the next one and is
    never disabled/blurred, even during a midnight reload);
  - **schedule a one-off task for another day:** compact `Day` date field under
    quick-add (defaults to Today, follows midnight, min today); a future task
    stays off Today's list, appears read-only in that day's detail until its
    date arrives, and confirms with a polite status line;
  - check a task: today's square turns greener immediately (optimistic update
    with rollback + calm error banner if saving fails);
  - click a title to edit inline (Enter/Save, Escape cancels);
  - delete with a six-second **Undo** (soft delete + restore, same task ID);
  - routine occurrences show a small **ROUTINE** badge and are toggled like any
    task (rename/archive on Tasks tab, no per-copy edit/delete).
- **Tasks tab — per-task consistency (owner-directed M2.5 + M3.7):**
  - header ARIA tablist switches between **Overview** and **Tasks**
    (ArrowLeft/Right/Home/End keys); the Today toggle belongs to Overview;
  - add a **recurring task** ("Exercise", "Read 10 pages", …) with a compact
    7-button **weekday picker** (Mon–Sun; all selected by default = daily). It
    appears in Today only on its scheduled days (weekday routines skip
    unscheduled days; Mon/Wed/Fri is supported);
  - each card shows a schedule label (`Daily` / `Weekdays` / `Weekends` /
    `Mon, Wed, Fri`), **all-time consistency % (completed/scheduled days)**,
    **Last 30 days** (percent + completed/scheduled), **Current streak** (streak
    of consecutive scheduled occurrences; grace for an open scheduled today),
    **Best streak**, and a compact full-year binary grid (green = done, pale =
    missed, outlined = future, ring = today open, transparent = unscheduled);
  - inline rename updates active occurrences/history; archive uses a two-step
    inline confirmation, stops future occurrences permanently, removes today's
    open occurrence, and keeps completed history visible on a muted archived
    card;
  - the grid is decorative for assistive tech (`role="img"` summary + per-cell
    native titles), sized to fit a full year in a 360 px phone card.
- **Day detail + daily notes:**
  - select any heatmap square by click or keyboard to see that day's read-only
    tasks, weekday, completion count, and note in the same panel. A `‹ Today`
    pill returns to today.
  - a collapsible **Daily note** row at the bottom of the panel expands to an
    auto-focused textarea, **autosaves after 500 ms** with "Saving… → Saved"
    status, flushes on blur/collapse/day switch, and keeps the draft with a
    Retry button if saving fails. A failed load disables editing so an unseen
    note can never be overwritten.
  - clearing the note wipes its text and soft-deletes the row (tombstone kept
    for future sync); saving again revives the same row. Notes allow up to
    10,000 characters and preserve line breaks/Unicode.
- **Midnight rollover:** a window left open across local midnight follows the
  new day automatically (DST-safe timer + focus/visibility resync; duplicate
  day events ignored) without losing quick-add focus or dropping an unsaved note.
- **Self-hosted server + phone/PWA (M3):**
  - `crates/server` (Axum) serves the built shared UI/PWA assets and a `/api/v1`
    JSON API backed by the same `tabular-core` rules for tasks, adaptive yearly
    summaries, daily notes (clear/revive), and routines/consistency;
  - **auth:** shared `TABULAR_AUTH_TOKEN` bearer auth (trimmed ≥16 chars).
    Loopback (`127.0.0.1`/`::1`) works without a token for local convenience;
    **non-loopback binds refuse to start without a token**. Constant-time token
    comparison, failure rate limit (10/60 s → 429), no token logging, strict CSP
    + nosniff/no-referrer/frame-deny/Permissions-Policy headers, API
    `no-store`, 128 KiB body limit, JSON `{code,message}` errors everywhere, no
    CORS, and an Origin/Host guard rejecting cross-site browser API requests;
  - **token gate:** production browser/PWA shows a clean unlock screen when the
    server requires auth, validates saved tokens on every load (stale token
    cleared on rotation/401), stores the token only in that browser's
    localStorage, and offers a friendly retry screen when unreachable;
  - **PWA:** manifest, 192/512 icons, theme colour, service worker that caches
    the app shell/static assets and **never caches `/api/*`**, offline page plus
    a truthful unreachable screen on offline reload; registered only in
    production browser builds (not Tauri/dev);
  - **mobile polish:** phone layout stacks the Day panel and Tasks cards;
    header actions wrap cleanly at 360 px; coarse pointers get ~40–44 px targets
    and 16 px input text; no horizontal page overflow on Overview or Tasks.
- **Local-first storage:** bundled SQLite, numbered forward-only migrations
  (0001 tasks/notes, 0002 routines/`tasks.routine_id`), UUIDv7 IDs, UTC
  timestamps, soft-delete tombstones for tasks/notes — sync-ready for M4.
- **Browser demo mode:** Vite dev or `?demo=1` uses an in-memory backend clearly
  badged **"Demo · not saved"** (tasks, notes, routines live only in that tab).
  Production browser builds always talk to the real server, never fake data.
- **No telemetry, no accounts, no third-party analytics.**

## Architecture in one minute

```
apps/ui (React + TS + Vite)
   │  TaskBackend interface: tasks, summaries, daily notes, routines, panel toggle
   ├─ Tauri window ─────▶ tauriBackend (invoke) ──▶ apps/desktop commands ─┐
   ├─ Vite dev / ?demo ─▶ demoBackend (in-memory, "Demo · not saved")       │
   └─ prod browser/PWA ─▶ Root token gate ─▶ httpBackend (fetch /api/v1) ───┤
                                                                           ▼
                                             crates/server (Axum): auth, headers,
                                             static + PWA hosting ──▶ crates/core
                                                                           │
                                  crates/core (domain, adaptive heat, SQLite
                                  migrations + task/note/routine repos) ◀──┘
```

- **Core (`crates/core`):** all business rules and SQL — adaptive heat scoring
  (`heat_scale`, `heat_level_for`), title/notes/daily-note validation, task CRUD
  + soft delete/restore, daily notes UPSERT + clear/revive, recurring routines with weekday schedules
  (lazy occurrence materialization via `list_day_tasks`, rename/archive,
  per-routine consistency stats + year grids).
- **Desktop (`apps/desktop`, Tauri 2):** `Mutex<Database>` managed state, thin
  commands returning sanitised errors, frameless transparent rounded widget
  window (1164 × 444 ↔ 844 × 328 logical; header-integrated window controls +
  drag region, resize handles; content geometry preserved), capability
  restricted to `core:default` plus five narrow window-control permissions.
- **Server (`crates/server`, Axum):** `AppState` with `Mutex<Database>` used
  through `spawn_blocking`; token auth + rate limit + Origin/Host guard; strict
  security headers/CSP; JSON API for tasks/days/notes/routines; built UI/PWA
  hosting with SPA fallback. Operations (systemd, Windows Task Scheduler,
  HTTPS reverse proxy/VPN, backups, phone install) are in
  [`docs/hosting.md`](docs/hosting.md).
- **UI (`apps/ui`):** shared React interface, runtime transport selection,
  token gate, auto-fit adaptive heatmap with Large/Compact toggle + persisted
  layout preference, schedule markers, Tauri-only header window-control
  pill/resize handles, recurring tasks with weekday picker, future-dated
  one-off quick-add, daily notes, keyboard accessibility, PWA assets.

Read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and ADRs
[0001](docs/decisions/0001-architecture.md),
[0002](docs/decisions/0002-m1-task-panel-layout.md),
[0003](docs/decisions/0003-m2-day-panel-notes-accessibility.md),
[0004](docs/decisions/0004-adaptive-heat-and-routine-consistency.md),
[0005](docs/decisions/0005-m3-server-api-auth-pwa.md),
[0006](docs/decisions/0006-heatmap-auto-fit-size-toggle.md),
[0007](docs/decisions/0007-layout-state-persistence.md),
[0008](docs/decisions/0008-custom-desktop-widget-frame.md) for the full
picture and trade-offs.

## Quick start

**Prerequisites:** Node.js ≥ 20.19, npm ≥ 10, Rust ≥ 1.92 with Cargo. On Windows
you also need Visual Studio Build Tools (C++ workload) and WebView2; on Linux,
Tauri's WebKitGTK packages. See [`docs/development.md`](docs/development.md).

```bash
npm install

# Run the standalone desktop app (Tauri dev; launches Vite + the Rust shell)
npm run dev:desktop

# Or try the UI alone in a browser (in-memory demo, clearly labelled)
npm run dev:ui
# explicit demo in any dev build: append ?demo=1

# Build the shared UI + run the self-hosted server (serves /api/v1 + PWA assets)
npm run build:ui
npm run server
# → http://127.0.0.1:4173  (health: /api/v1/health)

# Phone / LAN / remote access requires a token (and HTTPS/VPN for PWA install):
# TABULAR_AUTH_TOKEN="$(openssl rand -hex 32)" TABULAR_BIND=0.0.0.0:4173 npm run server
# Read docs/hosting.md first — recommends loopback + HTTPS reverse proxy/Tailscale.

# Fast embedded-UI desktop build without installers
npm run tauri --workspace @tabular/desktop -- build --debug --no-bundle
```

Run every check before committing:

```bash
npm run check
# = UI lint + typecheck + Vitest (115 tests across 11 files; includes 4 axe-core scans) + production build
#   + cargo fmt --check + cargo clippy -D warnings + cargo test --workspace
#   (64 core + 5 desktop + 13 server unit tests, 3 doctests)
```

Current production UI build: **90.40 KB gzip JS / 6.77 KB gzip CSS / 0.49 KB
gzip HTML** (budgets: 100 KB JS / 20 KB CSS). The header brand is just the
tiled logo mark + single-line "Tabular" title, vertically centered. Desktop data lives in
`%APPDATA%\com.tabular.desktop\tabular.db` on Windows or
`~/.local/share/com.tabular.desktop/tabular.db` on Linux. Server data lives at
`TABULAR_DB_PATH` (default `tabular.db` in the server working directory). Local
databases are never committed.

## Repository map

| Path | What lives there |
| --- | --- |
| `deepseek.md` | Operating rules every contributor and agent reads first |
| `apps/ui/` | Shared React UI: adaptive keyboard heatmap, `TaskBackend` adapters (Tauri/HTTP/demo), token gate, Day panel, Tasks consistency board, note editor, rollover, PWA assets, tests |
| `apps/desktop/` | Tauri 2 shell (`src-tauri/`): state, task/note/routine commands, window config, CSP, icons |
| `crates/core/` | Domain models, adaptive heat scoring, validation, SQLite storage + migrations 0001/0002/0003 + task/note/routine repos |
| `crates/server/` | Axum `/api/v1` API, token auth/rate limit/Origin guard, security headers, static UI/PWA hosting, integration tests |
| `docs/` | Architecture, roadmap, UX, hosting guide, development guide, skills, ADRs, handoff, reviews |
| `.opencode/skills/` | Repo-scoped agent skills (indexed in `docs/skills.md`) |
| `.github/workflows/ci.yml` | CI definition for UI + Rust checks (not yet run on GitHub) |

## Documentation

- [`deepseek.md`](deepseek.md) — non-negotiable working rules (read every turn)
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — components, data flow, data model, API/auth/PWA flow
- [`docs/roadmap.md`](docs/roadmap.md) — M0–M3 + M2.5/M3.5/M3.6/M3.7 done; M3.8 exports next, then M4 sync (ADR 0011), M5–M6 approved
- [`docs/hosting.md`](docs/hosting.md) — running the server for phone/web: token, systemd, Windows Task Scheduler, HTTPS reverse proxy/VPN, backups, phone install
- [`docs/decisions/0004-adaptive-heat-and-routine-consistency.md`](docs/decisions/0004-adaptive-heat-and-routine-consistency.md) — adaptive heat scale + daily routine consistency grids
- [`docs/decisions/0005-m3-server-api-auth-pwa.md`](docs/decisions/0005-m3-server-api-auth-pwa.md) — server API/auth/security/PWA decisions
- [`docs/decisions/0006-heatmap-auto-fit-size-toggle.md`](docs/decisions/0006-heatmap-auto-fit-size-toggle.md) — auto-fit square-cell heatmap + Large/Compact toggle/window behavior
- [`docs/decisions/0007-layout-state-persistence.md`](docs/decisions/0007-layout-state-persistence.md) — remembering Large/Compact + Today panel layout across launches
- [`docs/decisions/0008-custom-desktop-widget-frame.md`](docs/decisions/0008-custom-desktop-widget-frame.md) — frameless rounded desktop widget frame, header-integrated controls, card styling (amended after owner follow-up)
- [`docs/decisions/0009-day-specific-scheduled-tasks-and-heatmap-markers.md`](docs/decisions/0009-day-specific-scheduled-tasks-and-heatmap-markers.md) — weekday recurring routines, future one-off task dates, accessible heatmap schedule markers
- [`docs/decisions/0010-task-day-export-and-year-overview.md`](docs/decisions/0010-task-day-export-and-year-overview.md) — approved M3.8 click-to-export task/day notes + printable HTML year overview plan (no drag-out/PDF dependency)
- [`docs/ux.md`](docs/ux.md) — layout, heatmap rules, Tasks tab, token gate, palette + CVD check, accessibility
- [`docs/development.md`](docs/development.md) — setup, commands, how to extend, smoke checklists
- [`docs/skills.md`](docs/skills.md) — repo-scoped agent skills registry
- [`docs/HANDOFF.md`](docs/HANDOFF.md) — current state, verification, next step
- [`docs/reviews/2026-12-18-m3-hosted-pwa-review.md`](docs/reviews/2026-12-18-m3-hosted-pwa-review.md) — senior review of M2.5 + M3
- [`docs/reviews/2026-12-19-heatmap-sizing-review.md`](docs/reviews/2026-12-19-heatmap-sizing-review.md) — senior review of M3.5 sizing/toggle follow-up
- [`docs/reviews/2026-12-19-layout-and-widget-frame-review.md`](docs/reviews/2026-12-19-layout-and-widget-frame-review.md) — senior review of M3.6 layout persistence + initial desktop widget frame
- [`docs/reviews/2026-12-19-frame-header-integration-review.md`](docs/reviews/2026-12-19-frame-header-integration-review.md) — follow-up senior review: header-integrated window controls, no notches, reclaimed geometry
- [`docs/reviews/2026-12-19-day-specific-scheduling-review.md`](docs/reviews/2026-12-19-day-specific-scheduling-review.md) — senior review of M3.7 weekday scheduling, future one-off task dates, schedule heatmap markers, and ADR 0010 export plan

## License

The owner confirmed Tabular will be **open source** on 2026-12-18. The specific
SPDX license (MIT recommended) and `LICENSE` file are still to be chosen; license
fields are intentionally omitted from manifests until then.
