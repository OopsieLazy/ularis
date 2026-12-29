# Ularis

**Small wins, one square at a time.**

Ularis is a local-first daily task tracker built around a GitHub-style
contribution heatmap. Finish a task, your day's square gets greener. Leave a
short note about the day, click any square to revisit it, and keep the whole
thing running in a compact desktop window or installable web app on your phone.
It is designed to be small, fast, calm, and gently motivating — especially for
people with ADHD.

> **Project status: Milestone 3 (hosted web/PWA for phone), owner-directed M2.5
> (adaptive heat & per-task consistency), M3.5 (auto-fit Large heatmap +
> Large/Compact toggle), M3.6 (remembered layout + custom rounded desktop
> widget frame), M3.7 (day-specific scheduling + heatmap markers), and M3.8
> (click-to-export task/day Markdown + printable HTML year overview) and M3.9
> (built-in desktop Phone server toggle + standalone `npm run host:pwa` host
> script) complete — 2026-12-20, and **M4 Sync is Done in v0.14** (shared
> full-snapshot deterministic merge engine + authenticated `POST /api/v1/sync`,
> schema-version guard, and desktop `reqwest` client/settings/Sync dialog/
> manual+auto sync/offline status/live refresh; ADR 0014); v0.16 **header
> Settings menu** consolidates Phone access, Day tags, Sync, Year overview, and Share card
> while the heatmap footer returns to plain legends; **M4.5
> Physical day tags phase 1 in v0.15 + one-off task transfer in v0.17**
> (reusable unique-ID QR/NFC day tags linked to days, sync schema v4, scan
> `?tag=` deep links, past-day completion, lazy desktop Tags dialog + printable
> QR labels, Move dialog for one-off tasks, security audit fixes; ADR 0015 —
> remaining physical hardware items are deferred until the owner has funds);
> **v0.18 release engineering started M5 packaging cleanup:** single-source
> version `0.19.0` + `npm run version:check`, changelog, release checklist,
> Windows portable folder with `SHA256SUMS.txt`, NSIS installer script, and
> Linux `.deb`/AppImage bundles (built and launch-smoke verified in WSL Ubuntu
> 24.04 under Xvfb/openbox; real-desktop/clean-VM checks still pending).
> **v0.19 renames the app
> and repository from working name Tabular to Ularis** (derived from Tabularis):
> UI/PWA, packages (`@ularis/*`), crates (`ularis-*`), binary/folder
> (`Ularis.exe`/`release/Ularis`), Tauri identifier `com.ularis.desktop`,
> `ULARIS_*` env vars/`ularis.db`, docs/CI/deploy, with safe legacy data/config
> migrations (legacy desktop DB/settings/token copied once, `TABULAR_*`/
> `tabular.db` fallbacks, `tabular.*` localStorage read/migration).**
> The desktop app stores tasks, daily notes, and recurring tasks in local
> SQLite. The self-hosted Rust server exposes the same core through a
> token-protected `/api/v1` API, serves the shared UI with PWA manifest/service
> worker/offline shell, and refuses to bind non-loopback without an access
> token. The heatmap auto-fits square cells to the white card in the default
> **Large** mode, and a separate **Large / Compact** toggle switches to the
> small 10 px grid + heatmap-only compact window (restoring the prior
> panel/window state on Large). Both the heatmap size and Today panel state are
> remembered across relaunches, and the desktop app now wears a frameless
> rounded widget window with header-integrated minimize/maximize-restore/close
> controls on the same top line as the other buttons and a clean rounded card
> border/inset hairline/shadow. Recurring tasks can run daily or on chosen
> weekdays, one-off tasks can be scheduled for future dates, and the heatmap
> adds accessible teal-blue dots marking scheduled routine days alongside the
> green completion scale. Export any task/day as Markdown or download a
> self-contained printable HTML year overview, and host the hosted UI under a
> unique HTTPS URL path/subdomain on a multi-app Linux server (relative assets,
> API, PWA manifest/service worker; deploy templates in `deploy/`). **Next:
> M4.5 recommended physical hardware path (NTAG213/215 NFC NDEF tags + printed
> QR labels, phone camera/NFC into HTTPS Tailscale PWA, USB 2D QR/NFC
> keyboard-wedge reader/always-open PC station helper, optional in-app NFC
> write, physical hardware tests) is deferred until the owner has funds for
> hardware and will be implemented then. Meanwhile: M5 remaining Linux bundle
> runs + clean-profile installer verification, then M6 hardening/v1**
> (M4 Sync Done; one-off task transfer Done; v0.18 release engineering and
> v0.19 Ularis rename done).
> Roadmap: M0–M3 + M2.5/M3.5/M3.6/M3.7/M3.8/M3.9 done; M4 Sync done
> (desktop↔server, limits documented); M4.5 In progress (phase 1 + task
> transfer done; hardware deferred pending owner funds); M5 in progress
> (Windows portable/NSIS + versioning + Linux `.deb`/AppImage launch-smoke
> done; real-desktop/clean-VM checks pending); M6 approved. See
> [`docs/roadmap.md`](docs/roadmap.md).
>
> **Name, license & source:** Ularis (v0.19.0, 2026-12-21) was formerly developed
> under the working name "Tabular" — public checks found "Tabular" and
> "Tabularis" already used by active products, so the owner selected **Ularis**
> (derived from Tabularis). The rename covers UI/PWA text, packages, crates,
> binaries, identifier (`com.ularis.desktop`), release/CI/deploy names, docs, and
> the repository folder, with safe legacy migrations (Tauri data folder copy,
> `ULARIS_*` env vars / `ularis.db` fallbacks, and `ularis.*` localStorage keys
> reading old `tabular.*` values). See [`docs/name-research.md`](docs/name-research.md)
> for naming evidence/Ularis-derived candidates (Tularion, Ularisio, Ularion,
> Ularity) and [`docs/rename-plan.md`](docs/rename-plan.md) for the recorded
> staged rename/compatibility plan.
> **Source:** [github.com/OopsieLazy/ularis](https://github.com/OopsieLazy/ularis);
> **License:** [MIT](LICENSE) (owner will not pursue trademark registration and
> may host project pages under nottco/Cloudflare).
> **v1.1.0** adds **desktop in-app updates + release automation + accessibility
> hardening** (ADR 0029): Settings -> **Check for updates** checks a signed
> GitHub Releases `latest.json` (Rust-only Tauri updater plugin, no direct
> plugin permissions in the webview), asks before downloading/installing, shows
> progress in an accessible status/progress bar, and offers an optional launch
> check (default On, preference in the dialog). Portable copies are told to
> update manually; the NSIS-installed app updates in place. A public tag-release
> workflow builds Windows + Linux artifacts and publishes the GitHub Release +
> signed manifest; **v1.1.0 is published** at
> https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0 (Windows portable +
> NSIS signed updater artifact, Linux `.deb`/AppImage signed updater artifact,
> checksums, `latest.json`). Windows Authenticode signing is backburnered by the owner (no recurring
> subscription); published v1.1.0 Windows builds remain unsigned, so SmartScreen
> may warn. Auto-update integrity relies on the Tauri updater signature, and
> published `SHA256SUMS-windows/linux.txt` files let users verify manual
> downloads; see [`docs/signing.md`](docs/signing.md) for backup steps, costs,
> the lone-exe trade-off, and why SHA-256 is not a SmartScreen substitute.
> Accessibility hardening adds a skip link, shortcut
> metadata, modal background `inert`, `prefers-contrast: more` tokens, stable
> focus after project/task actions, and clearer loading/error descriptions.
> Initial JS **96.52 KB check / 97.60 KB Vite gzip**, CSS **11.35/11.48 KB**.
> **v1.0.0** is the first stable release and closes the v0.42 project
> limits (ADR 0028, research in `docs/projects.md`): per-project working
> calendars (working weekdays default every day + non-working dates), FS/SS/FF/
> SF dependencies with 0-3650 working-day lag, parent dates auto-spanning
> subtasks, critical path with Critical badges, saved baselines with timeline
> bars, optional task assignee + flat cost and project currency total, and
> pointer drag move/resize on the timeline (accessible task table remains the
> keyboard editor). Schema/sync **v8** upgrades v7/v6/v5/v4 backups losslessly;
> initial JS **95.95 KB check / 97.05 KB Vite gzip**, CSS **11.04/11.17 KB**.
> See [`docs/known-issues.md`](docs/known-issues.md) for owner-accepted v1.0.0
> limits (Linux artifacts remain v0.24.0, human live assistive-tech sessions
> deferred, unsigned installers, owner ops) and
> [`docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md`](docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md).
> **v0.42.0** adds **Projects** (ADR 0027, research in `docs/projects.md`):
> lazy Projects tab with project cards, one-level subtasks/milestones,
> finish-to-start dependencies with forward date pushing and cycle rejection,
> an accessible task table, and an original focused SVG timeline (Week/Month
> zoom, Today line, bars/milestones/arrows). Project tasks stay normal tasks in
> Today/day detail/heatmap; schema/sync v7 upgrades v6/v5/v4 backups losslessly;
> Projects and Tasks boards are lazy chunks; v1.0.0 initial JS is 95.95 KB check / 97.05 KB Vite.
> **v0.41.0** adds **finite recurring tasks** (ADR 0026): routines take an
> optional inclusive end date with quick presets (Ongoing, 1 week, 2 weeks,
> 1 month, Custom end date); ended cards show an ENDED badge and keep their
> history; schema/sync v6 upgrades v5/v4 backups losslessly.
> **v0.40.0** adds the
> **static app hub** (ADR 0025) for `https://apps.nottco.com/`: plain HTML/CSS
> at `hub/`, `npm run build:hub` outputs `hub/dist/` with the hub at `/` and
> Ularis at `/ularis/` (Browser only + Demo links, docs, GitHub Releases,
> source), config-driven canonical URL/optional donation slot, no runtime
> scripts/trackers/dependencies, plus Cloudflare Pages deploy notes. The hub
> launches with one Ularis card (room for a second app later) and donations
> hidden; Cloudflare deployment/DNS and GitHub Release upload remain owner ops.
> **v0.39.0** is a toolchain
> release: Node 22 LTS verified and pinned (Node 22.24.0 / npm 10.9.9;
> `engines.node >=22.12.0`; `.nvmrc` + `.node-version`), full check and
> Windows/hosted smokes passed under Node 22, identical UI bundle hashes; no app
> behavior change. **v0.38.0** is the
> **Disability accessibility quick pass** (ADR 0024): owner chose **documented
> exception + alternatives** for the dense heatmap's 10–24 px cells (WCAG 2.2
> 2.5.8 known limit; 24 px controls, keyboard roving focus, day detail and
> quick-add Day alternatives). Fixed weekday/Undo/routine-confirm targets,
> inline task/routine edit + delete/Undo focus return, completed-title
> contrast on hover/focus, modal trigger capture, gate live status/focus,
> Always on top `menuitemcheckbox`, Share preview `role="img"`, and quick-add
> live announcement. The human owner Narrator/keyboard session was deferred to
> daytime; external/native assistive-tech testing remains open. **v0.34.0** adds the desktop-only
> **Always on top** pin toggle (ADR 0022): `Settings -> Always on top` pins the
> widget above ordinary windows, remembers the preference in WebView2
> localStorage (`ularis.alwaysOnTop`) across launches, and stays hidden in
> browser/PWA; it uses only two core window permissions and adds no dependency.
> Tray/reminder/global quick-add hotkey still remain future. **v0.37.0** adds
> hosted offline cache + offline PWA writes (ADR 0023): the hosted browser/PWA
> saves a separate schema-v5 IndexedDB cache, works offline, reopens the cached
> copy when the server is unreachable, and merges through existing
> `POST /api/v1/sync` with a status badge; no new dependency/schema/server
> route. QR pairing was moved to last in the backlog by the owner. **v0.36.0** adds
> delete/Undo polish (accessible "Task restored." confirmation, retry when
> restore fails, clearer Today/day-detail empty helpers) with no schema or
> dependency change. **v0.35.0** is a
> code-growth simplification pass: shared offline backend helpers, a lazy-loaded
> in-memory demo transport kept out of the initial production bundle (initial
> JS 97.47 KB Vite / 96.36 KB check, 3.64 KB headroom), dead/internal code
> cleanup, and no new feature, schema, sync, or dependency. **v0.33.0** added the approved
> **"waiting on / delegated to" task metadata** (ADR 0021): optional 120-char
> `waitingOn` text edited in the inline task form, a compact **Waiting on …**
> chip on open rows, a **Waiting on others (N)** filter, Markdown/HTML/CSV
> export support, and **schema v5** with lossless v4 backup/sync/browser-local
> upgrade (new `backup-v5.json` fixture; old v0.32 sync peers must update both
> sides). **v0.32.0** completed the assisted/automated portion of the
> owner-added **Disability accessibility pass** (ADR 0020: shared modal focus/
> Escape/trap/restore across all dialogs, forced-colors heat/routine states,
> 24 px non-heatmap targets, conditional `aria-controls`, Tags labels; evidence
> `docs/disability-accessibility-pass.md`, `docs/assets/forced-colors-v0.32.png`).
> A human disabled-user/native screen-reader session and the heatmap 10–24 px
> dense-grid target-size decision remain open. **v0.31.0** added lazy
> browser-local IndexedDB static PWA mode (ADR 0019: **Use this browser only** /
> `?local=1`, **Browser only** badge, validated JSON backup/restore, offline
> shell; now stores schema-v5 snapshots and upgrades saved v4 stores).
> **v0.30.0** fixed Settings menu accessible names (live axe 0 violations) and
> recorded M6 performance/a11y evidence (`docs/performance-a11y-evidence.md`;
> owner-revised desktop idle-memory budget ≤350 MB working set / ≤250 MB private
> commit, ADR 0018). Earlier releases added server scheduled JSON backups
> (v0.29.0), routine schedule editing (v0.28.0), Tasks CSV (v0.27.0),
> maintenance hardening (v0.26.0), rolling desktop backups + `clean:debug`
> (v0.25.0), shortcuts (v0.24.0), portable JSON backup/restore (v0.23.0), task
> notes + lazy exports (v0.22.0), Share card (v0.21.0), MIT/NSIS + Linux
> `.deb`/AppImage launch smoke (v0.20.0, unsigned; details in
> `docs/release.md`).

![Ularis desktop app with the Day panel open beside the adaptive contribution heatmap](docs/assets/today-panel.png)

<p align="center">
  <img src="docs/assets/tasks-consistency.png" width="520" alt="Ularis Tasks tab showing per-recurring-task consistency cards with schedule labels, weekday picker, all-time percentage, last 30 days, streaks, and compact full-year heatmaps" />
  <img src="docs/assets/phone-view.png" width="220" alt="Ularis hosted PWA at 360 px phone width with the heatmap above the Today panel" />
</p>

_Top: real desktop app (Tauri + local SQLite, seeded temporarily for the
screenshot, `PrintWindow` capture composited over a neutral backdrop to show
the transparent rounded margins) with the frameless rounded card, logo left and
all controls on one top line — Overview/Tasks tabs, year switcher, Large/Compact
+ Today toggles, and integrated Minimize/Maximize/Close pill — Large auto-fit
adaptive heatmap with teal-blue scheduled-routine dots and legend, and Today
panel with the quick-add date row and ROUTINE occurrences. Bottom left:
the Tasks consistency board served by the real hosted server; bottom right: the
hosted PWA at 360 px phone width. The unchanged browser/PWA header has no
desktop window-control pill or card frame. See also the refreshed Compact widget
capture (`docs/assets/compact-heatmap.png`), token gate, and phone Tasks board
in [`docs/assets/`](docs/assets/)._

## What works today

- **Standalone desktop app (Windows; Linux build target):** Tauri 2 window with
  an embedded local SQLite database. No browser tab and no server required.
  Opens as a frameless rounded widget window (**1164 × 444** logical with the
  12 px transparent shadow margin; **844 × 328** compact / panel-hidden; min
  384 × 324), preserving the approved **1140 × 420** (panel open) / **820 × 304**
  (compact) content working geometry.
  - **Rounded widget frame with header-integrated controls (M3.6, ADR 0008
    amended):** transparent window with a floating paper card (rounded 22 px,
    soft CSS drop shadow), inset hairline/ring border, and no separate title
    rail or notches. The existing header is the draggable title row: logo left,
    then tabs/year/Large-Compact/Today, then a matching pill of circular
    Minimize / Maximize↔Restore / Close buttons on the same line with the same
    spacing/styling; drag the brand/empty header area to move and double-click
    it to maximize. Invisible edge/corner drag-resize handles keep the frameless
    window resizable; maximized mode fills the work area edge-to-edge.
    Browser/PWA keeps normal browser chrome with no window-control pill. Desktop
    window permissions are limited to seven core window actions (five frame
    controls plus set/is-always-on-top for the Settings pin); CSP unchanged.
- **Heatmap is the hero:**
  - 53/54 Sunday-first week columns, month + weekday labels, five-step green
    scale, today ink ring, annual stats, and a green halo on a selected past day.
  - **Auto-fit Large heatmap + Large/Compact toggle (M3.5, ADR 0006):** in
    Large mode square cells grow to fill the white card width (up to 24 px cap,
    proportional 2–6 px gap) and follow window/panel resizes; on phones/narrow
    cards below the fitted minimum they stay at 10 px and the grid scrolls
    internally. **Compact** switches to fixed 10 px cells, hides the Day panel,
    and shrinks the desktop window to the compact footprint; **Large** restores
    the prior panel/window state. The Today panel toggle remains separate.
  - **Remembered layout (M3.6, ADR 0007):** Large/Compact and Today panel
    open/closed are saved per browser/WebView2 profile in localStorage
    (`ularis.layout`) and restored on relaunch; Compact or panel-hidden
    desktop launches restore the compact window footprint automatically. Invalid
    or blocked storage falls back to Large + panel open; selected year/day,
    note editor, and active tab still reset each launch.
  - **Adaptive GitHub-like colour scale:** relative to the displayed year's
    busiest day with a low-volume floor of 8 (`scale = max(yearPeak, 8)`;
    ≥75%→4, ≥50%→3, ≥25%→2, any>0→1). A new/light year keeps the original
    1 / 2–3 / 4–5 / 6+ bands; as the peak rises above 8, earlier smaller days
    lighten (5 tasks is level 3 at peak 10 and level 2 at peak 20). Exact counts
    always appear in tooltips/aria labels and footer totals.
  - **Schedule marker (M3.7, ADR 0009):** days with scheduled recurring tasks
    get a small teal-blue centered dot alongside the green fill — solid = all
    scheduled routines completed, half = some done, hollow = missed/open, faint
    hollow = upcoming — plus a tooltip line, extended aria labels, and footer
    `Scheduled` legend. Shape/tooltip/legend carry meaning so colour is never
    the only cue (v1.2.0 centers the single dot; if more markers ever share a
    cell they should be laid out together).
  - **Click-to-export (M3.8, ADR 0010):** each task row has a download action
    (Markdown/plain text with title, date, status, routine/one-off type, task
    notes); the day panel header exports the active day's tasks + daily note
    (flushing pending autosave draft first); **Settings → Share card** opens a
    lazy-loaded dialog that builds a privacy-safe progress card in the original
    widget layout (heatmap + totals + optional name/tagline/link; no task titles,
    notes, or routine names) and downloads SVG or a self-contained HTML page;
    **Settings → Year overview** (desktop header; browser/PWA Settings menu)
    downloads a self-contained printable HTML year overview (annual stats,
    inline SVG heatmap with schedule dots, recurring-task consistency cards,
    chronological day log of tasks/task notes/daily notes; all user text
    HTML-escaped). Use the browser/OS Print → Save as PDF dialog for a PDF copy;
    no native drag-out or bundled PDF library. Export builders are lazy-loaded
    (v0.22.0) so they stay out of the initial JS bundle.
  - **Task notes editor (v0.22.0):** clicking a Today one-off task title opens
    an inline form with the title plus an optional multi-line **Task notes**
    textarea (4,000-character limit); Enter in the title saves, Escape cancels,
    notes are saved with the title/cleared when emptied, and they reopen
    prefilled plus appear in task/day/year exports and sync.
  - **Waiting on / delegated to (v0.33.0, ADR 0021):** clicking an open Today
    task title also offers a **Waiting on** field (120-char cap) for a person or
    thing; open rows show a compact **Waiting on …** chip, and a **Waiting on
    others (N)** toggle filters the list to open waiting tasks (day switches
    reset the filter; completing hides the chip/count while keeping the saved
    text). The metadata is included in task/day Markdown, printable Year
    overview HTML, Tasks CSV (`waiting_on` trailing column), JSON backups and
    sync (schema v8; v7/v6/v5/v4 backups/stores upgrade with project/task scheduling defaults, project/task defaults, and routine end-date/waiting-on defaults).
  - **Desktop Always on top (v0.34.0, ADR 0022):** the desktop Settings menu
    includes **Always on top** (`Off`/`On`) to pin the widget above ordinary
    windows; the menu stays open so state/focus stay visible, and browser/PWA
    hides the item. The choice is remembered in WebView2 localStorage
    (`ularis.alwaysOnTop`, default Off) and restored on launch only when saved
    true; only two core window permissions (`set-always-on-top`,
    `is-always-on-top`) are added. OS fullscreen/exclusive or other topmost
    windows may still cover it; tray/reminders/global quick-add hotkey remain
    future work.
  - **Keyboard shortcuts (v0.24.0):** outside text fields/dialogs, `N` opens
    Today and focuses quick-add, `T` returns to Today, `1`/`2` switch
    Overview/Tasks tabs, and `?` opens the **Keyboard shortcuts** sheet
    (Settings -> Shortcuts also opens it; `Esc` closes). Typing in inputs never
    triggers global shortcuts; heatmap arrows/Home/End/Enter/Space still work.
  - **Tasks CSV export (v0.27.0):** `Settings -> Tasks CSV` downloads the
    viewed year's active tasks as `ularis-YYYY-tasks.csv` (date, title, notes,
    completion, routine flag, timestamps, ID, waiting-on). Fields are RFC 4180 quoted and
    spreadsheet formula-like cells are guarded; works in desktop, hosted
    server, and demo. Builder is lazy-loaded with the other export builders.
  - **Automatic rolling local backups (v0.25.0, desktop):** each launch writes
    or refreshes `<app data>/backups/ularis-auto-YYYY-MM-DD.json` (complete
    schema-v8 JSON snapshot, private permissions on Unix; v7/v6/v5/v4 backups upgrade) and keeps the newest
    **7 daily** copies. Only automatic backup files are pruned; manual/
    unrelated files are untouched. **Settings -> Backup** shows the folder,
    latest date, and count, and you can restore an automatic copy by selecting
    its JSON file there. Failures log without blocking startup; backups contain
    personal task/note data (plain JSON, not encrypted; no tokens/settings), so
    keep them private and also download manual copies for off-machine backup.
  - **Scheduled server JSON backups + recovery guidance (v0.29.0):** set
    `ULARIS_BACKUP_DIR` (plus optional `ULARIS_BACKUP_INTERVAL_HOURS`, default
    24, range 1-168; `ULARIS_BACKUP_KEEP`, default 7, range 1-365) on
    `ularis-server` to write schema-v8 snapshots at startup and every interval
    (`ularis-server-<UTC>.json`), with private atomic writes, canonical-only
    pruning, safe logged retries, and restore via hosted `Settings -> Backup`
    or `PUT /api/v1/backup`. `docs/hosting.md` documents server/desktop
    corrupt-DB recovery, raw SQLite backup/restore, schema-too-new handling,
    and restore drills.
  - **Disability accessibility pass (v0.32.0, ADR 0020, assisted/automated
    portion):** shared modal focus/Escape/trap/restore across every dialog;
    forced-colors system-palette heatmap + schedule + routine states with
    visible focus outlines; 24 px hit targets for quick-add date, task title
    and task checkbox wrapper; conditional `aria-controls`; tag-row label
    names. Verified with axe-core 0 violations, accessibility tree (384
    interactive controls, 0 empty names), 320 px reflow, reduced motion,
    forced-colors capture (`docs/assets/forced-colors-v0.32.png`) and desktop
    WebView2 smoke. Human disabled-user/native screen-reader session and
    heatmap 10–24 px target-size limit remain open in
    `docs/disability-accessibility-pass.md`.
  - **Browser-local static PWA mode (v0.31.0, ADR 0019):** a production
    browser with no Ularis server can choose **Use this browser only** (or
    open `?local=1`) to run on a lazy-loaded IndexedDB backend
    (`browserLocalBackend`, 6.21 KB gzip lazy chunk plus the shared 2.36 KB lazy
    `projectHelpers` chunk) storing a canonical
    schema-v8 JSON snapshot (saved v7/v6/v5/v4 stores upgrade on load/write). The header shows a **Browser only** badge; tasks,
    notes, routines/schedules, summaries, year exports, and `Settings -> Backup`
    JSON export/import work offline with no server, and the existing service
    worker serves the cached app shell on offline reload. `?local=0` clears
    the remembered preference; `?demo=1` remains the non-persistent in-memory
    demo. Browser-local data is per browser profile/origin - clearing site
    data erases it unless you downloaded a JSON backup. No browser-to-server
    sync yet (optional future); imported day tags resolve for `?tag=`, while
    tag provisioning stays desktop-only.
  - **Performance/accessibility evidence + accessible Settings names (v0.30.0):**
    live axe-core audit of the release WebView2 UI found and fixed a serious
    WCAG 2.1 label-in-name mismatch on all desktop Settings menu items (names
    now include visible metadata such as `Phone access Off`, `Sync Off`,
    `Backup JSON`); rerun reports 0 violations across six states. Measured
    evidence in `docs/performance-a11y-evidence.md`: startup, bundle, server
    RSS and heatmap-toggle budgets pass; desktop idle memory (334 MB working set
    / 187 MB private commit) passes the owner-revised <=350 MB working set /
    <=250 MB private commit budget (ADR 0018).
  - **Portable JSON backup & restore (v0.23.0):** `Settings -> Backup`
    (desktop + hosted server + browser-local static mode; hidden in the
    non-persistent demo) downloads a
    complete JSON snapshot (`ularis-backup-YYYY-MM-DD.json`: tasks, task notes,
    daily notes, routines, day tags incl. tombstones) and restores from a chosen
    `.json` file after explicit confirmation, replacing all data exactly and
    reloading tasks/heatmap/routines/day/note. Backups contain personal data
    (plain JSON, not encrypted; no tokens/settings) so keep them private.
    Server routes `GET`/`PUT /api/v1/backup` are Bearer-protected with the 4 MiB
    sync limit.
  - **Keyboard accessible:** the grid is one tab stop; ArrowLeft/Right move by
    week, ArrowUp/Down by day, Home/End jump to Jan 1/Dec 31, Enter/Space opens
    the focused day. Year boundaries clamp without scrolling the page.
  - **Custom tooltip** on hover and keyboard focus (weekday + full date + task
    count), replacing native `title`; flipping below top rows, clamped inside
    the card, hidden on blur/leave/scroll/selection.
- **Today view (right-hand Day panel):**
  - quick-add: type a task, press Enter (focus stays for the next one and is
    never disabled/blurred, even during a midnight reload);
  - **schedule a one-off task for another day:** compact `Day` date field under
    quick-add (defaults to Today, follows midnight, min today); a future task
    stays off Today's list, appears read-only in that day's detail until its
    date arrives, and confirms with a polite status line;
  - check a task: today's square turns greener immediately (optimistic update
    with rollback + calm error banner if saving fails);
  - click a title to edit inline (Enter/Save, Escape cancels);
  - delete with a six-second **Undo** (soft delete + restore, same task ID);
    a successful Undo confirms "Task restored." for four seconds; a failed
    restore keeps the Undo bar available to retry;
  - routine occurrences show a small **ROUTINE** badge and are toggled like any
    task (rename/archive on Tasks tab, no per-copy edit/delete).
- **Tasks tab — per-task consistency (owner-directed M2.5 + M3.7):**
  - header ARIA tablist switches between **Overview** and **Tasks**
    (ArrowLeft/Right/Home/End keys); the Today toggle belongs to Overview;
  - add a **recurring task** ("Exercise", "Read 10 pages", …) with a compact
    7-button **weekday picker** (Mon–Sun; all selected by default = daily). It
    appears in Today only on its scheduled days (weekday routines skip
    unscheduled days; Mon/Wed/Fri is supported);
  - active cards also have an **Edit schedule** calendar action: inline
    Mon–Sun picker with Save/Cancel (Escape cancels) that changes weekdays,
    updates today's occurrence (removed if today is no longer due, added if
    newly due), and recalculates the routine's consistency grid;
  - each card shows a schedule label (`Daily` / `Weekdays` / `Weekends` /
    `Mon, Wed, Fri`), **all-time consistency % (completed/scheduled days)**,
    **Last 30 days** (percent + completed/scheduled), **Current streak** (streak
    of consecutive scheduled occurrences; grace for an open scheduled today),
    **Best streak**, and a compact full-year binary grid (green = done, pale =
    missed, outlined = future, ring = today open, transparent = unscheduled);
  - inline rename updates active occurrences/history; archive uses a two-step
    inline confirmation, stops future occurrences permanently, removes today's
    open occurrence, and keeps completed history visible on a muted archived
    card;
  - the grid is decorative for assistive tech (`role="img"` summary + per-cell
    native titles), sized to fit a full year in a 360 px phone card.
- **Day detail + daily notes:**
  - select any heatmap square by click or keyboard to see that day's read-only
    tasks, weekday, completion count, and note in the same panel. A `‹ Today`
    pill returns to today.
  - a collapsible **Daily note** row at the bottom of the panel expands to an
    auto-focused textarea, **autosaves after 500 ms** with "Saving… → Saved"
    status, flushes on blur/collapse/day switch, and keeps the draft with a
    Retry button if saving fails. A failed load disables editing so an unseen
    note can never be overwritten.
  - clearing the note wipes its text and soft-deletes the row (tombstone kept
    for future sync); saving again revives the same row. Notes allow up to
    10,000 characters and preserve line breaks/Unicode.
- **Midnight rollover:** a window left open across local midnight follows the
  new day automatically (DST-safe timer + focus/visibility resync; duplicate
  day events ignored) without losing quick-add focus or dropping an unsaved note.
- **Self-hosted server + phone/PWA (M3):**
  - `crates/server` (Axum) serves the built shared UI/PWA assets and a `/api/v1`
    JSON API backed by the same `ularis-core` rules for tasks, adaptive yearly
    summaries, daily notes (clear/revive), and routines/consistency;
  - **M4 Sync (ADR 0014, Done):** core exposes full-row sync snapshots
    (`schemaVersion`/`SyncTask`/`SyncNote`/`SyncRoutine`/`SyncDayTag`/`SyncProject`/`SyncProjectDependency`/`SyncSnapshot` incl.
    tombstones) and a deterministic symmetric last-write-wins merge engine
    (validated incoming rows, atomic table replacement, cross-device
    routine-occurrence collision handling, duplicate active dependency edge
    collapse, `SYNC_SCHEMA_VERSION = 8` with lossless v7/v6/v5/v4 upgrades,
    other-version rejection). `POST /api/v1/sync` (Bearer-protected, 4 MiB route limit)
    transactionally merges a snapshot with the server DB and returns the
    canonical merged snapshot. The header **Settings** menu contains the
    desktop-only **Sync** item plus Year overview and Share card in both desktop
    and browser/PWA, with an accessible settings/status dialog:
    server URL + reused server access token + device name stored only in local
    `sync-settings.json`; manual **Sync now**, automatic sync after local
    changes/focus/online/30 s retry when pending (FNV-1a last-synced
    fingerprint), and Synced/Pending/Offline/Error status that never blocks
    local logging. Desktop uses owner-approved Rust `reqwest` (rustls/JSON, 20 s
    timeout) behind thin Tauri commands — no new JS capabilities/plugin — and
    refreshes tasks/heatmap/routines/past day/unedited note after pull. Limits:
    LWW clock skew, token reuse/no per-device revocation, 4 MiB snapshot cap,
    tombstones not purged, phone PWA remains online-only (no offline phone
    write queue);
  - **auth:** shared `ULARIS_AUTH_TOKEN` bearer auth (trimmed ≥16 chars).
    Loopback (`127.0.0.1`/`::1`) works without a token for local convenience;
    **non-loopback binds refuse to start without a token**. Constant-time token
    comparison, failure rate limit (10/60 s → 429), no token logging, strict CSP
    (including `object-src 'none'`) + nosniff/no-referrer/frame-deny/
    Permissions-Policy/COOP/CORP headers, API `no-store`, 128 KiB body limit,
    JSON `{code,message}` errors everywhere, no CORS, and an Origin/Host guard
    rejecting cross-site browser API requests; sync client rejects redirects so
    the Bearer token only goes to the configured server URL;
  - **token gate:** production browser/PWA shows a clean unlock screen when the
    server requires auth, validates saved tokens on every load (stale token
    cleared on rotation/401), stores the token only in that browser's
    localStorage, and offers a friendly retry screen when unreachable;
  - **PWA:** manifest, 192/512 icons, theme colour, service worker that caches
    the app shell/static assets and **never caches `/api/*`**, offline page plus
    a truthful unreachable screen on offline reload; registered only in
    production browser builds (not Tauri/dev);
  - **mobile polish:** phone layout stacks the Day panel and Tasks cards;
    header actions wrap cleanly at 360 px; coarse pointers get ~40–44 px targets
    and 16 px input text; no horizontal page overflow on Overview or Tasks.
- **Physical day tags (M4.5 phase 1, ADR 0015):** desktop **Settings → Day tags**
  opens a dialog to create/assign reusable QR/NFC tags (7 weekly or 31 monthly unique
  IDs), enter the Phone/tag URL base, and download printable QR label HTML
  (local Rust-rendered SVGs) plus the same URLs for NFC NDEF writing. Tag
  payload is only `{base}/?tag={uuid}` — no dates/tasks/token. Scanning/opening
  `?tag=` resolves through the authenticated backend (desktop local or phone/
  PWA token gate), opens the linked day on Overview/Large + panel, and past-day
  detail rows now allow completing undone tasks (future stays read-only) with
  heatmap/routine refresh. Recommended reliable setup: phone camera QR/NFC tap
  into hosted HTTPS PWA; PC USB 2D QR/NFC keyboard-wedge reader emitting URL+
  Enter into the Tags scan field (always-open station helper is phase 2).
- **Move one-off tasks (M4.5 phase 2, v0.17):** task rows in Today and past day
  detail get a compact arrow button (**Move "…" to another day**) opening a
  lazy **Move task** dialog with a new-day date input (today or future; title,
  notes, and completion state stay with the task). Recurring routine
  occurrences stay on their scheduled days and hide the Move action; after a
  move, today/past lists and heatmap summaries refresh automatically.
- **Local-first storage:** bundled SQLite, numbered forward-only migrations
  (0001 tasks/notes, 0002 routines/`tasks.routine_id`, 0003 weekday mask, 0004
  physical day tags, 0006 routine `end_date`, 0007 projects + dependencies + task project/parent/range/milestone fields, 0008 project working calendar/currency/baseline + task assignee/cost/baseline + dependency type/lag; schema v8), UUIDv7 IDs, UTC timestamps, soft-delete
  tombstones for tasks/notes/routines/day tags, and M4 full-snapshot sync with
  the self-hosted server (ADR 0014).
- **Browser-local, demo & hosted modes:** production browser/PWA probes
  the same-origin server; if reachable it uses the token-protected HTTP API
  (or token gate). If unreachable, it offers **Use this browser only** (a
  separate IndexedDB store on this device, clearly badged **Browser only**)
  alongside Retry; `?local=1` opens browser-local directly and remembers the
  choice, `?local=0` clears it. Vite dev and `?demo=1` use the in-memory demo
  backend badged **"Demo · not saved"** (tasks/notes live only in that tab).
  Static hosting requires no API server in browser-local mode.
- **Hosted offline cache (v0.37.0, ADR 0023):** in the self-hosted/hosted
  browser/PWA, after the first successful sync tasks, notes, routines, and
  schedules are cached in a separate IndexedDB database
  (`ularis-hosted-cache`). Writes save locally first and merge through the
  existing authenticated `POST /api/v1/sync` (schema-v8 LWW snapshot) with a
  status badge while offline/pending; an unreachable reload reopens the saved
  copy and syncs when the connection returns. Backup restore still requires the
  server; static `?local=1` Browser-only data remains separate in
  `ularis-browser`.
- **Accessibility quick pass (v0.38.0, ADR 0024):** weekday picker, Undo, and
  routine schedule/archive confirmation targets meet 24 px; task edit
  save/cancel, delete -> Undo -> restored task, routine rename/schedule/archive
  and modal triggers return keyboard focus to the right control; completed task
  titles stay above 4.5:1 on hover/focus; gate loading/token text is announced
  and error Try again autofocuses; Always on top is a checked menu item; Share
  preview is an image; quick-add announces added tasks politely. **Heatmap
  cells remain 10–24 px** as a documented WCAG 2.2 2.5.8 exception with
  keyboard/day-detail/Day-field alternatives. Human owner Narrator/keyboard
  and external disabled-user/native assistive-tech sessions remain open.
- **Desktop updates + accessibility hardening (v1.1.0, ADR 0029):**
  desktop Settings gains **Check for updates** (lazy update dialog) backed by
  `tauri-plugin-updater` and a pinned updater public key; the manifest URL is
  `releases/latest/download/latest.json` on GitHub (it does not watch git
  commits). Updates are verified, confirmed by the user, and never install
  automatically; the portable exe stays manual. A public tag workflow
  (`.github/workflows/release.yml`, also manual `workflow_dispatch` dry-run)
  built/signed/published **v1.1.0** using repository secret
  `TAURI_SIGNING_PRIVATE_KEY` (dry-run run 52022612375 and tag release run
  52024140503 succeeded); optional Windows Authenticode signing is wired
  through certificate secrets and `release:verify --require-signed` but the
  owner backburnered the certificate (published v1.1.0 builds remain unsigned;
  SHA-256 manifests + signed updater manifest are the integrity path).
  Accessibility
  adds a skip link, `aria-keyshortcuts`, modal background `inert`,
  `prefers-contrast: more` tokens, focus restoration after project/task
  changes, timeline hint linkage, loading status announcements, and token-gate
  error descriptions. See [`docs/signing.md`](docs/signing.md).
- **Projects + focused timeline (v0.42.0-v1.0.0, ADR 0027 + 0028):** the
  lazy **Projects** tab groups larger goals into tasks, one-level subtasks, and
  milestones with optional inclusive end dates. Per-project Schedule & budget
  controls set working weekdays (default every day), non-working dates, and an
  optional currency; tasks carry optional assignee + flat cost with a project
  total. Dependencies support FS/SS/FF/SF with 0-3650 working-day lag (cycles,
  duplicates, cross-project/self/parent links rejected; later dates move
  forward minimally), parents auto-span direct subtasks, Save/Update/Clear
  baseline keeps planned bars, and the critical path marks zero-float tasks/
  arrows with Critical badges. The original SVG timeline shows bars/progress,
  milestone diamonds, typed dependency arrows, baseline bars, Today line, and
  Week/Month zoom; drag bars to move or bar edges to resize while the
  accessible task table remains the keyboard editor. Project tasks remain
  ordinary tasks in Today/day details (with a **Project** badge) and the
  heatmap. See [`docs/projects.md`](docs/projects.md) and
  [`docs/known-issues.md`](docs/known-issues.md).
- **Finite recurring tasks (v0.41.0, ADR 0026):** the Tasks-tab quick-add
  has a compact **Repeat** picker (Ongoing, 1 week = 7 inclusive days, 2 weeks,
  1 month, Custom end date) alongside the weekday picker. Ended routines show
  an ENDED badge, stop scheduling after the end date, hide unavailable actions,
  and keep all completed history/consistency stats.
- **Static app hub (v0.40.0, ADR 0025):** `npm run build:hub` assembles a
  deployable `hub/dist/` with the landing page at `/` and the real Ularis
  static PWA at `/ularis/`; `npm run preview:hub` serves it locally and
  `npm run check:hub` (part of `npm run check`) verifies links/assets/config,
  no scripts or remote assets, image alt text, single h1/landmarks, and the
  hidden donation slot. Canonical URL is `https://apps.nottco.com/`; see
  [`docs/hub.md`](docs/hub.md).
- **No telemetry, no accounts, no third-party analytics.**

## Architecture in one minute

```
apps/ui (React + TS + Vite)
   |  TaskBackend interface: tasks, summaries, daily notes, routines, panel toggle
   +- Tauri window ------> tauriBackend (invoke) --> apps/desktop commands --+
   +- Vite dev / ?demo --> Root lazy demoBackend (in-memory, not saved)   |
   +- prod browser/PWA --> Root gate --> httpBackend (fetch /api/v1) -------+
   +- static/no server --> Root gate --> browserLocalBackend (IndexedDB,    |
                           "Browser only", schema-v8 snapshot in this tab)  |
                                                                           v
                                             crates/server (Axum): auth, headers,
                                             static + PWA hosting --> crates/core
                                                                           |
                                  crates/core (domain, adaptive heat, SQLite
                                  migrations + task/note/routine repos) <--+
```

- **Core (`crates/core`):** all business rules and SQL — adaptive heat scoring
  (`heat_scale`, `heat_level_for`), title/notes/daily-note validation, task CRUD
  + soft delete/restore, daily notes UPSERT + clear/revive, recurring routines with weekday schedules
  (lazy occurrence materialization via `list_day_tasks`, rename/archive,
  per-routine consistency stats + year grids), plus M4 sync snapshot export,
  schema-version guard, and deterministic merge (`export_sync_snapshot`,
  `merge_sync_snapshot`, `merge_snapshots`).
- **Desktop (`apps/desktop`, Tauri 2):** `Mutex<Database>` managed state, thin
  commands returning sanitised errors, Rust `reqwest` sync client behind
  `get_sync_info`/`save_sync_settings`/`sync_now`/`auto_sync`, Rust updater
  commands `check_for_updates`/`install_update` (tauri-plugin-updater;
  signed GitHub Releases manifest), frameless
  transparent rounded widget window (1164 × 444 ↔ 844 × 328 logical;
  header-integrated window controls + drag region, resize handles; content
  geometry preserved), capability restricted to `core:default` plus seven narrow
  core window permissions (five frame controls + set/is-always-on-top for the
  Settings pin; no network/filesystem/shell/plugin permissions).
- **Server (`crates/server`, Axum):** `AppState` with `Mutex<Database>` used
  through `spawn_blocking`; token auth + rate limit + Origin/Host guard; strict
  security headers/CSP; JSON API for tasks/days/notes/routines/export/sync;
  built UI/PWA hosting with SPA fallback. Operations (systemd, Windows Task Scheduler,
  HTTPS reverse proxy/VPN, backups, phone install) are in
  [`docs/hosting.md`](docs/hosting.md).
- **UI (`apps/ui`):** shared React interface, runtime transport selection,
  token gate, auto-fit adaptive heatmap with Large/Compact toggle + persisted
  layout preference, schedule markers, Tauri-only header window-control
  pill/resize handles, accessible header **Settings** dropdown (desktop: Phone
  access/Day tags/Sync/Year overview/Share card; browser/PWA: Year overview/
  Share card) + modal dialogs, recurring tasks with weekday picker, future-dated
  one-off quick-add, task/day/year exports, share progress card SVG/HTML,
  daily notes, keyboard accessibility, PWA assets.
- **Desktop Sync (M4, ADR 0014):** click **Settings → Sync** to pair with a
  Ularis server (URL including optional unique path prefix, server
  access token, device name); Save/Sync now/Close; status never blocks local
  tasks or notes. Use HTTPS reverse proxy (or Tailscale/trusted LAN); token
  stays local in `%APPDATA%\com.ularis.desktop\sync-settings.json` (delete/
  resave to pair a rotated token). Auto-sync pushes/pulls merged changes after
  edits settle and on focus/online/retry.
- **Built-in desktop Phone host + standalone host script (M3.9, ADR 0013):**
  desktop **Settings → Phone access** starts an embedded
  token-protected Axum PWA/API server (first free port 4173–4182, all
  interfaces, same local DB) and opens a dialog with auto-detected Tailscale /
  LAN / localhost URLs, **locally rendered QR codes for the phone-reachable
  Tailscale / Wi-Fi addresses (v1.2.0; the QR contains the address only, never
  the access token)**, a phone access token/passphrase with **New passphrase**
  rotation (v1.3.0: new tokens are easy 7-word passphrases such as
  `amber-cabin-drift-ember-frost-grove-honey`; existing 64-hex tokens keep
  working until rotated; enter words with spaces or hyphens, capitalization
  ignored, Show/Hide on the phone gate), and **Stop phone access**. Keep the
  folder together (`web/` holds PWA assets); keep
  Ularis open while using the phone; built-in server is HTTP so use Tailscale
  (encrypted tunnel) or put HTTPS in front for PWA install. `npm run host:pwa`
  builds UI + release server and hosts on Windows or Linux with the same token/
  DB paths and prints URLs/token.
- **Portable Windows build (`scripts/package-windows-portable.mjs`):**
  `npm run package:windows` builds the Tauri release binary without installers
  and creates git-ignored `release/Ularis/` containing `Ularis.exe`, `web/`
  (built PWA assets for Phone access/Day tags), `README.txt`, and `Create Desktop
  Shortcut.cmd`; it also creates/updates `Desktop\Ularis.lnk` pointing at the
  folder so the folder can be dragged into an apps folder (run the included
  `.cmd` after moving to refresh the shortcut). Keeps the folder together if you
  move it. Requires Windows 10/11 with the preinstalled WebView2 Runtime; app
  data stays in `%APPDATA%\com.ularis.desktop`.
- **Unique HTTPS URL hosting (`deploy/`, ADR 0011):** the production UI uses
  relative assets, a scope-relative service worker/manifest, and relative API
  prefix, so it works at the origin root, a unique subdomain
  (`https://ularis.example.com`), or a stripped unique path
  (`https://apps.example.com/ularis/`). Copy-ready Caddy/nginx templates and
  phone/PWA install steps live in [`docs/hosting.md`](docs/hosting.md).

Read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and ADRs
[0001](docs/decisions/0001-architecture.md),
[0002](docs/decisions/0002-m1-task-panel-layout.md),
[0003](docs/decisions/0003-m2-day-panel-notes-accessibility.md),
[0004](docs/decisions/0004-adaptive-heat-and-routine-consistency.md),
[0005](docs/decisions/0005-m3-server-api-auth-pwa.md),
[0006](docs/decisions/0006-heatmap-auto-fit-size-toggle.md),
[0007](docs/decisions/0007-layout-state-persistence.md),
[0008](docs/decisions/0008-custom-desktop-widget-frame.md),
[0009](docs/decisions/0009-day-specific-scheduled-tasks-and-heatmap-markers.md),
[0010](docs/decisions/0010-task-day-export-and-year-overview.md),
[0011](docs/decisions/0011-unique-https-url-path-hosting.md),
[0012](docs/decisions/0012-portable-windows-folder-and-shortcut.md) for the
full picture and trade-offs.

## Quick start

**Prerequisites:** Node.js ≥ 22.12 (Node 22 LTS; `.nvmrc`/`.node-version` pin verified 22.24.0), npm ≥ 10, Rust ≥ 1.92 with Cargo. On Windows
you also need Visual Studio Build Tools (C++ workload) and WebView2; on Linux,
Tauri's WebKitGTK packages. See [`docs/development.md`](docs/development.md).

```bash
npm install

# Run the standalone desktop app (Tauri dev; launches Vite + the Rust shell)
npm run dev:desktop

# Or try the UI alone in a browser (in-memory demo, clearly labelled)
npm run dev:ui
# explicit in-memory demo: append ?demo=1 (or ?local=1 for browser-local IndexedDB)
# static PWA: npm run build:ui, host apps/ui/dist/ anywhere, open /?local=1
# (or click "Use this browser only" when no server answers)

# Build the shared UI + run the self-hosted server (serves /api/v1 + PWA assets)
npm run build:ui
npm run server
# → http://127.0.0.1:4173  (health: /api/v1/health)

# Phone / LAN / remote access requires a token (and HTTPS/VPN for PWA install):
# ULARIS_AUTH_TOKEN="$(openssl rand -hex 32)" ULARIS_BIND=0.0.0.0:4173 npm run server
# Read docs/hosting.md first — recommends loopback + HTTPS reverse proxy/Tailscale.

# Fast embedded-UI desktop build without installers
npm run tauri --workspace @ularis/desktop -- build --debug --no-bundle

# Version consistency (root package.json + workspaces + Cargo + Tauri + lockfile + CHANGELOG)
npm run version:check

# Portable Windows release folder + Desktop shortcut (release/Ularis/Ularis.exe)
npm run package:windows
# NSIS installer only (target/release/bundle/nsis/Ularis_<version>_x64-setup.exe)
npm run package:windows:installer
# Linux .deb + AppImage bundles (Linux host/WSL; outputs under target/release/bundle/)
npm run package:linux

# Standalone cross-platform host: builds UI + release server and prints URLs/token
npm run host:pwa

# Trim debug/build caches when they pile up (keeps release/ and NSIS bundle)
npm run clean:debug -- --dry-run   # preview; then run: npm run clean:debug

# Static app hub (apps.nottco.com): hub at / + Ularis at /ularis/
npm run build:hub                  # build UI + assemble hub/dist/
npm run preview:hub                # preview hub/dist at http://127.0.0.1:4184/
npm run check:hub                  # verify built hub links/assets/config

# Maintenance helpers
npm run check:bundle               # fail if initial JS >100 KB or CSS >20 KB gzip
npm run audit:deps                 # npm production audit + RustSec cargo audit if installed
npm run version:bump -- 1.1.0     # bump manifests/Cargo/Tauri/locks + CHANGELOG heading
npm run release:verify             # verify portable hashes/exe version/shortcut/NSIS (+Linux if present)
npm run release:verify -- --require-signed  # also require Authenticode Valid (certificate builds)
npm run release:manifest           # write latest.json + release notes from signed updater artifacts
```

Disk note: repeated Tauri/Rust builds can leave many GB under `target/`;
`npm run clean:debug` removes `target/debug`, `target/release/build`, PDBs,
and stale `tabular-*` files while preserving release deliverables.
Backup/sync schema changes must follow
[`docs/backup-compatibility.md`](docs/backup-compatibility.md) and the checked-in
v4/v5/v6/v7 fixtures (`crates/core/tests/fixtures/backup-v4.json`, `backup-v5.json`, `backup-v6.json`, `backup-v7.json`).

Current version: **1.1.0**. Release process, GitHub Actions tag publishing,
signing/secret setup, artifact checksums, and the pre-release screening checklist
live in [`docs/release.md`](docs/release.md) and
[`docs/signing.md`](docs/signing.md); user-facing history is in
[`CHANGELOG.md`](CHANGELOG.md).

Run every check before committing:

```bash
# Run on Node 22 LTS (pinned in .nvmrc/.node-version; verified 22.24.0 / npm 10.9.9)
npm run check
# = version check (incl. Cargo.lock) + UI lint + typecheck + Vitest (224 tests across 23 files; includes axe-core scans + modal/focus tests)
#   + production build + check:bundle (100 KB JS / 20 KB CSS gzip budgets)
#   + hub build + check:hub (hub/dist: hub at / + Ularis at /ularis/)
#   + cargo fmt --check + cargo clippy -D warnings + cargo test --workspace
#   (94 core + 8 core backup-compat + 14 desktop + 25 server lib + 1 server main tests, 3 doctests)
```

Current production UI build: **97.60 KB gzip initial JS** (`index-Ca1dkXN0.js`;
**96.52 KB** by `check:bundle` zlib level-9; 3.48 KB check / 2.40 KB Vite
headroom) + lazy **10.72 KB gzip** `ProjectsBoard-CVFOaMqV.js`, **4.20 KB**
shared `projectHelpers-CEXWrPj2.js`, **7.17 KB**
`browserLocalBackend-BdAommjX.js`, **3.48 KB** `demoBackend-DbRMeuA-.js`
(demo only), **1.82 KB** `hostedOfflineBackend-BCuIWbVb.js`, **3.63 KB**
`ConsistencyBoard-rHp8Invq.js`, **1.08 KB** `schedule-DN0VmKzD.js`,
**4.76 KB** `builders-D0LJU21m.js`, **3.94 KB** `ShareCardDialog-cVgfugAQ.js`,
**3.28 KB** `TagsDialog-BorwuGM1.js`, **1.86 KB** `BackupDialog-R-9eLExZ.js`,
**1.09 KB** `MoveTaskDialog-D1s2ErK1.js`, **1.89 KB**
`UpdateDialog-C58--u-1.js`, and **0.88 KB** `ShortcutsDialog-CrpxPFcv.js`,
**11.48 KB gzip CSS** (`index-Dcs6Onju.css`; 11.35 KB check), **0.49 KB gzip
HTML** (budgets: 100 KB JS / 20 KB CSS; 8.65 KB CSS check headroom).
The header brand is just the
tiled logo mark + single-line "Ularis" title, vertically centered. Desktop data lives in
`%APPDATA%\com.ularis.desktop\ularis.db` on Windows or
`~/.local/share/com.ularis.desktop/ularis.db` on Linux. Server data lives at
`ULARIS_DB_PATH` (default `ularis.db` in the server working directory). Local
databases are never committed.

**Safe legacy migration (Tabular working name -> Ularis, v0.19.0):** on first
launch, if the new desktop DB is absent and the legacy
`%APPDATA%\com.tabular.desktop\tabular.db` (or Linux
`~/.local/share/com.tabular.desktop/tabular.db`) exists, Ularis copies the DB
plus `sync-settings.json` and `phone-host-token.txt` into the new data folder
and leaves the legacy folder untouched (never overwriting an existing new DB).
The server accepts legacy `TABULAR_*` env vars when new `ULARIS_*` vars are
unset and keeps using an existing working-directory `tabular.db` when
`ularis.db` is absent (explicit env path always wins; deprecation note logged).
The UI reads/migrates legacy `tabular.authToken`, `tabular.layout`, and
`tabular.tagBaseUrl` localStorage values into `ularis.*`. Full plan:
[`docs/rename-plan.md`](docs/rename-plan.md).

## Repository map

| Path | What lives there |
| --- | --- |
| `apps/ui/` | Shared React UI: adaptive keyboard heatmap, `TaskBackend` adapters (Tauri/HTTP/demo/browser-local/hosted-offline), token gate, Day panel, lazy Tasks consistency board, lazy Projects/scheduling/timeline board (working calendar, typed dependencies/lag, baselines, critical path, resources/costs, drag + table editing), note editor, rollover, PWA assets, tests |
| `apps/desktop/` | Tauri 2 shell (`src-tauri/`): state, task/note/routine/Phone host/sync (`sync.rs` reqwest client)/physical tag + local QR (`tags.rs` qrcode) commands, window config, CSP, icons |
| `crates/core/` | Domain models, adaptive heat scoring, validation, SQLite storage + migrations 0001–0008 + task/note/routine/day_tag/project repos + M4 sync snapshot schema v8 (v7/v6/v5/v4 upgrade)/merge engine |
| `crates/server/` | Axum `/api/v1` API (tasks/days/notes/routines/projects/project settings/tasks/dependencies/baseline/export/day-tags/sync/backup), token auth/rate limit/Origin guard, security headers (CSP/COOP/CORP), static UI/PWA hosting, integration tests |
| `hub/` | v0.40.0 static app hub source (plain HTML/CSS + screenshots + `site.json`); built `hub/dist/` is git-ignored |
| `scripts/`, `deploy/` | Portable Windows packaging (`npm run package:windows`), NSIS/updater manifest builder (`package:windows:installer`, `release:manifest`), optional `windows-signing.mjs`, version check/bump (`version:check`/`version:bump`), bundle-budget check (`check:bundle`), dependency audit (`audit:deps`), release artifact verifier (`release:verify`), debug cleanup (`clean:debug`), standalone PWA host (`host:pwa`), hub build/check/preview (`build-hub.mjs`, `check-hub.mjs`, `serve-hub.mjs`), and Caddy/nginx HTTPS unique-URL templates for multi-app Linux hosts |
| `.github/workflows/release.yml` | Public tag-triggered release pipeline (owner-approved v1.1.0): checks, Windows/Linux signed updater artifacts, GitHub Release + `latest.json`; other workflows stay local-only |
| `docs/` | Architecture, roadmap, UX, hosting guide, development guide, release/signing guides, name research, ADRs, handoff, reviews |

## Documentation

- [`docs/install.md`](docs/install.md) — end-user install guide: Windows portable/NSIS, Linux `.deb`/AppImage, phone/server, data/backup notes
- [`docs/hub.md`](docs/hub.md) — static app hub for `apps.nottco.com`: build/preview/check commands, config, Cloudflare Pages steps, limits
- [`docs/projects.md`](docs/projects.md) — v0.42-v1.0 Projects + focused timeline research (Gantt features, IP-safe boundaries), working calendars, typed dependencies/lag, baselines, critical path, resources/costs, drag, UI/accessibility, and limits
- [`docs/known-issues.md`](docs/known-issues.md) — owner-accepted v1.0.0 known issues and documented product design boundaries
- [`docs/product-research.md`](docs/product-research.md) — task delegation research, simple improvement ideas, full-web-app/static-hosting options (GitHub Pages vs Cloudflare), market/SaaS/donations notes
- [`docs/maintenance-audit.md`](docs/maintenance-audit.md) - human maintenance burden, failure risks (schema/backup compatibility, toolchain, CI absence, backups, tests, bundle, platforms, docs), recurring maintenance calendar, and streamlining recommendations
- [`docs/backup-compatibility.md`](docs/backup-compatibility.md) - backup/sync schemaVersion policy, checked-in v4–v8 fixtures, v4→v5→v6→v7→v8 conversions, migration/deprecation rules, and sync-peer guidance
- [`CONTRIBUTING.md`](CONTRIBUTING.md) - public contributor guide: local checks, commit/docs rules, release basics, issue/security reporting
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — components, data flow, data model, API/auth/PWA flow
- [`docs/roadmap.md`](docs/roadmap.md) - M0-M3 + M2.5/M3.5/M3.6/M3.7/M3.8/M3.9/M4 Sync done; M4.5 physical day tags In progress (phase 1 + task transfer done; hardware deferred pending owner funds); M5 in progress (Windows portable/NSIS + Linux `.deb`/AppImage built/launch-smoke verified + versioning done; real-desktop/clean-VM checks remaining); M6 hardening/v1 remaining
- [`docs/release.md`](docs/release.md) - release checklist, versioning, Windows portable/NSIS and Linux bundle commands, checksums, GitHub Actions tag release
- [`docs/signing.md`](docs/signing.md) - auto-update manifest/key setup, GitHub secrets, release signing options/costs, and the lone-exe trade-off
- [`CHANGELOG.md`](CHANGELOG.md) - milestone history and v0.19.0 Ularis rename release notes
- [`docs/name-research.md`](docs/name-research.md) - public availability checks: "Tabular"/"Tabularis" already in use, owner-selected **Ularis** (from Tabularis) check, and additional Ularis-derived candidates (Tularion, Ularisio, Ularion, Ularity)
- [`docs/rename-plan.md`](docs/rename-plan.md) - recorded staged rename plan from Tabular to Ularis (safe legacy migrations, package/crate/UI/data/CI/docs inventory, directory refactor, verification, rollback)
- [`docs/hosting.md`](docs/hosting.md) — running the server for phone/web: token, systemd, Windows Task Scheduler, HTTPS reverse proxy/VPN, backups, phone install
- [`docs/decisions/0004-adaptive-heat-and-routine-consistency.md`](docs/decisions/0004-adaptive-heat-and-routine-consistency.md) — adaptive heat scale + daily routine consistency grids
- [`docs/decisions/0005-m3-server-api-auth-pwa.md`](docs/decisions/0005-m3-server-api-auth-pwa.md) — server API/auth/security/PWA decisions
- [`docs/decisions/0006-heatmap-auto-fit-size-toggle.md`](docs/decisions/0006-heatmap-auto-fit-size-toggle.md) — auto-fit square-cell heatmap + Large/Compact toggle/window behavior
- [`docs/decisions/0007-layout-state-persistence.md`](docs/decisions/0007-layout-state-persistence.md) — remembering Large/Compact + Today panel layout across launches
- [`docs/decisions/0008-custom-desktop-widget-frame.md`](docs/decisions/0008-custom-desktop-widget-frame.md) — frameless rounded desktop widget frame, header-integrated controls, card styling (amended after owner follow-up)
- [`docs/decisions/0009-day-specific-scheduled-tasks-and-heatmap-markers.md`](docs/decisions/0009-day-specific-scheduled-tasks-and-heatmap-markers.md) — weekday recurring routines, future one-off task dates, accessible heatmap schedule markers
- [`docs/decisions/0010-task-day-export-and-year-overview.md`](docs/decisions/0010-task-day-export-and-year-overview.md) — M3.8 click-to-export task/day Markdown + printable HTML year overview (implemented; no drag-out/PDF dependency)
- [`docs/decisions/0011-unique-https-url-path-hosting.md`](docs/decisions/0011-unique-https-url-path-hosting.md) — unique HTTPS URL path/subdomain support for multi-app Linux hosts (relative UI/PWA/API-build, deploy templates)
- [`docs/decisions/0012-portable-windows-folder-and-shortcut.md`](docs/decisions/0012-portable-windows-folder-and-shortcut.md) — drag-and-drop Windows portable folder `release/Ularis` + Desktop shortcut helper via `npm run package:windows`
- [`docs/decisions/0013-desktop-phone-host-toggle.md`](docs/decisions/0013-desktop-phone-host-toggle.md) — embedded desktop Phone server toggle (Tailscale/LAN URLs + token dialog) and standalone `npm run host:pwa` script
- [`docs/decisions/0014-sync-snapshot-merge-engine.md`](docs/decisions/0014-sync-snapshot-merge-engine.md) — M4 Sync (implemented): full-snapshot schema-versioned LWW merge engine, authenticated `/api/v1/sync`, desktop Rust reqwest client/settings/manual+auto sync, offline/error status, live refresh
- [`docs/decisions/0015-physical-day-tags-and-scan-station.md`](docs/decisions/0015-physical-day-tags-and-scan-station.md) - M4.5 physical day tags (phase 1) + one-off task transfer: opaque unique-ID QR/NFC day mappings, sync schema v4, `?tag=` deep links, past-day completion, lazy desktop Tags dialog + printable QR labels, Move dialog/row arrows, recommended hardware workflow
- [`docs/decisions/0016-recurring-routine-schedule-editing.md`](docs/decisions/0016-recurring-routine-schedule-editing.md) - v0.28.0 recurring routine weekday schedule editing: core mask update, open-occurrence cleanup, inline card weekday picker, desktop/server/demo adapters, no schema bump, whole-span stat semantics
- [`docs/decisions/0017-server-scheduled-backups-and-corrupt-db-recovery.md`](docs/decisions/0017-server-scheduled-backups-and-corrupt-db-recovery.md) - v0.29.0 server scheduled JSON backups (env-driven interval/retention, schema-v4 snapshot, private atomic writes) + corrupt-DB recovery guidance and startup error hint
- [`docs/decisions/0018-desktop-idle-memory-budget-revision.md`](docs/decisions/0018-desktop-idle-memory-budget-revision.md) - owner-revised desktop idle-memory budget: <=350 MB summed process-tree working set / <=250 MB private commit on Windows WebView2 reference (measured 334 MB / 187 MB passes)
- [`docs/decisions/0019-browser-local-static-pwa.md`](docs/decisions/0019-browser-local-static-pwa.md) - v0.31.0 browser-local IndexedDB static PWA backend: schema-v4 snapshot store, explicit selection/fallback, validation/import, offline shell, limits
- [`docs/decisions/0020-disability-accessibility-pass.md`](docs/decisions/0020-disability-accessibility-pass.md) - v0.32.0 modal focus/Escape/restore, forced-colors heat/routine states, 24 px non-heatmap targets, remaining human accessibility limits
- [`docs/decisions/0021-waiting-on-task-metadata.md`](docs/decisions/0021-waiting-on-task-metadata.md) - v0.33.0 waiting-on/delegated-to chip + filter, schema v5 migration, lossless v4 backup/sync/browser-local upgrade, exports and limits
- [`docs/decisions/0022-desktop-always-on-top-toggle.md`](docs/decisions/0022-desktop-always-on-top-toggle.md) - v0.34.0 desktop Always on top pin toggle, two core window permissions, localStorage preference, scope limits (no tray/reminders/global hotkey yet)
- [`docs/decisions/0023-hosted-offline-cache.md`](docs/decisions/0023-hosted-offline-cache.md) - v0.37.0 hosted offline IndexedDB cache + snapshot sync via existing `POST /api/v1/sync`, offline reload, status badge, backup restore limits
- [`docs/decisions/0024-heatmap-target-size-exception.md`](docs/decisions/0024-heatmap-target-size-exception.md) - v0.38.0 owner heatmap target-size decision: documented WCAG 2.2 2.5.8 exception + keyboard/day-detail/Day alternatives, no strict conformance claim
- [`docs/decisions/0028-project-scheduling-and-v1.md`](docs/decisions/0028-project-scheduling-and-v1.md) - v1.0.0 project working calendars, typed dependencies/lag, parent auto-span, baselines, critical path, lightweight assignee/cost, drag
- [`docs/decisions/0029-desktop-auto-update-and-release-signing.md`](docs/decisions/0029-desktop-auto-update-and-release-signing.md) - v1.1.0 desktop GitHub Releases updater + prompt UX, tag release workflow, optional Authenticode signing scaffold, and accessibility hardening editing, schema/sync v8 with v7/v6/v5/v4 upgrades, and accepted v1.0.0 known issues
- [`docs/decisions/0027-projects-and-focused-timeline.md`](docs/decisions/0027-projects-and-focused-timeline.md) - v0.42.0 Projects + focused accessible timeline: one-level subtasks, milestones, finish-to-start dependencies with forward shift/cycle rejection, lazy tab/table-first editor, original SVG timeline, schema/sync v7 with v6/v5/v4 upgrades
- [`docs/decisions/0026-finite-recurring-routines.md`](docs/decisions/0026-finite-recurring-routines.md) - v0.41.0 finite recurring routines: optional inclusive end date + quick presets (1 week/2 weeks/1 month/custom), ended cards keep history, schema/sync v6 with v5/v4 upgrades
- [`docs/decisions/0025-static-app-hub.md`](docs/decisions/0025-static-app-hub.md) - v0.40.0 static app hub on `apps.nottco.com`: plain HTML/CSS hub + `hub/dist` assembly with Ularis at `/ularis/`, config-driven canonical/donation/apps, no scripts/deps, Cloudflare Pages owner ops

- [`docs/disability-accessibility-pass.md`](docs/disability-accessibility-pass.md) - assisted/automated Disability accessibility pass evidence, fixes, and remaining human/native screen-reader work
- [`docs/ux.md`](docs/ux.md) — layout, heatmap rules, Tasks tab, token gate, palette + CVD check, accessibility
- [`docs/development.md`](docs/development.md) — setup, commands, how to extend, smoke checklists
- [`docs/HANDOFF.md`](docs/HANDOFF.md) — current state, verification, next step
- [`docs/reviews/2026-12-18-m3-hosted-pwa-review.md`](docs/reviews/2026-12-18-m3-hosted-pwa-review.md) — senior review of M2.5 + M3
- [`docs/reviews/2026-12-19-heatmap-sizing-review.md`](docs/reviews/2026-12-19-heatmap-sizing-review.md) — senior review of M3.5 sizing/toggle follow-up
- [`docs/reviews/2026-12-19-layout-and-widget-frame-review.md`](docs/reviews/2026-12-19-layout-and-widget-frame-review.md) — senior review of M3.6 layout persistence + initial desktop widget frame
- [`docs/reviews/2026-12-19-frame-header-integration-review.md`](docs/reviews/2026-12-19-frame-header-integration-review.md) — follow-up senior review: header-integrated window controls, no notches, reclaimed geometry
- [`docs/reviews/2026-12-19-day-specific-scheduling-review.md`](docs/reviews/2026-12-19-day-specific-scheduling-review.md) — senior review of M3.7 weekday scheduling, future one-off task dates, schedule heatmap markers, and ADR 0010 export plan
- [`docs/reviews/2026-12-19-exports-deploy-packaging-review.md`](docs/reviews/2026-12-19-exports-deploy-packaging-review.md) — senior review of M3.8 exports, unique URL path hosting, and Windows portable folder/shortcut
- [`docs/reviews/2026-12-20-phone-host-review.md`](docs/reviews/2026-12-20-phone-host-review.md) — senior review of M3.9 embedded desktop Phone host + standalone host script
- [`docs/reviews/2026-12-20-sync-engine-review.md`](docs/reviews/2026-12-20-sync-engine-review.md) — senior review of M4 Sync phase 1 merge engine + `/api/v1/sync`
- [`docs/reviews/2026-12-20-desktop-sync-client-review.md`](docs/reviews/2026-12-20-desktop-sync-client-review.md) — senior review of M4 Sync phase 2 desktop reqwest client, Sync UI, schema guard, and live refresh
- [`docs/reviews/2026-12-20-physical-day-tags-review.md`](docs/reviews/2026-12-20-physical-day-tags-review.md) - senior review of M4.5 physical day tags phase 1 (unique QR/NFC IDs, sync v4, past-day completion, Tags dialog/QR labels, hardware recommendations/limits)
- [`docs/reviews/2026-12-20-task-transfer-review.md`](docs/reviews/2026-12-20-task-transfer-review.md) - senior review of M4.5 phase 2 one-off task transfer (core/server/desktop/UI Move dialog, routine-occurrence rejection, refresh/e2e evidence, limits)
- [`docs/reviews/2026-12-20-release-versioning-review.md`](docs/reviews/2026-12-20-release-versioning-review.md) - senior review of v0.18 release engineering (version 0.18.0 single-source check, portable checksums, NSIS/Linux scripts, CI audits/release workflow, M4.5 hardware deferral, name research, limits)
- [`docs/reviews/2026-12-21-tabular-to-ularis-rename-review.md`](docs/reviews/2026-12-21-tabular-to-ularis-rename-review.md) - senior review of v0.19.0 Tabular -> Ularis rename, safe legacy data/env/DB/localStorage migrations, repository folder refactor, rebuilt release/checksums/NSIS, refreshed screenshots, and remaining M5/pre-release limits
- [`docs/reviews/2026-12-21-nsis-license-release-review.md`](docs/reviews/2026-12-21-nsis-license-release-review.md) - senior review of v0.20.0 MIT license, completed NSIS installer config + install/upgrade/uninstall verification, GitHub remote/CI first run, rebuilt artifacts, and remaining limits
- [`docs/reviews/2026-12-21-share-card-v0.21-review.md`](docs/reviews/2026-12-21-share-card-v0.21-review.md) - senior review of v0.21.0 privacy-safe lazy Share progress card (original widget layout, SVG/standalone HTML, optional fields), bundle/tests, and future roadmap additions
- [`docs/reviews/2026-12-22-task-notes-lazy-exports-v0.22-review.md`](docs/reviews/2026-12-22-task-notes-lazy-exports-v0.22-review.md) - senior review of v0.22.0 inline task notes editor, lazy-loaded export builders, bundle/runtime/artifact evidence
- [`docs/reviews/2026-12-22-backup-restore-v0.23-review.md`](docs/reviews/2026-12-22-backup-restore-v0.23-review.md) - senior review of v0.23.0 portable JSON backup & restore (core/server/desktop/UI), end-to-end CDP test, artifacts, and limits
- [`docs/reviews/2026-12-22-keyboard-shortcuts-v0.24-review.md`](docs/reviews/2026-12-22-keyboard-shortcuts-v0.24-review.md) - senior review of v0.24.0 keyboard shortcuts + lazy sheet, maintenance audit/contributing, runtime/CDP verification, and artifact evidence
- [`docs/reviews/2026-12-22-rolling-backups-v0.25-review.md`](docs/reviews/2026-12-22-rolling-backups-v0.25-review.md) - senior review of v0.25.0 automatic rolling desktop backups + status, debug cleanup script, runtime/CDP verification, artifacts, and limits
- [`docs/reviews/2026-12-22-maintenance-hardening-v0.26-review.md`](docs/reviews/2026-12-22-maintenance-hardening-v0.26-review.md) - senior review of v0.26.0 backup fixture/policy, bundle-budget/audit/version/release scripts, verification, and limits
- [`docs/reviews/2026-12-22-tasks-csv-v0.27-review.md`](docs/reviews/2026-12-22-tasks-csv-v0.27-review.md) - senior review of v0.27.0 Tasks CSV export, escaping/formula guards, menu scroll fit, runtime download, artifacts, and limits
- [`docs/reviews/2026-12-22-routine-schedule-editing-v0.28-review.md`](docs/reviews/2026-12-22-routine-schedule-editing-v0.28-review.md) - senior review of v0.28.0 recurring routine schedule editing, occurrence/stat semantics, runtime CDP verification, refreshed portable README, artifacts, and limits
- [`docs/reviews/2026-12-23-server-backups-v0.29-review.md`](docs/reviews/2026-12-23-server-backups-v0.29-review.md) - senior review of v0.29.0 scheduled server JSON backups, corrupt-DB recovery guidance, runtime smokes, artifacts, and limits
- [`docs/performance-a11y-evidence.md`](docs/performance-a11y-evidence.md) - M6 measured performance/accessibility evidence (environment, startup, memory, RSS, bundle, toggle, live axe audit, limits) and the resolved desktop idle-memory budget decision (ADR 0018)
- [`docs/reviews/2026-12-23-performance-a11y-evidence-v0.30-review.md`](docs/reviews/2026-12-23-performance-a11y-evidence-v0.30-review.md) - senior review of v0.30.0 evidence pass, Settings menu label-in-name fix, live axe results, artifacts, and limits
- [`docs/reviews/2026-12-23-desktop-memory-budget-revision-review.md`](docs/reviews/2026-12-23-desktop-memory-budget-revision-review.md) - senior review of the owner-approved desktop idle-memory budget revision (ADR 0018), thresholds/rationale, and verification
- [`docs/reviews/2026-12-23-browser-local-static-pwa-v0.31-review.md`](docs/reviews/2026-12-23-browser-local-static-pwa-v0.31-review.md) - senior review of v0.31.0 browser-local IndexedDB static PWA backend, security/validation, offline & desktop smokes, artifacts, and limits
- [`docs/reviews/2026-12-23-disability-accessibility-pass-v0.32-review.md`](docs/reviews/2026-12-23-disability-accessibility-pass-v0.32-review.md) - senior review of v0.32.0 assisted/automated disability accessibility pass fixes, evidence, artifacts, and remaining human limits
- [`docs/reviews/2026-12-23-waiting-on-task-metadata-v0.33-review.md`](docs/reviews/2026-12-23-waiting-on-task-metadata-v0.33-review.md) - senior review of v0.33.0 waiting-on/delegated-to metadata, schema v5/v4 compatibility, exports, live WebView2 smoke, artifacts, and limits
- [`docs/reviews/2026-12-24-desktop-always-on-top-v0.34-review.md`](docs/reviews/2026-12-24-desktop-always-on-top-v0.34-review.md) - senior review of v0.34.0 desktop Always on top toggle, permissions, relaunch persistence, axe/smoke, artifacts, and remaining tray/reminder/hotkey limits
- [`docs/reviews/2026-12-24-simplification-pass-v0.35-review.md`](docs/reviews/2026-12-24-simplification-pass-v0.35-review.md) - senior review of v0.35.0 code-growth simplification pass, shared offline helpers, lazy demo transport, bundle/test/artifact evidence, and limits
- [`docs/reviews/2026-12-24-undo-restore-feedback-v0.36-review.md`](docs/reviews/2026-12-24-undo-restore-feedback-v0.36-review.md) - senior review of v0.36.0 Undo restore feedback, failure retry, clearer empty hints, smokes, and artifacts
- [`docs/reviews/2026-12-24-hosted-offline-cache-v0.37-review.md`](docs/reviews/2026-12-24-hosted-offline-cache-v0.37-review.md) - senior review of v0.37.0 hosted offline cache + offline PWA writes, sync races, real server offline/reconnect smoke, artifacts, and limits
- [`docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md`](docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md) - senior review of v0.38.0 accessibility quick pass (targets, focus return, contrast, gate status, checkbox semantics, smokes, artifacts, and deferred human live session limits)
- [`docs/reviews/2026-12-25-node-22-lts-toolchain-v0.39-review.md`](docs/reviews/2026-12-25-node-22-lts-toolchain-v0.39-review.md) - senior review of v0.39.0 Node 22 LTS verification/pinning, clean npm ci, full check, identical bundle, smokes, and artifacts
- [`docs/reviews/2026-12-26-v1.1.0-assistive-and-updater-review.md`](docs/reviews/2026-12-26-v1.1.0-assistive-and-updater-review.md) - senior review of v1.1.0 desktop updater, release workflow/signing scaffold, accessibility hardening, tests, and smokes
- [`docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md`](docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md) - senior review of v1.0.0 project scheduling upgrades, schema v8 compatibility, tests, drag smokes, artifacts, and accepted known issues
- [`docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`](docs/reviews/2026-12-25-projects-timeline-v0.42-review.md) - senior review of v0.42.0 Projects/focused timeline, schema v7 compatibility, tests, smokes, artifacts, and limits
- [`docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md`](docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md) - senior review of v0.41.0 finite recurring routines, schema v6 compatibility, tests, smokes, and artifacts
- [`docs/reviews/2026-12-25-static-app-hub-v0.40-review.md`](docs/reviews/2026-12-25-static-app-hub-v0.40-review.md) - senior review of v0.40.0 static app hub, build/check/smoke evidence, artifacts, and owner deployment limits


- [`docs/reviews/2026-12-20-security-audit.md`](docs/reviews/2026-12-20-security-audit.md) — security audit of server/desktop/sync/Phone host/tags plus applied hardening fixes and residual risks

## License

Ularis is open source under the **MIT License** — see [`LICENSE`](LICENSE)
(`Copyright (c) 2026 Ularis contributors`). Anyone may use, copy, modify, merge,
publish, distribute, sublicense, and/or sell copies of the software with the
copyright and permission notice included; the software is provided “as is”
without warranty. License metadata is aligned in `package.json`, Cargo
workspace/member crates, and Tauri bundle metadata, and verified by
`npm run version:check`.

The owner confirmed open source on 2026-12-18 and adopted MIT in v0.20.0
(2026-12-21), is not pursuing trademark registration, and may host project pages
under **nottco** (Cloudflare website). Source code:
[github.com/OopsieLazy/ularis](https://github.com/OopsieLazy/ularis).
