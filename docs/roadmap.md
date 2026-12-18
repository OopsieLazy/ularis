# Roadmap

> **Status:** Approved v0.2 by the owner on 2026-12-18 (prompt: "1. approved
> ... 4. should be a priority for daily use early on, but decide as the build
> needs. 5. opensource. Continue."). Per `deepseek.md` §3, only the owner can
> approve, reorder, remove, or add milestones; the agent may propose changes.
>
> Owner-directed revision in v0.2: **Sync moved up from M5 to M4** so desktop
> and phone can share daily-use data soon after the hosted web/PWA exists.
> Packaging and hardening shift to M5 and M6. The M1 right-hand task panel was
> also approved (see ADR 0002).
>
> Status values: `Done`, `In progress`, `Approved` (not started yet), `Blocked`.

## Summary

| # | Milestone | Outcome | Status |
| --- | --- | --- | --- |
| M0 | Foundation | Repo, rules, architecture, compiling skeleton, heatmap preview | **Done** (2026-12-18) |
| M1 | Offline daily loop | Real tasks, local storage, live heatmap, quick-add, right-hand Today panel | **Done** (2026-12-18) |
| M2 | Notes, heatmap depth & accessibility | Day notes, keyboard/screen-reader day exploration, day detail, polish | **In progress** |
| M3 | Hosted web/PWA for phone | Self-hosted server API + installable mobile web app, safely exposed | Approved |
| M4 | Sync | Desktop and server stay in sync with conflict-safe merge (elevated priority) | Approved |
| M5 | Packaging & installers | Windows and Linux desktop installers built repeatably | Approved |
| M6 | Hardening & v1.0 | Budgets verified, backups/export, security & a11y audits | Approved |

---

## M0 — Foundation ✅ Done (2026-12-18)

**Goal:** a clean, documented, verified starting point with the heatmap visual
language proven in a real Tauri window.

- [x] `deepseek.md` operating rules, `AGENTS.md` pointer, ADR + ADR template.
- [x] Git repository on `main`, `.gitignore`, `.gitattributes`, `.editorconfig`.
- [x] npm workspaces (`apps/ui`, `apps/desktop`) + Cargo workspace
      (`crates/core`, `crates/server`, `apps/desktop/src-tauri`).
- [x] `tabular-core`: domain models, fixed heat scoring, SQLite connection +
      first migration (`tasks`, `day_notes`), unit tests.
- [x] `tabular-server`: Axum health endpoint, `/api` JSON 404, SPA static
      hosting, startup DB migration, tests.
- [x] Tauri desktop shell: compact window, app-data SQLite startup, CSP,
      minimal capabilities, generated icons, production build verified with
      `--no-bundle`.
- [x] Shared React UI: polished compact heatmap shell with year navigation,
      legend, accessible caption, preview data clearly labelled.
- [x] CI workflow definition (runs on GitHub; not yet exercised remotely).
- [x] Architecture, UX, development, handoff, and senior-review docs.
- [x] Verification: UI lint/typecheck/22 tests/build; Rust fmt/clippy/tests (14
      core + 3 server + 1 doctest); live server smoke test; desktop binary
      launch + screenshot.

**Deferred by design (tracked in later milestones):** real task persistence,
keyboard-accessible heatmap cells, PWA/service worker, auth, sync, installers.

---

## M1 — Offline daily loop ✅ Done (2026-12-18)

**Goal:** the desktop app becomes genuinely useful offline: add a task, finish
it, see the square turn greener, and still have it there after restart.

**Owner-approved layout (ADR 0002, implemented)**

- **"Today" task-list panel on the right**, open by default, with a header
  toggle and a close button on the panel.
- Open: desktop window **1140 × 340**; hidden: returns to **820 × 304**
  heatmap-only size. Heatmap stays the hero on the left.
- Below 920 px the panel stacks under the heatmap and the page scrolls.

**Delivered**

- [x] Core: `create_task`, `list_tasks(date)`, `toggle_task`, `update_task`,
      `delete_task` (soft), `restore_task` (undo), `list_day_summaries(year)`
      (grouped SQL); trimmed 1–200 char titles via shared `validation` module;
      optional notes ≤ 4000 chars; UUIDv7 IDs; millisecond-consistent UTC
      timestamps; corrupt stored data reported as `CoreError::CorruptData`.
- [x] Core tests: 33 unit + 2 doctests, including file-backed persistence across
      reopen and a toggle walk through levels 1→2→3→4 and back.
- [x] Desktop: `Mutex<Database>` in Tauri state; thin commands for every core
      operation plus `set_task_panel_open` window resizing; structured,
      sanitised `CommandError`; 5 desktop tests.
- [x] UI: typed `TaskBackend` with Tauri IPC adapter + clearly badged in-memory
      browser demo ("Demo · not saved"); preview fixture and "Preview data" badge
      deleted; quick-add with Enter (focus stays in the input); Today panel with
      checkbox, inline edit (Enter/Save, Escape cancels), delete + 6-second Undo;
      optimistic toggle with rollback + error banner; live heatmap recolouring
      for today; year navigation; header Today toggle.
- [x] UI tests: 29 passing (13 heatmap helpers, 6 demo/error backend, 10 App
      integration covering add/toggle through levels 1–4/edit/cancel/delete/undo/
      optimistic rollback/panel toggle/year navigation/error banner).
- [x] Docs & screenshots updated: `docs/assets/today-panel.png`,
      `docs/assets/compact-heatmap.png`, architecture, UX, development guide,
      handoff, senior review `docs/reviews/2026-12-18-m1-offline-daily-loop.md`.
- [x] Verification: `npm run check` passes; UI build 74.29 KB gzip JS / 3.36 KB
      gzip CSS (budgets 100 KB / 20 KB); Tauri `build --debug --no-bundle`
      succeeds; live desktop smoke added two tasks via keyboard, completed one
      (green today square, footer "1 of 2 tasks done"), hid the panel (window
      shrank to 820 × 304 inner), reopened it (1140 × 340 inner), and confirmed
      both tasks + completion state survived a relaunch.
- [x] Senior review completed; findings fixed (timestamp precision mismatch,
      focus loss on add, keyed async loading for the React hooks lint rule,
      delete-while-editing edge case).

**Not exercised natively in the smoke run** (covered by unit/UI tests, listed
in the handoff): inline edit, delete + Undo, and year navigation inside the
Tauri webview. Linux runtime is still unverified.

**Explicitly out of scope (carried to M2+):** notes UI, server task endpoints,
sync, installers, midnight rollover, keyboard-accessible heatmap cells.

---

## M2 — Notes, heatmap depth & accessibility (In progress)

**Goal:** make the heatmap a complete daily-reflection surface that works for
everyone, not just a static year picture.

**Scope**

- Day notes: open a day's note from the heatmap/day detail, type freely,
  autosave locally, soft-delete when cleared; `day_notes` table already exists.
- Day detail: selecting a square (click or keyboard) shows that day's tasks,
  note, and count without leaving the compact window.
- Heatmap polish: hover/focus tooltip component (replacing native `title` only),
  roving-tabindex or equivalent keyboard navigation across days, screen-reader
  instructions, clear focus styles, colour-blind verification of the green
  scale, month labels on edge cases (53/54 weeks, leap years).
- Lifecycle: local midnight rollover updates "today" in a window left open,
  without losing focus; ignore duplicate day-change events.
- Responsive polish: phone-width layout reviewed at 360 px; heatmap scroll
  initialises near the current week on narrow screens; document behaviour.

**Exit criteria**

- A note written on a day survives restart and is reachable with keyboard only.
- Axe/manual keyboard pass on the UI with no critical issues; documented
  contrast ratios for palette levels used to convey state (labels also present).
- Tests cover note CRUD, day selection, midnight rollover helper, and 54-week
  layout.
- Senior review passes; docs updated.

---

## M3 — Hosted web/PWA for phone (Approved - not started)

**Goal:** run one small server on a Linux PC (or Windows PC) and use Tabular from
a phone as an installable web app, without exposing data to the public internet.

**Phone approach (confirmed):** the v1 phone experience is the installable PWA
served by the self-hosted backend. The owner confirmed the PWA approach on
2026-12-18 ("yeah #3 good"). No app-store tooling or native wrapper is planned
for v1; it reuses the shared UI and needs no separate mobile codebase.

**Scope**

- Core: ready for concurrent server use (connection-per-request pattern or
  pool; WAL mode decision documented); reuse the same services as desktop.
- API: `/api/v1/tasks`, `/api/v1/days`/heatmap, `/api/v1/notes` mirroring M1/M2
  capabilities; consistent JSON errors; request size limits; tests.
- Security (ADR required before non-loopback binding): token-based auth or
  pairing, loopback-by-default kept, clear refusal or warning when binding
  non-loopback without auth, constant-time comparison, security headers (CSP,
  `X-Content-Type-Options`, referrer policy), rate limit on auth attempts,
  no secrets logged.
- PWA: manifest, icons (192/512), service worker caching the app shell, offline
  screen for the web client, theme colour; served by Axum from the built UI.
- UI transport: switch between Tauri `invoke` (desktop) and `fetch` (web) behind
  the existing backend interface.
- Ops docs: systemd unit for Linux, Windows Task Scheduler notes, reverse proxy
  / VPN guidance, backup notes for the server DB.

**Exit criteria**

- Phone on the same LAN loads the UI over HTTP(S), installs it to the home
  screen, and can add/complete tasks and notes against the server.
- Binding to a non-loopback address without auth is impossible or clearly
  blocked per ADR.
- API integration tests + UI tests with a mocked fetch transport pass; smoke
  script documented.
- Web/PWA budgets from `deepseek.md` §5 are measured and met.

---

## M4 — Sync (Approved - not started, elevated priority)

**Goal:** use Tabular on desktop and phone with the same history, even when one
side was offline. The owner asked for sync to be an early priority for daily
use; it now follows immediately after the hosted web/PWA so phone data and
desktop data can converge before packaging/hardening.

**Scope**

- ADR first: sync topology, auth/pairing, conflict resolution (e.g., per-row
  versioning vs. last-write-wins with explicit caveats), deletion handling via
  tombstones, clock-skew assumptions, limits.
- API: authenticated push/pull endpoints with cursors; server-side validation;
  idempotent retries; transactional writes.
- Desktop: pairing screen/settings, manual "sync now", automatic sync when
  local changes exist and server reachable, clear status (synced/pending/error)
  that never blocks local use.
- Tests: simulated two-device create/edit/delete/conflict, offline queue replay,
  auth failure, schema version mismatch.

**Exit criteria**

- Two clients converge to identical state after edits made offline on both.
- No data loss in tested conflict scenarios; documented semantics.
- Desktop remains fully usable with the server off or misconfigured.
- Security review of auth and transport completed and recorded.

---

## M5 — Packaging & installers (Approved - not started)

**Goal:** install Tabular like a normal app on Windows, and produce repeatable
Linux builds.

**Scope**

- Windows: NSIS (and/or MSI) installer via `tauri build`; verify install,
  upgrade, uninstall, data folder preserved; WebView2 requirement documented.
- Linux: `.deb` and AppImage (or distro-appropriate packages) built in CI or a
  documented Linux environment; runtime dependencies listed.
- Versioning: single source of truth for app version (likely Tauri/Cargo and
  package manifests aligned); release checklist; changelog.
- CI: builds artifacts on tags, runs full checks, attaches checksums; code
  signing explicitly out of scope unless owner decides later.
- Docs: install guides for end users and build-from-source guide.

**Exit criteria**

- A clean Windows machine/user profile can install, launch, create a task, and
  uninstall following only the README/docs.
- Linux artifact builds and launches in a clean environment (CI or VM notes).
- Release checklist executed once and recorded.

---

## M6 — Hardening & v1.0 (Approved - not started)

**Goal:** confidence to call it 1.0 and leave it running every day.

**Scope**

- Measure and record all performance budgets on reference hardware (startup,
  memory, bundle, server RSS); optimize or formally re-negotiate budgets with
  the owner.
- Backup/export/import: portable JSON (and optionally CSV) export and restore,
  documented backup steps for desktop and server databases.
- Accessibility audit (keyboard-only run, screen-reader smoke test, contrast
  verification); security review/threat model of server and sync.
- Crash/restart resilience, corrupt-DB guidance, log redaction check.
- Decide whether native mobile wrappers are worth it versus the PWA.
- Add the chosen open-source LICENSE file (owner confirmed open source;
  specific SPDX license to be selected, MIT recommended).
- Update README, screenshots, docs; tag `v1.0.0`.

**Exit criteria**

- All budgets measured and passing or explicitly waived by the owner.
- Export → wipe → import restores tasks, notes, and heatmap exactly.
- Known-issues list is empty or owner-accepted; v1.0 tag and release notes.

---

## Approval log

| Date | Change | Approved by |
| --- | --- | --- |
| 2026-12-18 | M0 defined and completed during bootstrap; M1–M6 drafted | M0: owner bootstrap request. M1–M6: initially pending |
| 2026-12-18 | **v0.2:** M1–M6 approved. M1 layout: Today list panel on the right with hide/open toggle (ADR 0002). Sync elevated to M4. Open-source intent confirmed (SPDX license TBD). PWA remains the default phone approach pending owner confirmation. | Owner (2026-12-18 prompt) |
| 2026-12-18 | **v0.3:** PWA phone approach confirmed by owner ("yeah #3 good"). M2 started. | Owner (2026-12-18 follow-up prompt) |
