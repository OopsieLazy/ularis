# Senior-developer review — Milestone 0 foundation

- **Date:** 2026-12-18
- **Reviewer perspective:** Senior developer seeing the diff fresh (correctness,
  security, performance, architecture, accessibility, maintainability, docs)
- **Scope:** everything in the bootstrap commit — rules/docs, Cargo + npm
  workspaces, `tabular-core`, `tabular-server`, Tauri shell, shared React UI,
  tests, CI definition
- **Verdict:** **Approved for the Milestone 0 skeleton.** All blocking findings
  found during build, verification, and review were fixed. No known blockers.

## 1. What was reviewed

- `deepseek.md`, `AGENTS.md`, `README.md`, `docs/ARCHITECTURE.md`,
  `docs/roadmap.md`, `docs/ux.md`, `docs/development.md`, ADR 0001/template.
- `crates/core`: models, heat scoring, migrations (SQL + runner), `Database`.
- `crates/server`: router layering, static SPA serving, config, tests.
- `apps/desktop`: Tauri config, CSP, capability, startup DB migration, icons.
- `apps/ui`: App shell, heatmap helpers/component, preview fixture, styles,
  tests, lint/TS/Vitest config.
- Build output: UI production build, full Rust workspace, Tauri no-bundle
  binary, live server, actual launched desktop window and screenshot.

## 2. Findings and resolutions

| # | Area | Finding | Severity | Resolution |
| --- | --- | --- | --- | --- |
| 1 | Correctness / portability | `Heatmap.tsx` and `heatmap.ts` differ only by case in one folder. TypeScript `TS1149` rejected it and imports resolved to the wrong module; would break on Windows/macOS. | **Blocker** | Renamed component to `ContributionHeatmap.tsx`; added a naming warning in docs/comments. |
| 2 | Server correctness | SPA fallback used `ServeDir::not_found_service(ServeFile::index)`, which forces the fallback response to HTTP 404. Client routes returned 404 in the test. | **Blocker** | Switched to `.fallback(ServeFile::index)` (HTTP 200) and documented why; test passes. |
| 3 | Rust warnings-as-errors | `Database.conn` was unread in non-test builds → `dead_code` would fail clippy with `-D warnings`. | High | Added public `Database::schema_version()` that reads the connection; tests now use it. |
| 4 | Cargo hygiene | Unused workspace dependency `http-body-util` and unused `workspace.package.authors` warnings. | Low | Removed both; lockfile refreshed by Cargo. |
| 5 | Product polish | Default preview showed "Today: 0 tasks done" and a grey today cell — discouraging first impression and unlike the intended tone. | Medium | Preview pins the highlighted day to 3 completions / level 2; test added. Still deterministic for all other days. |
| 6 | UX / compactness | 820 × 340 window left ~50 px of dead space below the card, against the "window = tab + headers" requirement. | Medium | Reduced default inner height to 304 px and re-verified in a real window capture. |
| 7 | UX / honesty | At ≤ 380 px the "Preview data" badge was hidden, which could make fake data look real on small phones. | High | Removed the hide rule; header now wraps so the badge stays visible. |
| 8 | Accessibility | `--faint #7a8b80` measured 3.60:1 on white for 9–10.5 px labels, below WCAG AA 4.5:1. | High | Darkened to `#687a6e` (4.57:1 on white); contrast table added to `docs/ux.md`. |
| 9 | Clean code | `.heatmap-cell:focus-visible` rule targeted non-focusable spans (dead CSS). | Low | Removed; keyboard day navigation is explicitly scoped to M2. |
| 10 | Legal hygiene | `license = "MIT"` was about to be set without owner approval. | Medium | Removed license fields; documented as an owner decision before release. |
| 11 | Lint config | Triple-slash Vitest reference triggered `@typescript-eslint/triple-slash-reference`; initial `@eslint/js` version did not exist and failed install. | Low | Removed the reference (import from `vitest/config` suffices); pinned `@eslint/js ^10.0.1`. |

## 3. Fresh-angle checklist

### Correctness
- Calendar math uses UTC-only pure date functions and avoids DST shifts;
  `toLocalIsoDate` reads local parts, avoiding the UTC off-by-one bug.
- 2026 lays out as 53 weeks with four leading blanks; 2028 is tested as a
  54-column year so no day is dropped.
- Heat levels are recomputed from counts in the preview builder, so inconsistent
  input cannot paint a wrong level.
- Migrations run inside a transaction with the `user_version` bump; repeated
  runs are no-ops; future schema versions are refused. Tests cover blank title
  rejection and valid inserts.
- Server `/api/*` unknown routes return JSON 404, never the SPA index. Verified
  by unit tests and a live smoke test.

### Security
- Server binds loopback only by default; no mutating endpoints exist yet, so
  there is no unauthenticated write surface in M0.
- Parameterised SQL is used everywhere data is passed (`rusqlite::params!`).
  The only formatted pragma value is a compile-time migration constant.
- Tauri capability grants only `core:default`; no fs/shell/network plugins.
- Production CSP restricts scripts to `'self'`; `style-src 'unsafe-inline'` is
  needed for inline grid styles and is acceptable while no user HTML is
  rendered. `devCsp` allows inline scripts only for Vite React Refresh.
- SQLite DB and env files are git-ignored. No secrets in repo.
- Follow-up (M3): auth before non-loopback binding, security headers, request
  limits, rate limiting.

### Performance
- UI production output: **70.51 KB gzip JS**, **2.15 KB gzip CSS** — within the
  100 KB / 20 KB budgets. No web fonts or chart libraries.
- Vite build completes in ~175 ms locally; Tauri binary contains the same
  static assets.
- Heatmap rendering is ~371 spans with memoised week/day computation; toggling
  data in M1 will only recompute the affected year, not re-fetch per cell.
- Follow-ups: measure cold/warm startup and idle memory at M6 (and spot-check in
  M1) against the budgets in `deepseek.md` §5.

### Architecture
- Core owns domain rules and SQL; shells contain only transport/startup wiring.
- Sync-readiness (UUIDv7 IDs, UTC timestamps, `updated_at`, `deleted_at`,
  updated_at index) is in migration 0001 without claiming sync is implemented.
- Server and desktop share the same core crate and UI build; no forked logic.
- Fixed heat thresholds are documented in both Rust and TS with Rust
  authoritative and the TS copy flagged as preview-only (removed as source of
  truth in M1).

### Accessibility / UX
- Heatmap has a single descriptive screen-reader caption; decorative cells are
  hidden, avoiding 365 tab stops. Native tooltips work for mouse users.
- Controls are real buttons with labels, focus rings, hover/active/disabled
  states, and keyboard operation.
- Header/legend/heatmap verified visually in the actual Tauri window at 820 ×
  304; today ring sits on a green cell; footer gives positive feedback.
- **Non-blocking, planned:** per-day keyboard exploration and custom focus
  tooltips (M2); touch-target sizing and scroll-to-current-week on phones (M2/M3);
  colour-blind simulation audit (M2).

### Maintainability / docs
- Pure helper tests (heatmap calendar/scoring) and server tests are focused and
  readable; comments explain the "why" (e.g., why `.fallback` instead of
  `not_found_service`, why filenames avoid case collisions).
- Docs cover architecture, data invariants, UX tokens, setup, troubleshooting,
  extension recipes, handoff, and roadmap. ADR 0001 records alternatives.
- Non-blocking: CI workflow is defined but not yet observed running remotely.

## 4. Verification evidence

| Check | Result |
| --- | --- |
| `npm run lint` | Pass, 0 warnings/errors |
| `npm run typecheck` | Pass (`tsc -b`) |
| `npm run test:ui` | 3 files, **22 tests passed** |
| `npm run build:ui` | Pass; JS 70.51 KB gzip, CSS 2.15 KB gzip |
| `cargo fmt --all --check` | Pass |
| `cargo clippy --workspace --all-targets -- -D warnings` | Pass |
| `cargo test --workspace` | Pass: 14 core + 3 server + 1 doctest (desktop has 0 tests) |
| Tauri `build --debug --no-bundle` | Pass; `target/debug/tabular-desktop.exe` built |
| Launch desktop binary | Window title "Tabular", outer 836 × 343 px (820 × 304 client + frame), DB created and migrated at `%APPDATA%\com.tabular.desktop\tabular.db`; screenshot captured |
| Live server smoke | `/api/v1/health` 200 JSON, `/` 200 HTML, SPA route 200, `/api/v1/nope` 404 JSON, DB file created |
| CI workflow | Not run on GitHub yet |

## 5. Residual risks / follow-ups (all non-blocking for M0)

1. **Preview data must be removed in M1.** It is clearly labelled and isolated
   in `apps/ui/src/data/preview.ts`; roadmap M1 exit criteria forbid shipping it.
2. **No real task UI yet.** Expected for a skeleton; M1 is the next value step.
3. **Static fallback returns index.html for missing asset paths** (common SPA
   trade-off). Revisit in M3 if asset 404 accuracy matters.
4. **Server defaults are working-directory relative.** Fine for dev from repo
   root; service docs must require explicit env vars (documented).
5. **SQLite journal mode is default rollback, not WAL.** Decide in M3 when
   concurrent server access is designed.
6. **Installer generation is not verified.** Only `--no-bundle` was verified;
   NSIS/MSI/Linux packaging is M4.
7. **Roadmap M1–M6 and project license await owner approval.**
