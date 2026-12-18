# Tabular

**Small wins, one square at a time.**

Tabular is a local-first daily task tracker built around a GitHub-style
contribution heatmap. Finish a task, your day's square gets greener. It is meant
to be small, fast, calm, and always running in the corner of your desktop —
especially for people with ADHD who want gentle momentum instead of another
noisy to-do list.

> **Project status: Milestone 1 (Offline daily loop) complete — 2026-12-18.**
> The desktop app now stores real tasks in local SQLite, draws them on the
> heatmap, and ships the hideable right-hand **Today** panel. Milestone 2
> (notes, keyboard-accessible heatmap days, midnight rollover) is the next
> proposed milestone — see [`docs/roadmap.md`](docs/roadmap.md). The hosted
> web/PWA (M3) and sync (M4) are approved but not built yet; the server
> currently serves only the health endpoint and static UI.

![Tabular desktop app with the Today panel open next to the contribution heatmap](docs/assets/today-panel.png)

_With Today hidden, the window returns to the compact heatmap-only size (820 × 304):_

![Tabular compact heatmap-only window](docs/assets/compact-heatmap.png)

## What works today

- **Standalone desktop app (Windows; Linux build target):** Tauri 2 window with
  an embedded local SQLite database. No browser tab and no server required.
- **Heatmap is the hero:** 53/54 Sunday-first week columns, month + weekday
  labels, fixed five-step green scale, today ring, hover tooltips, annual stats.
- **Today panel (right, toggleable):**
  - quick-add: type a task, press Enter (focus stays for the next one);
  - check a task: today's square turns greener immediately (optimistic update,
    rolled back with a calm error if saving fails);
  - click a title to edit inline (Enter/Save, Escape cancels);
  - delete with a six-second **Undo** (soft delete + restore, same task ID);
  - hide the panel from the header or its close button — the window shrinks to
    the heatmap-only size and widens again when reopened.
- **Local-first storage:** bundled SQLite, numbered migrations, UUIDv7 IDs, UTC
  timestamps, soft-delete tombstones — sync-ready foundations for M4.
- **Browser demo mode:** running the UI in a plain browser tab uses an in-memory
  backend clearly badged **"Demo · not saved"**. Real data is never faked.
- **Shared UI:** one React + TypeScript build is embedded in the desktop binary
  and will be served by the self-hosted server for phones (PWA, M3).
- **No telemetry, no accounts, no third-party analytics.**

## Architecture in one minute

```
apps/ui (React + TS + Vite)
   │  TaskBackend interface
   ├─ Tauri window ──▶ tauriBackend (invoke) ──▶ apps/desktop commands ─┐
   ├─ plain browser ─▶ demoBackend (in-memory, "Demo · not saved")      │
   └─ future M3 ─────▶ httpBackend (fetch /api/v1) ──▶ crates/server ───┤
                                                                        ▼
                                          crates/core (domain, validation,
                                          SQLite migrations + task repository)
```

- **Core (`crates/core`):** all business rules and SQL. Fixed heat scoring
  (0, 1, 2–3, 4–5, 6+ completed tasks → levels 0–4), title/notes validation,
  task CRUD, soft delete + restore, yearly summaries.
- **Desktop (`apps/desktop`, Tauri 2):** `Mutex<Database>` in managed state,
  thin commands returning sanitised errors, window resizing for the Today panel,
  capability limited to `core:default`, strict production CSP.
- **Server (`crates/server`, Axum):** loopback-only on `127.0.0.1:4173`; serves
  `/api/v1/health` and the built UI with SPA fallback. Task endpoints, auth, and
  PWA assets arrive in M3.

Read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), ADR
[0001](docs/decisions/0001-architecture.md), and ADR
[0002](docs/decisions/0002-m1-task-panel-layout.md) for the full picture.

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
# = UI lint + typecheck + Vitest (29 tests) + production build
#   + cargo fmt --check + cargo clippy -D warnings + cargo test --workspace
```

Desktop data lives in `%APPDATA%\com.tabular.desktop\tabular.db` on Windows or
`~/.local/share/com.tabular.desktop/tabular.db` on Linux. Local databases are
never committed.

## Repository map

| Path | What lives there |
| --- | --- |
| `deepseek.md` | Operating rules every contributor and agent reads first |
| `apps/ui/` | Shared React UI: heatmap, `TaskBackend` adapters, Today panel, tests |
| `apps/desktop/` | Tauri 2 shell (`src-tauri/`): state, task commands, window config, CSP, icons |
| `crates/core/` | Domain models, heat scoring, validation, SQLite storage + migrations |
| `crates/server/` | Axum health API + static UI hosting |
| `docs/` | Architecture, roadmap, UX, development guide, skills, ADRs, handoff, reviews |
| `.opencode/skills/` | Repo-scoped agent skills (indexed in `docs/skills.md`) |
| `.github/workflows/ci.yml` | CI definition for UI + Rust checks (not yet run on GitHub) |

## Documentation

- [`deepseek.md`](deepseek.md) — non-negotiable working rules (read every turn)
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — components, data flow, data model
- [`docs/roadmap.md`](docs/roadmap.md) — M0/M1 done; M2–M6 approved, not started
- [`docs/decisions/0001-architecture.md`](docs/decisions/0001-architecture.md) — why this stack
- [`docs/decisions/0002-m1-task-panel-layout.md`](docs/decisions/0002-m1-task-panel-layout.md) — right-hand Today panel
- [`docs/ux.md`](docs/ux.md) — layout, heatmap rules, palette, accessibility
- [`docs/development.md`](docs/development.md) — setup, commands, how to extend
- [`docs/skills.md`](docs/skills.md) — repo-scoped agent skills registry
- [`docs/HANDOFF.md`](docs/HANDOFF.md) — current state, verification, next step
- [`docs/reviews/2026-12-18-m1-offline-daily-loop.md`](docs/reviews/2026-12-18-m1-offline-daily-loop.md) — senior review of M1

## License

The owner confirmed Tabular will be **open source** on 2026-12-18. The specific
SPDX license (MIT recommended) and `LICENSE` file are still to be chosen; license
fields are intentionally omitted from manifests until then.
