# Tabular

**Small wins, one square at a time.**

Tabular is a local-first daily task tracker built around a GitHub-style
contribution heatmap. Finish a task, your day's square gets greener. It is meant
to be small, fast, calm, and always running in the corner of your desktop —
especially for people with ADHD who want gentle momentum instead of another
noisy to-do list.

> **Project status: Milestone 0 (Foundation) complete.** The repo, architecture,
> shared core, server, desktop shell, and the compact heatmap UI are in place and
> verified. The heatmap currently shows clearly labelled **preview data**; real
> task persistence arrives in Milestone 1. Roadmap M1–M6 is a draft awaiting
> owner approval — see [`docs/roadmap.md`](docs/roadmap.md).

![Tabular desktop skeleton showing the compact contribution heatmap with preview data](docs/assets/skeleton-preview.png)

## What is being built

- **Desktop app (Windows / Linux):** standalone Tauri 2 window (820 × 304 px at
  rest) with an embedded local SQLite database. No browser tab, no server
  required.
- **Shared UI:** one React + TypeScript heatmap app embedded in the desktop
  binary and served by the hosted web/PWA version.
- **Self-hosted server (Linux / Windows):** a small Rust/Axum process that hosts
  the same UI for phones as an installable PWA, with a JSON API.
- **Phone:** responsive web/PWA first; native wrappers are deferred until real
  usage justifies them.
- **Sync:** client-generated UUIDs, UTC timestamps, and soft deletes are already
  in the schema; the sync protocol is planned for Milestone 4.
- **No telemetry, no accounts, no third-party analytics.** Data stays on
  hardware you control.

## Architecture in one minute

```
apps/ui (React + TS + Vite) ── built once ──┬──▶ embedded in apps/desktop (Tauri 2)
                                            └──▶ served by crates/server (Axum)
crates/core (domain + SQLite + migrations) ◀── used by both shells
```

- **Core:** bundled SQLite via `rusqlite`, numbered migrations, fixed heat
  scoring (0, 1, 2–3, 4–5, 6+ completed tasks → green levels 0–4).
- **Desktop:** opens `tabular.db` in the OS app-data folder at startup; Tauri
  capabilities limited to `core:default`.
- **Server:** loopback-only in M0 (`127.0.0.1:4173`), serves `/api/v1/health`
  and the built UI; auth is required before any LAN exposure in Milestone 3.

Read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and
[`docs/decisions/0001-architecture.md`](docs/decisions/0001-architecture.md) for
the full picture and trade-offs.

## Quick start

**Prerequisites:** Node.js ≥ 20.19, npm ≥ 10, Rust ≥ 1.92 with Cargo. On Windows
you also need Visual Studio Build Tools (C++ workload) and WebView2; on Linux,
Tauri's WebKitGTK packages. See [`docs/development.md`](docs/development.md) for
details and troubleshooting.

```bash
npm install

# Build the shared UI and run it in a browser (preview data)
npm run dev:ui

# Run the standalone desktop app (Tauri dev; launches Vite + the Rust shell)
npm run dev:desktop

# Run the self-hosted server (requires `npm run build:ui` first for UI hosting)
npm run build:ui
npm run server
# → http://127.0.0.1:4173
```

Run every check before committing:

```bash
npm run check
# = UI lint + typecheck + Vitest + production build
#   + cargo fmt --check + cargo clippy -D warnings + cargo test --workspace
```

## Repository map

| Path | What lives there |
| --- | --- |
| `deepseek.md` | Operating rules every contributor and agent reads first |
| `apps/ui/` | Shared React UI, heatmap feature, styles, UI tests |
| `apps/desktop/` | Tauri 2 shell (`src-tauri/`), window config, CSP, icons |
| `crates/core/` | Domain models, heat scoring, SQLite storage + migrations |
| `crates/server/` | Axum health API + static UI hosting |
| `docs/` | Architecture, roadmap, UX, development guide, ADRs, handoff, reviews |
| `.github/workflows/ci.yml` | CI definition for UI + Rust checks (not yet run on GitHub) |

## Documentation

- [`deepseek.md`](deepseek.md) — non-negotiable working rules (read every turn)
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — components, data flow, data model
- [`docs/roadmap.md`](docs/roadmap.md) — M0 done; M1–M6 proposed
- [`docs/decisions/0001-architecture.md`](docs/decisions/0001-architecture.md) — why this stack
- [`docs/ux.md`](docs/ux.md) — layout, heatmap rules, palette, accessibility
- [`docs/development.md`](docs/development.md) — setup, commands, how to extend
- [`docs/HANDOFF.md`](docs/HANDOFF.md) — current state, verification, next step
- [`docs/reviews/2026-12-18-foundation-review.md`](docs/reviews/2026-12-18-foundation-review.md) — senior review of M0

## License

No license has been chosen yet. The owner must pick one before public release;
license fields are intentionally omitted from package and Cargo manifests.
