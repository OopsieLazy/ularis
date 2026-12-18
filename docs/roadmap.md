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
> Status values: `Done`, `In progress`, `Proposed`, `Blocked`.

## Summary

| # | Milestone | Outcome | Status |
| --- | --- | --- | --- |
| M0 | Foundation | Repo, rules, architecture, compiling skeleton, heatmap preview | **Done** (2026-12-18) |
| M1 | Offline daily loop | Real tasks, local storage, live heatmap, quick-add, right-hand Today panel | **In progress** |
| M2 | Notes, heatmap depth & accessibility | Day notes, keyboard/screen-reader day exploration, day detail, polish | Proposed |
| M3 | Hosted web/PWA for phone | Self-hosted server API + installable mobile web app, safely exposed | Proposed |
| M4 | Sync | Desktop and server stay in sync with conflict-safe merge (elevated priority) | Proposed |
| M5 | Packaging & installers | Windows and Linux desktop installers built repeatably | Proposed |
| M6 | Hardening & v1.0 | Budgets verified, backups/export, security & a11y audits | Proposed |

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

## M1 — Offline daily loop (In progress)

**Goal:** the desktop app becomes genuinely useful offline: add a task, finish
it, see the square turn greener, and still have it there after restart.

**Owner-approved layout (2026-12-18, ADR 0002)**

- A **"Today" task-list panel on the right** of the heatmap, **open by default**,
  with a header toggle to hide/open it and a close button on the panel itself.
- When the panel is open the desktop window widens to fit heatmap + panel; when
  hidden it returns to the compact heatmap-only size (820 × 304). The heatmap
  stays the hero on the left; the panel is a hideable exception to the "no
  sidebars" rule in `deepseek.md` §5.
- On narrow widths the panel stacks below the heatmap (phone layout is finetuned
  in M2/M3).

**Scope**

- Core: task repository/service with `create_task`, `list_tasks(date)`,
  `toggle_task`, `update_task`, `delete_task` (soft delete), `restore_task`
  (undo), and `list_day_summaries(year)` using grouped SQL. Validate trimmed
  titles (1–200 chars) and optional notes. UUIDv7 + UTC timestamps generated in
  core. Thorough unit tests against an in-memory database.
- Desktop: store `Mutex<Database>` in Tauri state; expose thin commands
  (`list_tasks`, `create_task`, `update_task`, `toggle_task`, `delete_task`,
  `restore_task`, `list_day_summaries`, `set_task_panel_open`); structured
  errors; no SQL in command handlers.
- UI: delete `src/data/preview.ts`; typed backend interface with a Tauri
  transport and an in-memory demo transport for browser dev/tests (clearly
  labelled "Demo — not saved"); real heatmap data; quick-add input (Enter to
  add); Today panel with checkboxes, inline edit, delete + Undo; optimistic
  toggles and instant heatmap recolouring; header panel toggle.
- Tests: core repository tests, UI tests for add/toggle/edit/delete/undo/year
  navigation, manual restart persistence check.

**Exit criteria**

- Adding, completing, reopening, editing, and deleting tasks works with no
  network and survives restart.
- Completing the 1st, 2nd, 4th, and 6th task of a day moves its square through
  levels 1–4; unchecking moves it back.
- No "Preview data" label or fixture remains in the UI/desktop flow.
- Checks from `deepseek.md` §7 pass; performance budgets still met.

**Explicitly out of scope:** notes UI, server task endpoints, sync, installers.

---

## M2 — Notes, heatmap depth & accessibility (Proposed)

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

## M3 — Hosted web/PWA for phone (Proposed)

**Goal:** run one small server on a Linux PC (or Windows PC) and use Tabular from
a phone as an installable web app, without exposing data to the public internet.

**Phone approach (default unless owner objects):** the v1 phone experience is
the installable PWA served by the self-hosted backend. The owner was unsure how
to confirm this on 2026-12-18; the agent proceeds with the PWA as the planned
default because it reuses the shared UI and needs no app-store tooling. No work
from this milestone starts before M2 is done, so the owner can still redirect.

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

## M4 — Sync (Proposed, elevated priority)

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

## M5 — Packaging & installers (Proposed)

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

## M6 — Hardening & v1.0 (Proposed)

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
