# Performance & accessibility evidence (v0.30.0, 2026-12-23)

This is the M6 measurement evidence pass required before v1.0. It records the
available reference machine, how each number was measured, the budget verdict,
the accessibility audit (including one real fix), and the remaining limits.
On 2026-12-23 the owner selected **Revise desktop memory budget** from the
next-step options; the desktop idle-memory budget in `deepseek.md` was revised
per ADR 0018 to **≤ 350 MB summed process-tree working set and ≤ 250 MB
private commit** on the Windows 10/11 WebView2 reference. The original 120 MB
budget and the measured evidence that motivated the change remain recorded
below; the 120 MB figure was set before measurement and was not met.

**Toolchain update (v0.39.0, 2026-12-25):** the measurements below were
originally taken with Node 20.20.2. Node 22.24.0 LTS + npm 10.9.9 were later
verified on the same app code and bundle (clean `npm ci`, full `npm run check`
exit 0, identical UI asset hashes, Node 22-built release smokes); recorded
budget numbers and historical environment rows are left unchanged.

## Environment

| Item | Value |
| --- | --- |
| Machine | Desktop PC, AMD Ryzen 5 2600 (6 cores / 12 threads, 3.4 GHz max), 16 GB RAM, B450M DS3 H WiFi |
| OS | Windows 10 Home 22H2, build 19045 (not a clean OS reboot; OS file cache warm) |
| WebView2 | Edge WebView2 159.0.4402.72 |
| App under test | Release portable `release/Ularis/Ularis.exe` v0.30.0, clean schema-v4 DB (61,440 bytes), default Large layout with Today panel open |
| Server under test | Release `target/release/ularis-server.exe`, version 0.29.0 build (server code unchanged in 0.30.0), temp DB outside the repo, default config (scheduled backups disabled) |
| Tooling | Node 20.20.2, PowerShell, CDP (WebView2 remote debugging), axe-core 4.14.1 |

The budgets phrase "typical modern laptop"; this is the available dev desktop
(2018-era 6-core CPU) rather than a laptop benchmark, and starts were not measured
immediately after an OS reboot. Treat results as honest local evidence, not a
hardware-lab certification.

## Budget results

| Budget (`deepseek.md`) | Measured | Verdict / notes |
| --- | --- | --- |
| Desktop cold start to interactive <= 1.5 s | Fresh WebView2 profile: process spawn to `loadEventEnd` **625.1 ms** (spawn to navigation start 527.0 ms + load 98.1 ms); quick-add present when probed | **Pass** (single fresh-profile run; well inside 1.5 s) |
| Desktop warm start <= 800 ms | 5 launches: process spawn to `loadEventEnd` 584.5, 537.3, 521.9, 497.2, 519.5 ms; **median 521.9 ms**, max 584.5 ms (spawn to `domInteractive` median 508.6 ms) | **Pass** (normal warm launches) |
| Initial web/PWA JS <= 100 KB gzip | Vite report **97.81 KB** (`index-Bs_B4At_.js`, raw 324.77 KB); `check:bundle` zlib level-9 metric **96.65 KB** | **Pass** (~2.19 KB Vite / 3.35 KB `check:bundle` headroom) |
| Initial CSS <= 20 KB gzip | Vite report **8.02 KB** (`index-B76EYM4G.css`, raw 42.51 KB); `check:bundle` **7.94 KB**; HTML 0.50 KB | **Pass** |
| Idle desktop memory: original ≤ 120 MB (pre-measurement); revised by owner 2026-12-23 to **≤ 350 MB summed working-set and ≤ 250 MB private commit** (ADR 0018) | Process tree (Ularis.exe + 6 WebView2 processes) at 6 s idle: **333.9 MB working set / 213.7 MB private commit**; at 20 s idle: **334.3 MB working set / 187.4 MB private commit** | Original 120 MB **not met**; **passes revised budget** with ~15.7 MB working-set / ~62.6 MB private headroom at 20 s (6 s private 213.7 MB also under 250 MB). See revised-budget section below. |
| Server idle RSS <= 30 MB (excluding OS cache) | Release server after `/api/v1/health` + 3 s idle: **10.16 MB working set**, 1.79 MB private commit, 16 threads | **Pass** |
| Heatmap update after task toggle perceptibly instant; no network round trip | Click checkbox -> today cell `data-level` `0 -> 1`: **4.6 ms** (in-page `performance.now()` + MutationObserver; optimistic local update) | **Pass** (well under a 16.7 ms frame; local SQLite persists asynchronously) |

### Methodology notes

- **Startup:** The app was launched from the release portable exe with
  `--remote-debugging-port`; the tester records `Date.now()` immediately before
  `spawn`, then reads in-page `performance.timeOrigin` and
  `PerformanceNavigationTiming` (`domInteractive`, `loadEventEnd`) after
  confirming `.quick-add-input` exists. `performance.timeOrigin - spawnEpoch`
  gives process-to-navigation start, and adding `loadEventEnd` gives the
  conservative spawn-to-load number in the table. WebView2 did not report
  `first-paint`/`first-contentful-paint` entries (returned 0), so paint timing is
  not used. The raw CDP attach-to-probe wall time was 840-1275 ms warm because
  DevTools target discovery/attach takes several hundred milliseconds; subtract
  the attach latency via `timeOrigin` to avoid overstating app startup. The
  cold run used a removed WebView2 profile folder with the DB/data clean and the
  OS file cache warm.
- **Desktop memory:** Summed `WorkingSet64` and `PrivateMemorySize64` for the
  complete process tree rooted at `Ularis.exe` (Tauri host + WebView2 browser,
  GPU, renderer, utility, crashpad processes). Working-set sum double-counts
  shared DLL/OS pages across WebView2 processes; private commit is a stricter
  per-process committed-private-byte number. Windows performance-counter classes
  (`Win32_PerfFormattedData_PerfProc_Process` / `Get-Counter`) were unavailable on
  this machine, so "private working set" could not be read directly. Both
  available metrics are far above 120 MB, so the verdict does not depend on that
  distinction.
- **Toggle latency:** Seeded one task through the real quick-add form, observed
  the today heatmap cell attributes with MutationObserver while clicking the
  checkbox, and measured `performance.now()` from click to the changed
  `data-level` attribute. Single sample; the optimistic React update is expected
  to stay in the single-digit ms range.
- **Server RSS:** Started the release server on loopback with a throwaway DB,
  called `/api/v1/health`, waited 3 s, and read `WorkingSet64`,
  `PrivateMemorySize64` and thread count; stopped and removed the temp DB.

### Owner decision (resolved 2026-12-23): desktop idle memory budget

The original **120 MB** budget was set before measurement and is below what the
Windows 10 + WebView2 159 runtime uses for the clean app here (~334 MB summed
working set / ~187 MB private commit at 20 s idle across 7 processes). The
owner selected **Revise desktop memory budget** on 2026-12-23; ADR 0018
records the decision and options considered. The budget in `deepseek.md` now
reads:

> **Idle desktop memory ≤ 350 MB summed process-tree working set and ≤ 250 MB
> private commit on the Windows 10/11 WebView2 reference (Tauri host + all
> WebView2 child processes, clean release after 20 s idle).**

Under the revised budget the deterministic measurements **pass** (~15.7 MB
working-set headroom and ~62.6 MB private-commit headroom at 20 s; the 6 s
private sample 213.7 MB is also below 250 MB). Keep the measurement method and
process-tree scope; a future real Linux desktop/WebKitGTK memory measurement is
still needed under M5 and may get its own budget note. Other §5 budgets (cold,
warm, JS, CSS, server RSS, toggle) are unchanged and already pass.

## Accessibility audit

### Automated unit checks

- `npm run check` passes: **151 UI tests / 15 files**, including five axe-core
  scans in `apps/ui/src/a11y.test.tsx` (jsdom disables `color-contrast`; contrast
  is covered by the measured token table in `docs/UX.md` and the live browser
  audit below). The new test opens the desktop Settings menu and asserts every
  accessible name contains the visible label and metadata, then runs axe.
- Keyboard behaviour remains covered by the component/App tests: roving heatmap
  tab stop with arrows/Home/End/Enter/Space, tablist ArrowLeft/Right/Home/End,
  global shortcuts ignored in inputs/dialogs/menu, menu Arrow/Home/End/Escape/
  outside-click/focus return, Heatmap size toggles, inline editors with Escape.

### Live axe-core audit (real WebView2 release page)

Injected `axe-core` into the running v0.30.0 release page and ran the WCAG 2.0/2.1
A + AA tag set (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) across six real UI
states with the clean/empty app then a seeded task + routine:

| State | Violations | Passes | Incomplete (not violations) |
| --- | --- | --- | --- |
| Overview empty | 0 | 26 | 2 (`aria-valid-attr-value` 1, `color-contrast` 1) |
| Overview with one task | 0 | 28 | 3 (`aria-valid-attr-value` 1, `color-contrast` 2) |
| Settings menu open | 0 | 28 | 2 (`aria-valid-attr-value` 1, `color-contrast` 1) |
| Backup dialog open | 0 | 28 | 3 (`aria-valid-attr-value` 1, `color-contrast` 2) |
| Tasks tab with one routine card | 0 | 27 | 3 (`aria-valid-attr-value` 1, `color-contrast` 2) |
| Keyboard shortcuts dialog open | 0 | 27 | 3 (`aria-valid-attr-value` 1, `color-contrast` 2) |

Zero browser exceptions. Axe's "incomplete" entries are cases it cannot decide
automatically (for example contrast against layered/transparent backgrounds);
the color token pairs are measured in `docs/UX.md` and were visually checked in
the screenshots.

### Finding fixed: Settings menu label-in-name mismatch

First live run flagged a serious WCAG 2.1 **2.5.3 Label in Name**
(`label-content-name-mismatch`) violation on all seven desktop Settings menu
items. The custom `aria-label`s (for example `Phone access`, `Download year
overview`, `Backup and restore`) did not include the visible metadata text
(`Off`, `HTML · print to PDF`, `JSON`) rendered beside the label. Two-part fix:

- Visible metadata is now separated by explicit whitespace and included in each
  menu item's accessible name, e.g. `Phone access Off`, `Day tags QR / NFC`,
  `Sync Off`, `Year overview HTML · print to PDF`, `Tasks CSV Spreadsheet`,
  `Share card SVG / HTML`, `Backup JSON` (`Keyboard shortcuts` keeps its
  existing name because visible `Shortcuts` is contained in it).
- Unconfigured Sync menu metadata now displays **Off** instead of repeating
  **Sync** (`Sync Off` instead of `Sync` + `Sync`); footer/dialog status labels
  are unchanged.

After the fix, the live axe audit reports **0 violations in all six states**.
The automated menu accessible-name test and updated App/SyncControls queries
cover the new names.

### Remaining accessibility limits

- No native screen-reader (NVDA/Narrator/VoiceOver) manual session was run here;
  the axe + keyboard evidence is strong but a human screen-reader pass is still
  recommended before v1.
- Automated axe `color-contrast` checks were incomplete on a few layered cells;
  contrast relies on the measured palette ratios in `docs/UX.md`.
- No physical phone/TalkBack/VoiceOver pass and no real Linux desktop test.

## Evidence artifacts (temporary, outside repo)

Local temp files used during this pass (not committed; cleanable under
`%TEMP%/opencode/`): startup measurement script/output, desktop memory JSON,
a11y/toggle JSON, server RSS smoke logs. The final clean appdata was restored
(61,440-byte schema-v4 DB + two 89-byte auto backups for 2026-12-22/23) and the
clean v0.30.0 release was launched without CDP afterwards.
