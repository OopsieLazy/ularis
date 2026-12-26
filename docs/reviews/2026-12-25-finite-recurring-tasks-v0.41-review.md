# Senior review — v0.41.0 finite recurring tasks (2026-12-25)

## Scope

Owner request: make recurring tasks simple and easy for finite plans like
"record a new video every day for a week". Owner answered the defining
questions: optional **end date + presets** (Ongoing, 1 week, 2 weeks, 1 month,
Custom); sequence finite routines first (v0.41.0), then projects + focused
timeline (v0.42.0). Implemented migration 0006 `routines.end_date`, schema/sync
v6 with v4/v5 backup upgrades, all transports, Tasks-tab repeat picker and
ended-card display, tests, and evidence.

## Review findings (fresh angle)

- **Correctness:** end date is inclusive everywhere (SQL materialization,
  `Routine::is_scheduled_on`, stats cutoff, browser/demo mirror, UI presets).
  `1 week` = start + 6 days (7 occurrences for daily); `1 month` uses clamped
  UTC month math. Validation rejects end < start and finite windows with no
  selected weekday (e.g. Wednesday-only Mon–Tue), in core, sync sanitize,
  server, desktop, browser-local, and UI Add disablement. Stats cut off at
  `min(today, end_date, archived_on − 1)`; current streak becomes 0 once
  `today > end_date` while completed history/best streak/percentage remain.
  Rescheduling rejects ended routines. No off-by-one found; new tests cover
  inclusive last day, day after end, weekday finite window, and on-end streak.
- **Security/privacy:** no new network surface, external assets, accounts, or
  secrets. API uses existing Bearer auth/body limits; end date is parsed with
  the shared strict date parser; browser-local validates dates and bounds; no
  path or SQL interpolation (parameterized queries only). Backup exports keep
  plaintext privacy warning unchanged.
- **Performance/budget:** initial JS **98.40 KB** check / **99.56 KB** Vite
  gzip (1.60 KB / 0.44 KB headroom); CSS **8.54/8.63 KB**; no new lazy chunk.
  UI adds only one select + conditional date input; routine data already loaded
  for both tabs. No new dependency. Headroom is now tight — v0.42 Projects/Gantt
  **must** be lazy-loaded and keep initial JS below 100 KB.
- **Architecture:** domain rules stay in `ularis-core` (schedule validation,
  materialization, stats, sync sanitize/upgrade); UI/backends mirror core for
  demo/browser-local only. Schema and sync versions bump together
  (SQLite v6 / wire v6), v4/v5 fixtures preserved, converter and fixture tests
  added. Tauri/HTTP/browser-local/demo parity tested. No UI-only business rule.
- **Accessibility/UX:** repeat `<select>` has `aria-label="Repeat duration"`,
  custom date has `aria-label="End date"` with `min=today`; existing 24+ px
  control sizing/focus-visible styles extended to the new controls; Add stays
  disabled for invalid windows. Cards announce `Ended` badge and end date in
  text (not color-only), hide unavailable actions, and show `—` streak. 360 px
  wrap handled by existing flex-wrap toolbar. Live browser axe 0 (28 passes)
  and desktop axe 0 (26/28/28) after the change.
- **Maintainability:** shared `validate_routine_end_date`/`validate_routine_schedule`
  and schedule helpers (`endDateForRepeatPreset`, `hasScheduledOccurrence`,
  `formatShortDate`); comments explain inclusive semantics and compatibility.
  Trade-off documented: end date not editable yet; ended routines read-only.
  Tests: **200 UI/21 files**, 82 core + 5 backup-compat + 14 desktop + 24
  server lib + 1 server main + 3 doctests.
- **Docs/roadmap:** new ADR 0026, CHANGELOG 0.41.0, review, roadmap owner
  addition/progress/approval log, backup-compatibility v6 section, HANDOFF,
  README/ARCHITECTURE/UX/development/release/install/maintenance-audit/
  product-research updated. Packaging README portable text updated.

## Verification evidence

- Full UI gate: `npm run check:ui` exit 0 at 0.41.0 (lint, typecheck, 200 tests
  / 21 files, build, bundle budget pass). Hub build + `check:hub` pass.
- Rust gate: `npm run check:rust` exit 0 after `cargo fmt --all` (fmt check,
  clippy `-D warnings`, all workspace tests including 5 backup-compat tests).
- Browser Chrome smoke (`smoke-v041-browser.mjs`): demo + browser-local + gate;
  lazy chunks only, axe 0 desktop (28 passes), v6 backup download, offline
  reload, zero exceptions/errors.
- Release WebView2 smoke (`smoke-v041-desktop.mjs`): fresh profile launch,
  create/delete/Undo with focus + restored notice, Tauri `export_backup`
  schemaVersion 6, Settings menu items, Always on top checkbox, axe 0
  (26/28/28), graceful relaunch persistence, zero exceptions/errors.
- Hosted release server smoke (`smoke-v041-hosted.mjs`): `ularis-server` 0.41.0
  health authRequired, online sync, offline write/reload, reconnect merge,
  axe 0 28/28, schemaVersion 6, zero exceptions/errors.
- Artifacts: portable `release/Ularis/Ularis.exe` **17,017,856 bytes** SHA-256
  `9fcfaf1344d130e79c4d43260c0fb3f6d4f2b6242c4829acdf548aa135082071`
  (22/22 SHA256SUMS, FileVersion/ProductVersion 0.41.0); NSIS
  `Ularis_0.41.0_x64-setup.exe` **6,573,492 bytes** SHA-256
  `f82c7886f987cc1e70c5879667fd17922c6b97c2d7f56cff5cf112f99d993e78`
  (unsigned; old 0.40 removed); `release:verify` pass; `clean:debug` freed
  **9.73 GB**; clean release left running PID **18172** (DB 61,440 bytes;
  backups 2026-12-24 89 B + 2026-12-25 617 B; legacy untouched); Linux v0.41
  not rebuilt (WSL removed; v0.24 manifest 2/2).

## Blocking issues

None. Non-blocking follow-ups: end-date editing/occurrence-count if requested;
Projects + focused timeline in v0.42.0; Linux artifact rebuild remains a future
WSL/Linux task.
