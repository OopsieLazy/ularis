# ADR 0003 — M2: unified Day panel, collapsible daily notes, keyboard heatmap

- **Status:** Accepted and implemented (2026-12-18), Milestone 2
- **Deciders:** Owner (approved roadmap M2 and said "continue on to next");
  Agent (design details)
- **Related:** `docs/roadmap.md` M2, ADR 0002, `docs/ARCHITECTURE.md`,
  `docs/ux.md`, `docs/reviews/2026-12-18-m2-notes-accessibility-review.md`
- **Amends:** ADR 0002's open-window height (340 → 420). Hidden compact size
  stays 820 × 304.

## Context

Milestone 2 adds three capabilities that all touch the same small window:
1. a free-form daily note on any calendar day, autosaved locally;
2. day detail when a heatmap square is selected (that day's tasks, count, note);
3. keyboard and screen-reader access to the heatmap and its tooltip.

ADR 0002 approved one right-hand panel and warned that notes/day detail should
reuse it "or get their own owner decision". The owner approved the M2 roadmap
and asked the agent to continue, so the design below keeps the panel as the only
secondary surface and avoids adding sidebars, modals, or new windows.

## Decision

### 1. One Day panel, two views

The existing right-hand panel (`#today-panel`, 300 px) switches its content based
on the active date:

- **Today view** (`pickedDate === null`): the M1 quick-add, interactive task
  list, and Undo bar, now followed by the daily note section.
- **Day detail** (any other date selected from the heatmap): a "‹ Today" back
  pill, the formatted date heading + weekday and completion count, a
  **read-only** list of that day's tasks, and the same daily note section.

The "Today" toggle is still opened from the header and is reset to Today
whenever the panel is hidden/reopened or the year is changed. Selecting a day
while the panel is hidden opens it. Selecting today's square returns to Today.

Read-only past/future tasks are non-interactive spans with an accessible
"Completed:" / "Open:" prefix rather than disabled form controls. Adding or
editing tasks on other days is intentionally out of scope; notes are editable on
every day.

### 2. Window sizing and responsive rules

- Panel open (launch default): **1140 × 420** logical px (was 1140 × 340). The
  extra 80 px gives the task list and an expanded note editor room without
  scrolling the page.
- Panel hidden: **820 × 304** unchanged — the compact heatmap-only window.
- ≤ 920 px: panel stacks below the heatmap with a 380 px height (400 px at
  ≤ 640 px) and the page scrolls vertically.
- Fresh phone load at 360 px: the viewport reports `pointer: coarse`; controls
  receive ~40–44 px targets and inputs use 16 px text to avoid iOS focus zoom;
  the heatmap scroller opens near today (verified: `scrollLeft` 392 of max 404,
  active day = today) and `document.scrollWidth === window.innerWidth` (no page
  overflow). A ResizeObserver keeps the active cell visible after window resizes
  or panel toggles.

### 3. Daily note section — collapsible and autosaving

- A single row at the bottom of the panel: note icon, "DAILY NOTE" eyebrow, a
  one-line preview (or gentle prompt), and a chevron. Collapsed by default so
  tasks keep the space; a saved note's preview remains visible.
- Activating the row expands a 3-row textarea that receives focus immediately;
  the toggle button stays mounted, so collapsing returns focus to it.
- **Validation:** body ≤ 10,000 Unicode characters (`DAY_NOTE_MAX_CHARS` in
  `crates/core/src/validation.rs`). Non-empty notes keep exact formatting.
  Empty or whitespace-only bodies **clear** the day's note.
- **Clear semantics (core):** `save_day_note` wipes `body` to `''`, sets
  `deleted_at` and `updated_at`, and returns `null`. The tombstone row survives
  for future sync, the user's text does not linger in SQLite. Saving again
  revives the same row (keeping `created_at`) via one `INSERT … ON CONFLICT DO
  UPDATE … RETURNING` statement inside a transaction. A clear on a day with no
  note is a no-op and creates no row.
- **Autosave (UI):** `useDayNote` waits 500 ms after the last keystroke, then
  saves. Blur, collapsing the editor, Back to Today, selecting another day,
  hiding the panel, and changing year all call `flush()`. Saves run through a
  single promise chain so an earlier slow write can never overtake a newer
  draft. State is keyed by `{backend, date}`; unresolved saves for a previous
  date are ignored by the UI and a cleanup flush persists a draft when the date
  key changes (including midnight rollover mid-sentence).
- **Error handling:** a failed save keeps the draft, stops the debounce loop
  (no hammering), and shows "Could not save…" + Retry. Typing again clears the
  error and schedules a new save. A failed **load** keeps the textarea disabled
  and offers "Try again" — the user cannot overwrite an unseen note.
- Status line: "Notes save automatically" (clean, untouched) → "Saving…"
  (dirty or in flight) → "Saved" (after a successful write); loading and errors
  use their own states.
- Browser demo backend mirrors the core's observable note behaviour in memory
  and keeps the "Demo · not saved" badge honest.

### 4. Keyboard-accessible heatmap with a single tooltip

- Real days are `<button type="button">` elements; padding cells remain
  decorative spans. The week grid is a `role="group"` named "Days in {year}" and
  described by visually hidden keyboard instructions.
- **Roving tabindex:** only the active cell has `tabIndex=0`; all others are
  `-1`. Default active day is today in the current year, otherwise January 1.
- **Keys:** ArrowLeft/ArrowRight move ∓7 days; ArrowUp/ArrowDown move ∓1 day;
  Home jumps to January 1; End jumps to December 31; Enter/Space natively
  activate the button and open that day in the panel. Recognised keys always
  `preventDefault()` so the page never scrolls while navigating, even at a
  clamped year boundary. Unrelated keys (e.g., Tab) are untouched.
- **Selection markers:** today keeps its ink ring (`aria-current="date"`);
  another selected day gets a green outer halo. Selecting today does **not**
  add a second halo.
- **Tooltip:** one positioned `.heatmap-tooltip` inside `.heatmap-stage`
  replaces native `title` attributes. It appears on pointer hover and keyboard
  focus, uses the weekday + full date + count (`Thursday, January 1, 2026` /
  `No completed tasks`), flips below cells near the top edge, clamps horizontally
  inside the stage, hides on blur/pointer leave/scroll/selection, and is
  `aria-hidden` because every button's accessible name already carries the full
  date, count, and optional "(today)".
- **Performance:** `DayCell` is memoised and all handlers are delegated on the
  week container; the exported component is memoised with shallow props. The
  `onSelectDay` callback is read through an always-current ref.

### 5. Midnight rollover

- Pure helpers `millisecondsUntilNextLocalMidnight` and `nextLocalDayIso` use
  local `Date` parts (DST-safe). `useToday()` schedules a timeout at next local
  midnight + 250 ms, resyncs on `focus`/`visibilitychange` after sleep, and
  returns the same string when the date is unchanged (duplicate triggers are
  no-ops).
- App state uses `pickedDate === null` = "follow Today" and `viewedYear ===
  null` = "follow current year". At midnight the Today view, its tasks, note,
  heatmap highlight, and (across New Year) the viewed year advance automatically;
  an explicitly opened past day stays put. Summaries are refetched for the year
  (dependency includes `todayIso`) so yesterday's square reflects persisted
  completions. Quick-add is never disabled during the reload, so a focused input
  does not blur; delayed task responses merge with any task created meanwhile.

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| Day detail surface | Reuse right panel with Today/detail views | Popover over heatmap, new modal, second panel | No new sidebar/modal surfaces; keyboard focus order stays linear; ADR 0002 prefers this |
| Note placement | Collapsible row + preview at panel bottom | Always-visible textarea, separate notes tab | Always-open editor steals task space; tabs add navigation; progressive disclosure matches "notes quick to open, stay out of the way" |
| Past-day tasks | Read-only list | Fully editable tasks on any date | Adds date-picker/backfill UX and undo semantics outside M2 scope; note + reflection is the M2 goal |
| Window height when panel open | 1140 × 420 | Keep 340 and let panel scroll internally | 340 left ~2 rows once a note was open; 420 fits tasks + note comfortably while remaining compact |
| Tooltip implementation | Single positioned element + aria labels on buttons | Per-cell CSS tooltip or keep native `title` | Per-cell tooltips add 365 hidden nodes and clip inside scroller; native `title` cannot style or appear on keyboard focus reliably; one element is cheap |
| Clear semantics | Soft-delete tombstone + wipe body | Hard delete row or keep old text | Hard delete breaks sync tombstone strategy; keeping old text surprises users who cleared a private note |
| Keyboard model | Arrow ±1 day / ±7 days, Home/End year bounds | Full ARIA grid with 2-D row/column semantics | Calendar layout is column-major weeks; button-group with documented keys is simpler, testable, and screen-reader labels are complete |

## Consequences

**Positive**

- Notes, day detail, tooltip, and keyboard navigation ship without a new
  sidebar, modal, router, or state library.
- Core remains the single source of note semantics (validation, clear/revive,
  timestamps) for the future HTTP API.
- Keyboard-only path is fully tested (arrows → Enter → Tab → type → save →
  reload) and axe-core finds no violations in Today or day-detail views.
- Build stays within budget: 78.04 KB gzip JS (≤ 100 KB), 4.31 KB gzip CSS
  (≤ 20 KB).
- Phone layout verified at 360 px with no horizontal page overflow; heatmap
  scrolls to today via its own scroller.

**Negative / trade-offs**

- The Today panel title toggle still reads "Today" even when the panel is
  showing another day; the in-panel "‹ Today" pill and date heading clarify the
  current view. Renaming the toggle can be revisited with owner feedback.
- Only the latest deleted task has Undo; note clears are not undoable (typing
  again restores, but cleared text is wiped by design).
- Autosave is debounced 500 ms. A hard process kill inside that window before a
  blur/flush can lose the last few keystrokes; explicit blur/collapse/day change
  flush covers normal use. Tauri close-requested flush could be added later.
- Note expand/collapse state and panel visibility are not persisted across
  launches.
- Past-day tasks are read-only; users cannot backfill tasks into earlier days.
- `aria-live` on the note status announces "Saving…"/"Saved" transitions; the
  old task-list `aria-live` region was removed as too verbose.

**Follow-ups**

- M3: reuse `TaskBackend` methods for HTTP API + auth, serve PWA, phone on LAN.
- M4: sync includes `day_notes` soft-delete/revive rows; tombstones are already
  compatible.
- M6: decide whether to remember panel/note state, add close-requested flush,
  and run a native screen-reader session.

## Verification

- Core: 46 unit tests + 2 doctests (13 new for notes/validation/codec).
- Desktop: 5 tests; `get_day_note` / `save_day_note` commands and 1140 × 420
  window compiled and built with `--no-bundle`.
- UI: 66 tests across 7 files, including hook tests for autosave/serialization/
  retry/clear/date-switch flush, rollover helper + `useToday`, component
  keyboard/tooltip tests, App keyboard-only note flow, and two axe-core scans.
- Production build + headless Edge/CDP visual pass at 1140 × 459, 820 × 304,
  and 360 × 780 (touch emulation).
