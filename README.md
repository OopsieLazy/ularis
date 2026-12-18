# Tabular

**Small wins, one square at a time.**

Tabular is a local-first daily task tracker built around a GitHub-style
contribution heatmap. Finish a task, your day's square gets greener. Leave a
short note about the day, click any square to revisit it, and keep the whole
thing running in a compact desktop window. It is designed to be small, fast,
calm, and gently motivating — especially for people with ADHD.

> **Project status: Milestone 2 (Notes, heatmap depth & accessibility) complete
> — 2026-12-18.**
> The desktop app stores tasks and daily notes in local SQLite, draws real data
> on a keyboard-accessible heatmap, and ships a hideable Day panel (Today view,
> read-only day detail, and an autosaving daily note). **Milestone 3 — hosted
> web/PWA for phone — is next**: the server currently serves only `/api/v1/health`
> and static UI, with no task/note API or auth yet. Roadmap: M0/M1/M2 done;
> M3–M6 approved and not started. See [`docs/roadmap.md`](docs/roadmap.md).

![Tabular desktop app with the Day panel open beside the contribution heatmap](docs/assets/today-panel.png)

<p align="center">
  <img src="docs/assets/phone-view.png" width="300" alt="Tabular at 360 px phone width in the browser demo, showing the heatmap above the Today panel with a saved note preview" />
</p>

_The phone-width layout above is the shared UI running in the clearly badged
browser demo (in-memory data); the real hosted PWA + API arrive in Milestone 3._

## What works today

- **Standalone desktop app (Windows; Linux build target):** Tauri 2 window with
  an embedded local SQLite database. No browser tab and no server required.
  Opens at **1140 × 420** with the Day panel; hiding it returns to the compact
  **820 × 304** heatmap-only tracker.
- **Heatmap is the hero:**
  - 53/54 Sunday-first week columns, month + weekday labels, fixed five-step
    green scale, today ink ring, annual stats, and a green halo on a selected
    past day.
  - **Keyboard accessible:** the grid is one tab stop; ArrowLeft/Right move by
    week, ArrowUp/Down by day, Home/End jump to Jan 1/Dec 31, Enter/Space opens
    the focused day. Year boundaries clamp without scrolling the page.
  - **Custom tooltip** on hover and keyboard focus (weekday + full date + task
    count), replacing native `title`; flipping below top rows, clamped inside
    the card, hidden on blur/leave/scroll/selection.
- **Today view (right-hand Day panel):**
  - quick-add: type a task, press Enter (focus stays for the next one and is
    never disabled/blurred, even during a midnight reload);
  - check a task: today's square turns greener immediately (optimistic update
    with rollback + calm error banner if saving fails);
  - click a title to edit inline (Enter/Save, Escape cancels);
  - delete with a six-second **Undo** (soft delete + restore, same task ID);
  - closed days never reorder as tasks complete.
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
- **Phone-width/touch CSS:** at ≤ 920 px the panel stacks below the heatmap;
  coarse pointers get ~40–44 px targets and 16 px input text; at 360 px the page
  never scrolls horizontally and the heatmap scroller opens near today.
- **Local-first storage:** bundled SQLite, numbered migrations, UUIDv7 IDs, UTC
  timestamps, soft-delete tombstones for tasks and notes — sync-ready for M4.
- **Browser demo mode:** running the UI in a plain browser tab uses an in-memory
  backend clearly badged **"Demo · not saved"** (tasks and notes live only in
  the tab). Real data is never faked.
- **No telemetry, no accounts, no third-party analytics.**

## Architecture in one minute

```
apps/ui (React + TS + Vite)
   │  TaskBackend interface: tasks, summaries, daily notes, panel toggle
   ├─ Tauri window ──▶ tauriBackend (invoke) ──▶ apps/desktop commands ─┐
   ├─ plain browser ─▶ demoBackend (in-memory, "Demo · not saved")      │
   └─ future M3 ─────▶ httpBackend (fetch /api/v1) ──▶ crates/server ───┤
                                                                        ▼
                                          crates/core (domain, validation,
                                          SQLite migrations + task/note repos)
```

- **Core (`crates/core`):** all business rules and SQL. Fixed heat scoring
  (0, 1, 2–3, 4–5, 6+ completed tasks → levels 0–4), title/notes/daily-note
  validation, task CRUD, soft delete + restore, yearly summaries, daily-note
  UPSERT + clear/revive.
- **Desktop (`apps/desktop`, Tauri 2):** `Mutex<Database>` in managed state,
  thin commands returning sanitised errors, 1140 × 420 ↔ 820 × 304 window
  resizing, capability limited to `core:default`, strict production CSP.
- **Server (`crates/server`, Axum):** loopback-only on `127.0.0.1:4173`; serves
  `/api/v1/health` and the built UI with SPA fallback. Task/note endpoints,
  auth, and PWA assets arrive in M3.

Read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and ADRs
[0001](docs/decisions/0001-architecture.md),
[0002](docs/decisions/0002-m1-task-panel-layout.md),
[0003](docs/decisions/0003-m2-day-panel-notes-accessibility.md) for the full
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

# Build the shared UI, then run the self-hosted server (health + static UI for now)
npm run build:ui
npm run server
# → http://127.0.0.1:4173

# Fast embedded-UI desktop build without installers
npm run tauri --workspace @tabular/desktop -- build --debug --no-bundle
```

Run every check before committing:

```bash
npm run check
# = UI lint + typecheck + Vitest (66 tests; includes axe-core scans) + production build
#   + cargo fmt --check + cargo clippy -D warnings + cargo test --workspace
```

Current production UI build: **78.04 KB gzip JS / 4.31 KB gzip CSS** (budgets:
100 KB / 20 KB). Desktop data lives in `%APPDATA%\com.tabular.desktop\tabular.db`
on Windows or `~/.local/share/com.tabular.desktop/tabular.db` on Linux. Local
databases are never committed.

## Repository map

| Path | What lives there |
| --- | --- |
| `deepseek.md` | Operating rules every contributor and agent reads first |
| `apps/ui/` | Shared React UI: keyboard heatmap, `TaskBackend` adapters, Day panel, note editor, rollover, tests |
| `apps/desktop/` | Tauri 2 shell (`src-tauri/`): state, task/note commands, window config, CSP, icons |
| `crates/core/` | Domain models, heat scoring, validation, SQLite storage + migrations + task/note repos |
| `crates/server/` | Axum health API + static UI hosting (M3 adds the task/note API, auth, PWA) |
| `docs/` | Architecture, roadmap, UX, development guide, skills, ADRs, handoff, reviews |
| `.opencode/skills/` | Repo-scoped agent skills (indexed in `docs/skills.md`) |
| `.github/workflows/ci.yml` | CI definition for UI + Rust checks (not yet run on GitHub) |

## Documentation

- [`deepseek.md`](deepseek.md) — non-negotiable working rules (read every turn)
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — components, data flow, data model
- [`docs/roadmap.md`](docs/roadmap.md) — M0–M2 done; M3–M6 approved, not started
- [`docs/decisions/0003-m2-day-panel-notes-accessibility.md`](docs/decisions/0003-m2-day-panel-notes-accessibility.md) — M2 Day panel/notes/keyboard heatmap decisions
- [`docs/ux.md`](docs/ux.md) — layout, heatmap rules, keyboard model, palette + CVD check, accessibility
- [`docs/development.md`](docs/development.md) — setup, commands, how to extend, smoke checklist
- [`docs/skills.md`](docs/skills.md) — repo-scoped agent skills registry
- [`docs/HANDOFF.md`](docs/HANDOFF.md) — current state, verification, next step
- [`docs/reviews/2026-12-18-m2-notes-accessibility-review.md`](docs/reviews/2026-12-18-m2-notes-accessibility-review.md) — senior review of M2

## License

The owner confirmed Tabular will be **open source** on 2026-12-18. The specific
SPDX license (MIT recommended) and `LICENSE` file are still to be chosen; license
fields are intentionally omitted from manifests until then.
