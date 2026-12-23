# Senior-developer review — v0.28.0 recurring routine schedule editing

- **Date:** 2026-12-22
- **Scope:** v0.28.0 weekday schedule editing for recurring tasks (core
  `set_routine_weekdays`, Tauri command, HTTP `/api/v1/routines/{id}/schedule`,
  demo/HTTP adapters, `useRoutineData.updateSchedule`, `ConsistencyBoard`
  inline weekday picker + App Today refresh), tests, refreshed portable
  README, version bump/artifacts, and docs/ADR 0016.
- **Verdict:** **Approved for the verified scope.** The change reuses the
  existing v4 `weekdays_mask` (no migration/sync bump), keeps validation and
  occurrence cleanup in core, mirrors behavior across desktop/server/demo, and
  was exercised end-to-end on the rebuilt Windows release portable with zero
  exceptions. Limits (whole-span retroactive mask, no per-occurrence move, no
  Linux v0.28 artifacts) are documented below.

## Findings / resolutions

| Area | Risk | Resolution |
| --- | --- | --- |
| Schema/sync | A schedule edit could look like a schema change or drift from backup fixture. | No new columns/migrations; `weekdays_mask` and routine `updated_at` already exist in schema v4 and sync snapshots. `SYNC_SCHEMA_VERSION` remains 4 and `backup_compat` tests/fixture still pass. |
| Occurrences | Moving a weekday could leave Today showing a task that is no longer due, or hide a newly due one. | Core updates mask and open occurrences in one transaction: open occurrences on deselected days are soft-deleted (completed rows kept as history); today's occurrence is materialized via `INSERT OR IGNORE` when newly included. Demo adapter mirrors this. |
| History semantics | One mask cannot express per-date schedule changes, so recalculating stats changes past “missed” days. | Explicitly accepted in ADR 0016 with options considered; completed occurrence rows are preserved and main heatmap counts are untouched. Per-date history would require schema v5 and is deferred. |
| Validation/errors | Empty weekdays, out-of-range numbers, archived routines, bad dates/IDs must fail cleanly with user-safe messages. | Core `weekdays_to_mask` + archived check + NotFound; server parses dates/IDs before DB call; Tauri maps invalid routine IDs; UI disables Save at zero weekdays and surfaces errors through the shared banner. Tests cover core/server validation and archived rejection. |
| State/UI races | Saving schedule must refresh board and Today's tasks without stale occurrence/card meta. | `useRoutineData.updateSchedule` awaits backend then reloads the board before resolving; App `handleUpdateRoutineSchedule` then `await refreshTasks()`. App test and release CDP verify Today panel/card meta/heatmap marker update, and Escape cancels without saving. |
| Accessibility | New calendar button/picker must be keyboard/touch operable and labelled. | Card action has accessible name `Edit schedule for "<title>"`; picker is a labelled `role="group"` with weekday full names/`aria-pressed`, shared with quick-add; Save/Cancel are named buttons, form handles Escape, first option receives focus on open; touch Save style added for coarse pointers. |
| Bundle budget | More UI could push initial JS over 100 KB. | Picker/component/handler stay in the routines/App code; initial JS is 97.77 KB gzip by Vite (~2.23 KB headroom) / 96.62 KB by `check:bundle` (3.38 KB headroom); CSS 8.02 KB / check 7.94 KB. No new dependency. |
| Portable docs | Portable README Settings list still described pre-v0.21 menu items. | `scripts/package-windows-portable.mjs` README updated to list current Settings items and a short recurring-tasks schedule note before packaging v0.28.0. |

## Verification evidence

- Full `npm run check` exit 0 at version 0.28.0 on Windows:
  - `version:check` matches root/workspace `package.json`, `Cargo.toml`,
    `Cargo.lock`, Tauri config, `package-lock.json`, and CHANGELOG heading.
  - ESLint + `tsc -b` clean; **150 UI tests / 15 files** (new demo backend
    reschedule mirror test + App schedule edit/Escape/Today-sync test; HTTP
    adapter mapping test updated; 4 axe scans pass).
  - `build:ui`: initial **97.77 KB gzip JS** (`index-C6-J8F_6.js`, raw
    324.64 KB), CSS **8.02 KB** (`index-B76EYM4G.css`, raw 42.51 KB), HTML
    0.50 KB; lazy `builders-aCO-NjSj.js` 4.63 KB,
    `ShareCardDialog-CxrMRQyi.js` 3.87 KB, `TagsDialog-ENbqkEy_.js` 3.18 KB,
    `BackupDialog-Cq_sSIxB.js` 1.70 KB, `MoveTaskDialog-DURY2O8A.js` 1.02 KB,
    `ShortcutsDialog-DuDv6PaG.js` 0.80 KB.
  - `check:bundle` PASS: JS 96.62 KB / 100 KB (3.38 KB headroom), CSS 7.94 KB
    / 20 KB (12.06 KB headroom).
  - Rust fmt/clippy clean; **77 core unit + 2 core `backup_compat` integration
    + 14 desktop + 19 server lib + 1 server main + 3 doctests**.
- Runtime CDP smoke on rebuilt `release/Ularis/Ularis.exe` (Windows, clean
  schema-v4 appdata backed up first):
  - Tasks tab: added `Gym` (daily) -> card meta `Daily · 0% all-time (0/1
    days)`.
  - Clicked `Edit schedule for "Gym"`, deselected all but Monday, saved ->
    card meta `Mon · no scheduled days yet`, Today panel showed
    `Nothing here yet.`, today heatmap cell `data-schedule` was null.
  - Reopened editor, selected Tuesday, saved -> card meta
    `Mon, Tue · 0% all-time (0/1 days)`, Today showed `Gym` with `Routine`
    badge, today cell `data-schedule="open"`; zero exceptions.
  - Test routine removed by restoring pre-smoke appdata; clean v0.28.0 release
    relaunched and left running as **PID 24376** (`Ularis`, responding) with
    61,440-byte DB + 89-byte automatic backup.
- Rebuilt Windows artifacts & `npm run release:verify` pass:
  - portable `release/Ularis/Ularis.exe` **16,967,680 bytes** SHA-256
    `76089b35d5ecd70340c4ad932f566997f11d282fb13a3368e93af6d350cee3e9`
    (18/18 checksums, FileVersion/ProductVersion 0.28.0), Desktop shortcut
    verified
  - NSIS `Ularis_0.28.0_x64-setup.exe` **6,550,811 bytes** SHA-256
    `116c40b2479c084faae726565ca22613d9cbcb2d3d4971d16d6462bb8df7e593`
    (unsigned; old 0.27 installer removed)
  - `npm run clean:debug` freed 7.25 GB after final builds; Linux manifest
    v0.24 2/2 verified with expected no-v0.28 note.
- ADR: `docs/decisions/0016-recurring-routine-schedule-editing.md`.

## Limits / follow-ups

- A routine has a single weekday mask, so editing weekdays recalculates
  historical scheduled days/consistency with the new mask; completed
  occurrence rows stay visible in day details but only count on scheduled
  days. Change-effective-from-a-date semantics would require schema v5/ADR.
- Routine occurrences still cannot be moved individually to another date
  (one-off task Move remains); archive remains permanent.
- v0.28.0 Linux `.deb`/AppImage were not rebuilt (WSL removed); `release/linux/`
  keeps v0.24.0 packages.
- Remaining M6/backlog: measured performance budgets, server scheduled backups
  + corrupt-DB recovery guidance, manual screen-reader/contrast evidence,
  native-mobile vs PWA decision, reminders/tray/quick-add hotkey, waiting-on/
  delegated-to, QR pairing, offline phone writes, CSV daily notes/import,
  Node 22 LTS, static IndexedDB hub/app site, OpenCode agent integration.
