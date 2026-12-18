# UX and visual design

> The heatmap is the product. Every other control earns its place or is removed.
> Current state: **Milestone 1** — real local tasks, optimistic heatmap
> feedback, and the hideable right-hand Today panel (ADR 0002). Day notes,
> keyboard day exploration, and midnight rollover arrive in M2.

## 1. Feel

- **Calm, warm, quietly rewarding.** Off-white paper background, white cards,
  green progress, no attention-hungry gradients, no confetti.
- **Heatmap first, tasks beside it.** The contribution grid always stays
  visible. The Today panel is a working surface on the right that can disappear
  completely when the user wants just the tracker.
- **ADHD-friendly.**
  - Low-friction capture: the quick-add input is focused on launch; type, press
    Enter, keep typing for the next task (focus is never dropped after adding).
  - Immediate reward: checking a task recolours today's square in the same
    frame, before the local write even finishes. A failed write rolls back
    calmly with an inline message — no harsh modal.
  - No shame: empty days are soft grey-green, never red; zero tasks reads
    "no tasks yet", not "you failed".
  - Stable list: completing a task never reorders rows under the cursor.
  - Forgiving delete: the row disappears at once, and a six-second **Undo**
    restores the exact same task (id and completion state) via soft delete.

## 2. Window and layout

| Property | Value |
| --- | --- |
| Desktop window, Today panel open (launch default) | **1140 × 340** logical px |
| Desktop window, Today panel hidden | **820 × 304** logical px (heatmap-only) |
| Minimum window | 360 × 300; resizable |
| Page max width | 1240 px, centered |
| Header | Brand + tagline left; optional demo badge, year switcher, and **Today** panel toggle right |
| Main | Heatmap card (left/hero) + optional 300 px Today panel (right), 12 px gap |
| Stack breakpoint | ≤ 920 px: panel moves below the heatmap and the page scrolls |

Header controls, left to right at the right edge:

1. **"Demo · not saved" badge** — appears only in a plain browser/test build
   using the in-memory demo backend. Never shown in the desktop app or with
   real hosted-API data.
2. **Year switcher** — `‹ 2026 ›` inside a pill; range 2000–2100. Changing the
   year reloads heatmap summaries; today's panel always shows today.
3. **Today toggle** — pill with a list icon and "Today". `aria-pressed` shows
   whether the panel is open; `aria-controls="today-panel"` points at the panel
   while it exists. Hiding returns the shell to heatmap-only; opening widens it.

### Today panel (300 px, right)

| Area | Behaviour |
| --- | --- |
| Header | "Today" + subtitle `December 18, 2026 · 1 of 2 done`; close icon button (`Hide task panel`) |
| Quick-add | Text input (max 200 chars) + square "+" button. Enter or click adds. Input stays enabled and focused while adding; only the button disables for the few ms of the write. Input disables only during initial load. |
| Empty state | Dashed card: "Nothing here yet. / Add one small thing to start the day." Appears only after loading completes. |
| Task row | Checkbox (16 px, accent green) · title button · trash button (24 px) |
| Completed row | Checkbox checked, title muted + line-through; stays in place |
| Inline edit | Clicking the title replaces it with a focused, selected input + green check button. Enter or check saves; Escape cancels; blank titles show an error and keep the input open. |
| Delete | Row disappears immediately. Once soft-delete is persisted, a dark bar overlays the panel bottom: "Task deleted. [Undo]" for 6 seconds. Undo restores the task. |
| Long lists | The task list region scrolls inside the panel; the panel never grows the window. While the Undo bar is visible, extra bottom padding keeps the last row reachable. |
| Loading | Panel header shows `loading…`; list region stays empty (no spinner). Local loads are effectively instant. |

The quick-add input and task rows rely on a single error surface: a full-width
calm-red banner (`role="alert"`) above the workspace with a Dismiss button.
Errors are user-safe messages; storage internals never appear in the UI.

## 3. Heatmap specification

GitHub-style contribution graph: **columns are weeks, rows are weekdays**,
Sunday at the top, 53 or 54 columns per year.

| Element | Rule |
| --- | --- |
| Cell | 10 × 10 px, 2.5 px radius, 3 px gap |
| Weekday labels | "Mon", "Wed", "Fri" only, 9 px, right-aligned |
| Month labels | Three-letter names placed above the week column where each month starts, 9.5 px |
| Empty padding | Days before Jan 1 / after Dec 31 are transparent, no square |
| Today marker | 1.5 px ink ring offset 1.5 px around the cell; fill still shows the true level |
| Hover | Cell scales to 1.25 with native tooltip: "December 18, 2026: 3 tasks completed (today)" |
| Cell count | Always one real calendar day (365, or 366 in leap years) |
| Data source | Loaded days come from core `list_day_summaries(year)` (`heatLevel` authoritative). Today's square is merged from the live task list so optimistic toggles recolour instantly. |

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

The scale steps differ in **lightness as well as hue**, and every cell has a
text tooltip, so meaning is not carried by colour alone for sighted users.
Keyboard-accessible per-day exploration is M2.

### Footer (inside the heatmap card)

- Left: today's status with a green dot. Copy changes with state:
  - loading: "Today: loading…"
  - no tasks: "Today: no tasks yet"
  - partial: "Today: 1 of 2 tasks done"
  - complete: "Today: all 2 tasks done"
  - other year: "2027: 12 tasks across 9 active days"
- Right: "Less ▢▢▢▢▢ More" legend (5 levels), exposed as a single labelled image
  to assistive tech.

## 4. Colour and contrast

Measured with the WCAG relative-luminance formula on 2026-12-18:

| Token | Hex | On white | Use |
| --- | --- | --- | --- |
| `--ink` | `#17241c` | **16.09:1** | Body text, primary buttons, undo bar background |
| `--muted` | `#586a5e` | **5.77:1** | Secondary text, subtitles, placeholders on inputs |
| `--faint` | `#687a6e` | **4.57:1** | Month/weekday labels, legend text, completed titles, icons |
| `--accent-strong` | `#145a32` | **8.27:1** | Pressed toggle text (7.20:1 on its green-tinted pill), Undo button text (7.26:1 on its light-green pill) |

- All text tokens above pass WCAG AA (4.5:1) for normal text. `--faint` was
  darkened from `#7a8b80` (3.60:1) during the M0 review. The quick-add input
  keeps a white background so its `--faint` placeholder stays at 4.57:1 (a
  tinted `#f8faf8` background would have dropped it to 4.35:1).
- Demo badge: `#6d531e` on `#fbf3e2` = **6.54:1**; error banner: `--danger
  #7d2d25` on `#fdf1ef` = **8.36:1**; Undo bar text `#f2f6f2` on `--ink` =
  **14.74:1**. All comfortably above AA.
- Heat cells are graphics, not text; meaning is reinforced by tooltip and
  legend. Level 0 vs level 1 is intentionally subtle but visible; the ink ring
  keeps today identifiable at every level.
- M2 must run a colour-blind simulation and a full interactive contrast audit
  (including disabled/focus states and future controls) before claiming WCAG
  2.1 AA compliance for the whole app.

## 5. Interaction rules (implemented in M1)

- **Quick-add:** type → Enter or "+" adds → input clears and keeps focus on
  success. On failure the draft stays, the button re-enables, and the banner
  explains why.
- **Toggle:** optimistic; checkbox is disabled while its write is in flight, so
  rapid double clicks cannot produce out-of-order responses. On failure, both
  checkbox and today's square roll back to the pre-click snapshot.
- **Inline edit:** title button (`aria-label='Edit "Title"'`) opens an input
  labelled "Edit task title", auto-focused with text selected. Enter/check
  saves, Escape cancels, blank input shows an error and does not close. Notes
  are sent back unchanged so editing a title never erases them.
- **Delete / Undo:** optimistic removal; Undo bar appears after persistence
  confirms. The timer lasts 6 s. Deleting a second task replaces the previous
  Undo target (latest delete only).
- **Panel toggle:** header Today button and panel close button both hide the
  panel; the header button reopens it. Tauri resizes the window; in a browser
  demo sizing is a no-op.
- **Year navigation:** previous/next buttons (2000–2100). Loaded summaries are
  keyed by year so stale responses never flash under a new year.
- **No global keyboard shortcuts yet** (other than natural Tab order, Enter to
  submit the focused form/row, and Escape in inline edit). A capture shortcut is
  an M2+ candidate and needs an owner decision.
- **Destructive actions** never use blocking browser dialogs; delete is undoable.

## 6. Accessibility notes

- Every control is a real button/input with a visible focus ring
  (`2px solid var(--accent)`, 2 px offset; quick-add/edit inputs use a green
  border + 3 px halo).
- Panel toggle exposes `aria-pressed` and `aria-controls`; the close button has
  its own label ("Hide task panel") so the two actions are distinguishable.
- Checkboxes use state-specific labels ("Mark X as done" / "Mark X as not done").
- Error banner uses `role="alert"`; Undo bar uses `role="status"`; the task list
  region uses `aria-live="polite"` (revisit if announcements feel verbose).
- The heatmap figure has one screen-reader caption and hides decorative cells
  to avoid 365 tab stops. Native tooltips serve mouse users; keyboard day
  exploration is planned for M2.
- Motion: 120 ms hover/colour transitions only; all disabled under
  `prefers-reduced-motion: reduce`.
- Known gaps for M2/M3: touch targets (24–34 px) are small for phones; heatmap
  horizontal scroll starts at January instead of the current week on narrow
  screens; midnight rollover is not live yet; keyboard per-day access is
  missing; colour-blind audit pending.

## 7. Copy tone

- Encouraging, brief, never guilt-inducing.
- Examples: "Small wins, one square at a time.", "Nothing here yet. Add one
  small thing to start the day.", "Today: 1 of 2 tasks done", "Demo · not saved".
- Avoid: streak shaming, "you failed", "nothing done", exclamation-heavy hype.

## 8. Mobile direction

- v1 phone experience remains the hosted responsive web app installable as a
  PWA (Milestone 3); no separate native UI is planned unless the owner decides.
- Touch targets of at least 44 px for real controls, scroll-to-current-week for
  the heatmap, and a focused phone pass on the stacked panel are required in
  M2/M3.
- PWA manifest, icons, service worker, and offline shell arrive in M3.
