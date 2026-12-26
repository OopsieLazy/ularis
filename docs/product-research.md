# Product, delegation, market, and static-hosting research

- **Date:** 2026-12-21 (research notes; no product code changed then; implementation status updated 2026-12-26 after v1.1.0)
- **Question:** research task delegation and simple Ularis improvements, assess
  whether Ularis is a full web app and whether there is a market/SaaS/donation
  model, and plan for hosting all apps from a simple static GitHub Pages /
  Cloudflare website.
- **Bottom line (updated v1.1.0):** Ularis is a complete **desktop app**, a
  signed-manifest desktop updater (Settings -> Check for updates, GitHub
  Releases latest.json, prompt before install; Rust-only plugin; portable stays
  manual), public tag release workflow, optional Windows Authenticode signing
  scaffold + cost research (docs/signing.md), and continued accessibility
  hardening (skip link, shortcut metadata, modal inert, prefers-contrast more,
  focus/status/error descriptions). v1.1.0 was tagged and published on GitHub
  Releases (Windows/Linux artifacts + signed updater manifest; updater secret
  configured); published Windows builds remain unsigned until the owner
  supplies an Authenticode certificate; human assistive-tech sessions are still
  deferred.
  complete **self-hosted web/PWA** when paired with its Rust server, and since
  v0.31.0 a **real static-host browser-local PWA** using IndexedDB (ADR 0019:
  lazy backend, schema-v8 JSON snapshot with lossless v7/v6/v5/v4 upgrade, validated
  backup/restore, explicit "Use this browser only"/`?local=1` selection, offline
  shell; no server or account needed). **v1.0.0** is the first stable release:
  fixes the v0.42 project limits with per-project working calendars (working
  weekdays default every day + non-working dates), FS/SS/FF/SF dependencies
  with 0-3650 working-day lag, parent date auto-span, critical path with
  Critical badges/arrow highlights, baseline save/update/clear + timeline bars,
  optional assignee + flat cost/currency total, and pointer drag move/resize
  with the accessible task table as keyboard path; schema/sync **v8** with
  lossless v7/v7/v7/v6/v5/v4 upgrades + `backup-v8.json`; original code/CSS/SVG, no
  runtime dependency/telemetry. Owner-accepted v1.0.0 known issues
  (`docs/known-issues.md`): Linux artifacts remain v0.24.0, human live
  assistive-tech sessions deferred, unsigned installers, owner ops, off-device/
  encrypted backup follow-ups. **v0.42.0** implemented initial Projects/focused
  timeline (ADR 0027), **v0.41.0** finite recurring routines (ADR 0026:
  optional inclusive end date + presets, Ended history cards, schema/sync v6
  with lossless v5/v4 upgrades).
  **v0.40.0** implemented the static app
  hub locally (ADR 0025): plain HTML/CSS at `hub/`, `npm run build:hub` outputs
  `hub/dist/` with hub at `/` and Ularis at `/ularis/` (canonical
  `https://apps.nottco.com/`; one Ularis card now, second app later; donations
  hidden behind config; 0 scripts/deps/remote requests; Chrome axe 0 desktop/
  mobile; demo/local links verified). Cloudflare Pages deployment/DNS and GitHub
  Release upload remain owner ops. **v0.39.0** verified and pinned the
  Node 22 LTS toolchain (Node 22.24.0 / npm 10.9.9; `engines.node >=22.12.0`;
  `.nvmrc`/`.node-version`; full check + Windows/hosted smokes and artifacts
  under Node 22; identical UI bundle; no app behavior change). **v0.38.0** completed the accessibility
  quick pass (ADR 0024): owner chose documented exception + alternatives for
  heatmap 10–24 px WCAG 2.2 2.5.8 (keep dense grid; keyboard/day-detail/Day
  alternatives); fixed 24 px weekday/Undo/routine-confirm targets, inline/
  routine/delete/Undo/modal focus returns, completed-title contrast, gate
  status/focus, Always on top checkbox semantics, Share preview role, and
  quick-add live announcement; live owner Narrator/keyboard session deferred to
  daytime and external/native assistive-tech sessions remain open. **v0.37.0** completed simple-improvement
  #8 for hosted phone/PWA mode: separate `ularis-hosted-cache` IndexedDB cache,
  local-first offline writes/reload, and sync via existing `/api/v1/sync`
  (ADR 0023); owner moved QR pairing to last. **v0.36.0** completed
  simple-improvement #4 (delete/Undo "Task restored." confirmation, retry on
  failure, clearer empty hints). **v0.35.0** was a code-growth simplification pass
  (shared offline backend helpers, lazy demo transport out of the initial
  bundle, dead/internal cleanup). **v0.34.0** added the desktop-only **Always on top** pin
  (ADR 0022) as the first slice of the reminder/tray/hotkey idea. **v0.33.0**
  delivered the recommended
  **lightweight "waiting on / delegated to" metadata and exports** (ADR 0021:
  optional 120-char `waitingOn` field, inline edit, open-row chip/filter,
  Markdown/HTML/CSV export, schema v5 with v4 backup/sync upgrade) instead of
  pivoting to team workspaces. Browser-local data is per browser profile/origin
  with no browser-to-server sync yet, so a static hub, optional browser sync,
  and browser-local backup guidance remain follow-ups. Static hosting is a
  great fit for a hub/landing page, docs, download links, and a persistent app
  link. For business model, stay **free MIT + donations** first, optionally add
  a paid hosted-sync convenience later; use **Cloudflare Pages** for the hub if
  commercial/SaaS ambitions exist, because GitHub Pages terms prohibit
  commercial SaaS/e-commerce while permitting donation links. Task delegation
  is a real but crowded market (Todoist/Asana/ClickUp and AI agents); optional
  **MCP/local API** for user-controlled AI delegation remains future.

## 1. What Ularis is today (is it a full web app?)

| Runtime | Storage / data | Works without a server? | Status |
| --- | --- | --- | --- |
| **Tauri desktop app** (Windows/Linux) | Local SQLite (`%APPDATA%\com.ularis.desktop\ularis.db` or `~/.local/share/com.ularis.desktop/ularis.db`) | Yes, fully offline | Complete v0.20.0; Windows portable/NSIS verified, Linux `.deb`/AppImage built + launch-smoke verified |
| **Self-hosted browser/PWA** | Same core Rust Axum server + SQLite; Bearer token auth; PWA shell | No for data (needs the server); PWA shell is installable, online-only for writes | Complete v0.20.0 self-hosted mode; desktop can also start the embedded phone server |
| **Pure static browser build** (e.g., GitHub Pages / Cloudflare Pages) | Browser-local IndexedDB (`ularis-browser` -> `kv` -> `snapshot`, canonical schema-v8 JSON snapshot, v7/v6/v5/v4 upgrade); lazy `browserLocalBackend`, remembered browser preference, `?local=1`/`?local=0`, **Browser only** badge, validated JSON backup/import; `?demo=1` stays lazy in-memory demo | Yes, fully offline in the browser profile (no Ularis server; clearing site data erases it unless backed up) | **Complete v0.31.0** (ADR 0019; real Chrome static + offline reload smoke passed; no browser-to-server sync yet) |

Evidence in code:
- `apps/ui/src/data/backend.ts`: Tauri -> `tauriBackend`; production browser
  -> `httpBackend` (same-origin API) when a server answers; `Root.tsx`
  lazy-imports `demoBackend` for Vite dev/`?demo=1` and
  `hostedOfflineBackend` for hosted HTTP mode (separate
  `ularis-hosted-cache` IndexedDB + debounced `POST /api/v1/sync`; direct
  HTTP fallback).
- `apps/ui/src/Root.tsx`: probes `/api/v1/health`; if unreachable reopens a
  saved hosted offline copy (`ularis.hostedCache=ready`) or shows a retry gate
  plus **Use this browser only**; `?local=1`/remembered preference lazy-imports
  `browserLocalBackend.ts` (IndexedDB `ularis-browser`) and mounts the app with
  a **Browser only** badge; protected servers show the token gate. Offline
  adapters share `backendHelpers.ts`.
- `apps/ui/vite.config.ts` already builds relative assets for subpath hosting,
  and the server supports unique `/ularis/` path deployment, so the **static
  shell itself** is deploy-friendly.

**Implication:** If the goal is "all my apps run from a static site", Ularis
now supports both:
1. **Static local-first PWA (implemented v0.31.0, ADR 0019; schema v8 since v1.0.0):** lazy
   browser-local IndexedDB backend implementing `TaskBackend`, schema-v8 JSON
   backup/import (v7/v6/v5/v4 stores upgrade), offline shell, explicit `?local=1`/"Use this browser only"
   selection; or
2. **Self-hosted backend (current model):** host the Rust server + SQLite
   somewhere (home PC/Tailscale/VPS/Cloudflare Tunnel) and point the static UI
   at it; or
3. **Cloudflare Workers + D1** backend later (new TypeScript API or WASM
   rewrite; not a drop-in for the Rust Axum/rusqlite server).

## 2. Static hosting goal: GitHub Pages + Cloudflare

### Platform constraints (checked 2026-12-21)

| | GitHub Pages (free) | Cloudflare Pages / Workers static assets (free) |
| --- | --- | --- |
| Server-side code | **None** (static files only) | Static assets only; optional Pages Functions/Workers (separate Workers quota) |
| Bandwidth / requests | Soft **100 GB/month**; rate limits possible (429) | Static assets **free and unlimited** requests/bandwidth |
| Builds / limits | Soft 10 builds/hour (except custom Actions workflow), 10-min timeout; published site **1 GB**; one user/org site + one site per repo | **500 builds/month**, 20-minute build timeout, **20,000 files/site**, **25 MiB/file**, 100 projects/account |
| Custom domain / HTTPS | Yes (commonly DNS via Cloudflare) | Yes (custom domains + HTTPS; Cloudflare DNS or external for Pages) |
| Terms | Showcase for personal/organizational projects; **not allowed** as free hosting for online business, e-commerce, or commercial SaaS; **donation buttons/crowdfunding links are permitted** | Commercial use allowed; static requests free/unlimited; Workers Free: 100,000 dynamic requests/day, 10 ms CPU/request; D1 Free: 5M rows read/day, 100k rows written/day, 5 GB storage, 10 DBs |
| Best for | Open-source project showcase, docs, demo, donations; no sensitive transactions | Hub/landing for all apps, commercial app if needed, static + optional serverless API |

Practical notes:
- **Binaries do not belong on Pages**: the v0.20.0 AppImage is ~85 MB (over
  Cloudflare Pages' 25 MiB/file limit) and GitHub Pages has site/repo limits and
  no LFS serving. Use **GitHub Releases** (or Cloudflare R2/object storage) for
  Windows/Linux downloads and point the static hub at those links.
- GitHub Pages `nottco.github.io` / `github.io` is fine for open-source project
  pages with a donation link; if any app becomes a paid SaaS or storefront, move
  that app to **Cloudflare Pages/Workers** (or self-hosted billing) rather than
  violating GitHub's terms.
- Cloudflare recommends **Workers with static assets** for new projects; Pages
  still works and has simpler Git-connected static deployment. Either way, a
  pure static hub can be one small site at e.g. `apps.nottco.com` with
  `/ularis/` paths (Ularis UI already supports relative subpath builds).
- GitHub Pages + Cloudflare DNS/proxy works for a custom domain and TLS/CDN,
  but Cloudflare's proxy does not change GitHub's acceptable-use terms.
- Ularis's `npm run build:ui` output is tiny (~100 KB gzip JS + ~7.5 KB CSS +
  PWA assets), easily within static limits; data persistence is solved by
  browser-local IndexedDB (v0.31.0) and remaining static-hub needs are binary
  downloads (GitHub Releases) and actual hub deployment, not size.

### Recommended static-app hub strategy

1. **Hub site (static):** one landing page listing apps with cards, screenshots,
   status, docs, Download links (GitHub Releases), demo links, and donation
   links. Put it on **Cloudflare Pages** (commercial-safe, unlimited static
   requests) and optionally mirror/marketing on GitHub Pages. Use subdomains or
   unique paths per app; keep each app's built assets relative so `/ularis/`
   works behind a path or stripped proxy.
2. **Per-app static demos and browser-local app:** deploy `apps/ui/dist` with
   `?demo=1` for the clearly labelled in-memory **"Demo · not saved"** preview,
   and link `?local=1` for the real persistent **Browser only** mode (no
   server; data stays in that browser profile, with JSON backups in Settings ->
   Backup).
3. **Real static PWA (implemented v0.31.0, ADR 0019; schema v8 since v1.0.0):** `browserLocalBackend`
   implements `TaskBackend` with a lazy-loaded 7.14 KB gzip chunk (+ shared 4.18 KB `projectHelpers` chunk) storing a
   canonical schema-v8 snapshot in IndexedDB (v7/v6/v5/v4 stores upgrade); Settings -> Backup JSON
   export/import validates before replacing data; service-worker shell gives
   offline reloads; `?local=1`/"Use this browser only" selects it and
   `?local=0` clears the remembered preference. **v0.40.0** added the static
   hub source/build/checks locally (ADR 0025, `docs/hub.md`); Cloudflare
   deployment/DNS remains owner ops. Still future: optional "connect to
   self-hosted server" browser sync and off-device/encrypted backups.
4. **Optional hosted sync/SaaS (only after validation):** Cloudflare Workers +
   D1 (or Durable Objects for per-user SQLite/sync) + real accounts (email/OAuth
   /passkeys) + Stripe; this is a separate product/infra step, not needed for a
   static app. Keep the Rust server/self-host option as the privacy-first path.
5. **App releases:** publish Windows portable zips/NSIS and Linux `.deb`/
   AppImage as **GitHub Release assets**; link from the static hub; add SHA-256
   checksums alongside (hashes already generated locally).

## 3. Task delegation research

"Task delegation" splits into two different markets in 2026:

### A. Human delegation (teams/family)

Common feature set in mature tools:
- **Assignee on a task/project**, shared projects/workspaces, invites/guests,
  roles and permissions, comments + file attachments, activity/audit views,
  notifications (email/push), due dates/deadlines, workload/people views.
- **Todoist** is the clearest benchmark: shared projects allow task assignment;
  team projects/Business add team workspace, roles/permissions, project
  folders, activity, people tab; one assignee per task ("directly responsible
  individual" design), workaround is sub-tasks/duplicates; a free team exists
  with lower limits; Business is **$8/user/month billed yearly** ($10 monthly),
  Pro $5/mo yearly ($7 monthly). Shared projects are available on free plans
  with limits, while team collaboration is built for Business.
- **Asana / ClickUp / Trello / Microsoft Planner** occupy full team project
  management with boards, timelines, dependencies, automations, AI teammates/
  agents; **Motion/Sunsama/Akiflow/Reclaim** focus on personal calendar/task
  scheduling ($12–34/mo, mostly no free tier).
- **Family/spouse delegation** is usually simpler: shared list, "assigned to",
  comment/nudge, recurring chores; privacy/local-first apps often stop at
  export/share because invites and notifications require accounts + hosting.

For Ularis, full multi-user delegation would require a major product pivot:
accounts/identity, shared workspaces/permissions, notification delivery,
conflict handling, abuse/moderation, and a hosted backend. That is a different
market from local-first single-user momentum and would compete head-on with
Todoist/Asana. **Not recommended for v1.**

### B. AI delegation / agentic task handoff (2026 trend)

- Surveys in 2026 report growing delegation of work to AI: Epoch AI (Aug 2026)
  found **1 in 5 employed adults** delegates at least one task previously
  handed to a coworker/contractor to AI; Cominty (Sep 2026) observed the share
  of sessions with end-to-end AI-completed tasks rise from **4.6% (Jul 2025)
  to 29% (Jul 2026)**; Asana/G2 describe "AI teammates"/agents and note tool
  switching/coordination as a bottleneck; commentary on to-do apps argues the
  list splits into "things only I can do" vs an "agent queue" and that MCP
  (Model Context Protocol) lets external assistants read/act on task data.
- Product patterns: AI capture/breakdown (Todoist Ramble/AI capture, Goblin
  Tools task breakdown), AI scheduling (Motion/Reclaim/Akiflow), AI teammates
  inside workspaces (Asana, ClickUp, Notion), voice/Siri integration (Things),
  MCP integrations (Fantastical/Raindrop/Drafts and others).
- Risks: privacy (tasks/notes are sensitive), cost/API keys, reliability,
  prompt-injection/tool-permission risk, maintenance burden, and hard-to-test
  output. A local-first app should keep AI **optional, user-configured, and
  out-of-band** rather than embedding a vendor model.

### Recommended delegation features for Ularis (incremental)

1. **Delegation-lite metadata (no backend):** add optional task fields for
   `delegatedTo` (free-text name/contact) and `waitingSince`/`waitingOn`
   status; show a small "Waiting on..." chip in Today/past day rows, a filter
   section ("Waiting on others"), and include it in exports/backups. It fits
   the existing task schema/sync (schema migration + sync schemaVersion bump +
   sync/API/desktop tests) and requires no accounts. Could be named
   "Delegated / Waiting on" rather than team assignment.
2. **Share/export handoff packet:** one-click copy/export of a task/day or a
   chosen list as Markdown/text ("Handoff for Alex") from the existing export
   builders; optionally a `mailto:`/clipboard button. For physical workflows, a
   day-tag QR can already open a day on the owner's server; add a read-only
   "today handoff" print view if useful.
3. **Local API / MCP for user-controlled agents (later, optional):** expose the
   existing token-protected `/api/v1` (already has tasks/notes/routines/day
   tags/sync) through a small documented MCP server or CLI wrapper so a user's
   own AI assistant can read/create/complete tasks with explicit scopes/approval.
   This is a differentiator for technical/local-first users without building a
   hosted AI service or touching the UI bundle budget. Add a "Done by agent"
   provenance note/field if agent writes are enabled; never ship API keys.
4. **Only if validated: team sharing.** If real users repeatedly ask for
   multi-person assignment, consider a minimal shared-list mode backed by a
   hosted server (invite link + per-list token, no full team admin) rather than
   building a Todoist clone. Keep self-host + MIT free; hosted collaboration
   could be the paid tier later.

## 4. Simple ways to improve the app (high value, low/medium effort)

Prioritized for Ularis's calm/ADHD-friendly/local-first positioning:

| Priority | Idea | Why it helps | Effort/notes |
| --- | --- | --- | --- |
| 1 | **Browser-local static PWA backend + JSON backup/import** - **done v0.31.0; schema v6 v0.41.0; schema v7 v0.42.0; schema v8 v1.0.0** | Unlocks GitHub Pages/Cloudflare static hosting as a real full web app; protects data; enables static demo -> usable app | Done: lazy `browserLocalBackend` (4.57 KB gzip + 1.10 KB shared `backendHelpers`), IndexedDB schema-v5 snapshot store (v4 upgrade), `?local=1`/remembered choice + unreachable **Use this browser only**, **Browser only** badge, validated JSON backup/restore, real Chrome static/offline smoke (axe 0 violations; v0.33 adds 171 UI/18 files); browser-to-server sync/off-device backup remain future |
| 2 | **Task notes editor UI** — **done v0.22.0** | Notes already exist in core/schema/export; inline title+notes form closes the gap | Done: Today one-off edit form now has title + optional multi-line Task notes (4,000 chars), saved/cleared with title, tests added |
| 3 | **Daily reminder / local notification + tray / always-on-top / quick-add hotkey** - **always-on-top done v0.34.0** | ADHD momentum depends on showing up; a compact always-visible widget + reminder increases daily retention; Tauri-side (Rust), low JS budget impact | Done: desktop Settings **Always on top** Off/On pin (ADR 0022, `ularis.alwaysOnTop` localStorage, two core window permissions, no new dependency; 176 UI/19 tests, release WebView2 smoke). Remaining: daily reminder notification, tray/minimize-to-tray, global quick-add hotkey (new Tauri plugins/owner platform decisions; respect quiet defaults, user opt-in) |
| 4 | **Undo delete / restore toast + clearer empty/first-run hints** — **done v0.36.0** | Delete safety and onboarding clarity; small UX confidence wins | Done: 4 s "Task restored." `role="status"` confirmation after Undo, restore-failure retry keeps/restarts Undo bar + sanitized alert, clearer Today/day-detail empty copy; 180 UI/19 + Chrome static/WebView2 smokes axe 0; no schema/dependency change |
| 6 | **"Waiting on / delegated to" chip + filter** - **done v0.33.0** | Adds delegation-lite value without a backend; natural for household/freelance/school tasks | Done: optional 120-char `waitingOn` (ADR 0021), inline edit input, open-row chip, `Waiting on others (N)` filter, Markdown/HTML/CSV exports, schema v5 migration 0005 with v4 backup/sync/browser-local upgrade, live release WebView2 smoke/axe 0; 171 UI/18 + 79 core + 4 backup-compat tests |
| 7 | **Keyboard shortcuts/help** (`N` focus quick-add, `T` today, `1/2` views, `Esc` close, `?` shortcut sheet) — **done v0.24.0** | Power-user speed; tiny code | Done: global shortcuts + lazy sheet (0.80 KB), input/dialog guards, Settings item; tested + CDP verified |
| 8 | **Offline phone writes / local-first PWA** — **done v0.37.0** | Static browser-local mode is persistent/offline (v0.31.0, ADR 0019); hosted phone PWA now works offline too | Done: hosted `ularis-hosted-cache` IndexedDB snapshot, local-first mutations/reload, debounced `POST /api/v1/sync` merge with in-flight guard, offline reopen/direct-HTTP fallback, status badge/live refresh (ADR 0023; real server offline/reconnect smoke; 188 UI/20 tests). Static `?local=1` arbitrary-server sync/off-device backups remain future |
| 9 | **Recurring-routine schedule editing/moving** - weekday schedule editing **done v0.28.0** | Weekdays are now editable on active routine cards (inline picker, core/Tauri/HTTP/demo, no schema bump); routine occurrences still cannot be moved individually | Done: v0.28.0 card Edit schedule, open-occurrence cleanup/today materialization, no migration; per-occurrence moving remains future |
| 10 | **Rolling local backups + corrupt-DB guidance** - desktop **done v0.25.0**, server scheduled JSON backups + recovery guidance **done v0.29.0** | Server data safety; automatic scheduled JSON snapshot at startup + interval with retention | Server: opt-in `ULARIS_BACKUP_DIR` + interval/keep env, schema-v5 snapshots (v4 restore), private atomic writes, canonical pruning, `docs/hosting.md` ?7 recovery; remaining off-machine/encrypted copies + restore drills |
| 11 | **Shareable progress card (year heatmap image/SVG/HTML business card)** — **done v0.21.0** | Low-cost organic growth for ADHD/productivity communities; no server needed; can be hosted as a static page or shared as an image | Done: `Settings -> Share card`, original widget layout, optional name/tagline/link, privacy-safe totals/heatmap only; lazy 3.86 KB gzip |
| 12 | **Performance + accessibility evidence pass** - **done v0.30.0** | M6 budgets measured/documented; live axe-core found and fixed Settings menu WCAG 2.1 label-in-name violation; startup/bundle/server-RSS/toggle pass; owner revised desktop idle-memory budget to <=350 MB working set / <=250 MB private commit (ADR 0018), measured 334.3 / 187.4 MB passes | Done: `docs/performance-a11y-evidence.md`, 163 UI/17 tests after v0.31.0, live axe 0 violations across six states + browser-local Chrome smoke; native screen-reader pass/manual contrast, Linux desktop memory, and owner-added **Disability accessibility pass** remain |
| 13 | **Disability accessibility pass** - **assisted/automated v0.32.0 + quick pass v0.38.0 + v1.1.0 accessibility hardening done; owner live Narrator/keyboard session deferred to daytime + external human/native assistive-tech portion remains** | Move beyond automated axe/live checks to lived disability experience: avoid shipping barriers for screen-reader, keyboard/switch, voice-control, low-vision, motor, cognitive/ADHD, and reduced-motion users | Done v0.32.0 (ADR 0020: modal focus/Escape/trap/restore, forced colors, 24 px non-heatmap targets, AX 384/0 empty names, reflow/reduced-motion, axe 0) + v0.38.0 (ADR 0024: owner chose documented exception + alternatives for heatmap 10–24 px 2.5.8; fixed weekday/Undo/routine-confirm targets, completed-title contrast, inline/routine/delete/Undo/modal focus return, gate status/focus/describedby, Always on top menuitemcheckbox, Share preview role=img, quick-add live announcement; 195 UI/21, live Chrome audit 0 target failures/0 axe, static/WebView2/hosted smokes; evidence `docs/disability-accessibility-pass.md`). Remaining: owner live Narrator/keyboard session (day deferred/audio confirmed), real disabled participants, NVDA/JAWS/Narrator full session/VoiceOver/TalkBack, switch/voice/phone hardware |
| 9b | **Finite recurring tasks (`endDate` + Repeat presets)** — **done v0.41.0** | Makes short plans like "record a new video every day for a week" simple without losing routine history/consistency | Done (ADR 0026): optional inclusive end date, Ongoing/1 week/2 weeks/1 month/Custom UI, Ended read-only cards, core/server/desktop/browser/demo parity, schema/sync v6 with v5/v4 upgrades + `backup-v6.json`; 200 UI/21 + 82 core + 5 backup-compat + 24 server tests, browser/WebView2/hosted smokes, artifacts/PID 18172 |
| 9c | **Projects + focused Gantt-style timeline** — **done v1.0.0 (ADR 0027 + 0028)** | Larger tasks split into one subtask level with start/end bars, milestones, progress, working calendar days, typed FS/SS/FF/SF dependencies + lag, baseline, critical path, lightweight assignee/cost, drag move/resize, accessible table/list; solo/local-first, no resources leveling/rates/reports | Done: migration 0007/0008 + schema/sync v8, working weekdays/non-working dates, parent date auto-span, critical path, baselines, assignee/flat cost/currency total, pointer drag + table editor, original SVG timeline, Tauri/HTTP/browser-local/demo/hosted parity, backup-v8 fixture, research `docs/projects.md`; 215 UI/22 + 94 core + 8 backup-compat + 25 server tests, smokes axe 0, artifacts/PID 27684. Accepted limits in `docs/known-issues.md` (no drag connectors/negative lag/working hours/resource leveling/rates/multiple baselines; Linux v0.24, human sessions, unsigned installers, owner ops). |
| **Last** | **QR pairing for Sync/Phone** — **decision moved to last by owner 2026-12-24** | Typing URL+64-char token on a phone is the biggest setup friction; QR code renderer already exists | Deferred to last per owner (2026-12-24); when revisited, token in QR must still be opt-in/short-lived and never leak in logs/history |

Other small polish ideas: clearer "Add task" placeholder for today vs future
date, task-note preview in day panel, bulk-complete on past days, local
theme/density options (only if budget allows), copy-day-as-Markdown, and a
proper first-run welcome/explanation of the heatmap + Settings menu.

## 5. Market and business model

### Market signals (with caveats)

- Public estimates for "task management software" vary widely due to scope:
  ~**$4.5B in 2026** (Grand View, via SelfManager summary), ~**$5.87B**
  (Business Research Company), ~**$6.5B** (CompareMarketResearch) and
  ~**$1.44B** (Mordor). Treat as context, not a TAM promise.
- "ADHD apps" estimates also vary by definition: Grand View says ~**$1.9B in
  2025 -> $2.2B in 2026**; Clarivant says ~**$235.7M in 2025**; Dataintelo/
  GrowthMarketReports give ~**$0.5–1.05B** for ADHD time-management apps.
  Definitions include clinical/digital therapeutics, coaching, and broad
  productivity; consumer task/habit apps are a subset.
- Consumer pricing snapshot (checked Dec 2026): Todoist free/Pro $5-7/mo/
  Business $8-10/user/mo; TickTick ~$49.99/yr; Sunsama $17-22/mo; Akiflow
  $19-34/mo; Motion $19+/seat/mo; Reclaim from $12/seat/mo; Amazing Marvin
  ~$96/yr; Lunatask ~$8/mo; Things paid on Apple platforms. Free alternatives
  (Apple Reminders, Google Tasks, Microsoft To Do, open-source projects) are
  strong.
- What this means: **there is a market, but it is crowded and
  price-sensitive**. Winning as a solo open-source project comes from a sharp
  niche + distribution/community, not matching Todoist features. Ularis's
  credible differentiators: calm/ADHD-friendly contribution heatmap tied to
  routines, tiny fast local-first desktop widget, privacy/no account/self-host,
  MIT source, physical QR/NFC day tags (tactile/fridge/desk workflow), and
  one-off task transfer. Its weakness as a business: single-player scope
  (no collaboration/accounts), limited integrations/reminders, and no built-in
  growth loop yet.

### Business model options

| Option | Pros | Cons / risks | Fit for Ularis |
| --- | --- | --- | --- |
| **Free MIT + donations** (GitHub Sponsors, Ko-fi, Open Collective, Liberapay; optional Polar) | Aligns with owner's open-source goal; zero billing/support obligations; GitHub Pages permits donation buttons/crowdfunding links; low risk | Likely small, unpredictable revenue; requires audience/community; no funding for hosting/signing unless sponsored | **Recommended first** |
| **Paid convenience / hosted sync** (open-core: free desktop/self-host; optional hosted sync/backups/accounts, e.g. $3–5/mo or $30–40/yr) | Recurring revenue; sync is the natural paid service; MIT permits charging for hosted service; Cloudflare Workers/D1 keeps infra cheap at small scale | Auth/security/billing/privacy/GDPR/support/uptime; competes with cheap/free sync; requires backend rewrite or hosted Rust; do not run commercial SaaS on GitHub Pages | Later, only after retention/demand validation |
| **One-time purchase / paid binaries / store listings** (source stays MIT, sell signed builds/auto-update/installers or App Store convenience) | Familiar desktop app model; no subscription fatigue | Users can build free from source; signing/store fees; support/updates; harder to enforce with MIT | Optional secondary |
| **Sponsorships/grants/consulting** | Could fund specific features or accessibility/ADHD pilots | Not scalable/predictable; needs outreach | Possible alongside donations |

**Recommendation:** launch as **free MIT + donation links** with an honest
"support development" link; keep all core features free and local-first; do not
build a SaaS until there is evidence people want hosted sync/accounts. If a
paid hosted tier is ever added, keep self-hosting free and separate the hosted
service/terms clearly; host it on **Cloudflare Workers + D1/DO** (not GitHub
Pages) and consider Stripe/Paddle/Lemon Squeezy for billing. Use a static hub
on Cloudflare Pages (commercial-friendly) and mirror docs/project showcase on
GitHub Pages if desired.

## 6. Suggested next steps (small, shippable chunks)

1. **Static hub skeleton (Cloudflare Pages / Workers static assets):** landing
   page with app list, Ularis screenshots, live persistent `?local=1` app link,
   `?demo=1` demo link, GitHub Release download links, docs, license, donation
   links. No backend; test custom domain + `/ularis/` subpath. (Can be a
   separate repo or `site/` folder; keep out of app bundle.)
2. **Browser-local PWA (done v0.31.0, ADR 0019; schema v5 v0.33.0):** lazy IndexedDB
   `TaskBackend` with schema-v8 snapshot/validation (v7/v6/v5/v4 upgrade), Settings -> Backup
   export/import, explicit `?local=1`/"Use this browser only" selection,
   Browser only badge, offline shell + real Chrome reload/offline/axe smoke
   passed. Future follow-ups: optional browser-to-server sync, browser-local
   restore-drill docs, and hub deployment.
3. **Delegation-lite + polish batch:** `waitingOn` chip/filter **done v0.33.0
   (ADR 0021)**; desktop Always on top pin **done v0.34.0 (ADR 0022)**; remaining
   daily reminders/tray/global quick-add hotkey (plugins/owner decisions), QR
   sync pairing (opt-in/one-time), task-history import options, and further
   handoff/export polish.
4. **M6/v1 accessibility + audit:** measurement/evidence + automated axe/menu
   fix done v0.30.0 (`docs/performance-a11y-evidence.md`); desktop idle-memory
   budget revised by owner (ADR 0018, passes); **Disability accessibility pass**
   assisted/automated portion + fixes done v0.32.0
   (`docs/disability-accessibility-pass.md`); remaining human disabled-user/
   native screen-reader/switch/voice session, heatmap 10-24 px target-size
   owner decision, Linux desktop memory/compositor/clean-VM checks, final v1
   known-issues/tag.
5. **Promotion/growth loop:** shareable year progress card (privacy-safe) +
   README/GitHub Pages/Cloudflare hub; collect feedback before considering any
   hosted SaaS tier. M4.5 physical hardware remains deferred until owner funds.

## 7. Can Ularis compete with Todoist? Drawbacks and realistic wedge

**Short answer:** not head-on as a full Todoist replacement today, but yes as a
focused alternative for a specific kind of user. Todoist has 10+ years of
distribution, native apps, teams, reminders, integrations, calendar/AI features,
instant multi-device sync, localization, support, and a generous free tier. A
solo open-source app cannot match that checklist quickly, and trying to clone it
usually produces a worse Todoist.

**Current Ularis draw-backs vs Todoist (honest list):**
- **No accounts/multiplayer:** single-user only; no shared projects, assignees,
  comments, notifications, roles, or team admin. Sync uses a shared token and a
  self-hosted server (Tailscale/VPN/HTTPS recommended), not a one-click cloud
  login.
- **No native iOS/Android apps:** phone use is an installable PWA served by your
  server (hosted PWA remains online-only for writes; no server sync queue yet),
  or a static browser-local PWA (v0.31.0, data in that browser profile only).
- **Task features are intentionally small:** no priorities, labels/tags
  (beyond physical day tags), subtasks, dependencies, custom filters, search
  UI, calendar/time-blocking, deadlines, or natural-language quick-add yet.
- **Few reminders/notifications:** no push/local reminders or daily planning
  notifications yet; Todoist has reminders, calendar layouts, and AI capture.
- **No Todoist/CSV import yet; backup/restore now exists:** exports include
  Markdown/HTML; JSON backup/restore exists since v0.23.0 and automatic rolling
  desktop backups since v0.25.0, but Todoist/CSV import, templates, integrations,
  and account sync are still absent compared with Todoist.
- **Onboarding/distribution/support:** no brand, docs site, community, support
  team, localization, app-store presence, signed auto-updating builds, or
  marketing budget; docs currently assume building/running locally or
  self-hosting.
- **Static/browser-local limits:** static PWA now works (v0.31.0) with
  IndexedDB + JSON backup/import, but data is per browser profile/origin (no
  browser-to-server sync/off-device automatic backup yet; clearing site data
  erases it unless backed up).
- **Review/QA surface:** fewer devices/OS versions tested; Linux real-compositor
  and clean-VM checks still pending; Windows NSIS is unsigned; assisted/
  automated Disability accessibility pass fixes landed v0.32.0, but a human
  disabled-user/native screen-reader session remains; schema v5 helpers keep
  v4 backups restoring while old v0.32 sync peers must update; tray/reminders/
  global hotkey still need new plugin/owner decisions.

**Where Ularis can win (the wedge):**
1. **Calm, ADHD-friendly daily consistency** — the heatmap is the hero, one
   obvious quick-add, gentle gamification, no project-management clutter.
2. **Local-first + privacy + open source (MIT)** — no account, no telemetry,
   works offline, self-host or use desktop only, data is a SQLite file you own.
3. **Tiny desktop widget experience** — frameless rounded widget, Large/Compact
   modes, remembered layout; Todoist is a full app/web service, not a calm
   always-there widget.
4. **Physical day tags (QR/NFC) + transferable one-off tasks** — fridge/desk
   calendar workflow that no mainstream to-do app does well; great demo hook.
5. **Transparently funded/no lock-in** — free MIT + self-host, optional hosted
   sync later instead of required subscription.

**Strategy:** don't chase Todoist feature parity. Nail the daily loop, add
switching-cost reducers (Todoist/CSV import, JSON backup/restore, reminders,
fast quick capture), own the physical/ADHD/local-first story, and make the web
version static-hostable. Compete only for users who value calm/privacy/tactile
workflows over team collaboration and integrations.

| Dimension | Todoist today | Ularis today | What to close first |
| --- | --- | --- | --- |
| Capture + lists | Excellent, mature, cross-platform | Good, calm, desktop-first | Notes editor, reminders, keyboard shortcuts, import |
| Sync/accounts | Cloud, instant, teams | Self-hosted token sync, single-user | Static PWA local mode + easy backup/restore; optional hosted sync later |
| Mobile | Native iOS/Android apps | Installable PWA (online-only writes) | Offline phone writes / local browser store |
| Planning | Dates, priorities, labels, filters, calendar, AI capture | Dates/routines/heatmap, no priorities/labels/subtasks/search UI | Lightweight labels/priorities only if users ask; avoid clutter |
| Teams | Shared projects, assignees, comments, Business plan | None (delegation-lite backlog only) | Do not build until validated; keep individual wedge |
| Pricing | Free; Pro $5-7/mo; Business $8-10/user/mo | Free MIT + donations | Stay free/donation-funded first |

## 8. Recommended model to begin + getting the word out

**Recommended model to begin:** **free MIT desktop/self-host + donations**
(GitHub Sponsors, Ko-fi, Open Collective/Liberapay; optional Polar). Keep all core
features free, no telemetry, no paywalled local data. Add a small static hub with
download links, demo card, and donation button. Do not start a SaaS: validate
demand first (issues, downloads, donations, retention, people asking for
accounts/sync). If hosted sync becomes a paid convenience later, keep desktop +
self-host + export free and host the paid service on Cloudflare Workers/D1 (not
GitHub Pages), with clear privacy/terms, real auth, and billing.

**Getting the word out — step-by-step procedure:**
1. **Prepare the assets (1 week):** clean README with 3 screenshots + short
   60-90s demo video/GIF; static hub page on Cloudflare Pages with app cards,
   `?demo=1` link, GitHub Releases downloads, docs, MIT license, and donation
   link; downloadable Windows portable/NSIS + Linux `.deb`/AppImage with SHA-256
   checksums; GitHub Issues/Discussions + `CONTRIBUTING`/security note; 2-3 short
   user stories ("fridge QR opens today's tasks, no account", "tiny desktop
   widget for ADHD momentum", "own your SQLite data").
2. **Seed the open-source project:** add GitHub topics (`adhd`, `productivity`,
   `local-first`, `habit-tracker`, `tauri`, `self-hosted`, `privacy`),
   pinned README, release page, and clear screenshots; submit to relevant
   awesome lists/self-hosted directories and product directories (e.g.,
   awesome-selfhosted, PrivacyTools/Local-first lists, AlternativeTo) following
   each community's rules.
3. **Soft launch in friendly communities:** share the build + story (not
   spam) in ADHD/productivity/self-hosted/open-source spaces — e.g. Reddit
   r/ADHD, r/productivity, r/selfhosted, r/opensource, r/ADHD_Programmers,
   local-first/Indie Hackers communities, Tauri Discord/showcase, Rust/React
   communities; ask for specific feedback and answer every comment. Use a
   personal demo video showing the physical QR/NFC workflow and share card as
   the hook.
4. **Launch wider (after feedback fixes):** Show HN (Hacker News Show HN),
   Product Hunt, Lobsters, Indie Hackers, Mastodon/Bluesky/X threads, relevant
   Discord/Matrix groups, and short-form video (TikTok/YouTube Shorts/Reels)
   showing the fridge/desk QR workflow + calm score card. Post once per channel
   and avoid vote solicitation/spam; disclose it is open source + donation
   funded.
5. **Sustain with content/feedback loops:** publish short devlogs/comparisons
   ("local-first ADHD task tracker", "why physical day tags", "Ularis vs Todoist
   for a calm single-user workflow", "self-host Ularis on Tailscale"), add the
   shareable progress card CTA so users post their cards with a link; monthly
   release notes; ask ADHD creators/reviewers for honest demos; keep a public
   roadmap and issue triage.
6. **Measure and iterate:** track static-hub visits, demo opens, GitHub stars,
   release downloads, issues/feedback themes, retention/return use, and donation
   conversions; double down on the channel that brings engaged users; only
   consider a paid hosted sync tier if repeated demand is visible.

**OpenCode agent integration plan:** recorded as a future roadmap item in
`docs/roadmap.md` (Phase 0 local `/api/v1` recipe, Phase 1 tiny local MCP
adapter with allowlisted `#agent` tasks/notes/complete only, Phase 2 optional
task flags/approval/audit; no hosted LLM keys or arbitrary execution in Ularis).

## Sources (accessed 2026-12-21 / 2026-12-22 UTC)

- Todoist help, "Work with others in Todoist" and "Teams FAQ":
  <https://www.todoist.com/help/account-and-billing/teams/work-with-others-in-todoist-WOpFVjup7>,
  <https://www.todoist.com/help/account-and-billing/teams/teams-faq-lQhBHo0y6>;
  pricing: <https://www.todoist.com/pricing>
- Grand View Research, ADHD Apps Market Report 2026-2033:
  <https://www.grandviewresearch.com/industry-analysis/adhd-apps-market-report>
- SelfManager.ai, "AI Task Manager App Market (2026)" (summarizes Grand View,
  Business Research Company, Mordor estimates):
  <https://selfmanager.ai/articles/ai-task-manager-app-market>
- CompareMarketResearch, Task Management Software Market 2026-2036:
  <https://www.comparemarketresearch.com/markets/task-management-software-market>
- Bitsapp, "Sunsama, Motion and Akiflow pricing in 2026" (checked 2026-12-17):
  <https://bitsapp.co/guides/sunsama-motion-akiflow-pricing>
- Toki, "Best ADHD apps in 2026" (pricing snapshot, checked 2026-12-02):
  <https://toki.com/guides/best-adhd-apps>
- Epoch AI, "One in five workers delegate work to AI" (2026-08-06):
  <https://epoch.ai/publications/one-in-five-workers-delegate-work-to-ai>
- Cominty, "Agentic AI at work: observations from 500 professionals"
  (2026-09-29): <https://www.cominty.ai/blog/agentic-ai-becomes-part-of-everyday-work>
- SelfManager.ai, "Where Is the Productivity App Space Going After Years of
  ChatGPT and AI Tools?" (2026-04-08):
  <https://selfmanager.ai/articles/where-is-the-productivity-app-space-going-after-years-of-chatgpt-and-ai-tools>
- G2, "AI Productivity Bots in 2026" (2026-10-30):
  <https://research.g2.com/insights/ai-productivity-bots>
- Asana, "2026 AI agents at work" / Claude "2026 state of AI agents" report:
  <https://asana.com/inside-asana/ai-agents-at-work-2026-builder-shifts>,
  <https://claude.com/resources/guides/the-2026-state-of-ai-agents-report/research-insights-part-i-the-current-landscape>
- 0xkomy, "The Future of To-Do Apps in the Age of AI" (2026-11-10; commentary):
  <https://0xkomy.com/the-future-of-to-do-apps-in-the-age-of-ai/>
- GitHub Docs, "GitHub Terms for Additional Products and Features - Pages",
  "GitHub Pages limits":
  <https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features>,
  <https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits>
- Cloudflare docs, Pages pricing/Functions, Pages limits, Workers pricing, D1
  pricing/limits:
  <https://developers.cloudflare.com/pages/platform/functions/pricing>,
  <https://developers.cloudflare.com/pages/platform/limits/>,
  <https://developers.cloudflare.com/workers/platform/pricing/>,
  <https://developers.cloudflare.com/d1/platform/limits/>,
  <https://developers.cloudflare.com/d1/platform/pricing/>
- Free VPS Lab, "Free static hosting compared 2026" (secondary comparison):
  <http://freevpslab.com/posts/free-static-hosting-compared-2026/>
