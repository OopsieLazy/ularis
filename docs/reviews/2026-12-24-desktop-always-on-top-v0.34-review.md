# Senior-developer review — v0.34.0 Desktop "Always on top" pin toggle

- **Date:** 2026-12-24
- **Scope:** first slice of the owner-approved reminders/tray/always-on-top/
  quick-add-hotkey backlog: desktop-only **Always on top** Settings toggle,
  thin Tauri window wrapper, two core window permissions, remembered
  localStorage preference, tests, docs, Windows artifacts, and live release
  smoke.
- **Related:** ADR 0022,
  `docs/decisions/0022-desktop-always-on-top-toggle.md`, `docs/HANDOFF.md`
- **Verdict:** **Accepted.** The pin toggle works against the real Tauri
  WebView2 window (OS `is_always_on_top` flips true/false), persists across a
  graceful relaunch, stays hidden in browser/PWA, and introduces no new
  dependency, schema, network, or storage data. No blocking findings.

## Findings / resolutions

| Area | Risk / considered issue | Resolution |
| --- | --- | --- |
| Correctness / lifecycle | Restoring a saved pin on launch could fire before the window is ready, loop on state, or leave a false saved value if the API refuses. | One mount effect runs only for `backend.mode === 'local'`, only calls `setAlwaysOnTop(true)` for an explicit saved true, ignores stale results after unmount, and resets/clears the preference when the result is not true. Toggle ignores repeat clicks while busy and only updates state+storage when the API returns an applied boolean; `null` leaves existing state untouched. Live smoke: fresh Off, On -> IPC true, Off -> IPC false, On again -> graceful relaunch restored `On` + IPC true, then cleanup Off. |
| Security / permissions | Touching Tauri window APIs could widen capabilities (filesystem/shell/network/plugins). | Added only `core:window:allow-set-always-on-top` and `core:window:allow-is-always-on-top` to the existing core-window-only capability. No new crates, npm packages, plugins, Rust commands, endpoints, tokens, or stored task data. Browser/PWA menu never renders the item. |
| Accessibility / UX | New menu item could break label-in-name, keyboard navigation, focus, or forced-colors expectations. | Accessible name equals visible label + meta (`Always on top Off/On`), menu stays open on toggle so focus/state stay visible, `aria-disabled` guards busy state without disabling/dropping focus. Existing arrow/Escape menu logic includes the item automatically (`[role=menuitem]`). Live release WebView2 axe-core: **0 violations** with menu open in both Off and On states (26 passes each). App/a11y tests updated. |
| Performance / bundle | Adding UI/state may breach 100 KB JS / 20 KB CSS budgets. | No new dependency and minimal code: Vite initial JS **99.68 KB** / `check:bundle` **98.50 KB** gzip (1.50 KB headroom; +0.28 KB Vite / +0.20 KB check), CSS unchanged **8.48/8.40 KB**, HTML 0.50 KB; `check:bundle` PASS. No polling/listeners; one window IPC call per click/restore. |
| Architecture / layer | Tauri window calls should stay behind the thin wrapper and be harmless outside desktop. | `setDesktopAlwaysOnTop` lives in `data/desktopWindow.ts` beside existing minimize/maximize/close wrappers, returns `null` outside Tauri, swallows errors. Preference helper is isolated in `features/window/alwaysOnTopPreference.ts` with blocked-storage fallbacks. No core/server/schema/sync changes. |
| Tests / regression | New menu item could break existing desktop/browser shell/a11y assertions; saved preference could pollute tests. | New `alwaysOnTopPreference.test.ts` (3: default/corrupt, round-trip, blocked storage) + App tests (2: restore+toggle On/Off with mocked window API; API refusal stays Off without persisting) + updated desktop/browser shell + a11y menu order assertion => **176 UI tests / 19 files**. `afterEach` clears `ularis.alwaysOnTop` and restores mocks. Full `npm run check` exit 0 at 0.34.0. |
| Docs / claims | Could overstate this as completing tray/reminders/global hotkey or a security guarantee. | ADR 0022 and docs explicitly mark this as the always-on-top slice only; tray icon, daily notifications/reminders, and global quick-add hotkey remain future work needing plugin/platform decisions. Known OS fullscreen/Linux compositor limits recorded. |

## Verification evidence

- **Full gate (`npm run check`, 2026-12-24, Windows):** exit 0 at **0.34.0**;
  version/Cargo.lock check clean, lint/typecheck/fmt/clippy clean, **176 UI
  tests / 19 files**, **79 core unit + 4 `backup_compat` + 14 desktop + 23
  server lib + 1 server main + 3 doctests**; `check:bundle` PASS (entry JS
  `index-CRzEsJZV.js` 98.50 KB / CSS `index-CEFr42z3.css` 8.40 KB gzip level-9;
  Vite 99.68/8.48 KB, HTML 0.50 KB; lazy
  `browserLocalBackend-BvkNuna5.js` 5.25 KB, `builders-DzKEUFmv.js` 4.75 KB,
  `ShareCardDialog-BmNrwmZj.js` 3.94 KB, `TagsDialog-DRflfduC.js` 3.26 KB,
  `BackupDialog-CYoSo2rk.js` 1.86 KB, `MoveTaskDialog-6b5sFxTK.js` 1.09 KB,
  `ShortcutsDialog-KxPrNNq6.js` 0.87 KB).
- **Release WebView2 0.34.0 CDP smoke** (both `%APPDATA%` and
  `%LOCALAPPDATA%` app folders backed up and restored; fresh profiles):
  - Run 1: title `Ularis — daily consistency tracker`, no mode badge; Settings
    menu shows `Always on top Off` (no saved value) with OS
    `plugin:window|is_always_on_top` **false**; click -> label `On`,
    `ularis.alwaysOnTop = "true"`, IPC **true**, menu stays open; click again ->
    `Off`, `"false"`, IPC **false**; click again -> `On`, `"true"`, IPC true;
    axe-core 0 violations (26 passes) in both Off and On menu states.
  - Graceful window close + relaunch with same profile: `ularis.alwaysOnTop`
    persisted `"true"`, OS pin restored **true** on launch, menu label
    `Always on top On`; cleanup toggle -> `Off`, `"false"`, IPC **false**; zero
    browser exceptions.
- **Artifacts rebuilt:** portable `release/Ularis/Ularis.exe` **17,043,456
  bytes** SHA-256
  `6c443d83915c0262b9764aa0e5663d912c8329d2d49451c740a1ab550986d3ea`
  (`SHA256SUMS.txt` 19/19 verified, FileVersion/ProductVersion 0.34.0), Desktop
  `Ularis.lnk` verified; NSIS `Ularis_0.34.0_x64-setup.exe` **6,567,697 bytes**
  SHA-256
  `e43686e5cf3d1e74e741214161096d817783d93c7bbfef3443b075cd716e9c6e`
  (unsigned; old 0.33 installer removed); `release:verify` passed; Linux v0.34
  not rebuilt (WSL removed; `release/linux/` v0.24 manifest 2/2 with expected
  note). `npm run clean:debug` freed **6.51 GB** after final checks/packaging;
  `release:verify` re-passed. Clean v0.34.0 release left running as **PID
  23456** (61,440-byte schema-v5 DB + 89-byte auto backups 2026-12-22 legacy /
  2026-12-23 / 2026-12-24 v5; legacy `com.tabular.desktop` untouched).

## Limits / follow-ups

- Tray icon/minimize-to-tray, daily reminder notifications, and global quick-add
  hotkey are **not** implemented; they require new Tauri plugins/features and
  owner decisions on tray/close behavior, notifications, and shortcut choice.
- Always-on-top is a normal window hint: OS fullscreen/exclusive apps or other
  topmost windows may still cover it; real Linux compositor behavior is
  untested.
- Preference lives in WebView2 localStorage (`ularis.alwaysOnTop`), per profile,
  not synced or backed up in JSON backups; clearing site/app data resets it to
  Off. Window control failures are silent by design (same as other cosmetic
  window controls).
- Previous limits remain: human Disability accessibility pass + heatmap 10–24
  px target-size owner decision, real Linux desktop/clean-VM checks, Node 22
  LTS, signing/auto-update/hosted-sync decisions, browser-to-server sync/
  off-device backups, native mobile vs PWA, final v1 known-issues/tag.
