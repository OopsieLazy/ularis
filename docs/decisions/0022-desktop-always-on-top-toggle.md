# ADR 0022 — Desktop "Always on top" pin toggle

- **Status:** Accepted and implemented (v0.34.0, 2026-12-24)
- **Deciders:** Owner (approved reminders/tray/always-on-top/quick-add-hotkey
  backlog 2026-12-21; said "continue" 2026-12-24); Agent (design, implementation,
  tests, evidence)
- **Related:** `docs/product-research.md` §4 priority 3,
  `docs/roadmap.md` future/backlog, `docs/HANDOFF.md`, review
  `docs/reviews/2026-12-24-desktop-always-on-top-v0.34-review.md`

## Context

Ularis's desktop shell is a frameless widget meant to stay visible while the
user works. The owner-approved simple-improvements backlog includes "Daily
reminder/notification + tray/always-on-top/quick-add hotkey". Native reminder
notifications, a system tray, and a global quick-add hotkey need new Tauri
plugins/features and platform/UX decisions (tray close behavior, notification
permissions, hotkey selection); none of those exist in the current dependency
set. **Always on top** needs only Tauri's built-in core window API and is a
useful, reversible first slice of that backlog item.

## Decision

1. **Desktop-only Settings toggle.** Add a desktop-shell-only Settings menu
   item **Always on top** with visible label + `On`/`Off` meta and matching
   accessible name (`Always on top Off` / `Always on top On`), preserving the
   v0.30 label-in-name rule. Choosing it toggles the native window pin and keeps
   the menu open so focus remains on the item and the updated state is visible.
   Browser/PWA builds never render the item.
2. **Thin window wrapper.** Add `setDesktopAlwaysOnTop(enabled)` to
   `apps/ui/src/data/desktopWindow.ts`: calls Tauri `setAlwaysOnTop`, then
   returns the resulting `isAlwaysOnTop` state; returns `null` outside Tauri or
   when the window API refuses. No-op/failure handling matches the existing
   cosmetic window wrappers.
3. **Minimal permissions.** Extend
   `apps/desktop/src-tauri/capabilities/default.json` with only
   `core:window:allow-set-always-on-top` and
   `core:window:allow-is-always-on-top`. No plugin, filesystem, shell, network,
   or new Rust/npm dependency is added.
4. **Remembered per profile.** Store the preference in WebView2 localStorage
   (`ularis.alwaysOnTop` = `true`/`false`, key
   `features/window/alwaysOnTopPreference.ts`), defaulting to Off. On launch the
   app restores only an explicit saved `true`; a failed/refused restore reverts
   to Off and clears the saved claim. Toggling updates state + storage only when
   the window API reports an applied state. The preference is local, not synced,
   and cleared by clearing site/app data.
5. **Scope limits.** This is a convenience pin, not a security boundary: OS
   fullscreen/exclusive apps or other always-on-top windows may cover Ularis,
   and Linux compositor behavior may vary. No tray icon, daily notification/
   reminder, global quick-add hotkey, or autostart behavior is added here; those
   remain future work requiring explicit dependency/platform decisions.

## Alternatives considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| Desktop Settings toggle + core window API + localStorage (chosen) | Useful immediately; no new dependency/permission surface beyond two `core:window` commands; small, reversible, testable | One extra settings item; OS may still cover pinned windows | Best incremental slice without blocking on tray/reminder/hotkey decisions |
| Build tray + notifications + global hotkey together | Completes the whole backlog bullet | Requires new Tauri plugins/features, tray-close UX decisions, notification permission UX, hotkey selection; not approved as a dependency/platform decision yet | Too broad and riskier without owner input |
| Add a pin icon button to the compact header | More visible | Crowds the 844 px compact header alongside brand/tabs/year/size/Today/Settings/window controls | Settings menu has room and scrolls |
| Always on top by default | Keeps widget visible without setup | Surprising/unwanted for some users; changes default window behavior | Explicit opt-in Off by default |
| Store in Rust/Tauri config or SQLite | Could survive WebView data clearing | Adds DB/wire/settings schema work for a cosmetic preference; layout/sync settings already live in localStorage/JSON | localStorage matches existing layout preference pattern |

## Consequences

- **Positive:** desktop users can pin the widget above ordinary windows from
  Settings; state is remembered across relaunches; browser/PWA stays unchanged;
  permission surface grows by exactly two core window permissions; no new
  dependencies or schema/sync changes.
- **Costs:** initial JS grows slightly (~0.28 KB Vite / ~0.22 KB `check:bundle`;
  still 1.50 KB check headroom), CSS unchanged; localStorage is per browser
  profile and not backed up/synced; no tray/reminder/hotkey yet.
- **Follow-ups:** decide whether to add tray icon/minimize-to-tray, daily
  reminder notifications, and a global quick-add hotkey (new plugins/platform
  behavior); manually playtest pinning on Windows and real Linux compositors;
  consider a keyboard shortcut for the toggle only if users ask.
