# Senior-developer review — Milestone 1 offline daily loop

- **Date:** 2026-12-18
- **Reviewer perspective:** Senior developer seeing the M1 diff fresh (correctness,
  security, performance, architecture, accessibility, maintainability, docs)
- **Scope:** commits `dfa1d76`, `cdbe69a`, `be4c5c9` and the M1 docs/screenshot
  update — core task repository, validation, desktop commands + state + CSP, UI
  backend adapters, Today panel, optimistic state hook, preview removal, tests.
- **Verdict:** **Approved.** No known blocking issues. All findings raised during
  build, testing, live smoke, and review were fixed before completion.

## 1. What was reviewed

- `crates/core`: `validation.rs`, `error.rs`, `storage/task_repo.rs`, `db.rs`
  visibility/re-export changes, 19 new tests.
- `apps/desktop/src-tauri`: managed `Mutex<Database>`, eight Tauri commands,
  `CommandError` sanitisation, window resize sizes, config default size, tests.
- `apps/ui`: `data/types.ts`, `errors.ts`, `backend.ts`, `tauriBackend.ts`,
  `demoBackend.ts`; `features/tasks/useTaskData.ts`, `TodayPanel.tsx`; rewritten
  `App.tsx` and CSS; deleted preview fixture; 29 tests.
- Docs/screenshots, package/Cargo lockfiles, roadmap/ADR alignment.

## 2. Findings and resolutions

| # | Area | Finding | Severity | Resolution |
| --- | --- | --- | --- | --- |
| 1 | Correctness / sync-readiness | `create_task` returned nanosecond `DateTime` while SQLite stored milliseconds. In-memory vs reopened tasks disagreed, which would cause spurious diffs in sync and broke equality tests. | **Blocker** | `now_utc()` truncates to milliseconds before building any returned task; added timestamp-equality assertions in update and file-reopen tests. |
| 2 | Correctness test validity | Corrupt-date test injected `2026-99-99`, which SQL's text range excluded, so the `CorruptData` branch was never reached. | High | Changed the fixture to an in-range impossible date (`2026-02-30`); test now proves the error path. |
| 3 | React correctness / lint | `useTaskData` cleared loading state synchronously inside effects; `react-hooks/set-state-in-effect` (ESLint 10 / plugin 7) correctly flagged cascading renders and stale-response risks. | **Blocker** | Reworked to keyed state (`backend + year`, `backend + date`) with data derived in render and state set only in async callbacks; list responses cannot overwrite a newer mutation, stale keys are ignored. |
| 4 | UX / live smoke | Disabling the quick-add input while `isAdding` blurred it after every add, so typing a second task went nowhere. Caught in the real Tauri window, not by jsdom tests. | High | Input is disabled only during initial data load; the Add button (not the input) disables for the in-flight write. Live smoke then added two tasks with consecutive Enter presses. |
| 5 | UX edge case | Deleting the row currently being edited left `editingId` set; undoing the delete would restore the row in edit mode with stale text. | Medium | `TodayPanel.handleDelete` clears edit mode before deleting; comment added. |
| 6 | Lint hygiene | Demo backend's unused `_open` parameter and an unused test variable failed `no-unused-vars`/`noUnusedLocals`. | Low | Omitted the unused parameter (valid interface implementation) and removed the unused binding. |
| 7 | Accessibility / contrast | A grey-tinted quick-add input put the `--faint` placeholder at 4.35:1 (below AA). | Medium | Input background is white; placeholder now 4.57:1. Contrast measurements corrected in `docs/ux.md`. |
| 8 | Lockfile hygiene | Desktop's new direct deps (`chrono`, `serde`, `uuid`) were missing from the commit's `Cargo.lock`. | Low | Amended the unpushed desktop commit to include the lockfile; no history pushed. |

## 3. Fresh-angle checklist

### Correctness
- Validation is centralised in core (`validate_title` trims then counts Unicode
  characters, matching SQLite `length(trim())`; notes capped at 4000). All shell
  paths go through it.
- Toggle walks 1→2→3→4→3 levels correctly in both core unit tests and UI
  integration tests; unchecking returns to the prior level.
- `toggle_task` and `update_task` use transactions around read+write. Toggle
  flips based on the stored row, not UI state.
- `update_task(id, title, None)` preserves notes; UI always passes existing
  notes anyway, so a title edit cannot erase them.
- Soft delete hides rows from `list_tasks` and `list_day_summaries`, keeps a
  tombstone, and `restore_task` brings back the same id/completion/created_at.
  Deleting twice returns NotFound; restoring an active task is idempotent.
- Day summaries count by `task_date` (owning day), ignore open/deleted/other-year
  rows, order by date, omit quiet days, and reject years outside 1–9999.
- UI optimistic flows:
  - toggle updates immediately, replaces with authoritative Task, rolls back to
    the exact snapshot on failure, and guards against double clicks;
  - delete removes immediately, shows Undo only after persistence confirms, and
    reinserts + errors on failure;
  - add waits for the real UUIDv7, clears the draft only on success, and keeps
    the typed text on failure;
  - edit saves inline, Escape cancels, blank title errors and keeps editing;
  - quick-add is disabled during initial load only, closing the load/mutation
    race; list response handler also refuses to overwrite newer mutation state.

### Security
- All SQL remains parameterised in core; no user text is interpolated.
- Desktop commands parse dates/ids before touching core and return
  `CommandError { code, message }`. Database/migration/schema/corruption errors
  are logged to stderr and replaced with one generic message; tests assert no
  path/internal string leaks and that validation messages stay user-friendly.
- Tauri capability is still `core:default`; custom task commands do not widen
  plugin/file/network access. CSP unchanged and exercised by the production UI
  build inside the real WebView.
- Demo backend is in-memory only, badged "Demo · not saved"; it cannot be
  mistaken for persisted data, and the desktop never selects it.
- No secrets, telemetry, or external network calls added.

### Performance
- UI production bundle: **74.29 KB gzip JS / 3.37 KB gzip CSS** (budgets 100 KB /
  20 KB). The only new runtime dependency is `@tauri-apps/api` (tree-shaken to
  the IPC helper).
- Initial load issues two local queries and one indexed grouped SQL query for
  the year; no per-cell queries, no refetch on toggle. Toggling recolours through
  in-memory state.
- `list_tasks`/summary queries are covered by existing `(task_date)` and
  `(updated_at)` indexes; single-user local DB work is sub-millisecond.
- Startup/memory budgets still need formal measurement in M6 (and a spot check
  once notes/server land).

### Architecture
- Core owns rules, SQL, IDs, timestamps; desktop owns transport and window
  sizing; UI owns presentation and optimistic UX. No SQL or validation rules in
  Tauri handlers or React.
- `TaskBackend` isolates transport; M3 only needs an HTTP adapter. The runtime
  selection happens once at page load.
- Sync-ready invariants preserved: UUIDv7, UTC timestamps, soft delete,
  updated_at bump on every mutation, millisecond consistency. `restore_task`
  complements tombstones for M4.

### Accessibility / UX
- Verified visually in the real Tauri window: panel open 1140 × 340 and hidden
  820 × 304; heatmap fits in both; today ring + green fill visible; checkbox and
  completed styling clear; header toggle shows pressed state.
- Focus rings on all buttons/inputs; checkbox labels switch with state; panel
  toggle has `aria-pressed`/`aria-controls`; close button and header toggle have
  distinct names; error uses `role="alert"`, Undo uses `role="status"`.
- Keyboard: natural tab order, Enter submits quick-add/inline edit, Escape
  cancels edit, autoFocus lands in quick-add on launch/open. No global capture
  shortcut yet (planned candidate, not promised for M1).
- **Non-blocking / planned:** the task list region's `aria-live="polite"` may be
  verbose and should be revisited during the M2 a11y audit; 24–34 px controls
  need 44 px touch variants for phones (M3); undo remembers only the latest
  delete; tooltips keep native `title` until M2; midnight rollover and heatmap
  keyboard navigation remain M2.

### Maintainability / docs
- Code is split into small modules with beginner-readable "why" comments;
  `useTaskData` is the single mutation point and `TodayPanel` is presentational.
- Tests cover success, rollback, empty/error states, keyboard cancel, panel
  resizing calls, year switching, and level transitions.
- Docs updated: README, ARCHITECTURE, UX, development guide (incl. manual smoke
  checklist), roadmap, ADR 0002, skills registry + first skill, handoff.
- Non-blocking: native-window automation covered add/toggle/panel/relaunch but
  not inline edit/delete/undo/year-switch (covered by UI/core tests); noted in
  handoff. Linux runtime still unverified. `npm run dev:desktop` dev flow still
  unverified. CI workflow still not observed on GitHub.

## 4. Verification evidence

| Check | Result |
| --- | --- |
| `npm run lint` | Pass, 0 problems |
| `npm run typecheck` | Pass (`tsc -b`) |
| `npm run test:ui` | **29 passed** / 3 files (heatmap 13, backend 6, App 10) |
| `npm run build:ui` | Pass; JS 74.29 KB gzip, CSS 3.37 KB gzip, HTML 0.67 KB |
| `cargo fmt --all --check` | Pass |
| `cargo clippy --workspace --all-targets -- -D warnings` | Pass |
| `cargo test --workspace` | Pass: **33 core + 5 desktop + 3 server unit tests + 2 doctests** |
| Tauri `build --debug --no-bundle` | Pass; final binary built after last code change |
| Live desktop smoke | Added 2 tasks via keyboard (focus retained); completed first → today square level 1, footer "Today: 1 of 2 tasks done"; panel hide → outer 836 × 343 (inner 820 × 304); reopen → outer 1156 × 379 (inner 1140 × 340); relaunch → both tasks + completion state persisted. Screenshots re-captured from the final build. |
| Server | Unchanged from M0 (health + static host); 3 tests continue to pass |
| CI on GitHub | Still not run remotely |

## 5. Residual risks / follow-ups (non-blocking for M1)

1. **Native smoke gaps:** inline edit, delete + Undo, and year switching were
   tested in jsdom + core, not driven in the native window. Run them in the next
   desktop smoke (checklist added to `docs/development.md`).
2. **Window resize UX:** opening the panel resizes from the top-left anchor, so
   a window parked against the right screen edge could extend off-screen;
   manual resizes are overridden by the preset sizes. Acceptable for M1; revisit
   with real daily use (ADR 0002).
3. **Panel state not persisted** between launches (always opens with Today
   visible). Candidate for M6 settings.
4. **Undo is single-slot** (latest delete only) and expires after 6 s.
5. **No midnight rollover:** `today` is captured at launch (M2 scope).
6. **Responsive/phone layout** stacks below 920 px but is not yet tuned for
   360 px or touch; planned M2/M3.
7. **PWA phone approach and SPDX license** still await explicit owner pick;
   neither blocks starting M2 (notes/heatmap depth/a11y).
8. **Roadmap M2 not yet started** pending owner go-ahead.
