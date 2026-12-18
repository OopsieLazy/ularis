# ADR 0001 — Local-first Tauri desktop + shared React UI + Axum host

- **Status:** Accepted for the Milestone 0 skeleton (2026-12-18)
- **Deciders:** Owner (bootstrap request: "decide on architecture, create git
  repo, build file system/specific folders, and outline a skeleton"), Agent
- **Related:** `docs/ARCHITECTURE.md`, `docs/roadmap.md` (M0–M6), ADR 0002

> **Amendment 2026-12-18:** The owner approved roadmap M1–M6 and elevated Sync
> from Milestone 5 to **Milestone 4** (Packaging becomes M5, Hardening M6).
> References below to "Milestone 5" for sync now mean Milestone 4; the technical
> decision is unchanged. The owner also confirmed open-source intent (SPDX
> license still to be selected) and approved the M1 right-hand task panel
> (ADR 0002).

## Context

Tabular is a compact daily-task tracker built around a GitHub-style
contribution heatmap. The owner's requirements:

- small, fast to start, minimal UI whose window is essentially the heatmap plus
  a few headers/buttons;
- runs standalone on **Windows** (and **Linux** is desirable), not just a
  browser tab;
- also usable on a **phone**, either via hosting on a Linux/Windows PC or as a
  desktop app with a Linux-hosted backend;
- local-first, calm, ADHD-friendly, and simple enough to keep for years.

The bootstrap environment has Node 20.20, npm 10.8, Rust 1.100 (MSVC build tools
detected), Python 3.14, and WebView2. No Flutter, Docker, pnpm, or bun.

## Decision

Use a **single repository with three runtimes sharing one UI and one core**:

1. **UI:** React 19 + TypeScript 6 + Vite 8, plain CSS, no UI framework. One
   build (`apps/ui/dist`) is embedded in the desktop app and served by the
   server. This minimises runtime size and keeps a single visual codebase for
   desktop and phone.
2. **Desktop:** **Tauri 2** (Rust shell, system WebView) for Windows and Linux.
   It produces a small native binary, starts quickly, works offline, and can
   later target mobile if the PWA is not enough. Its only permissions are core
   window permissions.
3. **Core:** a shared Rust crate (`tabular-core`) owning domain types, fixed
   heat scoring, validation, and SQLite storage (bundled SQLite, numbered
   migrations, `PRAGMA user_version`). Both shells depend on it.
4. **Server:** **Axum** (`tabular-server`) hosting the built UI and `/api/v1/*`
   for phone/web use, with SQLite in the same schema. Loopback-only in M0;
   authentication is mandatory before non-loopback exposure in M3.
5. **Phone (v1):** an installable, offline-capable **PWA** served by the
   self-hosted backend. Native mobile wrappers are deferred until the PWA has
   been used in practice.
6. **Sync-readiness now, sync later:** client-generated UUIDv7 IDs, UTC
   ISO-8601 timestamps, soft deletes (`deleted_at`), and `updated_at` indexes
   are in the first migration. Actual sync protocol/auth/conflicts are deferred
   to Milestone 4 (elevated from M5 on 2026-12-18) with their own ADR. The
   desktop remains fully functional without a server.

Key technical choices inside that structure:

- SQLite via `rusqlite` with the `bundled` feature for reproducible builds on
  Windows and Linux.
- Fixed heat thresholds (0, 1, 2–3, 4–5, 6+) rather than relative daily
  normalisation, so adding a future productive day never makes past days look
  worse.
- Local calendar dates (`YYYY-MM-DD`) for day ownership, UTC timestamps only for
  audit/sync.
- npm workspaces for JS packages, a Cargo workspace for Rust crates, and root
  scripts (`npm run check`, `npm run dev:desktop`, `npm run server`) so a
  newcomer has one entry point.

## Options considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| Electron + React + Node server | Huge ecosystem; all JS | 100 MB+ bundles, slow cold start, high memory; contradicts "small, fast, start fast" | Fails the core product constraints |
| Pure PWA hosted on a PC for everything | One codebase, no installers | Not a standalone app; offline window/tray experience weaker; owner explicitly wants more than a browser tab | Rejected as the only form; PWA is kept for phone |
| Flutter desktop + mobile | Truly native mobile and desktop, custom painting | Heavy toolchain not present here; web hosting story awkward; Dart splits from Rust/Axum backend | Higher risk and tooling cost for a tiny heatmap app |
| egui / Slint native Rust GUI | Single language, tiny binary | Styling and mobile/web reuse are weaker; custom polished heatmap/animations take longer; phone story poor | Tauri gives native shell plus web UI reuse |
| Tauri 2 + local-only SQLite, server added much later | Simplest first version | Phone requirement would force a rewrite of storage/API boundaries | Sync-ready schema and shared core added now at low cost |
| Next.js/Tailwind/component library | Fast to scaffold | Larger runtime/bundle and generic look; heatmap is simple CSS; offline/server embedding harder | Plain React + CSS is smaller and fully controlled |

## Consequences

**Positive**

- One UI, one heatmap implementation, one set of domain rules for desktop and
  phone.
- Small footprint targets are realistic: M0 UI is ~70.5 KB gzipped JS and
  ~2.2 KB gzipped CSS; Tauri avoids bundling a browser engine.
- Offline-first desktop is independent of server availability and sync.
- SQLite files are portable and easy to back up.
- The server can be hosted on a Linux PC, Windows PC, or small home server
  without containers.

**Negative / trade-offs**

- Two runtimes (Rust and TypeScript) and two shells (Tauri commands vs HTTP)
  require a thin transport abstraction in the UI later.
- Tauri on Linux needs WebKitGTK and related development packages; Windows uses
  WebView2 (present on supported Windows versions).
- Mobile v1 is a PWA, not an App Store/Play Store app; home-screen install and
  background behaviour are more limited than native.
- Shared `tabular-core` is compiled into both binaries; strict versioning is
  needed once schema migrations ship (newer schema is refused, not downgraded).
- No server auth exists yet by design; exposing it requires Milestone 3 work.

**Follow-ups**

- ~~Owner approval of roadmap M1–M6~~ — approved v0.2 on 2026-12-18.
- Milestone 1: repository/service layer in core, Tauri managed state and
  commands, remove preview fixture, build the approved right-hand Today panel
  (ADR 0002).
- Milestone 3: auth ADR, PWA assets, security headers, non-loopback binding
  safeguards.
- Milestone 4: sync ADR (elevated priority).
- Owner decisions still open: specific open-source SPDX license (MIT
  recommended), native mobile wrapper appetite after the PWA exists.

**Revisit when**

- Phone usage shows the PWA is insufficient (e.g., needs reliable background
  reminders or app-store distribution), or
- server hosting requirements outgrow a single-process Axum + SQLite setup
  (unlikely for personal use), or
- startup/memory measurements approach budgets and require trimming React or
  the Tauri configuration.

## Verification

- M0 checks passed on 2026-12-18: UI lint, typecheck, 22 tests, production build;
  `cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings`,
  `cargo test --workspace` (14 core + 3 server + 1 doctest); live server smoke
  test; Tauri `build --debug --no-bundle`; desktop binary launched, created its
  SQLite database, and rendered the compact heatmap window. (The M0 preview
  screenshot was replaced after M1 by `docs/assets/today-panel.png` and
  `docs/assets/compact-heatmap.png`.)
- M1 checks passed on 2026-12-18: 29 UI tests, 33 core + 5 desktop + 3 server
  unit tests + 2 doctests; live desktop smoke confirmed task persistence and
  the 1140 × 340 ↔ 820 × 304 panel resize (see
  `docs/reviews/2026-12-18-m1-offline-daily-loop.md`).
- Future checkpoints: M2 notes/a11y, M3 measured PWA performance, M4 sync
  convergence tests.
