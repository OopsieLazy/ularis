# ADR 0002 — M1 layout: hideable right-hand "Today" task panel

- **Status:** Accepted (2026-12-18) — **implemented in Milestone 1** (verified by
  UI tests and live desktop smoke; see `docs/reviews/2026-12-18-m1-offline-daily-loop.md`).
  **Amended by ADR 0003 (M2):** the panel now hosts Today *and* day detail plus
  the daily note, and the open-window height grew from 340 to **420** (hidden
  820 × 304 unchanged).
- **Deciders:** Owner (prompt: "2. list view panel on right, and toggle to
  hide/open"), Agent
- **Related:** `docs/roadmap.md` M1, `docs/ux.md`, `deepseek.md` §5, ADR 0001

## Context

Tabular's hard requirement is a compact, heatmap-first window: "window should
only be the tab size (github tracker) and some headers/buttons." Milestone 1
must add real task capture (quick-add, list, complete, edit, delete with undo)
without burying the heatmap or turning the app into a dashboard. The agent
offered three layouts (input bar + expandable panel, always-visible lower panel,
drawer/popover). The owner chose a **list view panel on the right with a toggle
to hide/open**.

## Decision

1. The main area has two parts when open:
   - **Left, hero:** the heatmap card, unchanged in hierarchy (months, grid,
     today ring, footer stat + legend).
   - **Right, 300 px "Today" panel:** date heading + completion count, quick-add
     input (Enter adds), today's task list (checkbox, editable title, delete),
     empty state, and a temporary "Task deleted · Undo" bar.
2. A **Tasks toggle button in the header** shows/hides the panel
   (`aria-pressed`). The panel header also has a close button. The panel is
   **open by default** so today's tasks are immediately visible and quick-add
   is one keystroke away.
3. **Window sizing follows the panel:**
   - Open (launch default): **1140 × 340** logical px (inner size).
   - Hidden: **820 × 304** logical px — the original compact heatmap-only size.
   - Toggling invokes a thin Tauri command (`set_task_panel_open`) that resizes
     the window; in a browser/demo build this is a no-op.
   - Minimum size stays 360 × 300; below ~900 px CSS stacks the panel below
     the heatmap and the page scrolls vertically.
4. **First-run defaults:** the panel opens with an empty list, the quick-add
   input autofocused, and a non-pushy empty state ("Nothing here yet. Add one
   small thing."). Completing tasks leaves rows in place (no reordering) so the
   list does not jump under the cursor.
5. **Delete uses optimistic removal + 6-second Undo**, implemented with soft
   delete and a `restore_task` core method (not a blocking confirm dialog).
6. **No sidebar creep:** this is the only panel approved. Notes, day detail, and
   settings must reuse the panel/day-detail patterns in M2 or get their own owner
   decision.

## Options considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| Right panel + header toggle (chosen) | Tasks always one glance away while heatmap stays visible; hide returns to pure tracker; scales to 300 px list with inline edit | Needs a wider window when open; needs window resize wiring | Owner's explicit choice; balances both hard requirements |
| Slim input bar + expandable lower panel | Keeps 820 px width | Lower panel pushes heatmap or scrolls in a 304 px window; task list cramped | Not chosen by owner |
| Drawer/popover over heatmap | Zero extra window width | Covers the hero while logging; feels modal, more clicks | Not chosen by owner |
| Separate Tasks window | Keeps heatmap pure | Two windows to manage; worse for ADHD focus | More complex, rejected |

## Consequences

**Positive**

- Heatmap-only mode is still 820 × 304, exactly matching the original product
  constraint, and launch with tasks visible is practical for daily use.
- One backend interface can later back the panel with the Axum API (M3) without
  layout changes.
- Delete + Undo avoids a scary modal and keeps soft-delete tombstones correct.

**Negative / trade-offs**

- Opening the panel widens the window using the top-left anchor; if the user has
  moved the window against the right screen edge, the expanded window could
  extend off-screen until moved. Acceptable for M1; consider clamping/recentering
  if it annoys in daily use.
- Manual resizes are overridden by the toggle's preset sizes. Acceptable for the
  compact-window product; revisit if users complain.
- Panel open by default means the first launch window is 1140 × 340, not
  820 × 304. Hiding the panel restores the compact size.

**Follow-ups**

- M2: notes/day detail should open inside this panel or a small day popover;
  revisit layout with the owner if it needs more room.
- M6: consider remembering whether the panel was hidden between launches
  (requires a settings store).
- Linux verification: window resize command uses Tauri's cross-platform window
  API, but Linux runtime testing is still pending.

## Verification

- Desktop binary test: toggle closes panel and shrinks window; reopen restores
  width; heatmap remains visible in both states (see `docs/HANDOFF.md`).
- UI tests: panel open by default, toggle hides/shows, `aria-pressed` updates,
  today's task list and heatmap stay in sync.
