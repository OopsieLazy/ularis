# ADR 0008 — Frameless rounded desktop widget window with integrated header controls

- **Status:** Accepted and implemented (2026-12-19); **amended same day** after
  owner visual follow-up (integrated header controls, notch cutouts removed,
  card styling kept)
- **Deciders:** Owner (requested "a better OS taskbar … stylized for the rounded
  widget look, like the border of a punch out card" and chose a custom
  frameless rounded desktop window with notched frame; then asked to move
  window controls onto the existing header line, remove the title rail and hole
  punches, and keep card styling); Agent (geometry, CSS/component architecture,
  capability scope, verification)
- **Related:** `docs/roadmap.md` M3.6, ADR 0007 (layout persistence), ADR 0006
  (Large/Compact sizing), ADR 0002/0003 (window/panel sizes),
  `apps/desktop/src-tauri/tauri.conf.json`,
  `apps/desktop/src-tauri/capabilities/default.json`,
  `apps/desktop/src-tauri/src/lib.rs`, `apps/ui/src/data/desktopWindow.ts`,
  `apps/ui/src/features/window/DesktopFrame.tsx`, `apps/ui/src/App.tsx`,
  `apps/ui/src/styles.css`
- **Amendment history:**
  - Initial implementation (`4b356d7`, described in
    `docs/reviews/2026-12-19-layout-and-widget-frame-review.md`) used a
    separate 28 px title rail with grip dots/title text and two CSS-mask
    punch-out side notches; logical window was 1164×464 / 844×348 (min 384×344).
  - Owner follow-up (2026-12-19) asked: *"in place of the titlebar, shift the
    top set of buttons over and add the minimize large and close onto that line
    with the same spacing, same styling (removes space going to titlebar leaving
    the logo and buttons to the right of it. remove the hole punches keep card
    styling."* Refinement committed at `b35e7b6`: title rail and notches
    removed; window controls integrated into the existing app header action row
    with matching pill/icon spacing/styling; app header is the drag region;
    logical window shrinks to 1164×444 / 844×328 (min 384×324) while preserving
    the same 1140×420 / 820×304 content working geometry. Card styling (rounded
    22 px paper card, transparent 12 px shadow margin, CSS drop-shadow, inset
    hairline ring, maximized edge-to-edge, 8 resize handles, 5 narrow window
    permissions) is kept.

## Context

The owner approved the M3.5 build and asked for a stylized OS-level desktop
window frame: rounded widget look like a punch-out card, with a checkpoint
commit before the experiment so it could be reverted if undesired. The initial
implementation used a dedicated custom title rail plus notches. After seeing
it, the owner asked to drop the extra titlebar line entirely: put the
minimize/maximize/close controls on the same top row as the existing buttons
(with the same spacing/styling), leave the logo on the left and buttons to its
right, and remove the punch-out holes while keeping the rounded-card styling.
This ADR records the final decision and retains the initial experiment in
history.

## Decision (final)

### 1. Window configuration and content-preserving geometry

- `tauri.conf.json` main window: `decorations: false`, `transparent: true`,
  `shadow: false`, logical **1164 × 444** default (Large + Day panel),
  **844 × 328** compact/panel-hidden, min **384 × 324**.
- Rust constants stay in sync:
  `WINDOW_WITH_PANEL = (1164.0, 444.0)`,
  `WINDOW_COMPACT = (844.0, 328.0)`.
- Only a **12 px transparent shadow margin** surrounds the card on each side
  (no extra title-rail height). The rounded card `.app.app--desktop` uses the
  same padding/gap rhythm as the browser `.app` (padding 14px 18px 18px, gap
  12px) so its content geometry matches the approved working layouts exactly:
  - Large + panel: card **1140 × 420** (header 36, gap 12, main 1104 × 340,
    padding 14/18) → logical window 1164 × 444.
  - Compact / panel hidden: card **820 × 304** (main 784 × 224) → logical
    window 844 × 328.
  - Minimum content 360 × 300 → logical min 384 × 324.
- Update `lib.rs` constants, `tauri.conf.json` width/height/min sizes, and CSS
  `--widget-margin: 12px` together if changing chrome. Browser/PWA layout and
  viewport tests are unchanged; desktop-only classes activate only under
  `html.desktop-shell` and `backend.mode === 'local'` (Tauri).

### 2. Existing app header is the title row; integrated window controls

- **No separate title rail, grip, or duplicate "Tabular" title line.** The
  normal `.app-header` stays single-row: brand/logo left; Overview/Tasks tabs,
  year switcher, Large/Compact toggle, Today toggle, then the **Window controls
  pill** at the far right (existing buttons naturally shift left to make room).
- **Window controls component** (`DesktopWindowControls` in `DesktopFrame.tsx`,
  replacing the removed `DesktopTitlebar`): `role="group"
  aria-label="Window controls"` containing three circular 26 × 26 icon buttons
  with explicit `aria-label`/`title`:
  - **Minimize window**
  - **Maximize window** (switches to **Restore window** with restore glyph when
    maximized)
  - **Close window** (soft red `--danger` hover on `#fdf1ef`)
- **Same spacing/styling as the other top controls:** `.window-controls` is a
  bordered pill group matching `.year-nav` (inline-flex, gap 2px, padding 3px,
  1px `--line` border, 999px radius, white surface, subtle shadow) and the
  header action row keeps its 8px gap between groups. `.window-control` mirrors
  `.icon-button` (26 px circle, muted icon, `#edf3ee` hover, 2px accent
  focus-visible ring). Controls render only in the desktop/local shell, so the
  browser/PWA header has no extra buttons/width.
- **Drag/maximize region:** `<header class="app-header">` receives
  `data-tauri-drag-region="deep"` only when `isDesktopShell`. Tauri's built-in
  drag script walks the composed path and ignores clickable elements
  (buttons/tabs/inputs/role=interactive) without the attribute, so dragging the
  brand/logo or empty header background moves the window and double-clicking
  there toggles maximize, while all header buttons plus window controls remain
  normal clicks. Brand area gets `cursor: grab` / `:active grabbing` and header
  `user-select: none` under `html.desktop-shell` as affordance. `main.tsx`
  adds `html.desktop-shell` synchronously in Tauri to avoid a background flash.
- **Capabilities (unchanged minimal scope):** `capabilities/default.json`
  grants `core:default` plus `core:window:allow-start-dragging`,
  `allow-start-resize-dragging`, `allow-minimize`, `allow-toggle-maximize`,
  `allow-close`. No fs/shell/network/plugin permissions; CSP unchanged; no new
  Rust commands. `desktopWindow.ts` wraps `@tauri-apps/api/window`
  (minimize, toggleMaximize+isMaximized, close, startResizeDragging,
  onResized subscription) and no-ops/catches outside Tauri.

### 3. Frameless resizing and maximized state

- `DesktopResizeHandles` keeps eight invisible `aria-hidden` pointer-only hit
  targets (4 px edges / 8 px corners; left-button mousedown calls
  `startResizeDragging`), hidden/not rendered when maximized. They sit on the
  card edges; header controls have 18 px card padding so nothing overlaps.
- `App` tracks maximize state via `subscribeDesktopWindowMaximized`/toggle
  result; `data-maximized="true"` on stage/card removes the 12 px transparent
  margin, CSS drop shadow, rounded radius, inset hairline, and handles so the
  window fills the work area edge-to-edge; the middle button label/glyph
  becomes Restore.

### 4. Rounded card styling kept; punch-out notches removed

- **Kept:** transparent Tauri window + transparent html/body/root;
  `.desktop-stage` 12 px padding with CSS `filter: drop-shadow(...)` soft
  shadow; `.app.app--desktop` rounded **22 px** paper card (existing radial/
  linear paper background), overflow hidden, isolation, inset 1 px sage outer
  ring (`box-shadow: inset 0 0 0 1px #c7d5c9`, no layout-consuming border) and
  inset top highlight; inset 5 px hairline `::after` radius 17 px for the
  die-cut card outline; maximized edge-to-edge mode.
- **Removed:** `--titlebar-height`, `--widget-notch-radius`, `--widget-notch-y`;
  all mask-image/mask-composite notch rules; `.desktop-titlebar`,
  `.desktop-drag-zone`, `.desktop-grip`, `.desktop-title-text`. The card is a
  clean continuous rounded shape with no cutout holes.
- **Desktop-shell flex overrides kept:** `.app.app--desktop
  .app-main/.tab-panel/.workspace` fill the fixed card even below the browser
  ≤920 px breakpoint (otherwise Compact card stopped short of the frame
  bottom), with main `overflow-y: auto` for tiny manually resized windows.
- **Accessibility:** window controls are native labelled buttons grouped inside
  the existing `<header>` landmark (the previous title rail needed its own
  region landmark; with integrated controls axe passes without it); focus rings
  and hover contrast use existing tokens; no new motion. All four axe scans
  (including desktop frame) report zero violations with color-contrast disabled
  in jsdom.

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| Titlebar placement | Integrate controls into existing app header line | Keep 28 px custom title rail; separate slim rail without title | Owner follow-up asked to remove titlebar space, keep logo left and all buttons on one right-hand row |
| Window-control styling | Pill group + circular 26 px icon buttons matching year-nav/icon-button | Small standalone rounded rectangles; plain text buttons | Owner asked same spacing/styling as existing top controls; pill group visually belongs to header action family |
| Drag region | Whole header `data-tauri-drag-region="deep"` (built-in ignores buttons) + brand grab cursor | Dedicated invisible drag strip; custom mousedown drag handler | Reuses Tauri built-in drag + double-click maximize across the visible brand/empty header space; clickable guard is built in |
| Notches | Remove entirely, keep rounded card/inset hairline/shadow | Keep notches; move notches to header seam | Owner explicitly said remove the hole punches; card stays styled without them |
| Window sizes | 1164×444 / 844×328 / min 384×324 (12 px margin only, no title rail) | Keep 1164×464/844×348 leaving extra space | Removing title rail should reclaim vertical space; computed sizes preserve approved 1140×420 / 820×304 content geometry exactly |
| Window API/ACL | Existing `@tauri-apps/api/window` wrappers + five permissions | New Rust commands for each control | No new Rust surface; narrow documented capability list |

## Consequences

**Positive**

- Seamless rounded widget look: no duplicate title row/space, logo left and all
  controls on one clean header line; window controls match the rest of the
  header pill styling and spacing; card keeps rounded corners, soft shadow,
  inset hairline and transparent margin without holes.
- Vertical space reclaimed: logical window shrank from 1164×464 / 844×348 to
  **1164×444 / 844×328** (min 384×324) while keeping the same 1140×420 /
  820×304 content working areas (main 1104×340 / 784×224). Compact header fits
  its 784 px content row exactly (brand ends 226, actions start 238 → 12 px
  gap; window controls 90 px inside actions; no overflow).
- Minimal capability surface unchanged (five narrow window actions); no new
  Rust commands/plugins/network/CSP. Browser/PWA remains visually/structurally
  unchanged (no desktop shell class, drag attr, controls, or resize handles).
- Build improved slightly vs initial frame: shared JS 88.85 KB gzip (was 88.90),
  CSS 6.40 KB gzip (was 6.69), HTML 0.49 KB gzip — within budgets.
- Rollback remains clear: layout persistence `9495760` independent; visual
  frame now spans `4b356d7` (initial frame) + `b35e7b6` (integrated header/no
  notches); revert both to return to native title bar, or checkout `4a4ed76` for
  exact pre-M3.6 state.

**Negative / trade-offs / known limits**

- Windows-first verification: maximize/restore buttons, drag-region double-click
  maximize via header brand, minimize (`IsIconic`), close, Compact/Large sizes,
  persisted layout relaunch, header same-row fit/no overflow and no titlebar/
  mask were verified on Windows 11 + WebView2 via remote debugging CDP + WinAPI.
  Linux transparent/frameless compositing, resize handles, and shadow behavior
  remain unverified; transparent windows depend on compositor support.
- Native physical pointer drag-to-move from the header and edge/corner
  drag-resize were not automated with real mouse input; component tests cover
  callbacks, permissions are present, header drag region uses Tauri's built-in
  `deep` path guard (double-click maximize verified with trusted CDP mouse
  events), and owner playtest covers dragging/resizing. Dragging from small
  non-button header gaps/year label is possible by design (drag region covers
  header empty space/brand; buttons block dragging via built-in clickable tags).
- GDI `PrintWindow` cannot capture window alpha: transparent margins appear
  black in raw captures, so docs screenshots composite the real window capture
  over a neutral gradient with a rounded 22 px clip (no notch cutouts now) plus
  approximate shadow. Live desktop show-through relies on Tauri
  `transparent:true` + transparent CSS and owner visual check in running app.
- JS gzip is 88.85 KB (~11.1 KB headroom under 100 KB) mostly from
  `@tauri-apps/api/window`; monitor M4 sync/M6.
- Layout preference remains per-device localStorage; Compact/panel-hidden
  relaunch briefly opens default size then shrinks after mount; selected
  year/day/tab/note selection still reset by design.
- Owner visual sign-off requested on the refined header-integrated frame; no
  separate title rail means window dragging depends on header empty/brand area
  (large clickable controls occupy the right side).

**Follow-ups**

- Owner playtest on running app; if the integrated frame isn't desired, revert
  `b35e7b6` (back to initial title-rail/notch version) or both frame commits
  (native title bar) while keeping layout persistence `9495760`.
- M5/M6: evaluate Linux frameless/transparent behavior, native drag/resize
  verification, bundle headroom; optionally pre-read layout in Rust before
  window creation to remove Compact relaunch shrink.
- M4 sync's future ADR remains **0009**.

## Verification

- Checks (final refined code): `npm run lint` + `typecheck` clean; **109 UI
  tests across 11 files** (unchanged counts; DesktopFrame test now verifies
  integrated `DesktopWindowControls` group/handlers/restore label; App
  desktop-shell test verifies no titlebar/drag-zone, header
  `data-tauri-drag-region="deep"`, controls inside `.header-actions`, 8 handles,
  browser path has none; 4 axe scans zero violations); `npm run check` passed;
  Rust 62 core + 5 desktop + 12 server + 3 doctests, fmt/clippy clean; Tauri
  `build --debug --no-bundle` passed embedding final hashes
  `index-BFh1DcJm.css`, `index-X6hhmbak.js`.
- Production bundle: CSS 31.95 KB raw / **6.40 KB gzip**; JS 292.53 KB raw /
  **88.85 KB gzip**; HTML 0.99 KB / **0.49 KB gzip** (budgets 100/20 met).
- **Live Tauri/WebView2 runtime** (`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=
  --remote-debugging-port=9223` + CDP + WinAPI) on seeded build:
  - Large initial: window 1164×444, card (12,12) 1140×420, header (30,26)
    1104×36, brand right 233, actions x558..1134 width 576, window controls
    x1044..1134 width 90, Today x957..1036, all same vertical center; brand gap
    325 px; `headerFits=true`; `controlsInActions=true`; `dragRegion="deep"`;
    `titlebarPresent=false`; `dragZonePresent=false`; computed `maskImage=none`;
    radius 22px; 8 handles; main 1104×340; layout large/panelOpen true.
  - Maximize button click → window 1920×1040 work area, app fills, radius 0,
    `data-maximized=true`, handles 0, label "Restore window"; Restore → 1164×444.
  - Trusted `Input.dispatchMouseEvent` double-click on header brand/logo →
    maximizes (built-in drag region works with integrated header).
  - Compact click → window 844×328, card 820×304, main 784×224, header 784 wide
    brand right 226 / actions x238..814 (12 px gap), window controls
    x724..814, all same row, `headerFits=true`, `docWidth=844`, radius 22px,
    handles 8, size compact, panel hidden, layout saved compact/true; back
    Large → 1164×444.
  - Close button click (in `clear-close`) → process exits 0; console issues
    none.
- Real seeded desktop screenshots (`today-panel.png` 1164×444 Large,
  `compact-heatmap.png` 844×328 Compact) captured via `PrintWindow` on
  `Tauri Window` class then composited over neutral gradient with rounded 22 px
  clip (no notches) to represent transparent margins/shadow; seeded DB removed;
  final clean binary launched from empty DB and left running for playtest.
