# UX and visual design

> The heatmap is the product. Every other control earns its place or is removed.
> **v0.39.0 toolchain-only release:** Node 22 LTS verified and pinned (Node
> 22.24.0 / npm 10.9.9; `engines.node >=22.12.0`; `.nvmrc`/`.node-version`);
> no UI, interaction, layout, or accessibility behavior changed.
> **Current feature state: v0.38.0** adds the **Disability accessibility
> quick pass** (ADR 0024): owner chose documented exception + alternatives for
> heatmap 10–24 px WCAG 2.2 2.5.8 (keep dense grid; keyboard/day-detail/Day
> alternatives); weekday/Undo/routine-confirm targets meet 24 px; inline task/
> routine edit, delete/Undo/restore, and modal triggers return focus correctly
> (dialogs use `data-autofocus`); completed titles stay ≥4.5:1 on hover/focus;
> gate loading/token copy is announced and error Try again autofocuses; Always
> on top is a checked `menuitemcheckbox`; Share preview is `role="img"`;
> quick-add announces added tasks politely. Owner live Narrator/keyboard and
> external/native assistive-tech sessions remain open. **v0.37.0** adds the
> **hosted offline cache** (ADR 0023): hosted phone/PWA stores a separate
> schema-v5 IndexedDB snapshot, saves writes locally when offline, reopens the
> cached copy when the server is unreachable, and syncs via existing
> `POST /api/v1/sync` with a neutral header badge (`Syncing…` / `Offline · saved
> here` / `Sync error`; hidden when synced) plus live refresh after remote
> merges. **v0.36.0** added delete/Undo
> polish (4 s "Task restored." status, retry on failure, clearer empty copy;
> role="status"). **v0.35.0** was a code-growth simplification pass
> (shared offline helpers, lazy demo backend/retry gate, no new feature).
> **v0.34.0** adds the desktop-only
> **Always on top** pin (ADR 0022): `Settings -> Always on top` (`Off`/`On`) keeps the widget above
> ordinary windows, stays open with the updated state/focus visible, remembers
> `ularis.alwaysOnTop` in WebView2 localStorage across relaunches, and is hidden
> in browser/PWA. It adds only two core window permissions; tray icon, daily
> reminders, and global quick-add hotkey remain future work. **v0.33.0** added the approved **"waiting on /
> delegated to" task metadata** (ADR 0021): an optional 120-character
> **Waiting on** field in the inline task edit form; a compact **Waiting on …**
> chip on open rows; a **Waiting on others (N)** filter toggle showing open
> waiting tasks only (resets when switching days; completed tasks hide the chip
> but keep the saved text); the value is included in task/day Markdown,
> printable Year overview HTML, Tasks CSV (`waiting_on` trailing column), JSON
> backups and sync. Schema **v5** upgrades v4 snapshots/stores with empty
> waiting-on values (old v0.32 sync peers must update both sides).
> **v0.32.0** completes the assisted/automated portion
> of the owner-added **Disability accessibility pass** (ADR 0020): all modal
> dialogs trap Tab, close on Escape (unless busy) and restore focus to their
> trigger; forced-colors mode keeps heat levels/schedule/routine states and
> focus outlines distinct; quick-add date, task title and task checkbox hit
> target meet 24 px; `aria-controls` only references present elements;
> TagsDialog row controls include tag names. Evidence:
> `docs/disability-accessibility-pass.md` and
> `docs/assets/forced-colors-v0.32.png`. Human disabled-user/native
> screen-reader session and heatmap 10–24 px target-size limit remain open.
> **v0.31.0** added browser-local IndexedDB static PWA mode (ADR 0019:
> unreachable-gate **Use this browser only** or `?local=1`, **Browser only**
> badge, schema-v4 JSON backup/restore, offline shell + offline data).
> **v0.30.0** improved Settings menu accessible names (live axe 0 violations
> across six states) and recorded M6 performance/a11y evidence (startup, bundle,
> server RSS and toggle pass; owner-revised desktop idle-memory budget ≤350 MB
> / ≤250 MB, ADR 0018). **v0.29.0** added server-only opt-in scheduled JSON
> backups + corrupt-DB recovery guidance; **v0.28.0** added active routine card
> **Edit schedule** inline weekday editing (plus v0.27.0 Tasks CSV export,
> v0.25.0 rolling backups, v0.24.0 shortcuts, v0.23.0 JSON backup/restore,
> v0.22.0 task notes).
> Baseline: **v0.19.0 Ularis rename** (brand/UI text, PWA manifest, export
> and QR label filenames, and localStorage keys renamed from working name
> Tabular; no layout/interaction behavior changes; legacy `tabular.*`
> localStorage values migrate on read) on top of **v0.18** release engineering
> and **v0.17 M4.5 phase 2 one-off task transfer** (Move arrow on one-off
> Today/past rows + lazy **Move task** dialog, title/notes/completion
> preserved, Today/past lists + heatmap refresh, routine occurrences rejected/
> hidden), on top of **v0.16 header Settings menu** consolidating secondary
> actions (desktop: Phone access, Day tags, Sync, Year overview; browser/PWA:
> Year overview only) and restoring the heatmap footer to plain legends,
> **M4.5 phase 1** (physical day tags: reusable QR/NFC unique-ID
> mappings, `?tag=` scan deep links, past-day completion, lazy desktop Tags
> dialog/printable QR labels, 2026-12-20) and M4 Sync (desktop reqwest
> client/settings/Sync footer/dialog/offline status/auto-sync/live refresh),
> M3.9 Phone host, M3.8 click exports + printable HTML year overview + unique
> HTTPS path hosting/portable Windows folder, remembered layout/rounded desktop
> widget frame, auto-fit Large heatmap + Large/Compact toggle, adaptive
> year-peak heat scale, Tasks consistency grids, scheduling/markers, real
> tasks/notes, hideable Day panel, keyboard heatmap/tooltip, midnight rollover,
> hosted server/token gate/PWA/offline shell, 360 px/touch pass. See
> ADR 0002–0015 and security audit review.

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
| Desktop widget window, Large + Day panel open (launch default) | **1164 × 444** logical px (12 px transparent shadow margin + 1140 × 420 paper card; card geometry equals the approved working area) |
| Desktop widget window, Day panel hidden / Compact | **844 × 328** logical px (12 px transparent margin + 820 × 304 paper card; working area 820 × 304) |
| Minimum desktop window | **384 × 324** outer logical (preserves old 360 × 300 content floor); resizable via custom handles; browser minimum is fluid/360 px |
| Page max width (browser/PWA) | 1240 px, centered |
| Desktop chrome | Frameless transparent rounded card widget (Tauri only): 12 px transparent shadow margin around a rounded 22 px paper card with inset ring/hairline and CSS drop shadow (no separate title rail or notch cutouts). The existing app header is the draggable title row; a matching pill of circular Minimize / Maximize↔Restore / Close buttons sits at the right end of the header actions. Browser/PWA keeps browser chrome and has no desktop shell or window-control pill. |
| Header | Brand mark + single-line **Ularis** title left (title vertically centered beside the logo; no subtitle/tagline); optional demo badge, Overview/Tasks tablist, year switcher, **Large/Compact** heatmap-size toggle, **Today** toggle (both Overview only), **Settings** pill menu (all modes; desktop contains Phone access/Day tags/Sync/Year overview, browser/PWA contains Year overview only) and (desktop only) Window controls pill right. Heatmap footer is stat + plain legends only (Less/More, Scheduled) — no action buttons. Compact 844×328: Settings 85×34, header fits with brand gap 17, footer 746×27, docWidth 844 |
| Main | Overview: heatmap card (left/hero) + optional 300 px Day panel (right), 12 px gap. Tasks: full-width consistency board. The Tasks tab widens the desktop shell to the with-panel size while open and restores the panel-derived size on return. |
| Stack breakpoint | ≤ 920 px: Overview panel moves below the heatmap (380 px tall; 400 px at ≤ 640 px) and the page scrolls vertically in browser/PWA; desktop shell keeps its main/tab/workspace filling the fixed card and lets main scroll if a window is dragged very small. Tasks cards stack one column. |
| Phone header | ≤ 640 px: brand title stays single-line, header actions wrap within the viewport (`max-width: 100%`); at 360 px the controls wrap as two action rows (tabs + year, then Large/Compact + Today) so nothing clips or widens the page |

Header controls, left to right at the right edge:

1. **Overview / Tasks tablist** — rounded pill with two ARIA tabs (roving
   tabindex; ArrowLeft/Right/Home/End switch and move focus). Overview shows the
   heatmap + Day panel and the Today toggle; Tasks shows the consistency board
   (the Today toggle is not rendered there). Switching to Tasks flushes any
   pending note; returning to Overview via the tab keeps focus on the tab rather
   than auto-focusing quick-add.
2. **Mode badges** — **"Demo · not saved"** only in a Vite dev tab or explicit
   `?demo=1` browser session using the in-memory demo backend (copy says tasks
   and notes are not saved). **"Browser only"** only in browser-local IndexedDB
   mode (static PWA / `?local=1` / explicit browser choice), with a title
   warning to download a JSON backup in Settings -> Backup before clearing site
   data. Neither badge appears in the desktop app, token gate, or production
   hosted-server UI.
3. **Year switcher** — `‹ 2026 ›` pill, range 2000–2100. Changing year reloads
   heatmap summaries (and routine grids on the Tasks tab), flushes the note, and
   resets a selected past day so the panel returns to Today.
4. **Heatmap size toggle (Large / Compact)** — segmented pill with
   `role="group" aria-label="Heatmap size"` and two `aria-pressed` buttons,
   shown on Overview only. **Large** (default) auto-fits square cells to fill the
   white heatmap card width; **Compact** switches to the fixed 10 px / 3 px
   grid, hides the Day panel (flushing the note and resetting selected day to
   Today), and shrinks the desktop widget window to **844 × 328** logical (card
   820 × 304, matching the 820 × 304 content geometry). Compact remembers
   whether Today was open; choosing **Large** restores that prior panel/window
   state. See "Sizing: Large auto-fit and Compact" under §3 and ADR 0006.
5. **Today toggle** — pill with list icon and "Today" (Overview only).
   `aria-pressed` reflects whether the panel is actually visible. In Large it
   shows/hides the panel; hiding flushes the note, returns the panel to Today,
   and shrinks the desktop widget window to 844 × 328; opening widens it to
   1164 × 444 (card 1140 × 420). In Compact the panel is hidden, so activating
   Today leaves Compact (switches to Large, opens the panel, widens to 1164 ×
   444). `aria-controls` points at `#today-panel` only while it exists.
6. **Window controls pill (desktop app only)** — bordered pill group matching
   the year-nav pill, placed at the far right of the header action row with the
   same 8 px gap between groups. Three circular 26 px icon buttons matching the
   header icon buttons: **Minimize window**, **Maximize window** (becomes
   **Restore window** with a restore glyph when maximized), **Close window**
   (soft red `--danger` hover on `#fdf1ef`); all have a visible 2 px accent
   `:focus-visible` ring and hover states. Not rendered in browser/PWA/demo.

### Desktop custom widget frame (Tauri only — ADR 0008, amended)

- **Window:** native OS title bar/borders are disabled; Tauri window is
  transparent with `shadow:false` and a CSS drop shadow instead. A 12 px
  transparent shadow margin surrounds a rounded **22 px** paper card (existing
  paper radial/linear background), with an inset 1 px sage ring
  (`#c7d5c9`) drawn via inset `box-shadow` so it does not consume content
  layout. The card uses the same padding/gap rhythm as the browser app
  (padding 14/18/18 px, gap 12 px), so its 1140 × 420 / 820 × 304 card size
  equals the approved content working geometry; there is no separate title
  rail and no punch-out notch cutout.
- **Inset hairline:** a second 1 px low-contrast hairline is inset 5 px with
  radius 17 px (`::after`), reading like a die-cut card outline around the
  rounded card.
- **Header as title row (no separate titlebar):** the normal app header is the
  single top line — brand/logo on the left and tabs, year switcher,
  Large/Compact, Today, then the Window controls pill on the right (existing
  buttons naturally shift left to make room). In the desktop shell only, the
  `<header>` carries `data-tauri-drag-region="deep"`: dragging the brand/logo
  or empty header background moves the window and double-clicking there toggles
  maximize via Tauri's built-in handling (its drag script ignores clickable
  buttons/tabs, so all controls remain normal clicks). The brand shows a
  grab/grabbing cursor motif and header text is non-selectable in the desktop
  shell. The `Window controls` group (`role="group"`) holds the three 26 px
  circular buttons described above; there is no duplicate "Ularis" title line
  and no grip dots.
- **Resizing:** eight invisible decorative (`aria-hidden`) pointer-only hit
  targets — 4 px strips along edges, 8 px corners — call native
  resize-dragging. They are omitted when maximized; the 18 px card padding
  and header rhythm leave the controls clear of the edge/corner handles.
  Keyboard users have the labelled maximize/restore, minimize, and close
  buttons plus OS window shortcuts (edge-resizing is pointer-only like OS
  window borders).
- **Maximized:** `data-maximized="true"` on stage/card removes margins, shadow,
  radius, inset hairline, and resize handles so the app fills the monitor work
  area edge-to-edge; header window controls stay available and the middle
  button says Restore window.
- **Browser/PWA:** no window controls pill, no header drag attribute, no
  desktop-shell class, no wrapper changes; the shared app header and existing
  layout stay exactly as before. Desktop window controls use
  `@tauri-apps/api/window` behind seven narrow core window permissions (five
  frame actions plus set/is-always-on-top for the Settings pin) and no-op
  outside Tauri.

### Header Settings menu (all modes — v0.16 refinement)

- One pill button **Settings** (sliders glyph + text, same pill language as
  Today, sits before the desktop window controls) replaces the old header Phone
  pill and crowded footer Tags/Sync/Year overview buttons. Recommendation
  applied: Phone access moved into Settings too because it is an occasional
  setup/status action, not a daily control; the footer is now only Today's stat +
  plain legends.
- Button `aria-haspopup="menu" aria-expanded aria-controls="settings-menu"`;
  opening focuses the first enabled `role="menuitem"`; ArrowDown/ArrowUp/Home/
  End cycle items; Escape closes and returns focus to Settings; pointerdown
  outside closes. Panel is right-aligned beneath the header (232px wide,
  inside viewport, calm card styling, subtle shadow, faded metadata on the
  right of each row).
- Desktop items (visible text + meta = accessible name; WCAG 2.1 2.5.3):
  **Phone access** (meta `Off` / `On — open link` / `Starting…`;
  accessible name `Phone access <meta>`; disabled while busy; starts embedded
  PWA/API server or reopens its dialog), **Day tags** (meta `QR / NFC`;
  accessible name `Day tags QR / NFC`; opens Tags dialog), **Sync** (meta
  `Off` / `Pending` / `Syncing…` / `Synced` / `Offline` / `Error`;
  accessible name `Sync <status>`, title last status message; opens Sync
  dialog), **Always on top** (meta `Off` / `On`; accessible name `Always on
  top Off` / `Always on top On`; toggles the native window pin and keeps the
  menu open so state/focus stay visible; hidden in browser/PWA), separator,
  **Year overview** (meta `HTML · print to PDF`;
  accessible name `Year overview HTML · print to PDF`; downloads
  printable year HTML), **Tasks CSV** (meta `Spreadsheet`; accessible name
  `Tasks CSV Spreadsheet`), **Share card** (meta `SVG / HTML`; accessible
  name `Share card SVG / HTML`), **Backup** (meta `JSON`; accessible name
  `Backup JSON`; available in browser-local mode, hidden in the
  non-persistent demo), **Shortcuts** (meta `?`; accessible name
  `Keyboard shortcuts`). Visible label/meta spans have explicit whitespace so
  assistive tech and label-in-name checks read both parts. Browser/PWA (hosted
  or browser-local) renders Year overview, Tasks CSV, Share card, Backup and
  Shortcuts only (no desktop-only items/dialogs). Browser-local Backup dialog
  copy explains that restoring replaces data in this browser and clearing site
  data can erase it unless a JSON backup is kept.

- Compact desktop 844×328: header still fits with Settings 85×34 (brand gap 17,
  headerFits true, no overflow); footer is 746×27 legends-only.
- **Always on top pin (desktop, v0.34.0, ADR 0022):** `Settings -> Always on
  top` toggles the native window hint (`setAlwaysOnTop`/`isAlwaysOnTop`); the
  preference is stored in WebView2 localStorage `ularis.alwaysOnTop` (default
  `false`), restored on launch only when saved `true`, and cleared to Off if
  the window API refuses. It is a convenience pin, not a security guarantee:
  OS fullscreen/exclusive apps or other topmost windows may still cover Ularis,
  and Linux compositor behavior is untested. Tray icon, reminders, and global
  quick-add hotkey are not part of this slice.

### Desktop Phone host dialog (Tauri only — ADR 0013)

- The desktop-only **Settings → Sync** menu item (hidden in browser/PWA)
  shows the current status as its meta label: **Off** (not configured),
  **Pending**, **Syncing…**, **Synced**, **Offline**, or **Error**; its
  accessible name is `Sync <status>` and `title` carries the last status
  message. Choosing it opens the modal dialog (`role="dialog"
  aria-modal="true"` labelled **Sync**).
- Dialog contents: title **Phone access** with close icon (autofocus), copy
  explaining the local server is running, locally rendered QR cards for each
  phone-reachable URL (Tailscale 100.x and/or Wi-Fi/LAN; v1.2.0) with a
  Tailscale / Wi-Fi / LAN label, caption address, and accessible image name,
  a hint that the QR contains the address only (never the access token), a
  list of detected URLs (Tailscale 100.x first when routed, then LAN IPv4,
  then `http://127.0.0.1:{port}/`), a read-only **Access token or passphrase**
  input (v1.3.0: new tokens are 7-word passphrases like
  `amber-cabin-drift-ember-frost-grove-honey`; legacy 64-hex codes still work;
  click selects all) with **Copy** (`Copied` feedback) and **New passphrase**
  buttons (stops/rotates/restarts host, shows a `role="status"` notice), a hint
  that words can be entered with spaces or hyphens and capitalization does not
  matter, a hint to keep Ularis open, and **Stop phone access** (graceful stop,
  closes port/dialog, clears status) + **Close** buttons. Loopback-only setups
  show a calm hint instead of a useless QR code. Backdrop click closes the
  dialog without stopping the server.
- Browser/PWA never renders Phone access or its dialog. Built-in server is plain
  HTTP (token-protected; Tailscale encrypts transport in the tailnet); PWA
  install/offline over HTTPS still uses reverse proxy/Tailscale serve. Phone
  and desktop open separate SQLite connections to the same local DB; the
  desktop UI does not live-refresh Phone writes from that shared file on its
  own (restart/day switch/configured sync updates it).
- **Phone's sibling CLI:** `npm run host:pwa` builds the PWA + release server
  and hosts on Windows or Linux, printing the same URLs + token (uses the same
  per-user DB/token path; `--no-build` skips rebuilds).

### Desktop Sync control/dialog (Tauri only — ADR 0014)

- The desktop-only **Settings → Sync** menu item (hidden in browser/PWA) shows
  the current status as its meta label: **Sync** (not configured), **Pending**,
  **Syncing…**, **Synced**, **Offline**, or **Error**; `aria-label` is
  `Sync settings: <status>` and `title` carries the last status message.
  Choosing it opens the modal dialog (`role="dialog" aria-modal="true"` labelled
  **Sync**).
- Dialog contents: title **Sync** + close icon; short copy explaining local
  changes save first and the server merges last-write-wins; a `role="status"`
  line showing status, optional last-synced time, and message (`Not set up yet.`
  when unconfigured); optional inline `role="alert"` errors; labelled **Server
  URL** (autofocus, `type=url`, http/https, optional path prefix such as
  `/ularis/`), **Access token** (`type=password`, reused server token ≥16
  chars) and **Device name** inputs; **Sync now** (primary, disabled while running
  — saves the fields first then syncs), **Save** (validation/persist only,
  resets pending), and **Close**. Backdrop click/Close closes without syncing.
- Successful sync shows Synced + last-synced time and refreshes today's tasks,
  heatmap summaries, routines, past-day tasks, and reloads an unedited daily
  note so pulled changes appear without restart; a dirty note draft is not
  clobbered. Auto-sync runs ~1.5 s after local data changes settle, on
  focus/online, and on a 30 s retry while configured; Rust skips when the local
  snapshot fingerprint matches the last synced snapshot. Unreachable/server
  errors show Offline/Error and never block local logging. Token/settings stay
  only on this desktop (`sync-settings.json`), never shown in browser/PWA or
  logs.

### Desktop physical day tags dialog (Tauri only — ADR 0015)

- **Settings → Day tags** item (desktop only; hidden in browser/PWA) opens the
  lazy-loaded **Day tags** modal dialog (`role=dialog aria-modal`, labelled
  title, backdrop/Close). Contents: short copy explaining reusable opaque-ID
  QR/NFC tags; auto-focused **Scan/open tag** field with button (accepts a tag
  URL containing `?tag={uuid}` or a UUID; Enter opens; invalid value shows
  inline `role=alert`); **Tag URL base** input (http/https base such as
  `https://apps.example.com/ularis/` or Tailscale URL, stored locally in
  `ularis.tagBaseUrl`) + **Download QR labels** (builds self-contained
  printable `ularis-day-tags.html` with local SVG QR codes, label/date/ID, and
  same URLs/NFC NDEF note; labels HTML-escaped); **New tag label** + **Add tag**
  (defaults `Tag N`); tag list rows with editable label (rename on blur),
  native date input (assign/clear day immediately), delete icon button; footer
  hint + **Close**. Empty/loading/status `role=status` states.
- Opening/scanned `?tag={uuid}` deep link resolves through the normal backend
  after auth (desktop local DB or hosted PWA token gate); unknown/unassigned
  tags show calm error text (`This day tag is not linked to a day yet.`). On
  success the app switches to Overview, ensures Large + Day panel open, and
  selects the tag's assigned date (today maps to Today view). Tags never contain
  task text/date/token; only unique IDs (QR/NFC payload `{base}/?tag={uuid}`).
- Recommended physical workflow: use 7 weekly or 31 monthly reusable NTAG213/215
  cards/QR labels; write same URL to NFC NDEF (e.g., NFC Tools) and/or print
  QR labels; scan with phone camera/NFC into HTTPS Tailscale/PWA (token once),
  or at PC with USB 2D QR/NFC keyboard-wedge reader into the Tags scan field
  (always-open station helper is phase 2).

### Move task dialog (all modes — M4.5 phase 2, v0.17)

- Lazy-loaded modal (`MoveTaskDialog` chunk; `role=dialog aria-modal`, labelled
  title **Move task**, backdrop/Close) opened from a one-off task's Move arrow
  in Today or past day detail. Copy identifies the task/title/current day and
  notes title, notes, and completion state stay with the task. Native `New day`
  date input is labelled, auto-focused, and `min=today`; default destination is
  today for a past task, tomorrow for today's task, and today for a future
  task. Recurring task occurrences have no Move arrow and stay on their
  scheduled days; the backend also rejects moving routine occurrences.
- Inline `role=alert` validation covers empty/past destination (`Choose today or
  a future day.`), unchanged day (`Choose a different day.`), and backend
  errors (`Could not move that task.` fallback). **Move task** button shows
  `Moving…` and both buttons/close disable while busy; success closes the
  dialog and refreshes Today's list, the opened past-day detail, and heatmap
  summaries. **Close**/backdrop dismiss. Core/server accept any valid local
  date; the UI intentionally offers current/future days for rescheduling.
- Accessibility/fit: standard compact modal sizing (`width: min(360px, 100%)`),
  existing dialog tokens/focus ring, inline error text, keyboard-operable
  native date input + buttons. Moving preserves `completed_at` (so a completed
  task keeps its completion timestamp while the heatmap day follows the new
  `task_date`) and `created_at`, and bumps `updated_at` for sync LWW.

### Day panel (300 px, right)

The panel has one DOM container and two views:

#### Today view (`activeDate === todayIso`)

| Area | Behaviour |
| --- | --- |
| Header | "Today" + subtitle `December 18, 2026 · 1 of 2 done`; export-day icon button (`Export day`, disabled until loaded; downloads tasks + daily note Markdown and flushes pending note draft) and close icon button (`Hide task panel`) |
| Quick-add | Text input (max 200) + square "+" button, plus a compact `Day` date row below (native date input defaulting to Today and following midnight while untouched, `min=today`; past dates are rejected in the panel). Enter/click adds for the chosen day (a polite sr-only live region announces `Task added: <title>` for today's additions in v0.38.0); input is **never disabled** (disabling a focused input blurs it); Add button disables only while the short write runs. Today's list shows only tasks whose date is today; a future date creates a task for that day (status "Task added for December 25, 2026.", date resets to Today) that stays off Today and appears read-only in that day's detail until its date arrives. If a task is added while an initial/day-rollover list request is pending, the delayed list response merges with it. |
| Empty state | Dashed card after loading completes: "Nothing here yet. / Add one small thing above to start the day. Completed tasks turn the grid green." (clearer first-run/empty guidance, v0.36.0). |
| Task row | Checkbox (16 px, accent green) · title button · **Waiting on …** chip (static, ellipsized, full-value tooltip) when an open task has waiting-on text · Move arrow button (24 px, `Move "…" to another day`, opens the **Move task** dialog; one-off tasks only — hidden for recurring ROUTINE occurrences) · export button (24 px, `Export task "…"`, downloads Markdown with title/date/status/type/task notes and any waiting-on line; day-detail read-only rows also keep it) · trash button (24 px). Recurring-task occurrences show a small **ROUTINE** pill after the title and have no per-copy edit/delete controls (rename/archive on Tasks tab); checkbox toggle works normally. |
| Waiting filter (v0.33.0) | When any open task on the viewed day has waiting-on text, a compact `Waiting on others (N)` toggle (`aria-pressed`, 24 px) sits above the list. Pressing it shows only open tasks with waiting-on text; completing the last one shows a calm "No open tasks waiting on someone else." state and count 0 while the toggle remains available. Opening another day resets the filter. |
| Completed row | Checked box, muted + strike-through title (continuous line); stays in place |
| Inline edit | Clicking the title opens a focused, selected input + green check button, a **Task notes** textarea (≤4,000 chars), and an optional **Waiting on** text input (≤120 chars; trimmed; empty clears it). Enter/check saves title, notes, and waiting-on together; Escape cancels; blank titles error and keep the form open. Existing notes/waiting-on reopen prefilled. Saving or cancelling returns keyboard focus to that task's title button (v0.38.0). |
| Delete | Row disappears immediately. Once soft-delete persists, a dark **Undo** bar appears in normal flow below the list (never overlaid on the note editor) for 6 s. Undo restores the task; success shows a 4 s "Task restored." status in the same slot. A failed restore keeps the Undo bar available (fresh 6 s) for retry and shows the sanitized error in the alert banner; Undo disables only while restoring. Keyboard focus moves to Undo when delete drops it, returns to the restored task title after Undo (or back to Undo on failure), and moves to quick-add if the Undo bar times out while focused (v0.38.0). |
| Task list | Scrolls inside its region; many tasks never grow the window. |

#### Day detail (any other date selected from the heatmap)

| Area | Behaviour |
| --- | --- |
| Header | Back pill `‹ Today` (`aria-label="Back to today"`), the full date heading (e.g., "January 1, 2026"), subtitle `Thursday · no tasks` / `Thursday · 1 of 2 done`, and close button |
| Tasks | **Past dates:** completion checkbox + title (+ ROUTINE badge for routine occurrences; open tasks with waiting-on text also show the **Waiting on …** chip and use the same `Waiting on others (N)` filter) + Move arrow (one-off tasks only) + export icon; toggling calls backend, updates that day's completion count, refreshes heatmap summaries/routine stats (retroactive completion updates that date's history), disables while pending; no inline edit/delete. **Future dates:** read-only list with visual state box + accessible "Completed: "/"Open: " prefix, no checkbox/edit/delete/move. Titles may wrap to show full text. Empty copy (v0.36.0): "No tasks on this day. / Pick another date on the grid, or leave a note below." |
| Returning | Back pill returns to Today; hiding the panel also resets to Today; selecting today's square returns to Today. Selecting a day while the panel is hidden opens the panel. Opening a `?tag=` deep link selects its linked day and opens Overview/Large + panel. |
| Scope | Tasks scheduled for a future date become normal interactive Today tasks when that date arrives; past tasks can be completed/uncompleted here (M4.5) and one-off tasks can be moved to a current/future day via the Move arrow/Move task dialog (M4.5 phase 2); inline edit/delete remain out of scope for this view. Routine occurrences stay on their scheduled days. Future tasks stay read-only until their date.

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

### Tasks tab — per-recurring-task consistency (`ConsistencyBoard`)

- **Toolbar (v0.41.0):** "Recurring tasks" heading, "One consistency grid per
  recurring task. Green means done." copy, and a wide quick-add input + compact
  7-button **weekday picker** (Mon–Sun pill buttons, all selected by default =
  daily, `role="group" aria-label="Days scheduled"`, `aria-pressed`, full
  weekday accessible names) + a **Repeat** select (`aria-label="Repeat
  duration"`: Ongoing, 1 week, 2 weeks, 1 month, Custom end date…) + a date
  input for Custom (`aria-label="End date"`, `min=today`, inclusive) + "+"
  button ("Add a recurring task to track…" / `aria-label` "New recurring task
  title"). Enter or "+" creates a routine starting today on the selected ISO
  weekdays; 1 week = 7 inclusive days (start + 6), 2 weeks = 14 days, 1 month
  = one calendar month clamped; Add is disabled when no weekday is selected,
  the custom date is missing/past, or the finite window contains no selected
  weekday. Draft clears, weekdays reset to all days, and Repeat resets to
  Ongoing on success. The occurrence appears in Today only on scheduled days
  with the ROUTINE badge.
- **Cards:** two columns on wide screens (one on phones); archived cards move to
  the end, muted, with an **ARCHIVED** pill. Finite routines show an **ENDED**
  pill and muted read-only card once today is past `endDate`; ended cards hide
  rename/schedule/archive actions and keep history/stats. Each active card shows:
  - title (`<h3>`), rename icon button (accessible name `Rename "..."`),
    **Edit schedule** calendar icon button (`Edit schedule for "..."`, v0.28.0),
    archive icon button (`Archive "..."`); archived/ended cards hide those actions;
  - meta line: `{Daily|Weekdays|Weekends|Mon, Wed, Fri}[ · ends|ended <Mon D, YYYY>] · {percent}% all-time
    ({completed}/{scheduled} days)` (or `… · no scheduled days yet`); days
    after `endDate` are unscheduled;
  - three stat boxes: **Last 30 days** (percent + completed/scheduled sub),
    **Current streak** ("N day(s)", archived/ended "—"; consecutive scheduled
    occurrences, today grace only when today is scheduled and open), **Best
    streak** ("N day(s)"; same scheduled-occurrence rule);
  - compact full-year consistency grid (only selected weekdays are scheduled;
    others stay transparent off cells).
- **Inline rename:** opens a selected input with green check submit; Enter
  saves, Escape cancels; blank/invalid titles show the shared banner error and
  keep the editor open; saving/cancelling returns focus to the Rename button
  (v0.38.0).
- **Inline schedule edit (v0.28.0, ADR 0016):** clicking **Edit schedule** opens
  an inline `role="group"` weekday picker labelled `Scheduled days for "<title>"`
  (same Mon-Sun pill style, current weekdays pressed, first weekday focused),
  with **Save schedule** and **Cancel** (Escape cancels, zero weekdays disables
  Save). Saving updates the routine's single weekday mask: open occurrences no
  longer scheduled are soft-deleted (Today drops them), today's occurrence is
  created when newly due, completed history rows stay, and the card meta/stats/
  mini grid recalculate for the whole span; archived routines cannot be edited.
  Saving/cancelling (Escape or Cancel) returns focus to Edit schedule (v0.38.0).
- **Archive:** two-step inline confirmation (`role="group"`,
  `aria-label="Confirm archive"`): "Stop tracking future days? History stays
  visible." with Archive / Cancel. Confirming stops the schedule from today
  onward, removes today's open occurrence from Today, keeps completed history,
  and shows the muted archived card. Opening confirmation focuses Cancel;
  Cancel/Escape returns to Archive; confirming focuses the archived card heading
  (v0.38.0). No browser confirm dialogs.
- **Mini grid (`RoutineHeatmap`):** green = completed, pale grey-green = missed
  scheduled day, outlined pale = future scheduled day, ink ring = today still
  open, transparent = not scheduled. 7 px cells / 2 px gap on desktop; ≤ 640 px
  reduces to 4 px / 1 px so a full 53/54-week year fits a phone card (~270 px)
  without horizontal scrolling; a tiny-screen fallback starts scrolled to the
  newest weeks. Cell `title`s give the date + state for mouse users. The grid is
  a single `role="img"` with an aria summary
  (`Consistency for {title} in {year}: X of Y scheduled days completed (Z%). …`)
  rather than 365 extra tab stops per task.
- **Empty/loading:** "Loading recurring tasks…", or dashed empty card "No
  recurring tasks yet." with guidance to add one above and pick its days.

### Projects scheduling upgrades — calendar, baselines, critical path, resources/costs, drag (v1.0.0, ADR 0028)

- **Schedule & budget panel:** keyed per project so background refreshes do not
  clobber drafts. Contains **Working days** checkbox group (Mon-Sun; default
  every day), **Non-working date** input + **Add date** + removable date chips
  (aria-label `Remove non-working date YYYY-MM-DD`), **Currency** input
  (<=12 chars), baseline status line, local validation alert, and **Save
  settings**. Working weekdays drive dependency shifts and critical path;
  dates never move earlier automatically.
- **Header baseline actions:** **Save baseline** (becomes **Update baseline**
  once saved) snapshots active task dates; **Clear baseline** removes them.
  Accessible labels include the visible button text and project title so
  label-in-name passes; saving shows a status notice.
- **Task metadata & parent spans:** task create/edit forms include optional
  **Assignee** (<=80) and **Cost** (decimal, up to 2 decimals, stored in cents)
  fields; project header shows **Total cost** with the project currency when
  any cost exists. Table adds a **Details** column with text chips for
  `Assignee: ...`, `Cost: ...`, `Baseline: ...`. Parent tasks with children
  show **Follows subtasks** and disable derived start/end/milestone inputs in
  the edit form (title/assignee/cost remain editable); parent rows show a
  **Summary** badge and derived date span.
- **Dependencies:** form labels **Predecessor** / **Successor**, **Type**
  (FS/SS/FF/SF with full labels), **Lag (working days)** 0-3650; list rows show
  text meta `FS · Finish-to-start +Nd lag` and Critical when tight. Parent
  summary tasks are excluded from leaf selectors; validation errors surface
  in the alert banner.
- **Critical path & baselines on timeline:** leaf zero-float rows/arrows get
  **Critical** text badges in the table, summary count in project meta, and
  timeline emphasis (stroke/arrow marker, not color-only). Baseline bars are
  thin bars below current bars; timeline summary says "baseline shown" and
  "critical path marked" when applicable. Timeline remains `role="img"` with a
  full description; table remains the accessible editor.
- **Drag editing:** pointer drag on a task bar moves it; left/right bar handle
  drags resize start/end; milestone diamonds move but cannot resize; summary
  parent bars are not draggable. Preview overlay + polite live-region text
  show the drag delta; release commits through the normal project task API so
  dependency pushes, parent auto-span, and validation run. Escape/keyboard
  editing remains in the table.
- **Settings/cost/calendar sync:** all new project/task/dependency fields are
  in schema/sync v8 backups and browser-local IndexedDB (v7/v6/v5/v4 upgrade
  defaults); accepted v1.0.0 limits live in `docs/known-issues.md`.

### Projects tab — focused timeline + accessible task table (v0.42.0, ADR 0027)

- **Header:** three ARIA tabs **Overview / Tasks / Projects** (`role=tablist`,
  roving tabindex, ArrowLeft/Right wrap, Home/End; global shortcuts `1`/`2`/
  `3`; shortcut sheet updated). Projects and Tasks boards are lazy chunks;
  compact 844 px header fits all three tabs without overflow.
- **Toolbar/list:** "Projects" heading and copy ("Split larger goals into tasks
  and subtasks…") + **Add project** input/button. Project cards show title,
  percent + completed/top-level task count, date span, and a progress bar;
  selected card uses `aria-current="true"` and accent ring. Empty/loading
  states explain the feature.
- **Workspace header:** project title (focusable heading), task/dependency
  meta, inline **Rename** (input + Save/Cancel, Escape cancels) and twostep
  **Delete** confirmation: "Delete this project? Its tasks stay as ordinary
  tasks." Delete detaches tasks/dependencies; Cancel/Escape returns focus.
- **Add task form:** title input, Start date, optional End date (hidden when
  milestone), **Milestone** checkbox, **Parent** select (top-level non-milestone
  tasks; disabled when milestone or none), **Add task** button. Validation
  errors surface in an alert banner.
- **Task table (accessible primary editor/list):** columns Task / Dates /
  Progress / Actions; parent rows show roll-up `done/total (percent)`, leaf
  rows show Done/Open; subtasks indented and tagged **Subtask**; milestones
  tagged **Milestone**. Each row has a checkbox (parent toggles all direct
  children; subtask toggle rolls parent completion up), dates via
  `time`/`datetime`, and **Edit**/**Delete** buttons with task-specific
  accessible names. Inline edit row: title, start/end dates, milestone
  checkbox, Save/Cancel, Escape cancels, local validation messages; two-step
  delete confirm with focus on Cancel and Escape cancel; date editing is
  keyboard-first (no drag-only controls).
- **Dependencies:** explanation "Finish-to-start: the second task starts after
  the first ends. Later dates move forward automatically; cycles are
  rejected." Two selects (Predecessor/Successor) + **Add dependency** (disabled
  until two different tasks are chosen); active dependency list shows
  `Predecessor → Successor` with **Remove** buttons. Adding a link or editing
  dates may push later task dates forward (duration preserved); error banner
  surfaces duplicate/cycle/self validation messages.
- **Timeline:** Week/Month zoom buttons (`aria-pressed`, Week 24 px/day min
  two-week range, Month 9 px/day min 45-day range) above a horizontally
  scrollable region with an original inline SVG (`role="img"` with a complete
  summary label). Bars show inclusive start→end spans with progress fill;
  milestones are diamonds; dependencies are elbow arrows with arrowheads;
  a dashed Today line appears when today is in range (otherwise a note says
  today is outside the project's range); per-row `<title>` tooltips describe
  title/dates/progress. Week/Month grid lines, month labels, and row
  separators keep the chart readable; forced-colors overrides map bars/
  milestones/today to system colors. The table above is the accessible
  alternative to the chart.
- **Daily views:** project task rows in Today/day detail display a **Project**
  badge, hide the Move arrow (dates are edited in Projects), and keep
  completion/title/notes/waiting-on behavior. Project changes refresh Today,
  past-day details, and heatmap summaries.

### Hosted token gate / browser-local choice (`Root` in production browser/PWA builds)

- Shown before `<App />` mounts when the server reports `authRequired` from
  `/api/v1/health` and no valid token is saved. Centered card with brand mark,
  "Ularis" heading, copy "This server is protected. Enter its access token or
  phone passphrase to unlock your tasks and notes.", input labelled "Access
  token or passphrase" (v1.3.0: password type with a **Show/Hide** button;
  autocorrect/autocapitalize off, mobile enter-key hint; all-letter multi-word
  input accepts spaces/hyphens and any capitalization), **Unlock** button
  (disabled until non-empty or while checking), and hint that the token is
  stored only in this browser and never shown in the address bar.
- Loading and token-gate copy use `role="status"`; the token input is
  described by the gate copy and hint; unreachable/browser/demo-error **Try
  again** buttons autofocus so keyboard/screen-reader users land on the action
  (v0.38.0). Wrong token shows an inline red `role="alert"` error and stays on the gate;
  network/storage failures show sanitised messages. A valid token is saved to
  this browser's localStorage and mounts the app. On later loads a saved token
  is validated with `/api/v1/auth/check`; if the server rotated/removed it, the
  token is cleared and the gate explains it is no longer accepted. Any later
  401 from an API call also clears the stored token and asks for reload/re-entry.
- If the server cannot be reached, the gate shows a friendly unreachable card
  ("Ularis could not reach its server… check network or VPN") with **Try
  again** plus **Use this browser only** and a hint that browser storage is
  separate from server data and site-data clearing requires a JSON backup. Never
  a blank page. Choosing browser storage remembers
  `ularis.storageMode=browser`; `?local=1` selects/remembers it directly and
  `?local=0` clears it. The gate shows "Opening browser storage…" while the
  lazy IndexedDB chunk loads; storage errors show **Try again** and **Use a
  Ularis server instead**. A static PWA hosted with no server therefore needs
  one explicit click (or the `?local=1` link) and then opens directly on later
  reloads with the **Browser only** badge.
- Vite dev builds and `?demo=1` lazy-load the in-memory demo backend; the gate
  shows "Opening the in-memory demo…" and a retryable error card if that chunk
  fails to load. Production desktop/server startup never downloads it.
- Hosted offline cache (v0.37.0): after a successful hosted sync, writes save
  to the separate `ularis-hosted-cache` IndexedDB snapshot immediately and
  return even when offline. While not fully synced the header shows a calm
  neutral badge: "Syncing…", "Offline · saved here", or "Sync error" (hidden
  once synced) with a title explaining local save/retry. If the server is
  unreachable, the gate reopens the saved hosted copy (marker
  `ularis.hostedCache=ready`) with "Opening the saved offline copy..."; it
  retries on online/focus and clears the badge after merging. Backup restore
  requires a connection. Static `?local=1` Browser-only mode is separate and
  never mixed with hosted cache data.
- Offline reload of the cached PWA shell opens the hosted offline copy when the
  server is unreachable, shows the hosted unreachable gate when no saved copy
  exists, or opens the browser-local app fully with its IndexedDB tasks/notes
  when browser-local mode is active. No silent switch between server and
  browser data stores.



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
| Tooltip | Dark pill: weekday + full date (`Thursday, January 1, 2026 · Today` when current), count (`3 tasks completed` / `No completed tasks`), and when relevant a schedule line (`2 scheduled recurring tasks, 1 completed` / `upcoming` / `none completed yet` / `all completed`). Flips below cells near the top edge, clamps horizontally, hides on blur/leave/scroll/selection. `aria-hidden` — button labels carry the same info. |
| Schedule marker (ADR 0009) | Days with scheduled recurring tasks get a 5 px teal-blue centered dot inside the cell (v1.2.0; with white halo): solid = all scheduled routines done, half-filled = some done, hollow = missed/open, faint hollow = upcoming. Shape + tooltip + legend + extended aria label mean colour is never the only cue; green heat fill still shows completion count. Footer keeps the `Scheduled` dot legend alongside `Less → More`; the **Year overview** download lives in `Settings -> Year overview` (self-contained printable HTML with heatmap/stats/routines/day log + notes; print/Save as PDF for a PDF copy). |
| Cell count | One real calendar day per button: 365, or 366 in leap years (53 or 54 weeks) |
| Data source | Loaded days come from core `list_day_summaries(year)` (`heatLevel` authoritative). Today's square is merged from the live task list so optimistic toggles recolour instantly. Schedule marker data comes from routine heatmap day flags (loaded on Overview too) with today's scheduled/completed counts taken from the live task list and refreshed after routine occurrence toggles. |

### Sizing: Large auto-fit and Compact (ADR 0006)

- **Large (default):** `fitHeatmapMetrics(availableWidth, weekCount)` solves the
  largest **square** cell that fits the card content width, leaving 32 px for
  the weekday column + gap, trying gap candidates 2–6 px and keeping the one
  whose gap is closest to 22% of cell size. Cells are capped at **24 px** and
  floored to 0.01 px to prevent a stray scrollbar; the component measures the
  `.heatmap-stage` in a layout effect and follows window/panel resizes with a
  guarded `ResizeObserver`. Fitted `--cell`/`--gap` values are applied as inline
  CSS custom properties on the heatmap figure only in Large mode.
- **Measured sizes:** 1140 × 459 with panel open → **11.66 px cells / 2 px gap**
  filling a 754 px stage with no horizontal scroll; 1400 px wide panel open →
  12.56 / 3; 800 px wide → 10.84 / 2 with no page overflow. Square cells filling
  width still leave vertical whitespace at the 420 px window height (owner
  explicitly chose square width-fit over rectangular/scroll/zoom alternatives);
  growth is larger on wider windows or with the panel hidden.
- **Minimum fallback:** below the fitted minimum width (≈ 666 px for 53 weeks at
  10 px / 2 px) the helper returns the original **10 px cell / 3 px gap** and the
  existing internal horizontal scroller takes over. Phones therefore keep
  readable, touchable cells (360 px: 10 px cells, scroller 722 px inside 318 px,
  no page overflow) instead of shrinking to 4–5 px dots.
- **Compact:** no inline variables; CSS-root **10 px / 3 px** applies. Hides the
  Day panel (flushing notes and resetting selected day to Today), preserves the
  remembered Today-panel preference, and requests the desktop shell shrink to
  **844 × 328** logical widget window (12 px transparent margin + 820 × 304
  paper card) via the existing command. In a browser tab the viewport itself
  cannot shrink; Compact hides the panel and switches to the small grid.
- **Restore/exit rules:** Large restores remembered panel/window state; Today
  toggle or selecting a heatmap day from Compact leaves Compact so the panel can
  show; Tasks tab still requests full-width and returning to Overview restores
  Compact (844 × 328 widget window) or Large's remembered panel state. Size and
  Today toggles render only on Overview.
- **Remembered layout (ADR 0007):** Large/Compact and Today panel open/closed
  are persisted in localStorage `ularis.layout` and restored on relaunch.
  Compact or panel-hidden desktop launches request the compact window footprint
  once on mount (Large + panel-open uses the launch default, no extra IPC);
  invalid/corrupt/blocked storage falls back to Large + panel open. Selected
  year/day, note-editor expansion, and active tab still reset each launch;
  preferences are per browser/WebView2 profile (not synced across devices) and
  clearing site data resets defaults.
- **Labels:** weekday/month font sizes and month-row height clamp from the 10 px
  defaults up to 11.5 px / 11 px / 16 px as cells grow, so labels stay
  proportionate without changing the default look.
- The adaptive colour rules below and all keyboard/tooltip/aria semantics are
  unchanged by sizing.

### Modal dialogs (all modes — v0.32.0, ADR 0020)

All modal dialogs (Backup, Move task, Share card, Shortcuts, Tags, Phone host,
Sync) use the shared `useModalFocus` contract:

- focus moves inside on open (the dialog container for Backup so its title/copy
  announce; an element marked `data-autofocus` elsewhere);
- Tab / Shift+Tab wrap inside the dialog and never reach the page behind;
- Escape closes unless the dialog is busy (an in-flight backup/save/sync keeps
  its progress visible); the Close button and backdrop behavior remain;
- closing returns focus to the actual trigger control captured before focus
  moves (v0.38.0), or to `.settings-toggle` / `.quick-add-input` if the trigger
  disappeared (for example a Settings menu item that closed with the menu).
  Dialogs use `data-autofocus` instead of React `autoFocus` so trigger capture
  is not lost.

`aria-modal="true"`, `role="dialog"` and `aria-labelledby` remain on every
dialog; focus-visible outlines use the accent token in normal mode and
`Highlight` in forced-colors mode.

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

### Scoring (adaptive year-peak scale with floor — ADR 0004)

`scale = max(yearPeak, 8)` where `yearPeak` is the busiest day's completed count
in the displayed calendar year and 8 is the low-volume floor:

| Completed tasks that day | Level | Colour token | Hex |
| --- | --- | --- | --- |
| 0 | 0 | `--heat-0` | `#e9eee8` |
| > 0 and < 25% of scale | 1 | `--heat-1` | `#b7dfc0` |
| ≥ 25% and < 50% of scale | 2 | `--heat-2` | `#7bc58c` |
| ≥ 50% and < 75% of scale | 3 | `--heat-3` | `#3c9e59` |
| ≥ 75% of scale (peak day) | 4 | `--heat-4` | `#176a3b` |

With peak ≤ 8 the bands land on the original fixed thresholds (1→1, 2–3→2,
4–5→3, 6+→4). Once a day exceeds 8, the year's peak drives the gradient — for
example 5 tasks is level 3 at peak 10 and level 2 at peak 20, mimicking
GitHub's contribution graph as daily volume rises. Ratios use integer
cross-multiplication; today's live completed count joins the peak so toggling
can lighten earlier days immediately. Totals are shown in the footer, but peak
drives colour; share the same year scope. Rust
(`crates/core/src/heatmap.rs`) is authoritative; the TS mirror in
`apps/ui/src/features/heatmap/heatmap.ts` is used for optimistic live
recolouring + demo and passed explicitly as `yearPeak` into
`buildHeatmapWeeks`. Tooltips/aria labels always give the exact count, so colour
is never the only meaning.

Per-task consistency grids are **binary** (completed green / missed pale /
future outlined / today ring / unscheduled transparent) with exact stats beside
them; they do not use the adaptive intensity bands.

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
| `--faint` on white | `#687a6e` / `#ffffff` | **4.57:1** | Month/weekday labels, legend, note status/placeholder (completed titles moved to muted in v0.38.0) |
| `--muted` on row tint | `#586a5e` / `#f4f8f4` | **5.38:1** | Completed task titles on hover/focus row (v0.38.0; `--faint` was 4.26:1 here) |
| `--accent-strong` on white | `#145a32` / `#ffffff` | **8.27:1** | Pressed Today toggle / active Large·Compact size button (7.20:1 on its mint pill), Undo label (7.26:1 on its pill), "Saved" note status |
| Window control icons | `--muted` `#586a5e` on white/paper `#ffffff`/`#f5f8f4` | **≥ 5.4:1** | Desktop header window-control pill minimize/maximize/restore/close icons (≥ 3:1 UI graphics; close hover uses `--danger` on `#fdf1ef`) |
| Schedule marker dot | `--schedule-accent` `#2f6f8f` on white/green cells with white halo + shape states | **≥ 4.8:1** (UI graphic ≥ 3:1) | Teal-blue centered dot on days with scheduled recurring tasks; solid/half/hollow/faint shapes plus tooltip/legend/aria prevent colour-only meaning |
| `--danger` on white | `#7d2d25` / `#ffffff` | **9.23:1** | Note error status / Retry text (8.36:1 on the banner tint `#fdf1ef`) |
| Demo badge | `#6d531e` / `#fbf3e2` | **6.54:1** | "Demo · not saved" |
| Undo bar text | `#f2f6f2` / `#17241c` | **14.74:1** | "Task deleted." |
| Restored bar text | `#f2f6f2` / `#145a32` | **7.58:1** | "Task restored." (v0.36.0) |
| Hosted sync badge | `--muted` `#586a5e` on white `#ffffff` | **5.77:1** | Neutral "Syncing… / Offline · saved here / Sync error" pill (v0.37.0; reuses muted pair) |
| Tooltip strong / secondary | `#ffffff` / `#cfe0d3` on `#17241c` | **16.09:1 / 11.69:1** | Date line / count line |
| `--accent` on white | `#1c7a44` / `#ffffff` | **5.36:1** | Focus rings, selected halo, links-style action hover (≥ 3:1 for UI graphics) |

- The quick-add input stays white so its `--faint` placeholder keeps 4.57:1 (a
  grey-tinted field would drop it below AA). Note textarea and edit fields are
  also white with green focus halo.
- Heat cells are graphics, not text; their meaning is reinforced by tooltip,
  legend, and labels as described above.

## 5. Responsive and touch behaviour

- **≤ 920 px:** in browser/PWA the workspace becomes one column; Day panel sits
  under the heatmap at 380 px (400 px at ≤ 640 px) and the page scrolls. The
  `.task-panel` never forces horizontal page overflow; the heatmap scrolls
  inside its own region. In the desktop shell, higher-specificity rules keep
  `.app-main`/`.tab-panel`/`.workspace` filling the fixed widget card (fixing
  Compact 844 px-wide window content height), with `main` scrolling internally
  if the user drags the window very small.
- **Fresh 360 px load (verified in headless Edge with touch emulation against
  the real hosted server and CDP demo, Overview/Tasks/size modes):**
  - document width = 360 px = viewport width (no horizontal page scroll) on
    Overview and Tasks, Large and Compact; `window.innerWidth` is 360 (header
    actions wrap as two rows: tabs + year, then Large/Compact + Today);
  - Overview in Large/Compact uses the 10 px / 3 px minimum fallback with
    internal horizontal scroll (722 px content inside 318 px) and opens near
    today's week; the fresh phone-view screenshot shows the current week and the
    Today panel below;
  - Tasks cards stack in one column; each full-year routine grid fits inside
    its card with 4 px cells (no horizontal scrollbar) and stat labels wrap
    instead of truncating;
  - `(pointer: coarse)` matched and touch-target rules applied (36 px tabs/size
    buttons, 44 px add button/input, 38 px rename/archive actions, 16 px inputs).
- **Coarse-pointer targets:** header icon buttons 36 px; size-toggle buttons
  36 px high; Today toggle/back pill 40/36 px; quick-add input & Add button
  44 px with 16 px text (prevents iOS focus zoom); task rows ≥ 40 px,
  checkboxes 20 px, delete/save 40 px; note toggle ≥ 44 px; note textarea
  16 px text / ≥ 88 px tall; Undo and Retry ≥ 36 px.
- **Header wrapping:** the logo + single-line "Ularis" title stays compact and
  header actions wrap right-aligned so demo badge, year switcher, Large/Compact
  toggle, and Today toggle stay reachable at 360 px (two action rows at 360).
  The brand row sits above the action rows at phone width.
- Choosing a day while the panel is hidden opens the stacked panel below the
  heatmap; Back to Today restores Today.
- **PWA/offline (M3):** manifest + 192/512 icons + standalone display; service
  worker pre-caches the shell/offline page, serves navigations network-first
  (cached shell fallback, then `offline.html`), caches same-origin static GET
  cache-first, and never caches `/api/*`. An offline launch with a cached shell
  shows the honest "could not reach its server" retry screen; task/note writes
  need connectivity (phone PWA remains online-only; desktop sync handles
  offline desktop logging + retry). PWA install/service
  worker require HTTPS or localhost — plain LAN HTTP works online only; see
  `docs/hosting.md`. Native mobile wrappers are not planned for v1 (owner
  confirmed PWA).

## 6. Accessibility verification

- **Automated axe-core scan (M2/M2.5/M3.5/M3.6/M3.7):** `src/a11y.test.tsx` runs axe
  on real rendered markup for (a) Today view with a completed task, an open note
  editor, and the Large/Compact + Today header controls, (b) day-detail view
  with completed/open tasks and a saved note, (c) Tasks consistency view with
  routine cards, and (d) the desktop widget frame with its header-integrated
  window controls (local backend mode). All four scans report **zero
  violations** with `color-contrast` disabled because jsdom has no paint/layout
  engine. The scan logs a harmless jsdom "HTMLCanvasElement getContext not
  implemented" notice. Contrast is covered by the measured ratios above
  (including active Large/Compact using the accent-strong mint pill pair and
  window controls using muted/danger tokens); keyboard behaviour by the tests
  below. Integrated window controls now sit inside the existing header banner
  landmark as a labelled group, so no separate titlebar landmark is needed.
- **Keyboard-only automated flow:** heatmap focus → End/Home → Enter opens day
  detail → Tab through Back, Hide, Daily note → Enter expands and focuses the
  textarea → type → save → remount → keyboard-only return shows the saved note.
  Component tests cover arrows ±1/±7, Home/End, clamping, Tab untouched,
  Enter/Space activation, and tooltip focus/hover/blur/leave/click.
- **Screen reader text:** each day button has a complete date + count + today
  label; group instructions via `aria-describedby`; figure caption summarises the
  year; note toggle exposes `aria-expanded`/`aria-controls`; textarea has a
  date-specific label and is described by the live status text; error banner uses
  `role="alert"`; Undo bar uses `role="status"`. Header view tabs use
  `role="tablist"/"tab"/"tabpanel"`, `aria-selected`, `aria-controls`, roving
  tabindex and ArrowLeft/Right/Home/End; routine cards are labelled articles
  with h3 titles, rename/archive buttons have explicit names, archive
  confirmation is an inline `role="group"` named "Confirm archive"; the
  weekday picker is a labelled group ("Days scheduled") of `aria-pressed`
  Mon–Sun buttons with full weekday names; the quick-add date input is labelled
  "Task date" and future scheduling confirms through a polite `role="status"`
  line; each day button's label includes scheduled/completed recurring-task
  details when present, and the footer schedule legend is a `role="img"` with
  explanatory aria-label;
  `RoutineHeatmap` is one `role="img"` with a complete summary label; the
  heatmap-size control is a labelled `role="group"` ("Heatmap size") with
  `aria-pressed` buttons (Large/Compact) shown only on Overview; token gate
  inputs have visually hidden labels and errors use `role="alert"`. In the
  Tauri desktop frame, window controls form a labelled `role="group"`
  ("Window controls") nested inside the existing header banner landmark with
  explicit button labels ("Minimize window", "Maximize window"/"Restore
  window", "Close window"); the header drag region is built-in behavior with
  no extra tab stops (buttons block dragging), the brand/logo remains the sole
  `h1`, and the 8 resize handles are decorative `aria-hidden` pointer-only
  divs (not tab stops).
- **Focus management:** roving tabindex gives one heatmap tab stop; clicking a
  day leaves focus on the grid cell so the next Tab enters the Day panel's Back /
  Hide / note controls; note toggle stays mounted when collapsing. Switching
  Large/Compact keeps focus on the activated header size button (quick-add
  autofocus is suppressed on that transition). Desktop window controls follow
  the other header controls in tab order at the right end of the same line;
  maximize↔restore updates the middle button's accessible label.
- **Disability accessibility pass — assisted/automated portion (v0.32.0, ADR 0020):**
  - Modal focus/Escape/trap/restore tested for all dialogs via
    `modalFocus.test.tsx` + Backup integration in `a11y.test.tsx`, and live
    in Chrome/WebView2 (Backup opens focused, Tab wraps to Close, Escape returns
    focus to Settings).
  - Forced-colors emulation gives five distinct grayscale legend levels
    (`Canvas` to `CanvasText` 0/24/46/70/100%) with `Highlight` focus
    outlines, schedule markers and routine border/fill states; capture
    `docs/assets/forced-colors-v0.32.png`.
  - Non-heatmap desktop targets are at least 24 px: quick-add date 24 px,
    task title min-height 24 px, task checkbox visual 16 px inside 24×24 label
    hit target. v0.38.0 adds 24 × 26 px weekday picker buttons, 24 px Undo and
    routine schedule/archive-confirm buttons. Heatmap cells remain dense
    10–24 px by owner decision as a documented WCAG 2.2 2.5.8 exception with
    keyboard roving focus, complete day labels, tooltip, day detail and
    quick-add Day field alternatives (ADR 0024; no strict conformance claim).
  - 320 px CSS width reflow has no page-level horizontal overflow (heatmap
    card scrolls internally); reduced-motion emulation gives 0.01 ms
    transition/animation durations.
  - Accessibility tree: 384 interactive controls, 0 empty names; axe 0
    violations on Chrome browser-local and WebView2 release states.
  - **Still open for the human pass:** disabled participants, native
    NVDA/JAWS/Narrator/VoiceOver/TalkBack, switch/voice control, real phone
    hardware, Firefox/Safari/mobile screen readers, and routine-grid
    forced-colors capture.
- **Waiting-on metadata (v0.33.0, ADR 0021):** edit input labelled "Waiting
  on" (maxLength 120, Escape cancels); filter is a named `aria-pressed` button
  with count; chip is plain text with tooltip; forced-colors styles use
  Canvas/CanvasText/Highlight pressed states and the filter meets the 24 px
  target. Release WebView2 axe-core rerun: 0 violations on the active filter
  (28 passes) and waiting-only empty state (26 passes).
- **Desktop Always on top (v0.34.0, ADR 0022):** accessible name matches the
- **Accessibility quick pass (v0.38.0, ADR 0024):** live Chrome audit 0
  non-heatmap target failures across Overview, Tasks, Settings menu, all lazy
  dialogs, task edit, Undo/restored bars, routine schedule/archive states,
  390 px touch and gate; axe 0 violations on all audited states; 392
  interactive AX nodes / 0 empty names; 320/390 px no page overflow; forced
  colors/reduced motion intact; completed title hover/focus tint 5.38:1.
  Focus returns after task edit save/cancel, delete → Undo → restored task,
  routine rename/schedule/archive, and modal close to the real trigger
  (Move button, not quick-add); quick-add announces `Task added: <title>`
  politely; Always on top is `menuitemcheckbox` + `aria-checked`. Human owner
  Narrator/keyboard session deferred to daytime; external disabled-user and
  native assistive-tech sessions still open.
  visible label + `Off`/`On` meta, the menu stays open so focus remains on the
  toggle, and `aria-disabled` guards the brief busy state without dropping
  focus. Release WebView2 axe-core: 0 violations with the desktop Settings menu
  open in both Off and On states (26 passes each).
- **Remaining limits:** automated axe-core + live release-browser checks pass
  with 0 violations after the v0.30.0 label-in-name fix (v0.31.0 adds 0
  violations in a real Chrome browser-local smoke; v0.32.0 assisted/automated
  disability pass fixes modal focus, forced colors and non-heatmap target
  sizes; v0.33.0 waiting-on filter ran 0 violations in release WebView2;
  v0.34.0 Settings Always on top ran 0 violations in release WebView2 Off/On;
  v0.38.0 quick pass fixed targets, focus return, completed-title contrast,
  gate status/focus, checkbox semantics, Share preview role and quick-add live
  announcement, with 0 axe violations in live Chrome/WebView2/hosted smokes).
  A
  human disabled-user/native screen-reader session and real-device
  phone pass are still needed to finish the owner-added **Disability
  accessibility pass** (see
  `docs/disability-accessibility-pass.md`; see
  `docs/performance-a11y-evidence.md`, which records passing startup, bundle,
  server-RSS and heatmap-toggle measurements, the owner-revised desktop
  idle-memory budget of ≤350 MB working set / ≤250 MB private commit (ADR 0018;
  measured 334.3 / 187.4 MB passes; original 120 MB not met), and contrast/a11y
  caveats).
  Past-day tasks are completion-toggled and one-off tasks can be moved via the
  Move task dialog (no inline edit/delete; routine weekdays can be edited on
  active cards since v0.28.0, while moving a single routine occurrence remains
  out of scope); note autosave debounce means a hard process kill within 500 ms
  of the last keystroke before blur/flush can lose those keystrokes.

### Accessibility hardening + desktop updates (v1.1.0, ADR 0029)

- **Skip link + landmark:** first focusable element is `Skip to main content`
  (`href="#main-content"`), visually hidden until focused (full opacity/outline,
  ≥24 px target) and moves focus to `<main id="main-content" tabIndex={-1}>`.
- **Shortcut metadata:** Overview/Tasks/Projects tabs carry
  `aria-keyshortcuts="1"/"2"/"3"`; the Today quick-add input carries
  `aria-keyshortcuts="N"` matching the existing global shortcut sheet.
- **Modal isolation:** `useModalFocus` marks sibling content `inert` while any
  dialog is open (header/main/app siblings, or test harness siblings) and
  restores it before returning focus to the trigger. Escape/Tab trapping and
  removed-trigger fallback remain unchanged.
- **Contrast preference:** `@media (prefers-contrast: more)` darkens muted/faint
  text, strengthens `--line`/`--line-soft`/accent/danger tokens, uses stronger
  border colors on form controls, and thickens the focused skip-link outline.
  Forced-colors and reduced-motion rules remain intact.
- **Project/task focus + descriptions:** creating a project focuses its title
  heading; deleting a project focuses **New project name**; deleting a task
  focuses the add-task title input; notices remain `role="status"` / `role="alert"`.
  Timeline scroll region is described by the visible table-alternative hint
  (`aria-describedby="project-timeline-hint"`), and loading empty/loading text
  uses `role="status"`.
- **Token gate error:** invalid token sets `aria-invalid="true"` and includes
  `gate-error` in `aria-describedby` alongside the copy/hint.
- **Update dialog (`UpdateDialog`, lazy):** desktop-only modal "Ularis updates"
  with checking/up-to-date/available/error/progress/installed states, lazy
  loading, `role=status` progress and `role=alert` errors, a native
  `<progress>` labelled "Update download progress", explicit **Install update**
  / **Later** buttons, portable-copy warning, and an **Check GitHub Releases
  when Ularis starts** checkbox (default On, `ularis.updates.autoCheck`).
  Background siblings are `inert` while open; Escape is ignored while
  installing; focus returns to Settings after close. Automated dialog axe 0
  (21 passes), default desktop axe 0 (28 passes).
- **Remaining limits:** human/native screen-reader sessions remain deferred;
  heatmap 2.5.8 exception unchanged; updater automatic install is limited to the
  NSIS-installed desktop app (portable/.deb manual); Authenticode signing awaits
  owner certificate/secrets.

## 7. Copy tone

- Encouraging, brief, never guilt-inducing.
- Examples: "Nothing here yet. Add one
  small thing above to start the day. Completed tasks turn the grid green.",
  "No tasks on this day. Pick another date on the grid, or leave a note below.",
  "Syncing…", "Offline · saved here", "Sync error", "Opening the saved offline copy...",
  "Task restored.", "A line about today, a win, or something to remember…", "Today:
  1 of 2 tasks done",   "Saved", "Demo · not saved", "Browser only", "Use this browser only", "Opening browser storage…", "Opening the in-memory demo…", "One consistency grid per
  recurring task. Green means done.", "Stop tracking future days? History stays
  visible.", "Task added for December 25, 2026.", "This server is protected.
  Enter its access token to unlock your tasks and notes.", "Ularis could not
  reach its server. Check that the server is running and that this device is on
  the same network or VPN."
- Avoid: streak shaming, "you failed", "nothing done", exclamation-heavy hype.
