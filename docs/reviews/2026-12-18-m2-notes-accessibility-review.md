# Senior-developer review — Milestone 2 notes, day detail & accessibility

- **Date:** 2026-12-18
- **Reviewer perspective:** Senior developer seeing the M2 diff fresh (correctness,
  security, performance, architecture, accessibility, maintainability, docs)
- **Scope:** commits `3c27bbc`, `757a11a`, `d5b0294`, `10b42a3` and the M2 docs/
  screenshot close-out — daily notes (core + desktop + UI), unified Day panel,
  keyboard heatmap + tooltip, midnight rollover, responsive/touch styles, tests.
- **Verdict:** **Approved.** No known blocking issues. All findings raised during
  design, tests, visual/CDP review, and this review were fixed before completion.

## 1. What was reviewed

- **Core:** `domain/day_note.rs`, `storage/codec.rs` (shared date/timestamp
  encoding), `storage/day_note_repo.rs` (get / save / clear / revive),
  `validation::validate_day_note_body`, exports, 13 new tests.
- **Desktop:** `get_day_note` / `save_day_note` commands, window open size
  1140 × 420, config sync.
- **UI:**
  - `data/types.ts` (`DayNote`, `DAY_NOTE_MAX_CHARS`, backend methods),
    `tauriBackend.ts`, `demoBackend.ts`, `backend.ts` exports.
  - `features/tasks/useDayNote.ts` (+ tests), `usePastDayTasks.ts`,
    `useTaskData.ts` (merge-on-refresh, `reportError`, summary refresh on day
    change), `sortTasks.ts`.
  - `features/tasks/DayPanel.tsx` (Today + read-only detail), removal of
    `TodayPanel.tsx`.
  - `features/notes/DayNoteEditor.tsx` (collapsible autosaving editor).
  - `features/time/dayRollover.ts`, `useToday.ts` (+ tests).
  - `features/heatmap/ContributionHeatmap.tsx` (buttons, roving tabindex,
    delegated handlers, memoised `DayCell`, single tooltip, ResizeObserver
    scroll-into-view), `heatmap.ts` (weekday names, day arithmetic), tests.
  - `App.tsx` (follow-Today `pickedDate`, follow-year `viewedYear`, panel/day
    selection, note flush calls), `styles.css`, `a11y.test.tsx`.
  - Test config: `@testing-library/user-event`, `axe-core`, async query timeout
    4 s, test timeout 20 s.
- Docs: ADR 0003, ADR 0002 amendment, ARCHITECTURE, UX (contrast + CVD tables),
  development guide, roadmap, README, handoff, verify-tabular skill.

## 2. Findings and resolutions

| # | Area | Finding | Severity | Resolution |
| --- | --- | --- | --- | --- |
| 1 | UX / touch | The custom tooltip stayed visible after activating a day (especially a tap on a phone where "hover" persists), covering part of the grid while the panel opened. Caught in the headless-browser visual pass. | High | `handleClick` now clears the tooltip on activation; arrow-key focus re-shows it for the newly focused day. Regression test added ("hides the tooltip when a day is activated"). |
| 2 | UX / midnight focus | Quick-add was disabled whenever `tasksLoaded` was false. During a midnight rollover reload this would blur a focused input — violating "rollover without losing focus". | High | Input is never disabled; only the Add button disables during a write. `useTaskData` now merges a delayed list response with tasks created meanwhile by id instead of overwriting. New App test covers adding while the initial list is pending, plus focus-preserving behavior. |
| 3 | Correctness / stale callback | The first memoised heatmap used a custom comparator that ignored `onSelectDay` while delegated clicks read it through a ref. Hiding the panel changed the callback, but the memoised child never re-rendered, so the ref stayed stale and selecting a day while hidden did not reopen the panel. Caught by the existing App test. | **Blocker** | Reverted to shallow `memo()` so the wrapper re-renders whenever `onSelectDay` changes, updating the ref; unchanged `DayCell`s still bail out. Documented the pitfall in `docs/development.md`. |
| 4 | Visual hierarchy | Selecting Today produced both the ink today ring and the green selected halo, doubling markers on one cell. | Medium | The selected halo is applied only when `selectedDate` is not `highlightDate`; today keeps one ink ring. Component and App tests updated. |
| 5 | Test reliability / performance | Turning 365 spans into buttons made unscoped `getByRole('button', {name})` queries compute accessible names for every cell; combined with parallel axe-core scans, several App tests exceeded the 5 s default and timed out on busy runs. | High (DX) | Scoped task/header queries inside the panel/app header (`within`), memoised `DayCell`s with delegated events, configured async query timeout 4 s and test timeout 20 s. App suite went from ~50 s with timeouts to ~20 s, all passing; full UI suite ~23 s. |
| 6 | Responsive correctness | After a resize, rotation, or panel toggle on a narrow viewport the heatmap scroller could stay at `scrollLeft = 0` instead of showing the active day, because scroll-into-view only ran when `activeDate` changed. | Medium | Extracted `ensureActiveCellVisible` and observe the scroller with `ResizeObserver` (guarded for jsdom) so the active cell is re-checked on size changes. Desktop no-op (no overflow); fresh 360 px load verified: active day today, `scrollLeft = 392` / max 404, no horizontal page overflow. |
| 7 | Correctness / autosave | Drafts with only whitespace could keep triggering autosave after core normalised them to "no note"; a save failure could also re-trigger the debounce in a tight retry loop. | High | `isDirtyState` treats whitespace-only vs empty-saved as clean; the autosave effect skips while `status === 'error'`; typing clears the error and schedules one new save; Retry is explicit. Covered by hook tests (clear, failure + retry, typing after error). |
| 8 | Correctness / load safety | If loading a day's note failed, allowing edits could overwrite an unseen existing note with an empty draft on the next autosave. | High | Failed loads leave `loaded = false`, show "Try again", and ignore `changeBody`/flush; `get_day_note` errors are never converted into a save. Hook test verifies no save call and recovery of the original body after retry. |
| 9 | Correctness / ordering | Rapid typing plus a slow backend could let an older save resolve after a newer one or apply yesterday's response to today's draft. | High | Saves run through one promise chain; state updates are guarded by `{backend, date}` key; if the draft changed while a save was in flight it resolves to `idle` so the debounce effect schedules the newer body. Cleanup flush persists a pending draft when the date key changes. Hook tests cover slow-save ordering and date-switch flush. |
| 10 | Visual polish | At 1× the strike-through on a completed task with a short digit token read like stray middle dots. | Low | Added `text-decoration-skip-ink: none` so the line stays continuous across spaces. |
| 11 | Spec drift | ADR 0002 and several docs still described the M1 1140 × 340 window/Today-only panel after M2 changed the panel content and raised open height to 420. | Medium | Added ADR 0003, amended ADR 0002 status line, updated `lib.rs` constants + `tauri.conf.json` together, and updated README/ARCHITECTURE/UX/development/handoff. |

## 3. Fresh-angle checklist

### Correctness
- **Notes:** `save_day_note` validates before touching the DB; non-empty bodies
  are preserved exactly; empty/whitespace clears by wiping `body`, setting
  `deleted_at`/`updated_at`, and returning `None`; re-saving revives the same
  row and keeps `created_at`. One UPSERT…RETURNING statement inside a
  transaction avoids read-then-write races. Clearing a never-written day creates
  no row. 13 core tests cover CRUD, formatting/Unicode, 10,000/10,001 char
  bounds, clear, revive, per-date isolation, file persistence, and corrupt data
  handling for shared codec parsing.
- **Day panel:** Today view keeps all M1 task behavior (add/toggle/edit/delete/
  undo/rollback). Day detail fetches only when `activeDate !== todayIso`, sorts
  stably, shows read-only rows + completion count, and is keyed by
  `{backend, date}` so stale responses cannot appear under a newly selected day.
  Back/hide/year-change reset to Today; selecting a day while hidden opens the
  panel.
- **Rollover:** date helpers use local calendar parts (DST safe) and are tested
  on day/leap/year boundaries. `useToday` schedules midnight + 250 ms, resyncs on
  focus/visibility after sleep, and preserves the previous string for duplicate
  events. App uses `pickedDate = null` / `viewedYear = null` so Today and the
  current year advance without special-case effects; summaries refetch keyed by
  `todayIso`; explicit past days stay put.
- **Heatmap keyboard:** only the active cell is tabbable; arrows move ±1/±7 days;
  Home/End jump to year bounds; out-of-year targets clamp and still
  `preventDefault` (no page scroll); unrelated keys (Tab) are untouched;
  Enter/Space activate buttons. Covered by component + App keyboard-only tests.
- **Tooltip:** one positioned element; shows weekday/date/count; `aria-hidden`;
  hides on blur, pointer leave, scroll, click/activation, and panel changes;
  ResizeObserver/scroll effect keeps active cell visible.
- **Error paths:** note save failures keep the draft and stop auto-retry; note
  load failures disable editing and offer retry; task errors keep the shared
  banner; `reportError` is stable.

### Security / privacy
- All SQL stays parameterised in core; note text is never interpolated, logged,
  or passed to `CommandError` (storage errors remain sanitised in desktop).
- Desktop capability is still `core:default`; custom note commands widen no
  plugin/fs/network permission. CSP unchanged and exercised by the production
  build.
- Clearing a note wipes its body rather than retaining private text in the
  tombstone; tombstones retain only date/timestamps for future sync.
- Demo backend remains in-memory, badged "Demo · not saved"; copy now explicitly
  mentions notes as well as tasks. No telemetry or new network calls.
- Input limits: title 200, task notes 4,000, daily note 10,000 (UI `maxLength`
  + core validation) prevent unbounded text.

### Performance
- Production bundle: **78.04 KB gzip JS / 4.31 KB gzip CSS** (budgets 100 KB /
  20 KB; raw JS 250.26 KB, CSS 17.58 KB). Only dev dependencies were added
  (`@testing-library/user-event`, `axe-core`); no runtime dependency added.
- Heatmap cells are memoised `DayCell`s; pointer/keyboard handling is delegated
  to the week container instead of 365 × per-cell closures; the exported
  heatmap is memoised with shallow props. Tooltip movement only re-renders the
  wrapper/tooltip, not day cells. The ResizeObserver callback only adjusts
  `scrollLeft` when the active cell is outside the visible region.
- Search over 365 days is a `Map` lookup; no per-cell database calls. Notes use
  one indexed primary-key read and one UPSERT, debounced at 500 ms, with
  unchanged text never resent.
- Known non-blocking cost: typing in the note still re-renders `App` (and
  `DayPanel`) because `useDayNote` state lives at App level; the 365 day cells
  bail out via `memo`, and a quick check showed no visible lag in the
  production build. If profiling later shows pressure, move note state into a
  context/provider below the heatmap.
- Startup/memory budgets still need formal measurement in M6.

### Architecture
- Core owns note validation, clear/revive semantics, codec formats, and SQL;
  desktop commands are thin; UI talks only through `TaskBackend` (now with
  `getDayNote` / `saveDayNote`). M3's HTTP API can reuse the same core methods
  and UI adapter shape.
- `useDayNote`, `useToday`, `usePastDayTasks`, and `useTaskData` each own one
  concern and are independently unit-tested where the logic is non-trivial.
- Sync-readiness holds: notes carry UTC timestamps + tombstones; revive keeps
  row identity; tasks keep UUIDv7/soft delete.
- ADR 0003 records the Day-panel/note/keyboard design and alternatives; ADR
  0002 is amended rather than rewritten.

### Accessibility / UX (manual + axe + measurements)
- axe-core: **0 violations** on Today view with a completed task + open note
  editor, and on day detail with completed/open tasks + saved note. Only
  `color-contrast` is disabled (jsdom has no paint); jsdom's harmless
  "canvas getContext not implemented" notice appears in output.
- Measured contrast: all text pairs ≥ 4.57:1 on their actual surfaces (ink
  16.09, muted 5.77, faint 4.57, accent-strong 8.27, danger 9.23, demo badge
  6.54, tooltip 16.09/11.69, undo 14.74/7.26; focus/selected accent 5.36).
- Colour-blind check: Machado-2009 simulations give adjacent-level ΔE minima of
  13.2 (protanopia), 11.5 (deuteranopia), 16.3 (tritanopia), vs ~2.3 JND; levels
  also have monotonic luminance (0.843 → 0.108) and text/tooltip/legend/heading
  labels carry count meaning without colour.
- Keyboard-only flow verified end to end in tests (grid → day detail → Tab
  through Back/Hide/Note → Enter expands and focuses textarea → type → save →
  remount → keyboard-only return shows the note). Roving tabindex means 365
  buttons add only one tab stop.
- Visual pass at 1140 × 459, 360 × 780 (touch emulation), and 820 × 304 confirmed
  hierarchy, spacing, note preview/editor, day-detail header/back pill, tooltip
  styling/flip, compact size, and stacked mobile layout; no horizontal page
  overflow at 360 px.
- **Remaining non-blocking gaps:** native screen-reader session and physical
  phone pass are still recommended (M5/M6); note expanded state and panel
  visibility are not persisted across launches; past-day tasks are read-only;
  note clears are not undoable; a hard process kill within the 500 ms debounce
  before blur/flush could lose the last keystrokes; "Today" header toggle label
  stays "Today" while a past day is open (back pill + date heading clarify).

### Maintainability / docs
- New modules have plain-language headers explaining why, data semantics, and
  pitfalls (e.g., why whitespace notes are special, why `memo` must not ignore
  `onSelectDay`, why inputs stay enabled, why note body is wiped on clear).
- Tests: 66 UI tests across 7 files plus 46 core unit + 2 doctests, 5 desktop,
  3 server. `npm run check` and `--no-bundle` Tauri build are the recorded gate.
- Docs updated: README (with fresh desktop/phone screenshots), ARCHITECTURE,
  UX (keyboard model, contrast, CVD), development guide, roadmap, ADR 0003,
  ADR 0002 amendment, skills registry + `verify-tabular` skill, handoff, this
  review.
- CI workflow still not observed remotely; Linux build/runtime still unverified.

## 4. Verification evidence

| Check | Result |
| --- | --- |
| `npm run lint` | Pass, 0 problems |
| `npm run typecheck` | Pass (`tsc -b`) |
| `npm run test:ui` | **66 passed** / 7 files (heatmap helpers 15, backend 8, heatmap component 10, note hook 8, rollover 6, App 17, axe 2) |
| `npm run build:ui` | Pass; JS 250.26 KB raw / **78.04 KB gzip**; CSS 17.58 KB raw / **4.31 KB gzip**; HTML 0.67 KB |
| `cargo fmt --all --check` | Pass |
| `cargo clippy --workspace --all-targets -- -D warnings` | Pass |
| `cargo test --workspace` | Pass: **46 core + 5 desktop + 3 server** unit tests, **2 core doctests** |
| Tauri `build --debug --no-bundle` | Pass (final binary rebuilt after last code change) |
| Core persistence | Note + task file-backed reopen tests pass |
| Headless Edge/CDP visual pass (production build, demo backend) | Today view 2 tasks / 1 done → open note autosaved "Saved" → Jan 1 day detail with custom tooltip → past-day note saved → Back to Today → 360 × 780 touch layout → compact 820 × 304. Fresh 360 px load: `scrollLeft 392` / max 404, active day today, doc width 360 = viewport, `(pointer: coarse)` true. |
| Native desktop runtime | Final binary built and launched for owner playtest at 1140 × 420 with real SQLite; initial M2 Today/day-panel window captured via PrintWindow. Automated mouse/keys were not replayed in the native window during M2 (desktop session was occupied); native M2 note/day-detail flow relies on the automated + CDP evidence above. |
| Server | Unchanged; 3 tests pass; no M2 server work in scope |
| CI on GitHub | **Not run remotely** |

## 5. Residual risks / follow-ups (non-blocking for M2)

1. **Native M2 interaction gap:** note editing/day-detail/tooltip were not
   scripted inside the Tauri window; the owner playtest will cover this. If a
   Tauri IPC mismatch exists it would most likely be an argument-name typo in
   `get_day_note`/`save_day_note` — both use `{date}`/`{date, body}` matching
   existing tested camelCase rules, and compile/tests pass.
2. **Debounce vs hard kill:** 500 ms unsaved window before flush; consider a
   Tauri `close-requested` flush in M3/M6.
3. **Note clear is destructive by design** (no undo); exporting/backup arrives
   in M6.
4. **Read-only past tasks:** backfilling/editing tasks on previous days is a
   future feature requiring a date-picker UX decision.
5. **Panel/note-open state not persisted:** opens Today with note collapsed each
   launch.
6. **Test output noise:** axe in jsdom prints the canvas notice; harmless.
7. **Linux/physical phone/screen reader** still unverified; coordinate in M3/M5.
8. **M3 (server API + PWA + auth) not started yet** — next milestone.
