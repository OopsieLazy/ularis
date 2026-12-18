# UX and visual design

> The heatmap is the product. Every other control earns its place or is removed.
> Current state: Milestone 0 shell with deterministic **preview data**. The UI
> clearly labels this with a "Preview data" badge until Milestone 1 connects
> real storage.

## 1. Feel

- **Calm, warm, quietly rewarding.** Off-white paper background, one white card,
  green progress, no gradients shouting for attention, no confetti.
- **One obvious job per screen.** At rest the desktop window is: brand + year
  switch on top, the year's contribution grid in the middle, today's stat and
  legend underneath. Finished.
- **ADHD-friendly.** Low-friction capture (type, press Enter), immediate visual
  reward (square gets greener with no spinner), neutral empty days (level 0 is a
  soft grey-green, never red or a broken streak), and no shame copy.

## 2. Window and layout

| Property | Value |
| --- | --- |
| Default desktop window | 820 × 304 logical px (compact by design) |
| Minimum window | 360 × 300, resizable |
| Page max width | 920 px, centered; content breathes on larger windows |
| Header | Brand mark + "Tabular" + tagline on the left; "Preview data" pill + year switcher on the right |
| Main card | Heatmap + footer row only |
| Footer | Today's preview stat (left) and "Less ▢▢▢▢▢ More" legend (right) |

At 820 px wide the 53-column grid fits with room to spare. A 54-column year
(leap year starting on Saturday, e.g., 2028) still fits and scrolls if a window
is narrower. Below 640 px the tagline hides, the header may wrap to keep the
preview disclaimer visible, and the grid scrolls horizontally rather than
shrinking cells below 10 px.

### Planned additions (not in the skeleton)

Milestone 1 adds task capture without turning the window into a dashboard. The
approved direction must keep the heatmap visible above the fold and treat
today's tasks as a slim bar or expandable panel. Milestone 2 adds a day-detail
view for tasks + notes. Neither layout has been approved yet; see
`docs/roadmap.md`.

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
| Cell count | Always one cell per real calendar day (365, or 366 in leap years) |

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
day. The same table lives in `crates/core/src/heatmap.rs` (authoritative) and
`apps/ui/src/features/heatmap/heatmap.ts` (preview only).

The scale steps differ in **lightness as well as hue**, and every cell has a
text tooltip; from Milestone 2 cells become keyboard-accessible with readable
labels, so meaning is never carried by colour alone.

### Colour and contrast notes

- Measured with the WCAG relative-luminance formula on `2026-12-18`:
  - Body text `--ink #17241c` on white: **16.09:1**.
  - Muted text `--muted #586a5e` on white: **5.77:1**.
  - Faint labels `--faint #687a6e` on the white card: **4.57:1** (passes AA
    for normal text; the value was darkened from `#7a8b80` at 3.60:1 during
    the M0 review).
- Heat cells are graphics, not text; their meaning is reinforced by tooltip
  and footer legend, so the low contrast of light cells against white is
  acceptable. Level 0 vs level 1 is intentionally subtle but visible.
- Milestone 2 must run a colour-blind simulation and a full interactive
  contrast audit (including disabled/focus states and any new controls) before
  claiming WCAG 2.1 AA compliance for the complete app.

## 4. Typography and tokens

- System font stack only (no web fonts, instant first paint, works offline).
- Brand heading 18 px / 700, tagline 11.5 px muted.
- Year uses a tabular monospace stack so it does not jump when changing years.
- Footer/stat 12 px; legend 10.5 px; month labels 9.5 px; weekday labels 9 px.
- Tokens (colours, cell size, gap, radii) are CSS custom properties at the top of
  `apps/ui/src/styles.css`. Change them there, not inline.

## 5. Interaction rules (current and planned)

**Current (M0)**

- Year switcher: previous/next chevrons between 2000 and 2100; switching years
  rebuilds the preview grid and footer; today's ring only appears in the current
  year.
- All controls are real `<button type="button">` elements with `aria-label`s,
  keyboard focus rings, hover/active/disabled states, and minimum 26 px hit
  areas inside the year pill.
- Hovering a cell shows a native tooltip. Cells are currently presentational
  (not focusable) to avoid 365 tab stops; the figure has a single screen-reader
  summary.

**Planned (M1–M2, must be approved before implementation)**

- Quick-add: input focused with a keyboard shortcut, Enter adds, Escape clears;
  no modal for the common case.
- Toggling completion updates the heatmap immediately (optimistic); failure
  rolls back with an inline message and never loses text.
- Destructive actions (delete task/note) need one-step undo or confirmation.
- Heatmap day exploration: roving tabindex with arrow keys plus a day detail
  panel; tooltips custom-rendered for keyboard focus; `aria-live` for the
  currently focused day summary.
- Midnight rollover: update "today" without resetting scroll/focus.

## 6. Copy tone

- Encouraging, brief, never guilt-inducing.
- Examples: "Small wins, one square at a time.", "Today in preview: 3 tasks
  done", "Preview data" (must remain until real data is wired).
- Avoid: streak shaming, "you failed", "nothing done", exclamation-heavy hype.

## 7. Mobile direction

- v1 phone experience is the hosted responsive web app installable as a PWA
  (Milestone 3). No separate native UI is planned until the owner decides.
- Touch targets: at least 44 px for real controls (year chevrons in the compact
  pill are 26 px inside a larger pill; M3 should enlarge touch areas on coarse
  pointers).
- Heatmap scrolls horizontally; month labels scroll with it. M2/M3 will
  initialise the scroll position near the current week on phones so "today" is
  visible first.
- PWA manifest/theme colours/icons and offline shell arrive in M3; the skeleton
  only ships a favicon and theme-color meta.

## 8. Motion and accessibility

- Only two intentional animations exist: 120 ms hover scale on cells and 120 ms
  button colour transitions. Both are disabled under
  `prefers-reduced-motion: reduce`.
- Every interactive control is reachable and operable by keyboard with a clear
  focus-visible outline (`2px solid var(--accent)`, 2 px offset).
- Screen-reader caption example: "Contribution heatmap for 2026: 123 completed
  tasks across 91 active days. Darker green means more tasks completed in a
  day."
- Planned M2: full WCAG 2.1 AA audit, keyboard day explorer, labelled note
  editor, and verification that no information depends on colour alone.
