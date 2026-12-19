# ADR 0006 — Auto-fit large heatmap and Large/Compact size toggle

- **Status:** Accepted and implemented (2026-12-19), owner-directed follow-up
  after M3 (recorded in roadmap v0.6)
- **Deciders:** Owner (request in the 2026-12-19 prompt and answers to focused
  sizing questions); Agent (formula, state machine, CSS, tests)
- **Related:** `docs/roadmap.md` M3.5, ADR 0002 (window/panel sizing), ADR 0004
  (adaptive colour scale), `apps/ui/src/features/heatmap/heatmap.ts`,
  `ContributionHeatmap.tsx`, `App.tsx`, `styles.css`
- **Amends:** ADR 0002's compact window behavior — the 820 × 304 heatmap-only
  size is now also reachable through a dedicated **Compact** heatmap-size
  toggle, while Today's toggle remains the panel/visibility control.

## Context

The owner approved the M3 build and asked (2026-12-19):

> "Want the ability to scale the git style heatmap to fit large within the set
> white box area. while also having a toggle for smaller heatmap/window"

Before this change the overall heatmap always used fixed 10 px cells with 3 px
gaps (`.heatmap-card` white box). On a 1140 × 420 desktop window with the Day
panel open, that left unused horizontal room in the card and the grid stayed
small even when the browser/window was widened or the panel was hidden.

Two focused questions clarified the desired UX:

1. **How should larger cells fit the white card?** Owner chose **Auto-fit square
   cells**: cells automatically grow/shrink to fill the card width and stay
   square; some vertical whitespace remains at the 420 px window height. (The
   alternatives — rectangular stretch, horizontal scroll at ~20 px cells, or
   preset UI sizes — were declined.)
2. **What should the smaller-heatmap/window toggle do?** Owner chose **Size
   toggle + window**: a separate Large / Compact heatmap toggle; Compact hides
   the panel and shrinks the desktop window to the heatmap-only 820 × 304 size,
   while Large restores the prior window/panel state. The existing Today panel
   toggle stays as it is.

Because 53 weeks are laid out side by side, square cells filling the card width
are still width-limited (≈ 11.7 px at 1140 × 420 with the panel open). The
owner accepted that trade-off with the auto-fit choice.

## Decision

### 1. Auto-fit square cells in Large mode (pure helper + ResizeObserver)

- **Geometry source of truth remains CSS custom properties:** `--cell` sizes
  every square cell (width = height), weekday row spacing, and month-label
  tracks; `--gap` sizes week/weekday/month gaps. The component computes fitted
  values and applies them inline on the heatmap `<figure>` only in Large mode.
- **`fitHeatmapMetrics(availableWidth, weekCount)`** in
  `apps/ui/src/features/heatmap/heatmap.ts` is pure and DOM-free:
  - reserves `HEATMAP_WEEKDAY_RESERVE = 32 px` for the weekday label column
    (24 px) plus its 8 px gap;
  - tries gap candidates 2–6 px; for each, solves how wide a square cell must
    be to use all remaining card width
    (`cell = (availableWidth − reserve − (weeks − 1) × gap) / weeks`);
  - caps cell size at `HEATMAP_MAX_CELL = 24 px`; rounds cells down to 0.01 px
    so rounding can never overflow by a pixel and trigger a stray scrollbar;
  - picks the candidate whose gap is closest to **22% of its cell size** (a
    balanced GitHub-like rhythm; ties keep larger cells/loop order);
  - if no candidate reaches `HEATMAP_MIN_CELL = 10 px` (narrow cards/phones),
    falls back to the original **10 px cell / 3 px gap**. The existing
    horizontal scroller then handles narrow screens, so touch targets are never
    shrunk below the approved 10 px size and the grid never turns into
    unreadable dots.
- **Component integration (`ContributionHeatmap.tsx`):** a
  `useFittedCellMetrics` hook observes `.heatmap-stage` width with a
  `ResizeObserver` (guarded for jsdom) and measures in a `useLayoutEffect` so
  the fitted size paints before the user sees the default. It updates only
  when `cell`/`gap` change. The figure gets `data-size="large" | "compact"` and,
  in Large mode only, inline `--cell`/`--gap`; Compact mode applies no inline
  variables and falls back to the CSS-root 10 px / 3 px defaults.
- **Labels & accessibility:** weekday/month label font sizes and month-row
  height use `clamp()` based on `--cell` so they grow modestly (9–11.5 px /
  12–16 px) on wide cards and stay identical at 10 px. The grid keeps the same
  365/366 buttons, roving tabindex, arrow/Home/End model, complete aria
  labels, custom tooltip (positioning uses live `getBoundingClientRect()`), and
  the existing active-cell scroll-into-view effect (now also re-checked when
  size/fit change).
- **Measured behavior** (headless Edge/CDP): at 1140 × 459 with panel open, stage
  width 754 px → `--cell: 11.66px`, `--gap: 2px`, rendered cell 11.656 px square,
  inner width 753.78 px, no horizontal overflow (`scrollWidth = clientWidth =
  758`); at 1400 px wide with panel open → 12.56 px / 3 px; at 800 px wide →
  10.84 px / 2 px with no page overflow; on a 360 px phone → 10 px / 3 px with
  internal horizontal scroll (`scrollWidth 722` inside `clientWidth 318`) and
  `document.scrollWidth = innerWidth = 360`.

### 2. App state machine and window/panel behavior

`App.tsx` adds `heatmapSize: 'large' | 'compact'`, default `'large'`, alongside
the existing `panelOpen` preference (default `true`):

- `panelVisible = panelOpen && heatmapSize === 'large'`.
- **Default launch:** Large + panel open = existing 1140 × 420 window, panel
  visible, auto-fit grid.
- **Compact:** sets `heatmapSize = 'compact'`, flushes any pending note, resets
  the selected day to Today (matching hiding the panel), hides the Day panel,
  and asks the desktop shell to shrink to **820 × 304** via the existing
  `setTaskPanelOpen(false)`. It intentionally leaves `panelOpen` unchanged as
  the remembered preference.
- **Large:** sets `heatmapSize = 'large'` and restores the remembered
  `panelOpen` state, asking the shell for the matching size (`true` =
  1140 × 420 with panel, `false` = 820 × 304 panel hidden).
- **Today toggle (unchanged role):** shows `aria-pressed={panelVisible}` and
  controls the Day panel. In Large it opens/closes the panel and resizes as
  before. In Compact the panel is hidden, so activating Today leaves Compact,
  switches to Large, opens the panel, and widens the window to 1140 × 420.
- **Selecting a heatmap day in Compact** opens the read-only detail/day panel
  by leaving Compact (Large + panel open), preserving the M2 promise that
  selecting a day always reveals the panel.
- **Tasks tab:** remains full-width. Entering Tasks from Compact still widens
  the window; returning to Overview restores Compact's `false` window state or
  Large's remembered `panelOpen` state. Today and Heatmap-size toggles render
  only on Overview (like Today did before).
- **Focus:** switching heatmap size disables quick-add autofocus
  (`autoFocusQuickAdd = false`) so keyboard focus stays on the pressed Large /
  Compact header button when the Day panel mounts/unmounts.
- **Not persistent:** like the Today panel preference, the selected size
  resets to Large on relaunch (no localStorage/schema change).
- **No desktop/server/core changes:** window sizes and the
  `set_task_panel_open` command are unchanged; only the UI calls them in the
  new Compact path. No migration or API change.

### 3. Header control

A two-button segmented pill (`role="group" aria-label="Heatmap size"`) sits
between the year switcher and the Today toggle on Overview:

- **Large** (`aria-pressed` true when Large; title "Scale the heatmap to fill
  the card").
- **Compact** (`aria-pressed` true when Compact; title "Small heatmap in the
  compact 820 × 304 window").

Active state uses the existing mint tint + `--accent-strong` text (7.20:1
contrast); inactive uses `--muted` on white (5.77:1). It has 36 px hit targets
and 16 px-safe layout under coarse pointers, wraps with the header actions at
≤640 px, and sits in normal keyboard tab order without adding a roving grid
stop. On a 360 px phone the controls wrap as two rows (tabs + year, then size +
Today) and the page stays exactly 360 px wide.

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| Large-mode geometry | Auto-fit square cells to card width | Stretch rectangular cells to fill height; large cells with horizontal scroll; preset Small/Medium/Large menu | Owner selected auto-fit square cells from the explained options; preserves the approved square GitHub look; no extra menu/state |
| Cell limits | 10 px minimum (scroll fallback), 24 px maximum, 2–6 px gap targeting 22% of cell | Let cells shrink to 4 px on phones; let cells grow unbounded | Tiny cells hurt touch/readability; scrolling was already the proven phone behavior; max cap avoids silly sizes on ultrawide browser tabs |
| Gap algorithm | Enumerate gaps 2–6 and pick ratio closest to 0.22 | Fixed 3 px gap; proportional CSS-only formula | Fixed gap looks sparse on wide cards; pure helper is easy to test and lets cells fill width tightly without overflow |
| Large/Compact control | Separate segmented toggle with `aria-pressed`; Today toggle unchanged | Reuse Today toggle as size mode; replace Today with a single icon toggle | Owner chose a separate size toggle + window behavior; keeping Today independent preserves its existing contract/tests |
| Compact state | Remembers `panelOpen`; Large restores it; Today/day selection exits Compact | Compact forces `panelOpen=false` permanently; unarchive-like sticky mode | Owner chose "Large restores prior window/panel state"; remembering preference avoids surprise |
| Window sizes | Reuse existing 1140 × 420 open / 820 × 304 compact | Add a third tiny window size | No new ADR 0002 size, no desktop config/command change; 820 × 304 is already the approved heatmap-only layout |
| Persistence | Session state (default Large) | localStorage remember size | Existing panel/note-open states are not persisted; keep behavior consistent and avoid schema/config scope |
| Phone behavior | Auto-fit falls back to 10 px + scroll below fitted minimum; size toggle still hides panel | Shrink cells to fit phone width; hide toggle on phones | Fitting 53 weeks in 360 px would make cells ~4–5 px and break touch/legibility; keeping control available avoids platform-specific UI gaps |

## Consequences

**Positive**

- Large mode genuinely uses the white card width on desktop/wide browser
  windows: cells grow smoothly (11.66 px at 1140 with panel, 12.56 px at 1400,
  up to 24 px cap) with square cells and no horizontal overflow in the desktop
  layouts.
- The two toggles have clear, non-overlapping jobs: **Today** shows/hides the
  panel; **Large/Compact** switches heatmap scale and the compact heatmap-only
  window. Compact restores exact prior panel/window state via Large or Today.
- Reduced motion, keyboard navigation, tooltips/aria labels, colour scale,
  server API and storage are untouched; only presentation/state changed.
- Helper is pure and unit-tested; UI tests cover default mode, Compact→Large
  restoration, Today-from-Compact, day-selection-from-Compact, and Tasks
  round-trip. Build stays within budgets (83.90 KB gzip JS ≤ 100 KB; 5.88 KB
  gzip CSS ≤ 20 KB).

**Negative / trade-offs**

- At 1140 × 420 with the panel open the width-limited square-cell growth is
  modest (10 → 11.66 px) and vertical whitespace remains in the white card by
  design (owner chose square auto-fit). Larger gains appear on wider windows or
  when the panel is hidden.
- In a browser tab Compact cannot physically resize the browser window; it
  hides the Day panel and switches the grid to 10 px / 3 px (the desktop shell
  resizes to 820 × 304). This mirrors the existing Today toggle's browser
  behavior.
- On phones/narrow cards (< ~666 px available for 53 weeks) auto-fit falls back
  to the approved 10 px / 3 px scroll layout, so Large and Compact look the
  same in the grid there; Compact only hides the Day panel on those widths.
- Size preference is not remembered across launches; closing/reopening starts
  Large with the panel open.
- Extra header control wraps to a second action row on 360 px phones; verified
  no horizontal page overflow, but it adds some header height.

**Follow-ups**

- If owner later wants the heatmap to fill the card **height** as well, that is
  a separate ADR (rectangular cells, horizontal pannable zoom, or a different
  week layout).
- Remembering preferred size/panel state across launches can be considered with
  M6 settings hardening.
- M4 sync work should start with ADR **0009** (number shifted because 0006 is
  this sizing ADR, 0007 layout persistence, and 0008 the custom desktop widget
  frame).

## Verification

- Pure helper tests (`heatmap.test.ts`, 3 new): narrow/invalid fallback, exact
  666 px fit boundary, 53-week desktop fit `754 → 11.66 px / 2 px` with width
  fill/no overflow, leap-year 54-week shrink, wide-card cap 24 px / 5 px gap.
- Component tests (`ContributionHeatmap.test.tsx`, 2 new): `data-size`
  large/compact and no inline variables in compact; mocked 754 px stage applies
  `--cell: 11.66px`, `--gap: 2px` in Large.
- App integration tests (`App.test.tsx`, 4 new): default Large; Compact hides
  panel/shrinks window (`panelCalls [false]`) and Large restores panel/window
  (`[false, true]`); Today from Compact opens panel in Large; hidden Today
  preference survives Compact→Large and selecting a day from Compact opens day
  detail in Large; Tasks from Compact widens (`true`) and returning restores
  Compact (`false`) with toggles hidden on Tasks.
- Full gate: `npm run check` passed — **98 UI tests** across 9 files (heatmap
  helpers 21, backend 10, httpBackend 8, heatmap component 12, note hook 8,
  rollover 6, App 25, Root 5, axe 3), **62 core + 5 desktop + 12 server** unit
  tests, **3 doctests**; lint/typecheck/clippy/fmt clean. Production build
  JS 272.40 KB raw / **83.90 KB gzip**, CSS 29.05 KB raw / **5.88 KB gzip**,
  HTML 0.99 KB / 0.50 KB gzip (budgets 100 KB / 20 KB met).
- Real-browser measurement (headless Edge/CDP, `?demo=1`):
  - 1140 wide Large: cell 11.66 px / gap 2 px, stage 754, inner 753.78,
    `scrollWidth = clientWidth = 758`, `docWidth = innerWidth = 1140`,
    `largePressed=true`, panel visible.
  - 1140 wide Compact: resolved 10 px / 3 px (no inline vars), panel hidden,
    `compactPressed=true`.
  - 1400 wide Large (panel open): 12.56 px / 3 px; 800 wide Large: 10.84 px /
    2 px, no horizontal page overflow; 360 wide phone: 10 px / 3 px scroll
    fallback for both modes, `docWidth = innerWidth = 360`.
- Hosted seeded server/CDP rerun (dynamic local date 2026-12-19): Exercise
  83% (40/48 days, 25/30 last 30, 11-day current/best), Read 10 pages 69%
  (20/29, 20/29, 3-day), adaptive levels Dec 1=4, Dec 5=3, Dec 10=2, today=1;
  mobile 360 tasks/overview still `docWidth=innerWidth=360`, coarse true;
  service worker active/controlling, offline cached-shell unreachable screen,
  online remount all still pass; refreshed `server-overview.png`,
  `phone-view.png`, `tasks-consistency.png`, `tasks-phone.png`, `token-gate.png`.
- Desktop: `npm run tauri --workspace @tabular/desktop -- build --debug
  --no-bundle` passed with final embedded UI (hashes `index-lYXzbby9.css`,
  `index-BdHKZp2O.js`); seeded local DB via server API + real desktop
  `PrintWindow` capture (`Tauri Window` class, outer 1156 × 459) refreshed
  `docs/assets/today-panel.png` showing the Large/Compact + Today controls and
  the auto-fit grid; seeded DB removed; final clean binary launched and left
  running for playtest.
- Not verified natively inside Tauri: clicking Large/Compact to observe the
  actual window resize (covered by UI tests calling `setTaskPanelOpen` and
  existing desktop window command + real render; owner playtest covers it).
