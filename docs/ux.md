# UX and visual design

> The heatmap is the product. Every other control earns its place or is removed.
> Current state: **Milestone 2** — real local tasks + daily notes, hideable Day
> panel (Today + read-only day detail), keyboard-accessible heatmap with custom
> tooltip, midnight rollover, and a 360 px/touch pass. See ADR 0002 and ADR 0003.

## 1. Feel

- **Calm, warm, quietly rewarding.** Off-white paper background, white cards,
  green progress, no attention-hungry gradients, no confetti.
- **Heatmap first, day details beside it.** The contribution grid always stays
  visible. The right-hand Day panel shows Today by default, a selected day's
  detail when a square is activated, and a collapsible note area that stays out
  of the way until wanted.
- **ADHD-friendly.**
  - Low-friction capture: quick-add is focused on launch; type, press Enter,
    keep typing (focus is never dropped by adding or by a midnight reload).
  - Immediate reward: checking a task recolours today's square in the same frame
    before the local write finishes; failure rolls back calmly.
  - No shame: empty days are soft grey-green, never red; zero tasks reads
    "no tasks yet", not "you failed".
  - Stable list: completing a task never reorders rows under the cursor.
  - Forgiving delete: row disappears at once; a six-second **Undo** restores the
    exact task (id + completion state) through soft delete/restore.
  - Notes are one row until opened, then save themselves after 500 ms with a
    clear "Saving… → Saved" status; a failed save keeps the draft.

## 2. Window and layout

| Property | Value |
| --- | --- |
| Desktop window, Day panel open (launch default) | **1140 × 420** logical px |
| Desktop window, Day panel hidden | **820 × 304** logical px (heatmap-only) |
| Minimum window | 360 × 300; resizable |
| Page max width | 1240 px, centered |
| Header | Brand + tagline left; optional demo badge, year switcher, **Today** toggle right |
| Main | Heatmap card (left/hero) + optional 300 px Day panel (right), 12 px gap |
| Stack breakpoint | ≤ 920 px: panel moves below the heatmap (380 px tall; 400 px at ≤ 640 px) and the page scrolls vertically |

Header controls, left to right at the right edge:

1. **"Demo · not saved" badge** — only in a plain browser/test build using the
   in-memory demo backend. Never shown in the desktop app or with real hosted-API
   data. Copy explicitly says tasks and notes are not saved.
2. **Year switcher** — `‹ 2026 ›` pill, range 2000–2100. Changing year reloads
   heatmap summaries, flushes the note, and resets a selected past day so the
   panel returns to Today.
3. **Today toggle** — pill with list icon and "Today". `aria-pressed` shows
   whether the panel is open; `aria-controls` points at `#today-panel` while it
   exists. Hiding flushes the note, returns the panel to Today, and shrinks the
   window to 820 × 304; opening widens it to 1140 × 420.

### Day panel (300 px, right)

The panel has one DOM container and two views:

#### Today view (`activeDate === todayIso`)

| Area | Behaviour |
| --- | --- |
| Header | "Today" + subtitle `December 18, 2026 · 1 of 2 done`; close icon button (`Hide task panel`) |
| Quick-add | Text input (max 200) + square "+" button. Enter/click adds. Input is **never disabled** (disabling a focused input blurs it); Add button disables only while the short write runs. If a task is added while an initial/day-rollover list request is pending, the delayed list response merges with it. |
| Empty state | Dashed card: "Nothing here yet. / Add one small thing to start the day." after loading completes. |
| Task row | Checkbox (16 px, accent green) · title button · trash button (24 px) |
| Completed row | Checked box, muted + strike-through title (continuous line); stays in place |
| Inline edit | Clicking the title opens a focused, selected input + green check button. Enter/check saves; Escape cancels; blank titles error and keep the input open. Notes are preserved. |
| Delete | Row disappears immediately. Once soft-delete persists, a dark **Undo** bar appears in normal flow below the list (never overlaid on the note editor) for 6 s. Undo restores the task. |
| Task list | Scrolls inside its region; many tasks never grow the window. |

#### Day detail (any other date selected from the heatmap)

| Area | Behaviour |
| --- | --- |
| Header | Back pill `‹ Today` (`aria-label="Back to today"`), the full date heading (e.g., "January 1, 2026"), subtitle `Thursday · no tasks` / `Thursday · 1 of 2 done`, and close button |
| Tasks | **Read-only** list of that day's tasks with a visual state box (empty rounded square vs green check) and an accessible prefix ("Completed: " / "Open: "). No checkboxes, edit, or delete controls; titles may wrap to show full text. Empty copy: "No tasks on this day. / You can still leave a note below." |
| Returning | Back pill returns to Today; hiding the panel also resets to Today; selecting today's square returns to Today. Selecting a day while the panel is hidden opens the panel. |
| Scope | Adding/editing tasks on other dates is intentionally out of scope for M2. |

#### Daily note (both views, bottom of panel)

- Collapsed by default as a single row: note icon, uppercase eyebrow **DAILY
  NOTE**, a one-line preview or gentle prompt ("Add a note for today…" / "Add a
  note for this day…"), and a chevron. Preview collapses whitespace and is
  ellipsised. After saving, the preview remains visible when collapsed.
- Clicking/Enter/Space on the row expands a 3-row textarea (auto-focused) and
  flips the chevron. The toggle button stays mounted, so collapsing returns
  keyboard focus to it instead of dropping focus. Expanded state persists while
  moving between dates within the same open panel.
- The textarea placeholder is reflective, not demanding: "A line about today, a
  win, or something to remember…" / "What happened on this day? A win, a
  thought, something to remember…".
- Status row under the textarea: "Loading…" → "Notes save automatically" (clean,
  untouched) → "Saving…" (dirty or write in flight) → **"Saved"** (green).
  Failures show the sanitised error in red with a **Retry** button for saves or
  **Try again** for loads. A failed load disables the textarea until retry so an
  unseen note can never be overwritten. When collapsed, error states are
  surfaced on the row: "Note unavailable — open to retry" or "Not saved — …".
- Typing enforces the same 10,000-character limit as core (`maxLength`). Clearing
  the textarea (or leaving only whitespace) and saving clears the note: core
  wipes the body, keeps a tombstone, and returns `null`; the preview returns to
  the empty prompt. Note clears are not undoable.
- Motion: chevron rotates 120 ms; all motion disabled under reduced-motion.

### Error banner

A full-width calm-red banner (`role="alert"`) above the workspace with a
Dismiss button reports user-safe failures (task mutations, summaries, past-day
load). Note load/save errors stay inline in the note editor so the draft and
retry action sit next to the text. Storage internals never appear in the UI.

## 3. Heatmap specification

GitHub-style contribution graph: **columns are weeks, rows are weekdays**,
Sunday at the top, 53 or 54 columns per year.

| Element | Rule |
| --- | --- |
| Cell | 10 × 10 px button (padding cells are decorative spans), 2.5 px radius, 3 px gap |
| Weekday labels | "Mon", "Wed", "Fri" only, 9 px, right-aligned, `aria-hidden` |
| Month labels | Three-letter names above the week column where each month starts, 9.5 px, `aria-hidden` |
| Empty padding | Transparent span with `aria-hidden`, not focusable |
| Today marker | 1.5 px ink ring offset 1.5 px + `aria-current="date"`; fill still shows the true heat level |
| Selected past day | 1.5 px white gap + 2 px green halo (`--accent`) outside the cell. Selecting today does **not** add a second halo. |
| Hover / focus | Cell scales to 1.3, gets a 2 px green focus outline (when keyboard-focused), and the single tooltip appears |
| Tooltip | Dark pill: weekday + full date (`Thursday, January 1, 2026 · Today` when current) and count (`3 tasks completed` / `No completed tasks`). Flips below cells near the top edge, clamps horizontally, hides on blur/leave/scroll/selection. `aria-hidden` — button labels carry the same info. |
| Cell count | One real calendar day per button: 365, or 366 in leap years (53 or 54 weeks) |
| Data source | Loaded days come from core `list_day_summaries(year)` (`heatLevel` authoritative). Today's square is merged from the live task list so optimistic toggles recolour instantly. |

### Keyboard model

| Key | Action |
| --- | --- |
| Tab / Shift+Tab | Enter the heatmap at the single active day or leave it. Only one cell is in the tab order (roving tabindex). Other controls follow in DOM order: header controls, then the Day panel. |
| ArrowUp / ArrowDown | Move ∓1 calendar day (clamped to the displayed year) |
| ArrowLeft / ArrowRight | Move ∓7 calendar days (same weekday, previous/next week; clamped) |
| Home / End | Jump to January 1 / December 31 of the displayed year |
| Enter / Space | Open the focused day in the Day panel (native button activation) |

- Recognised navigation keys always call `preventDefault()`, so pressing arrows
  at a year boundary never scrolls the window.
- The default active day is today in the current year, otherwise January 1.
  Focusing a cell makes it the roving tab stop; pressing an arrow moves DOM focus
  and the tooltip with it.
- Each button's accessible name: `"Friday, December 18, 2026: 3 tasks completed
  (today)"` or `"…: no completed tasks"`. The week group is named
  `"Days in 2026"` and linked via `aria-describedby` to visually hidden
  instructions describing the keys above. The figure caption summarises the
  year's total completions and active days.
- The active cell is kept visible inside the horizontal scroller on active-day
  changes, viewport resizes, panel toggles, and phone rotation (ResizeObserver).
  On a fresh 360 px load the active day is today, so the grid opens near the
  current week instead of January. On desktop nothing overflows and nothing
  scrolls.

### Scoring (fixed thresholds)

| Completed tasks that day | Level | Colour token | Hex |
| --- | --- | --- | --- |
| 0 | 0 | `--heat-0` | `#e9eee8` |
| 1 | 1 | `--heat-1` | `#b7dfc0` |
| 2–3 | 2 | `--heat-2` | `#7bc58c` |
| 4–5 | 3 | `--heat-3` | `#3c9e59` |
| 6+ | 4 | `--heat-4` | `#176a3b` |

Why fixed: a relative scale makes yesterday's green fade when tomorrow is more
productive. Fixed levels keep every square a permanent, honest record of that
day. The table lives authoritatively in `crates/core/src/heatmap.rs`; the
TypeScript copy in `apps/ui/src/features/heatmap/heatmap.ts` is used only for
optimistic recolouring of today's square and the browser-demo/test backend.

### Colour-blind verification (computed 2026-12-18)

- **Relative luminance is monotonic across levels:** 0.843 (L0) → 0.666 (L1) →
  0.460 (L2) → 0.261 (L3) → 0.108 (L4). Contrast against white rises from
  1.18:1 (L0) to 1.47:1, 2.06:1, 3.37:1, and 6.64:1 (L4). Even in greyscale the
  five steps get steadily darker, so today's green square reads as stronger than
  an empty day without relying on hue.
- **Simulated colour-vision deficiency:** using the Machado et al. (2009)
  severity-1.0 matrices on linear RGB and CIELAB ΔE76 between adjacent levels:

  | Simulation | L0→L1 | L1→L2 | L2→L3 | L3→L4 | Min ΔE |
  | --- | --- | --- | --- | --- | --- |
  | Normal vision | 20.2 | 22.6 | 18.9 | 22.2 | 18.9 |
  | Protanopia | 13.2 | 17.1 | 17.0 | 21.5 | 13.2 |
  | Deuteranopia | 11.5 | 15.5 | 16.6 | 20.1 | 11.5 |
  | Tritanopia | 16.3 | 17.4 | 17.1 | 20.0 | 16.3 |

  All adjacent pairs remain well above the ~2.3 ΔE just-noticeable difference
  (smallest gap: 11.5 under deuteranopia). This is an algorithmic check, not a
  clinical test, and it does not replace the label/tooltip text that conveys the
  exact count without colour.
- Level meaning is additionally carried by the footer **legend**, the per-day
  tooltip text, the day heading completion count, and the full screen-reader
  labels.

## 4. Colour and contrast

Measured with the WCAG relative-luminance formula on 2026-12-18:

| Token / pair | Hex pair | Contrast | Use |
| --- | --- | --- | --- |
| `--ink` on white | `#17241c` / `#ffffff` | **16.09:1** | Body text, primary buttons, focus text |
| `--muted` on white | `#586a5e` / `#ffffff` | **5.77:1** | Secondary text, subtitles, input placeholders (quick-add is white) |
| `--faint` on white | `#687a6e` / `#ffffff` | **4.57:1** | Month/weekday labels, legend, completed titles, note status/placeholder |
| `--accent-strong` on white | `#145a32` / `#ffffff` | **8.27:1** | Pressed Today toggle (7.20:1 on its tinted pill), Undo label (7.26:1 on its pill), "Saved" note status |
| `--danger` on white | `#7d2d25` / `#ffffff` | **9.23:1** | Note error status / Retry text (8.36:1 on the banner tint `#fdf1ef`) |
| Demo badge | `#6d531e` / `#fbf3e2` | **6.54:1** | "Demo · not saved" |
| Undo bar text | `#f2f6f2` / `#17241c` | **14.74:1** | "Task deleted." |
| Tooltip strong / secondary | `#ffffff` / `#cfe0d3` on `#17241c` | **16.09:1 / 11.69:1** | Date line / count line |
| `--accent` on white | `#1c7a44` / `#ffffff` | **5.36:1** | Focus rings, selected halo, links-style action hover (≥ 3:1 for UI graphics) |

- The quick-add input stays white so its `--faint` placeholder keeps 4.57:1 (a
  grey-tinted field would drop it below AA). Note textarea and edit fields are
  also white with green focus halo.
- Heat cells are graphics, not text; their meaning is reinforced by tooltip,
  legend, and labels as described above.

## 5. Responsive and touch behaviour

- **≤ 920 px:** workspace becomes one column; Day panel sits under the heatmap at
  380 px (400 px at ≤ 640 px) and the page scrolls. The `.task-panel` never
  forces horizontal page overflow; the heatmap scrolls inside its own region.
- **Fresh 360 px load (verified in headless Edge with touch emulation):**
  - document width = 360 px = viewport width (no horizontal page scroll);
  - heatmap scroller is 722 px wide in a 318 px viewport and opens at
    `scrollLeft = 392` of max 404 with active day = today (near the latest week);
  - `(pointer: coarse)` matched and touch-target rules applied.
- **Coarse-pointer targets:** header icon buttons 36 px; Today toggle/back pill
  40/36 px; quick-add input & Add button 44 px with 16 px text (prevents iOS
  focus zoom); task rows ≥ 40 px, checkboxes 20 px, delete/save 40 px; note
  toggle ≥ 44 px; note textarea 16 px text / ≥ 88 px tall; Undo and Retry ≥ 36 px.
- **Header wrapping:** brand hides its tagline and header actions wrap right-
  aligned so demo badge, year switcher, and Today toggle stay reachable at
  360 px. The brand row sits above the action row at phone width.
- Choosing a day while the panel is hidden opens the stacked panel below the
  heatmap; Back to Today restores Today.
- The PWA manifest, service worker, install icons, and offline shell arrive in
  M3. Native mobile wrappers are not planned for v1 (owner confirmed PWA).

## 6. Accessibility verification

- **Automated axe-core scan (M2):** `src/a11y.test.tsx` runs axe on real rendered
  markup for (a) Today view with a completed task and an open note editor and
  (b) day-detail view with completed/open tasks and a saved note. Both scans
  report **zero violations** with `color-contrast` disabled because jsdom has no
  paint/layout engine. The scan logs a harmless jsdom "HTMLCanvasElement
  getContext not implemented" notice. Contrast is covered by the measured ratios
  above; keyboard behaviour by the tests below.
- **Keyboard-only automated flow:** heatmap focus → End/Home → Enter opens day
  detail → Tab through Back, Hide, Daily note → Enter expands and focuses the
  textarea → type → save → remount → keyboard-only return shows the saved note.
  Component tests cover arrows ±1/±7, Home/End, clamping, Tab untouched,
  Enter/Space activation, and tooltip focus/hover/blur/leave/click.
- **Screen reader text:** each day button has a complete date + count + today
  label; group instructions via `aria-describedby`; figure caption summarises the
  year; note toggle exposes `aria-expanded`/`aria-controls`; textarea has a
  date-specific label and is described by the live status text; error banner uses
  `role="alert"`; Undo bar uses `role="status"`.
- **Focus management:** roving tabindex gives one heatmap tab stop; clicking a
  day leaves focus on the grid cell so the next Tab enters the Day panel's Back /
  Hide / note controls; note toggle stays mounted when collapsing.
- **Remaining limits:** native screen-reader session and real-device phone pass
  are still recommended (M5/M6); past-day tasks are read-only by design; note
  autosave debounce means a hard process kill within 500 ms of the last keystroke
  before blur/flush can lose those keystrokes.

## 7. Copy tone

- Encouraging, brief, never guilt-inducing.
- Examples: "Small wins, one square at a time.", "Nothing here yet. Add one
  small thing to start the day.", "No tasks on this day. You can still leave a
  note below.", "A line about today, a win, or something to remember…", "Today:
  1 of 2 tasks done", "Saved", "Demo · not saved".
- Avoid: streak shaming, "you failed", "nothing done", exclamation-heavy hype.
