---
name: verify-ularis
description: Use after any code or config change in Ularis (before committing or ending a work chunk) to run the full UI + Rust checks, build the embedded desktop binary, smoke-test the hosted server/PWA and real persistence, and record honest evidence in the handoff/review.
---

# Verify Ularis

This skill captures the verification routine proven across Milestones 0–3
(including owner-directed M2.5). It does not replace `deepseek.md`; if anything
here conflicts with it, `deepseek.md` wins.

## 1. Run the full automated gate

From the repository root:

```bash
npm run check
```

Expected (as of v0.20.0 MIT license + NSIS completion + GitHub CI green + v0.19.0 Ularis rename + v0.18 release engineering + v0.17 task transfer + v0.16 Settings menu + M4.5 phase 1 + M4 Sync + M3.9 + M3.8 + M3.7 + M3.6 + M3.5 + M3 + M2.5):
- `npm run version:check`: 0.20.0 matches package workspaces, Cargo workspace
  (member crates inherit `version.workspace = true`), Tauri config,
  package-lock names/versions, and `CHANGELOG.md`; also verifies `license: MIT`
  and root `LICENSE`; `npm run check` runs it first
- ESLint: 0 problems
- `tsc -b`: clean
- Vitest: all tests pass (136 across 14 files; 4 axe-core scans print a harmless
  jsdom "HTMLCanvasElement getContext not implemented" notice — not a failure)
- Vite production build: check initial JS gzip ≤ 100 KB and CSS gzip ≤ 20 KB
  (v0.19: initial 99.60 KB JS `index-DPxIVI1W.js` + lazy 1.02 KB `MoveTaskDialog-5Gcog_el.js` and 3.16 KB `TagsDialog-DDNJeKqT.js` / 7.52 KB CSS `index-DvCVP5RG.css` / 0.50 KB HTML gzip; only ~0.40 KB initial JS headroom — lazy-load/trim future UI or revisit budget)
- `cargo fmt --all --check`: pass
- `cargo clippy --workspace --all-targets -- -D warnings`: pass
- `cargo test --workspace`: pass (74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests)

If anything fails, fix it before going further. Never write "passes" for a
command you did not run. PowerShell pipelines can surface axe's stderr notice
with a nonzero pipeline status; use `cmd /c "npm run check > %TEMP%\log 2>&1"`
if in doubt.

## 2. Build the real desktop binary (no installers)

```bash
npm run tauri --workspace @ularis/desktop -- build --debug --no-bundle
```

Expected tail: `Built application at: .../target/debug/ularis-desktop.exe`
(Windows) or `target/debug/ularis-desktop` (Linux).

This verifies the production UI build, embedded assets, CSP, icons, and Tauri
config.

## 3. Desktop smoke test (real SQLite)

Only needed when task/note/routine UI, Tauri commands, storage, adaptive heat,
or window sizing changed. Use the checklist in `docs/development.md` → "Manual
desktop smoke checklist". Minimum for a task/note/routine-flow change:

1. Back up or remove `%APPDATA%\com.ularis.desktop\ularis.db` if you need a clean
   test (it is local-only and git-ignored). Never delete a real user's data unknowingly.
   To verify legacy migration, clear the new `com.ularis.desktop` folder while
   leaving `%APPDATA%\com.tabular.desktop\tabular.db` present, then launch: it
   should be copied once to `ularis.db` (legacy left untouched).
2. Launch `target/debug/ularis-desktop.exe`.
3. Confirm there is **no** "Demo · not saved" badge (real backend is active) and
   the header shows **Overview / Tasks** tabs plus **Large / Compact** and
   **Today** controls on Overview. Inside the Tauri window the app should be
   wrapped in the custom frameless rounded card widget: 12 px transparent margin,
   22 px paper card with soft CSS shadow, inset ring/hairline, **no** separate
   title rail or notch cutouts. The existing header is the top row — logo +
   single-line **Ularis** title only (no tagline under the title; the title is
   vertically centered beside the logo) on the left, tabs/year/Large-Compact/
   Today, then a matching pill of circular **Minimize /
   Maximize / Close** buttons at the far right (same vertical center, no overlap
   or overflow at Large or Compact). Large + panel-open logical window is
   **1164 × 444** (card 1140 × 420, main 1104 × 340); Compact/panel-hidden is
   **844 × 328** (card 820 × 304, main 784 × 224). In default Large mode the
   heatmap's square cells should fill the white card width with no horizontal
   scrollbar (~11.66 px cells / 2 px gap); some vertical whitespace remains by
   design (owner chose square width-fit, ADR 0006). Browser/PWA has no
   window-control pill/header drag attr/card frame wrapper.
   - **Frame controls quick check:** Maximize fills the work area edge-to-edge
     (margins/shadow/radius/hairline/handles disappear; button becomes **Restore
     window**), Restore returns to 1164 × 444; double-click the header
     brand/logo toggles maximize (built-in `data-tauri-drag-region="deep"` on
     the header); dragging the brand/empty header area moves the window while
     header buttons and window controls still click; edge/corner invisible
     handles resize; Minimize via button/taskbar; Close exits cleanly. If
     automation is needed without foreground focus, launch with
     `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223` and
     drive CDP (`//json/list` → page `http://tauri.localhost/`) + WinAPI
     `IsIconic`/rect checks (see HANDOFF §6).
4. Add two tasks with Enter; the input must stay focused for the second task.
   The `Day` date field below quick-add defaults to Today; change it to tomorrow,
   add a task, confirm the polite "Task added for …" notice, the task stays off
   Today's list, the date resets to Today, and selecting tomorrow's cell shows
   the task read-only in day detail. A past date is rejected with a notice.
5. Complete one task; confirm today's square turns green and the footer updates.
6. Expand **Daily note**, type, wait ~0.5 s for "Saved"; collapse and confirm the
   preview shows the text.
7. Focus the heatmap grid (Tab to today's cell), use arrows / Home / End to move,
   Enter to open a day in the panel. Confirm the custom tooltip follows focus,
   the day-detail header has a "‹ Today" back pill, and the task list is
   read-only. Leave a note on that day, click Back to Today, and confirm it
   returns to the Today view.
8. Test **Large / Compact**: clicking **Compact** hides the Day panel, shrinks
   the widget window to **844 × 328** logical (card 820 × 304, main 784 × 224),
   switches the grid to the fixed 10 px / 3 px small cells, and presses Compact
   (`aria-pressed=true`). Clicking **Large** restores the prior panel/window
   state (panel open and 1164 × 444 if it was open before Compact; hidden if
   not) with the fitted larger cells. With Compact active and the panel hidden,
   clicking **Today** should leave Compact and open the panel in Large mode;
   selecting a heatmap day from Compact should open day detail in Large mode.
   On Tasks, the size and Today toggles are hidden; entering Tasks widens the
   window, returning to Overview restores Compact (844 × 328) or Large's
   remembered panel state.
   - **Persisted layout check:** with Compact active (or Today hidden in Large),
     close/relaunch; the app should reopen in that layout and restore the
     compact 844 × 328 footprint (header controls/card frame intact). Large/Today
     restores 1164 × 444 + panel. Layout lives in WebView2 localStorage key
     `ularis.layout` (e.g. `{"heatmapSize":"compact","panelOpen":true}`);
     deleting site data/app-data resets to Large + panel open. Selected
     year/day, note expansion, and tab reset by design.
9. Switch to **Tasks** ("Recurring tasks" heading): the toolbar has the input,
   compact 7-button weekday picker (Mon–Sun all pressed by default = daily) and
   "+"; add "Exercise" and confirm card meta `Daily · …`, three stat boxes, and
   compact full-year grid. Also create a weekday task (deselect non-matching
   days) and confirm its card meta lists weekdays and only scheduled days are
   marked. Back on **Overview**, today's list shows occurrences with a
   **ROUTINE** badge and no per-copy edit/delete; the main heatmap shows
   teal-blue corner dots on scheduled days with footer `Scheduled` legend,
   tooltip/aria schedule lines, and checking a routine toggles today's marker
   and Tasks stats (100%, 1/1 days, 1-day streak). Rename inline (Enter saves,
   Escape cancels). Archive with the inline two-step confirmation: card becomes
   muted **ARCHIVED**, today's open occurrence leaves Today, history stays.
10. Toggle the header **Today** panel button on Overview; confirm the widget
    window shrinks to **844 × 328** logical and returns to **1164 × 444**
    logical (the card/content area preserves the approved 1140 × 420 / 820 × 304
    working layout). Opening Tasks widens to the with-panel size; returning to
    Overview restores the panel-derived/Compact width.
11. Close and relaunch; confirm tasks, routine occurrences (only on scheduled
    weekdays), future one-off task dates, and notes persisted; schema is v3.
12. Adaptive heat sanity check: with a seeded/real day of >8 completed tasks in
    the year, smaller days in that year should render lighter (e.g. peak 10 → 10
    tasks level 4, 5 tasks level 3, 3 tasks level 2, 2 tasks level 1); with no
    day above 8 the original thresholds remain.
13. **Exports (M3.8):** click a task-row download button → Markdown file
    downloads (title/date/status/type/notes); click day header **Export day** →
    Markdown includes tasks + current daily note draft (pending autosave flushed);
    open header **Settings → Year overview** → self-contained printable HTML downloads with
    annual stats/heatmap/routine cards/day log/notes, HTML-escaped user text, no
    external URLs; actual Tauri WebView2 download lands in Downloads. Spot-check
    `task`/`day`/`year` filenames.
14. **Portable folder & unique URL (v0.11/v0.12; v0.18 version/checksums;
    v0.19 Ularis rename; v0.20 NSIS/license):** `npm run package:windows` creates
    `release/Ularis/Ularis.exe` (version 0.20.0) + `web/` PWA assets + README
    (version, hardware deferral, integrity, legacy-upgrade notes) +
    `SHA256SUMS.txt` (14 files: exe + web + README/shortcut, excludes itself) +
    `Create Desktop Shortcut.cmd` + `Desktop\Ularis.lnk`; verify all
    SHA256SUMS lines by recomputing hashes, exe FileVersion/ProductVersion
    0.19.0, README version/integrity/deferred-hardware/legacy text, and that
    launching from clean/legacy data copies legacy
    `com.tabular.desktop/tabular.db` once into `com.ularis.desktop/ularis.db`
    without modifying legacy files; launching the folder exe from clean DB opens 1164×444 and creates local DB;
    move-folder shortcut helper path works; keep `web/` beside exe. For path hosting, verify built
    `index.html` uses `./assets`/relative manifest/SW and a prefix-stripping
    `/ularis/` proxy (Caddy `handle_path`/nginx trailing slash) loads
    gate/app, `/ularis/api/v1` calls, SW scope `/ularis/`, offline cached
    shell with no console errors; templates in `deploy/`.
15. **Desktop Phone host (M3.9, moved into Settings menu v0.16):** in packaged
    desktop app click header **Settings** (role=menu, first item focused) →
    **Phone access** (meta Off) → dialog lists detected URLs (Tailscale `100.x`
    first if routed, LAN, localhost), 64-char token select/copy; `curl` health
    says authRequired true, unauth tasks 401, bearer token tasks 200, `GET /`
    serves relative-asset index, `/manifest.webmanifest` 200, Tailscale URL
    health 200 when on tailnet. Click **Stop phone access** → dialog closes,
    port closed; menu meta returns Off. Confirm keyboard Arrow/Home/End/Escape/
    outside-click/first-item focus and Compact 844×328 header fits (Settings
    85×34, brand gap 17, footer 746×27 legends-only, docWidth 844); browser/PWA
    Settings menu has only Year overview (no Phone access/Day tags/Sync items).
    For standalone host run `npm run host:pwa` (or `-- --no-build`), verify
    printed Tailscale/LAN/localhost URLs + token, health/auth tasks, then stop
    with clean port close. Server env vars are `ULARIS_*` with legacy
    `TABULAR_*` fallback; `host:pwa` copies legacy desktop DB/token/settings
    once into `com.ularis.desktop`. Built-in HTTP needs token/Tailscale; HTTPS
    PWA install still uses `deploy/`.
16. **Desktop Sync + merge endpoint (M4 Done, ADR 0014):** with a
    token-protected server verify `POST /api/v1/sync` returns 401 without
    Bearer, 200 with `{"schemaVersion":4,"tasks":[],"notes":[],"routines":[],"dayTags":[]}`,
    merges a task+note snapshot so ordinary `GET /api/v1/notes/{date}` sees the
    note, newer `updatedAt` wins and older edits are ignored, >128 KiB snapshots
    (e.g. 400 tasks) are accepted under the 4 MiB sync route limit while
    ordinary CRUD routes still reject >128 KiB with 413, invalid rows/schema
    version mismatch return JSON 400 validation, and `cargo test --workspace`
    covers core symmetry/idempotence/LWW/tiebreak, tombstone propagation,
    routine-occurrence different-id collapse, atomic invalid-snapshot rejection,
    and desktop reqwest client settings/validation/fingerprint/real-server
    roundtrip (wrong token, offline, auto-skip, idempotence). Runtime: launch
    packaged desktop with CDP + local token-protected server; open header
    **Settings -> Sync** (desktop only, browser/PWA hides it) → dialog labelled **Sync**
    with Server URL/Access token/Device name, status region, Sync now/Save/Close;
    enter URL + token + device, click **Sync now** → footer `Sync settings:
    Synced`, local task reaches server, server task + day note appear live in UI;
    set URL to unreachable port and sync → Offline message while local task stays
    visible; restore URL → Synced; add local task and wait ~2 s → auto-sync pushes
    to server; v0.16 Settings menu keyboard/outside-click/focus + compact fit verified
    (Settings 85×34, brand gap 17, footer 746×27 legends only), zero console errors. Check local
    `sync-settings.json` exists only in app data (mode 600 Unix; token never
    logged/bundled) and delete it/test DB before final clean launch. Phone PWA
    remains online-only; do not claim offline phone write queue or physical
    second-device remote sync test.
17. **Physical day tags + security audit (M4.5 phase 1, ADR 0015; v0.16
    Settings menu):** desktop **Settings → Day tags** opens lazy **Day tags**
    dialog; create tag, assign a date, set tag URL base, **Download QR labels** →
    verify actual `Downloads/ularis-day-tags.html` contains `<svg`, tag ID,
    escaped label, NFC NDEF note; enter `https://…/?tag=<id>` into
    **Scan/open tag** → dialog closes, Overview/Large panel opens linked past day
    date; an open past task has checkbox (`Mark "<title>" as done`) and toggling
    flips it + updates heatmap; footer has 0 buttons (plain legends only), zero
    console errors. Browser/PWA hides Day tags item (Settings only Year
    overview). Verify server sends CSP `object-src 'none'`, COOP/CORP
    same-origin, no-store API; desktop sync rejects redirects (302 outcome
    error, no follow); tags payload has no task/date/token. No physical
    QR/NFC/phone hardware or always-open station helper yet (remaining hardware
    work deferred until owner funds are available); use
    `scripts/package-windows-portable.mjs` README and `docs/hosting.md` for
    recommended NTAG213/215 QR/NFC + keyboard-wedge flow.
18. **One-off task transfer (M4.5 phase 2, v0.17, ADR 0015):** with a seeded
    schema-v4 DB containing a past one-off task (e.g. 2026-12-08) and routine
    occurrences, launch the release app with CDP + seeded DB; click the past
    heatmap day, confirm only the one-off row has the arrow (`Move "<title>" to
    another day`, `.task-move`) while routine rows have none; click it → lazy
    **Move task** dialog (`role=dialog`, title `Move task`, `#move-task-date`
    min today/default today for past task, copy names title/source day;
    today/future task defaults tomorrow/today), choose today or keep default and
    click **Move task** → dialog closes, past day refreshes without the task,
    Today shows the task row with Move arrow (completion state preserved), and
    heatmap summaries refresh; zero console errors. Check core test
    `transfer_task_moves_one_off_dates_and_rejects_routine_occurrences`, server
    route test `POST /api/v1/tasks/{id}/transfer` (routine occurrence/bad date
    400 validation; old/new day lists), and App test moving a past task to
    today. Core/server accept any valid local date; UI intentionally offers
    today/future only. Routine schedule editing/moving routine occurrences
    remains out of scope; remaining hardware work (recommended NFC/QR tags/scanner
    station helper, optional in-app NFC write, physical QR/NFC/phone tests) is
    deferred until owner funds are available.
19. **Release/versioning/installers (v0.20.0 / M5 in progress):** run
    `npm run version:check` (also first inside `npm run check`); bumping a
    version requires updating root `package.json`, both npm workspace manifests,
    `Cargo.toml`, Tauri config, package-lock/Cargo lock, and `CHANGELOG.md`
    (and keep `license: MIT` + root `LICENSE`). `npm run
    package:windows:installer` builds the unsigned NSIS installer at
    `target/release/bundle/nsis/Ularis_<version>_x64-setup.exe`; v0.20.0 config
    is explicit currentUser (`%LOCALAPPDATA%\Ularis`), English, installer icon,
    embedded WebView2 bootstrapper (silent), publisher `Ularis`, GitHub
    homepage, `licenseFile` MIT page. v0.20.0 install/launch/create-task/
    upgrade-from-0.19.0/uninstall preservation verified silently on current
    Windows profile (v0.20.0 installer 6,503,681 bytes SHA-256 `5f5b1922...75b4`,
    portable exe 16,790,016 bytes SHA-256 `8e4c7e40...50da`); separate clean OS
    VM/interactive wizard visual/code signing/MSI/auto-update are not done.
    `npm run package:linux` builds `.deb`/AppImage on Linux (not verified
    locally; release workflow not run on a tag yet). `.github/workflows/ci.yml`
    runs on GitHub (first run `50737516433` success: UI checks, Rust checks,
    Dependency audits `npm audit --omit=dev` + RustSec `cargo audit`);
    `.github/workflows/release.yml` tag/manual workflow still unrun—never claim
    release artifacts/CI green without actual run evidence. Full release
    checklist: `docs/release.md`; no build output/databases/secrets committed
    (`release/`, `target/`, `dist/` are git-ignored). License: MIT adopted
    v0.20.0; owner will not pursue trademark registration and may host project
    pages under nottco/Cloudflare; source `https://github.com/OopsieLazy/ularis`.
    Name context/Ularis-derived candidates (Tularion/Ularisio/Ularion/Ularity)
    remain in `docs/name-research.md` + `docs/rename-plan.md`.

On Windows use `PrintWindow(hwnd, hdc, 2)` for clean screenshots of windows that
are not foreground. **Capture gotchas:** the debug exe also owns a visible
`ConsoleWindowClass` window, and `Process.MainWindowHandle` may point at it
(capturing a black console). Enumerate visible windows for the process and pick
the one with class **`Tauri Window`** / title `Ularis` (expected rect
**1164 × 444** Large/panel-open or **844 × 328** compact/panel-hidden). The
custom frameless frame is transparent around its rounded card, and GDI
`PrintWindow` renders that alpha as opaque black, so docs screenshots should be
composited over a neutral gradient with a rounded-rect clip matching the card
(x=12,y=12,w=1140/820,h=420/304, radius 22, no notch cutouts) plus an
approximate CSS-like shadow; the actual
running window relies on Tauri `transparent:true` + transparent CSS for real
desktop show-through. Only send synthetic keys when you know Ularis is the
foreground window — never while another app has focus. For visual/interaction
checks, headless Edge with CDP against the built UI + server (or `?demo=1` in a
dev build) is a safe alternative; for the real Tauri frame use
`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223` + CDP +
WinAPI as described above (CDP `.click()`/trusted mouse events + rect/IsIconic
checks; no foreground focus required).

## 4. Hosted server + PWA smoke (M3)

Build UI (`npm run build:ui`) and server (`cargo build -p ularis-server`), then
use a **throwaway DB outside the repo** and a non-production port in a temp
folder. Never run the smoke against real user data.

Automated server tests already cover API/auth/security; live smoke on Windows
should confirm the wiring and real process behavior:

1. **Loopback no token:** `ULARIS_DB_PATH=<temp>.db`,
   `ULARIS_WEB_DIR=<repo>/apps/ui/dist`, `ULARIS_BIND=127.0.0.1:4174`, no
   `ULARIS_AUTH_TOKEN`. `GET /api/v1/health` → `authRequired:false`; `/` → 200
   HTML with CSP/nosniff/no-referrer/frame headers; manifest → 200
   `application/manifest+json`; `sw.js` → 200 `text/javascript`; icon 192 → 200
   `image/png`; unknown `/api/v1/nope` → 404 JSON `{code:"notFound",message:…}`;
   create task/toggle/note/routine via HTTP works and `GET /tasks?date=` includes
   routine occurrences; `GET /routines?year=&today=` returns stats + 365 days;
   API `Cache-Control: no-store`.
2. **Non-loopback guard:** run with `ULARIS_BIND=0.0.0.0:4175` and no token →
   process exits quickly (code 2) with `refusing to listen on non-loopback
   address … without ULARIS_AUTH_TOKEN`; it must not stay listening.
3. **Token mode:** restart with a ≥16-char `ULARIS_AUTH_TOKEN`; health reports
   `authRequired:true`; `curl` without token → 401 JSON `unauthorized`; with
   `Authorization: Bearer <token>` → 200; wrong token repeated shows rate limit
   429 after 10 failures. Cross-origin check: API request with
   `Origin: https://evil.example` + matching Host → 403 JSON `forbidden`.
4. **PWA/headless Edge/CDP (optional but high-value for UI/PWA changes):** use a
   temp Edge profile with `--headless=new --remote-debugging-port=9222`, seed
   the temp DB through the HTTP API (routines started in the past + toggled
   occurrences + 10/5/3-completed one-off days to exercise adaptive levels +
   note), navigate to the server URL:
   - token gate shown; wrong token rejected with inline alert; right token
     stored in localStorage and app mounts;
   - Overview heatmap adaptive levels (peak day 4, 5 → 3, 3 → 2, today 2 → 1),
     no demo badge;
   - Tasks tab cards show title/meta/stats/grid summary and inline rename/archive
     work;
   - 360 × 780 touch emulation: both Overview and Tasks have
     `documentElement.scrollWidth === window.innerWidth === 360` in Large,
     Compact and Tasks, `(pointer: coarse)` true, header controls visible/wrapped
     (two action rows: tabs+year, then Large/Compact+Today), full-year mini
     grids visible (no blank Jan scroller), steps-on-coarse targets; screenshots
     saved only to `docs/assets/` if intentionally updating docs;
   - Sizing check at desktop width: in Large mode measure `.heatmap-cell`
     resolved width/height (square) and confirm `.heatmap-inner` width ≤
     `.heatmap-stage` width with `.heatmap-scroll.scrollWidth === clientWidth`
     (no stray horizontal scrollbar); expect ~11.66 px cell / 2 px gap at
     1140 px with panel open, growing on wider windows (12.56/3 at 1400) and
     10 px / 3 px in Compact. On 360 px phone cells stay 10 px / 3 px with
     internal horizontal scroll (722/318) and no page overflow. Pixel math lives
     in `fitHeatmapMetrics` (`heatmap.ts`), pure helper tests + mocked 754 px
     component test + App size-toggle `panelCalls` tests cover the logic;
   - service worker `navigator.serviceWorker.ready` active and
     `navigator.serviceWorker.controller` true after one reload; emulate network
     offline (`Network.emulateNetworkConditions offline:true`) and reload → cached
     shell loads and shows Root's "could not reach its server" copy; back online
     and reload → app mounts.
   - **PWA install caveat:** service worker/install requires HTTPS or localhost.
     Plain LAN HTTP loads the UI online but cannot cache the shell/install; docs
     must keep saying so (`docs/hosting.md`).
5. **CSP/routine/PWA check:** confirm browser console has no CSP violations and
   `style-src 'self' 'unsafe-inline'` still lets heatmap grid positioning render.
   Clean up temp DB, Edge profile, and processes outside the repo afterwards.

## 5. Clean up smoke-test artifacts

- Remove test `ularis.db` from `%APPDATA%\com.ularis.desktop` if you created it
  only for verification, unless the owner wants to keep the sample data.
- Do not leave temporary screenshots, CDP scripts, or logs in the repository;
  docs images go in `docs/assets/` (only intentional refreshed screenshots).
- Temp scripts belong under `%TEMP%/opencode` (or the OS temp folder), never in
  the repo; ensure no local DB, secret/token, or test artifact is staged.

## 6. Record evidence

Before committing or ending the work chunk:

1. Add/update a senior-developer review in `docs/reviews/` (see `deepseek.md` §8).
2. Update `docs/HANDOFF.md`: what changed, exact verification results, what was
   NOT verified, next step, new gotchas.
3. Update `docs/roadmap.md` checkboxes/status only for genuinely completed items;
   owner-directed additions must be recorded in the approval log (M0–M4 Done,
   M4.5 phase 1 In progress through ADR 0015; remaining M4.5 phase 2 hardware/
   station, M5 Linux/CI/versioning + M6 hardening/v1). Keep risky visual
   experiments in a separate commit after an owner-requested checkpoint.
4. Update affected docs/screenshots (architecture, UX, development, hosting,
   README, ADRs). When the owner asks to leave the app running for playtest,
   launch the freshly built binary at the end and do **not** stop it; report the
   actual launch state honestly.
5. Make small conventional commits so the history stays readable when a remote
   is added.
