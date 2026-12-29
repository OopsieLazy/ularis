# Roadmap

> **Status:** Approved v0.2 by the owner on 2026-12-18 (prompt: "1. approved
> ... 4. should be a priority for daily use early on, but decide as the build
> needs. 5. opensource. Continue."). Only the owner can approve, reorder,
> remove, or add milestones; the agent may propose changes.
>
> Owner-directed revision in v0.2: **Sync moved up from M5 to M4** so desktop
> and phone can share daily-use data soon after the hosted web/PWA exists.
> Packaging and hardening shift to M5 and M6. The M1 right-hand task panel was
> also approved (see ADR 0002).
>
> Owner-directed addition in v0.5 (2026-12-18 prompt): **adaptive GitHub-like
> heat scaling** and a **Tasks tab with per-task consistency grids** were added
> as M2.5 and completed alongside M3 (ADR 0004). The owner's prompt approved
> both features directly; M3's scope was otherwise unchanged.
>
> Owner-directed addition in v0.6 (2026-12-19 prompt): **auto-fit Large heatmap
> + Large/Compact size toggle** was added as M3.5 (ADR 0006). The owner chose
> auto-fit square cells to fill the white heatmap card width and a separate
> Large/Compact toggle where Compact hides the panel and shrinks the desktop
> window to the heatmap-only 820 × 304 size while Large restores the prior
> window/panel state.
>
> Owner-directed addition in v0.7 (2026-12-19 prompt): **persist the layout
> state** (Large/Compact + Today panel open/closed across relaunches; ADR 0007)
> and **custom rounded desktop widget window frame** (frameless transparent
> rounded card, custom window controls, card border; ADR 0008) were added as
> M3.6. Layout persistence was committed first (`9495760`) and the visual
> desktop-frame experiment committed separately afterward (`4b356d7`) so the
> frame can be reverted without losing remembered layout state.
>
> Owner follow-up in v0.8 (2026-12-19 prompt): removed the separate title rail
> and punch-out notches; the existing app header is now the draggable title row
> with the Minimize / Maximize↔Restore / Close pill integrated on the same line
> as the other top buttons (same spacing/styling; logo left, buttons right),
> keeping the rounded card/inset hairline/shadow styling. Removed title-rail
> height shrinks logical windows to **1164×444** Large / **844×328** Compact
> (min 384×324) while preserving 1140×420/820×304 content geometry. Committed at
> `b35e7b6`; ADR 0008 amended with history.
>
> Owner UI follow-up in v0.9 (2026-12-19 prompt): removed the header tagline
> ("Small wins, one square at a time.") so the brand is just the logo mark +
> single-line "Ularis" title, vertically centered beside the logo; no layout,
> data, or behavior changes. Refreshed docs screenshots and handoff.
>
> Owner-directed v0.10 (2026-12-19 prompt): requested day-specific scheduling
> (tasks shown only on scheduled days, with weekday routines + future one-off
> tasks and an optional heatmap colour/gradient), task/day note export via click
> (no OS drag-out needed; right-click optional), and a full-year downloadable
> overview showing heatmap/data/notes/tasks. Recommended plan/format priority
> and year-overview contents approved. Recorded as **M3.7 day-specific
> scheduling** (ADR 0009, implemented/verified) and **M3.8 click-to-export +
> printable HTML year overview** (ADR 0010, implemented/verified v0.11), both
> before M4 Sync. Daily-only schedule editing/future task actions and baked PDF
> generator are explicit follow-ups/owner decisions.
>
> Owner-directed v0.11 (2026-12-19 prompt): requested a unique HTTPS URL for a
> Linux server hosting multiple apps, a drag-and-drop built folder for an apps
> folder with a Desktop shortcut, and "build the rest" toward v1. Delivered:
> M3.8 exports (real Tauri download verified); relative-base UI + scope-relative
> PWA/API support for a unique `/ularis/` path or subdomain with Caddy/nginx
> templates (`deploy/`, ADR 0011); M5 Windows portable folder
> `release/Ularis/Ularis.exe` + README + `Create Desktop Shortcut.cmd` +
> Desktop `Ularis.lnk` via `npm run package:windows` (ADR 0012). M5 remains
> **In progress** until Linux packages/CI artifacts/versioning; M4 Sync (ADR
> now **0014**) and M6 hardening/v1 remain next, not completed in this
> increment.
>
> Owner-directed v0.12 (2026-12-20 prompt): requested a desktop-hosted PWA
> build/script for Windows or Linux and, if possible, a toggleable "Phone"
> button in the desktop app that starts a local server (Tailscale reachable).
> Delivered **M3.9 Embedded Phone host + standalone host script** (ADR 0013):
> desktop release folder now includes `web/` PWA assets; header **Phone** pill
> starts/stops an embedded token-protected Axum PWA/API server on first free
> port 4173–4182 bound to all interfaces, auto-detects Tailscale/LAN URLs, shows
> URLs + persistent 64-hex token in an accessible dialog, and stops on
> Stop/close; `npm run host:pwa` builds UI + release server and hosts on
> Windows/Linux with the same token/DB. Verified on this PC using detected
> Tailscale IP `http://100.64.0.10:4173/` (token auth/401/200/static/index/
> manifest), real Tauri dialog/stop/port close, and standalone script. M4 Sync
> (ADR **0014**) and remaining M5/M6 still pending.
>
> **M4 phase 1 implemented in v0.13 (2026-12-20, "continue build" session):**
> recorded ADR **0014** and delivered the shared conflict engine + server
> endpoint: `SyncTask`/`SyncNote`/`SyncRoutine`/`SyncSnapshot` full-row wire
> types incl. tombstones, `export_sync_snapshot`/`merge_sync_snapshot`
> deterministic symmetric last-write-wins union (total order starts at
> `updated_at`; validation/atomic replace; active routine occurrences with the
> same `(routine_id, task_date)` and different ids collapse to the greater row),
> and authenticated `POST /api/v1/sync` with a route-specific 4 MiB body limit
> (ordinary CRUD stays 128 KiB). `npm run check` passes: 125 UI/12 files + **70
> core + 6 desktop + 15 server** tests + 3 doctests. **M4 phase 2 (desktop
> pairing settings, network HTTP client/capability decision, manual/auto sync,
> offline queue/status UI, two-device runtime test) remains next and needs the
> owner's transport/dependency decision**; remaining M5 Linux/CI + M6 still
> pending.
>
> **M4 phase 2 completed in v0.14 (2026-12-20):** owner chose direct Rust
> `reqwest` in the desktop crate + reuse of the server access token. Added
> `apps/desktop/src-tauri/src/sync.rs` + thin Tauri commands
> `get_sync_info`/`save_sync_settings`/`sync_now`/`auto_sync` (validated
> app-data `sync-settings.json`, FNV-1a last-synced fingerprint pending/auto
> skip, full-snapshot POST `{server}/api/v1/sync` with Bearer token/20 s
> timeout/rustls, merge into local DB, calm offline/error outcomes),
> `SYNC_SCHEMA_VERSION = 3` mismatch rejection in core/server, desktop-only
> footer **Sync** button + accessible dialog/status (browser/PWA hides it), and
> live UI refresh of tasks/heatmap/routines/past-day note after pull.
> Verified: full `npm run check` exit 0 — **128 UI tests/13 files + 70 core + 9
> desktop + 15 server + 3 doctests**; build **97.38 KB gzip JS / 7.36 KB gzip
> CSS / 0.50 KB HTML** (hashes `index-BlrXCzFo.css`, `index-BFIMXPuJ.js`);
> real release desktop + token-protected server CDP verified manual push/pull,
> server task/day-note live refresh, offline message with local task visible,
> restore sync, auto-sync push, compact 844×328 fit, zero console errors;
> refreshed Large/Compact screenshots. **M4 Sync is now Done**; remaining
> roadmap is M5 Linux/CI/versioning + M6 hardening/v1. Honest limits: phone PWA
> remains online-only (no offline phone write queue), LWW clock-skew caveat,
> token reuse/no per-device revocation, 4 MiB snapshot cap, unbounded
> tombstones, no physical second-device sync run.
>
> **Owner-directed v0.15 / M4.5 phase 1 (2026-12-20):** owner requested a
> physical wall-calendar tracker using reusable QR/NFC tags (7 weekly–31
> monthly) with unique IDs linked to days, scanning on phone/always-open PC to
> open a day and complete undone tasks (transfer/reschedule noted as possible
> later), and security audit utmost priority. Recommendation kept it inside
> Ularis (not a separate calendar app) and added **M4.5 Physical day tags +
> scan station** (ADR 0015). Phase 1 delivered: migration 0004 `day_tags` + core
> repo/validation + sync schema v4 with tombstones; authenticated
> `/api/v1/day-tags` routes + desktop Tauri commands; `?tag=` deep-link
> resolution on desktop/phone/PWA; interactive completion checkboxes on past
> day detail (future read-only) refreshing heatmap/routines; lazy desktop
> footer **Tags** dialog (create/rename/assign/delete, scan/open field, tag URL
> base, printable QR label sheet via local Rust `qrcode` SVG) with
> recommended QR/NFC keyboard-wedge workflow. Security audit completed and
> fixes applied (no sync redirects, CSP `object-src 'none'` + COOP/CORP + HSTS
> templates, private-file creation perms, CSPRNG token docs). Verified `npm run
> check` exit 0: **132 UI tests/14 files + 73 core + 12 desktop + 16 server + 3
> doctests**; build initial **98.80 KB gzip JS / 7.45 KB CSS / 0.50 KB HTML**
> (`index-CpBAqKV_.js`, `index-CkdBWi70.css`) + lazy **3.10 KB gzip**
> `TagsDialog-1kPMHfYF.js` (~1.2 KB initial JS headroom remains — split/trim
> future UI); real release portable 16,742,912 bytes CDP+seeded DB verified Tags
> dialog create/assign, actual QR label download (13,674 bytes SVG/URL/NFC
> note), scan opens Dec 9 2026 past day and completes open Exercise task,
> compact footer fits (Tags+Sync+Year inside 746×34), zero console errors;
> refreshed screenshots. **M4.5 In progress (phase 1 done):** always-open
> station helper, in-app NFC write flow, transfer/reschedule action, physical
> QR/NFC/phone hardware tests remain; M5 Linux/CI/versioning + M6 still pending.
>
> **Owner-directed v0.16 UI refinement (2026-12-20):** footer action pills
> (`Tags`, `Sync`, `Year overview`) and the header `Phone` pill did not fit the
> calm style; owner asked for a Settings button dropdown (Phone optional,
> recommendation requested). Implemented a header **Settings** pill/menu
> (`role=menu`, keyboard Arrow/Home/End/Escape, outside-click close, first-item
> focus) containing desktop **Phone access** (Off/On meta; starts/reopens Phone
> dialog), **Day tags**, **Sync** (status meta/dialog), separator, **Year
> overview**; browser/PWA Settings shows **Year overview** only. Footer now holds
> only Today stat + plain Less/More and Scheduled legends (no buttons). Compact
> 844×328 fits (Settings 85×34, brand gap 17, footer 746×27, docWidth 844).
> Verified `npm run check` exit 0 (132 UI/14 files + 73 core + 12 desktop + 16
> server + 3 doctests); build initial **99.18 KB gzip JS** (`index-Bsg7N9-G.js`)
> + lazy **3.11 KB** `TagsDialog-RreKoaWS.js` / **7.48 KB** CSS
> (`index-MUpsmxSz.css`) / **0.50 KB** HTML (~0.8 KB initial JS headroom —
> monitor/lazy-load); release portable rebuilt 16,742,912 bytes, runtime CDP
> verified menu layout/items inside viewport, keyboard ArrowDown/Escape focus,
> Tags/Sync/Phone dialogs opened/stopped from menu, compact fit, zero console
> errors; Large/Compact screenshots refreshed; final clean release PID 34448
> left running from empty schema-v4 DB. Plan continues with M4.5 phase 2
> hardware/station/NFC write/transfer, M5 Linux/CI/versioning, M6 hardening/v1.
>
> **M4.5 phase 2 — task transfer implemented 2026-12-20:** one-off task rows in
> Today and past day detail get a Move arrow opening a lazy `MoveTaskDialog`
> (new day min today; title/notes/completion preserved; lists + heatmap refresh;
> routine occurrences rejected/hidden; current/future destination in UI, core/
> server allow any valid date). Core `Database::transfer_task`, authenticated
> `POST /api/v1/tasks/{id}/transfer`, desktop Tauri command + shared backend
> `transferTask` (Tauri/HTTP/demo), App test move past task → today, review
> `docs/reviews/2026-12-20-task-transfer-review.md`. Verified full `npm run
> check` exit 0: **133 UI/14 files + 74 core + 12 desktop + 17 server + 3
> doctests**; build initial **99.50 KB gzip JS** (`index-BklRs4hZ.js`) + lazy
> **MoveTaskDialog 1.02 KB** (`MoveTaskDialog-BICGPmbh.js`) + TagsDialog 3.10 KB
> (`TagsDialog-xBFJYuap.js`) / **7.52 KB CSS** (`index-DvCVP5RG.css`) / 0.50 KB
> HTML (~0.5 KB initial JS headroom — future UI must be lazy/split or budget
> reviewed); release portable rebuilt **16,772,608 bytes**, runtime CDP verified
> Dec 8 one-off past task moved to Today via Move dialog (routine row no Move
> arrow), zero console errors. M4.5 remains **In progress** (phase 1 + transfer
> done); remaining hardware items are deferred pending owner funds as recorded
> below.
>
> **Owner-directed v0.18 (2026-12-20 prompt):** Owner asked to defer the
> remaining M4.5 physical hardware work in the roadmap until funds are available
> ("when I have the money") while confirming the recommended physical
> scanner/NFC path will be implemented later (NTAG213/215 NFC NDEF tags +
> printed QR labels, phone camera/NFC into HTTPS Tailscale PWA, USB 2D QR/NFC
> keyboard-wedge reader/always-open PC station helper, optional in-app NFC
> write, physical hardware tests). Owner also asked to verify the "Tabular"
> (working name) availability and propose fitting alternatives; public checks
> found active products using "Tabular" (see `docs/name-research.md`), with
> rename candidates listed for owner decision. Agent continued with approved M5
> release engineering: single-source version **0.18.0** +
> `npm run version:check` (in `npm run check`), `CHANGELOG.md`,
> `docs/release.md`, Windows portable folder with `SHA256SUMS.txt` (14 files,
> SHA-256 of exe + web assets), NSIS installer build script
> (`Ularis_0.18.0_x64-setup.exe`, 4,599,566 bytes), Linux `.deb`/AppImage
> script, CI dependency-audit job, and tag release workflow (Windows portable
> zip/installer + Linux `.deb`/AppImage + checksums; not yet run on GitHub).
>
> **Owner-directed v0.19.0 rename executed (2026-12-21):** Owner selected the
> new name **Ularis**, derived from **Tabularis**, asked for a few more names
> based on that derivation, and chose **safe migration** + **root-folder rename
> after content commits**. Recorded in `docs/name-research.md`: "Tabularis"
> itself is taken by an active Tauri + React desktop SQL client
> (`tabularis.dev`), while **Ularis** has no active task-tracker product match
> (npm/crates free; `.app`/`.io` no DNS; `.com` registered/active and GitHub
> handle taken; minor music/personal-alias mentions). Additional checked
> derivations: **Tularion** (cleanest namespace — npm/crates/GitHub/domains
> free), **Ularisio** (all checked free, no web hits), **Ularion** (active agency
> + `.com` registered), **Ularity** (Ularity Publishing + `.com`/handle taken).
> Completed in commits `9a679bb` (content rename + migrations) + `6b6e292`
> (docs/skill rename) + `6e30050` (name/plan) + final evidence docs commit:
> packages/crates/binary/UI/PWA/Tauri identifier `com.ularis.desktop`/docs/CI/
> deploy/release scripts renamed to Ularis at version 0.19.0, safe legacy
> desktop data copy, `ULARIS_*`/`tabular.db` env/DB fallbacks, and `ularis.*`
> localStorage migrations; `npm run check` exit 0 (136 UI/14 files + 74 core +
> 13 desktop + 17 server lib + 1 server main + 3 doctests; initial JS 99.60 KB
> gzip, ~0.40 KB headroom). Repository folder moved
> `C:\path\to\Tabular` -> `C:\path\to\Ularis` (old
> folder/release artifacts removed); rebuilt `release/Ularis/Ularis.exe`
> 16,789,504 bytes (FileVersion/ProductVersion 0.19.0, SHA-256
> `b91f6e39...2582`), `SHA256SUMS.txt` 14/14 verified, `Ularis.lnk` verified
> (old `Tabular.lnk` removed), NSIS `Ularis_0.19.0_x64-setup.exe` 4,604,548
> bytes (SHA-256 `ec5b1e8c...84a5`, unsigned/not installed); release server
> health `ularis-server` 0.19.0 authRequired true; all 7 docs screenshots
> recaptured with Ularis branding; legacy migration runtime verified (empty
> 61,440-byte legacy DB copied to new `com.ularis.desktop/ularis.db`, legacy
> untouched); final clean release launched from renamed folder **PID 23000**.
> Review `docs/reviews/2026-12-21-tabular-to-ularis-rename-review.md`; formal
> name clearance/domain/store remain recommended before public release.
>
> **Owner-directed v0.20.0 (2026-12-21): MIT license, completed NSIS installer,
> GitHub remote/CI:** Owner provided `https://github.com/OopsieLazy/ularis.git`,
> asked to complete NSIS, and decided not to pursue trademark registration
> (project site may live under **nottco** on Cloudflare with an open-source
> license). Added root MIT `LICENSE` (`Copyright (c) 2026 Ularis contributors`)
> + license/repository/homepage/bugs metadata in package manifests, Cargo
> workspace/member crates, and Tauri bundle metadata (publisher `Ularis`, GitHub
> homepage, `licenseFile` license page); `version:check` now verifies MIT
> metadata + `LICENSE`. Completed explicit NSIS/Windows config: currentUser
> install mode (`%LOCALAPPDATA%\Ularis`), English language/no selector,
> installer icon, silent `embedBootstrapper` WebView2 strategy, publisher/
> homepage/license page. Verified NSIS end-to-end silently on current Windows 11
> profile: install 0.19.0 -> launch -> add task via CDP -> upgrade to 0.20.0
> (registry/exe 0.20.0, Publisher `Ularis`, URLInfoAbout GitHub, DB hash
> preserved) -> launch 0.20.0 and task preserved -> uninstall removed app dir/
> registry/Desktop+Start Menu shortcuts while preserving app-data DB and legacy
> folder; restored clean DB/profile and relaunched final portable release
> **PID 22976** (window 1164x444 Large/panel open, title `Ularis`, empty
> schema-v4 DB 61,440 bytes). Rebuilt portable `Ularis.exe` **16,790,016 bytes**
> (0.20.0, SHA-256 `8e4c7e40...50da`, `SHA256SUMS.txt` 14/14 verified) and NSIS
> `Ularis_0.20.0_x64-setup.exe` **6,503,681 bytes** (6.20 MiB SHA-256
> `5f5b1922...75b4`, unsigned; interactive wizard visual/clean OS VM not
> tested). Full `npm run check` exit 0 (version check 0.20.0 + 136 UI/14 files +
> 74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests; build
> initial 99.60 KB gzip JS, ~0.40 KB headroom). Pushed public GitHub repo `main`
> (origin); first CI run on GitHub (`50737516433`, v0.19.0 commit) succeeded for
> UI checks, Rust checks, and Dependency audits (`npm audit --omit=dev` + RustSec
> `cargo audit`). Note: v0.20.0 code-only commit `0e27bd1` CI failed
> `Verify version metadata` because its CHANGELOG heading landed in the
> following docs commit; corrected v0.20 release docs commit `d0a7ffc` includes
> `CHANGELOG.md` and its CI run `50739888344` completed **success** (UI checks,
> Rust checks, Dependency audits; recorded in HANDOFF). Two CI-exposed test
> flakes were fixed in test-only commits `8dbe5f0` (Move-task UI past-day panel
> `waitFor`) and `40e7459` (day-tag sync merge same-millisecond tie, 3 ms sleep
> before reassignment); final CI run `50742027430` on `40e7459` completed
> **success** (UI checks, Rust checks, Dependency audits). Review
> `docs/reviews/2026-12-21-nsis-license-release-review.md`. Remaining M5:
> Linux `.deb`/AppImage + `release.yml` tag run, optional clean OS VM/interactive
> installer check; M6 hardening/v1; M4.5 hardware deferred until funds.
>
> Status values: `Done`, `In progress`, `Approved` (not started yet), `Blocked`.

> Owner-directed addition in v0.41 (2026-12-25 prompt): asked to "continue,
> addition: reoccurring tasks (like if i want record a new video everyday for a
> week) simple and easy to add, and projects for larger tasks to be split into
> (use gnatt charts as a reference --> research into features that could be
> included into tabular without infringing, again this is a solo
> (offline/online-local app) not hack/interfaceable)." Owner answered defining
> questions with the recommended choices: finite routines use an optional end
> date + presets (Ongoing, 1 week, 2 weeks, 1 month, Custom); a new lazy
> Projects tab; project tasks/subtasks are normal tasks with project/date range
> feeding Today/day detail/heatmap; one subtask level; focused Gantt-style
> timeline (start/end bars, milestones, open/done progress, simple
> finish-to-start links with cycle prevention, today line, week/month zoom,
> keyboard-friendly date editing, accessible list/table; no resources/costs/
> baselines/critical path yet); deliver routines first (v0.41.0, ADR 0026)
> then Projects/timeline (v0.42.0, ADR 0027). Research summary recorded in
> `docs/product-research.md`: generic Gantt functional features are safe to
> implement originally (public-domain lineage; no copied code/assets/branding/
> proprietary formats, no runtime dependency). **v0.42.0 implemented the
> approved Projects + focused timeline scope** (ADR 0027; migration 0007/sync
> v7; lazy Projects tab; accessible table + original SVG timeline; FS
> dependencies, milestones, parent roll-up; no resources/costs/baselines/
> critical path yet).

> **v1.0.0 owner-directed final tag (2026-12-26 prompt):** owner asked to
> fix the known project limits and complete the final tag, and answered:
> **all listed, lightweight** (dependency types/lag, working calendar,
> parent auto-span, critical path, baselines, assignee/flat cost, drag);
> **per-project working weekdays default every day + non-working dates**;
> **optional assignee + flat cost**; **tag v1.0.0 with owner-accepted known
> issues** (`docs/known-issues.md`: Linux artifacts v0.24.0, human live AT
> sessions deferred, unsigned installers, owner ops, off-device/encrypted
> backup follow-ups). Implemented ADR 0028, migration 0008/sync v8 +
> `backup-v8.json`, Windows artifacts rebuilt/verified, and annotated tag
> `v1.0.0` placed on the final docs commit and pushed.

> **v1.1.0 owner-directed updater + accessibility hardening (2026-12-26 prompt):**
> owner asked to "continue assistive measures, and begin signed installers (with auto update), whether it is watching for changes on git repo or etc"; answers:
> **Accessibility hardening now**, **GitHub Releases + prompt**, **GitHub Actions
> on tags**, and asked certificate costs / whether a lone exe avoids them.
> Implemented ADR 0029: `tauri-plugin-updater` Rust-only commands + signed
> GitHub Releases `latest.json` + lazy prompt/progress dialog + optional launch
> check, public `.github/workflows/release.yml` tag release + `latest.json`, free
> Tauri updater signing key (public key committed; private key outside repo),
> optional Authenticode certificate secret path + `docs/signing.md`, and
> accessibility hardening (skip link, shortcut metadata, modal background
> `inert`, `prefers-contrast: more`, focus/status/error descriptions).
> Hands-off follow-up: agent configured secret `TAURI_SIGNING_PRIVATE_KEY`,
> added `workflow_dispatch` dry-run, ran dry-run `52022612375` and tag release
> run `52024140503` (both success), and published **v1.1.0** GitHub Release
> https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0 with Windows/Linux
> artifacts, signatures and `latest.json`. Follow-up: real installed upgrade
> test built a temporary signed 1.0.9 NSIS installer, let the live manifest
> prompt 1.1.0, clicked Install update and verified the installed exe upgraded
> 1.0.9 -> 1.1.0 (restarted, DB preserved), then cleaned up/uninstalled. Owner
> backburnered the Authenticode certificate (no monthly subscription); published
> Windows builds remain unsigned, integrity via Tauri updater signature + HTTPS
> + published SHA-256 manifests (not a SmartScreen substitute); clean-VM/real
> Linux checks remain owner ops.
>
> **v1.2.0 owner-directed small release (2026-12-29 prompt):** owner asked to
> verify release-update docs, add a QR code to Phone access (typing an IP is
> tedious), center the scheduled heatmap task dot unless other dots appear,
> and keep `release/` + the Desktop shortcut pointing at `Ularis.exe`. Implemented
> ADR 0013 amendment (`render_phone_url_qr` local Rust QR for reachable
> Tailscale/Wi-Fi URLs, address only, token never in QR/URL) and ADR 0009
> amendment (centered singleton schedule dot); bumped 1.2.0, rebuilt local
> Windows portable `release/Ularis` + signed updater NSIS, verified Desktop
> `Ularis.lnk -> release\Ularis\Ularis.exe`, recorded evidence/review. No new
> milestone/scope; GitHub tag/publish remains an owner step.
>
> **v1.3.0 owner-directed follow-up (2026-12-29):** owner asked for an easier
> phone access code ("maybe passphrase or something simpler"); chose **Word
> passphrase** among options. New phone-host tokens are 7 lowercase words
> joined by `-` (256-word list, 56 bits, OS UUIDv4 bytes), existing tokens kept
> until explicit **New passphrase** rotation, and the phone gate accepts
> spaces/case plus Show/Hide. Bumped 1.3.0, rebuilt local Windows release and
> verified shortcut; docs/ADR/review updated. Owner then approved commit/push/
> tag: commits `1c9e1af` + `a181f4e`, tag `v1.3.0`, GitHub Actions run
> `52630370944` succeeded and published the v1.3.0 Release + `latest.json`
> (observed version 1.3.0). No new milestone/scope.

## Summary

| # | Milestone | Outcome | Status |
| --- | --- | --- | --- |
| M0 | Foundation | Repo, rules, architecture, compiling skeleton, heatmap preview | **Done** (2026-12-18) |
| M1 | Offline daily loop | Real tasks, local storage, live heatmap, quick-add, right-hand Today panel | **Done** (2026-12-18) |
| M2 | Notes, heatmap depth & accessibility | Day notes, keyboard/screen-reader day exploration, day detail, polish | **Done** (2026-12-18) |
| M2.5 | Adaptive heat & per-task consistency (owner-directed) | GitHub-like relative colour scale + Tasks tab consistency grid per daily task | **Done** (2026-12-18) |
| M3 | Hosted web/PWA for phone | Self-hosted server API + installable mobile web app, safely exposed | **Done** (2026-12-18) |
| M3.5 | Heatmap auto-fit & size toggle (owner-directed) | Large square-cell heatmap fills the card; Large/Compact toggle with compact window | **Done** (2026-12-19) |
| M3.6 | Layout persistence & custom desktop widget frame (owner-directed) | Remember Large/Compact + Today panel across launches; frameless rounded desktop widget with controls integrated in the header line and clean rounded card styling | **Done** (2026-12-19) |
| M3.7 | Day-specific scheduling & heatmap markers (owner-directed) | Weekday recurring routines + future one-off task dates; Today shows tasks for scheduled days; accessible secondary schedule markers on heatmap | **Done** (2026-12-19) |
| M3.8 | Click-to-export notes & printable year overview (owner-directed) | Task/day Markdown/text downloads + self-contained printable HTML year overview (heatmap, stats, notes, tasks); no drag-out/PDF dependency | **Done** (2026-12-19) |
| M3.9 | Built-in desktop Phone host + standalone host script (owner-directed) | Desktop header Phone pill starts/stops embedded token-protected PWA/API server with Tailscale/LAN URLs + token dialog; `npm run host:pwa` builds/hosts on Windows/Linux | **Done** (2026-12-20) |
| M4 | Sync | Desktop and server stay in sync with conflict-safe merge (elevated priority) | **Done** (2026-12-20) — phase 1 merge engine + `/api/v1/sync`; phase 2 desktop reqwest client/settings/Sync UI/manual+auto/offline status/schema guard/live refresh verified (honest limits: LWW clock skew, token reuse, 4 MiB cap, phone PWA online-only) |
| M4.5 | Physical day tags & scan station (owner-directed) | QR/NFC unique-ID day tags (7–31 reusable), sync schema v4 mappings, scan `?tag=` deep links, past-day completion, printable QR labels, one-off task transfer/reschedule, recommended station hardware workflow | **In progress** — phase 1 + one-off task transfer done 2026-12-20 (data/server/desktop/UI/QR/deep-link/past completion/Move dialog); recommended remaining hardware work (physical NFC/QR tags/scanner station helper, optional in-app NFC write, hardware tests) **deferred until owner funds are available**, recommended path approved |
| M5 | Packaging & installers | Windows and Linux desktop installers built repeatably; Windows portable folder + Desktop shortcut done v0.11; v0.18 adds single-source version + release checklist/changelog, SHA-256 portable manifest, NSIS installer build, Linux bundle script + tag release/CI audit workflow config; v0.20 adds completed NSIS config + verified install/upgrade/uninstall on Windows, MIT license, Linux `.deb`/AppImage built + launch-smoke verified in WSL Ubuntu 24.04, and `docs/install.md`; v0.26 adds `version:bump` and `release:verify` | **In progress** - Windows portable/NSIS rebuilds verified through v0.26.0; local Linux artifacts remain v0.24.0 because WSL Ubuntu was removed during disk cleanup. Remaining real Linux compositor/frameless check, clean-VM/package-manager + optional interactive installer check, owner release/install sign-off; workflows local-only/git-ignored. v1.0.0 Windows portable/NSIS built/tagged; v1.1.0 tag-release workflow published Windows portable/NSIS + Linux .deb/AppImage + updater signatures + latest.json on GitHub Release (runs 52022612375 dry-run / 52024140503 tag), Windows builds unsigned; local Linux artifacts remain v0.24.0. Remaining: Authenticode certificate/cloud-signer, real installed old?new update transition, clean-VM/real Linux compositor checks, owner install sign-off. |
| M6 | Hardening & v1.0 | Budgets verified, backups/export, security & a11y audits | **Done (v1.0.0, 2026-12-26; known issues owner-accepted)** - MIT v0.20.0; backups/export/import v0.23.0-v0.29.0; performance/a11y evidence v0.30.0; browser-local PWA v0.31.0; Disability accessibility pass assisted/automated v0.32.0 + quick pass v0.38.0; waiting-on v0.33.0; Always on top v0.34.0; simplification v0.35.0; Undo/empty v0.36.0; hosted offline cache v0.37.0; Node 22 v0.39.0; static hub v0.40.0; finite routines v0.41.0; Projects + focused timeline v0.42.0; project scheduling upgrades (working calendar, FS/SS/FF/SF + lag, parent auto-span, critical path, baselines, assignee/flat cost/currency, drag + table) v1.0.0; schema/sync v8 with lossless v7/v6/v5/v4 upgrades + backup-v8 fixture; full check + browser/WebView2/hosted smokes axe 0; Windows artifacts/PID 27684; owner-accepted known issues docs/known-issues.md; annotated tag v1.0.0 pushed |

---

## M0 — Foundation ✅ Done (2026-12-18)

**Goal:** a clean, documented, verified starting point with the heatmap visual
language proven in a real Tauri window.

- [x] Operating rules, contributor pointer, ADR + ADR template (agent/workflow
      tooling later kept local-only and git-ignored, 2026-12-21).
- [x] Git repository on `main`, `.gitignore`, `.gitattributes`, `.editorconfig`.
- [x] npm workspaces (`apps/ui`, `apps/desktop`) + Cargo workspace
      (`crates/core`, `crates/server`, `apps/desktop/src-tauri`).
- [x] `ularis-core`: domain models, fixed heat scoring, SQLite connection +
      first migration (`tasks`, `day_notes`), unit tests.
- [x] `ularis-server`: Axum health endpoint, `/api` JSON 404, SPA static
      hosting, startup DB migration, tests.
- [x] Tauri desktop shell: compact window, app-data SQLite startup, CSP,
      minimal capabilities, generated icons, production build verified with
      `--no-bundle`.
- [x] Shared React UI: polished compact heatmap shell with year navigation,
      legend, accessible caption, preview data clearly labelled.
- [x] CI workflow definition (runs on GitHub; not yet exercised remotely).
- [x] Architecture, UX, development, handoff, and senior-review docs.
- [x] Verification: UI lint/typecheck/22 tests/build; Rust fmt/clippy/tests (14
      core + 3 server + 1 doctest); live server smoke test; desktop binary
      launch + screenshot.

**Deferred by design (tracked in later milestones):** real task persistence,
keyboard-accessible heatmap cells, PWA/service worker, auth, sync, installers.

---

## M1 — Offline daily loop ✅ Done (2026-12-18)

**Goal:** the desktop app becomes genuinely useful offline: add a task, finish
it, see the square turn greener, and still have it there after restart.

**Owner-approved layout (ADR 0002, implemented)**

- **"Today" task-list panel on the right**, open by default, with a header
  toggle and a close button on the panel.
- Open: desktop window **1140 × 340**; hidden: returns to **820 × 304**
  heatmap-only size. Heatmap stays the hero on the left.
- Below 920 px the panel stacks under the heatmap and the page scrolls.

**Delivered**

- [x] Core: `create_task`, `list_tasks(date)`, `toggle_task`, `update_task`,
      `delete_task` (soft), `restore_task` (undo), `list_day_summaries(year)`
      (grouped SQL); trimmed 1–200 char titles via shared `validation` module;
      optional notes ≤ 4000 chars; UUIDv7 IDs; millisecond-consistent UTC
      timestamps; corrupt stored data reported as `CoreError::CorruptData`.
- [x] Core tests: 33 unit + 2 doctests, including file-backed persistence across
      reopen and a toggle walk through levels 1→2→3→4 and back.
- [x] Desktop: `Mutex<Database>` in Tauri state; thin commands for every core
      operation plus `set_task_panel_open` window resizing; structured,
      sanitised `CommandError`; 5 desktop tests.
- [x] UI: typed `TaskBackend` with Tauri IPC adapter + clearly badged in-memory
      browser demo ("Demo · not saved"); preview fixture and "Preview data" badge
      deleted; quick-add with Enter (focus stays in the input); Today panel with
      checkbox, inline edit (Enter/Save, Escape cancels), delete + 6-second Undo;
      optimistic toggle with rollback + error banner; live heatmap recolouring
      for today; year navigation; header Today toggle.
- [x] UI tests: 29 passing (13 heatmap helpers, 6 demo/error backend, 10 App
      integration covering add/toggle through levels 1–4/edit/cancel/delete/undo/
      optimistic rollback/panel toggle/year navigation/error banner).
- [x] Docs & screenshots updated: `docs/assets/today-panel.png`,
      `docs/assets/compact-heatmap.png`, architecture, UX, development guide,
      handoff, senior review `docs/reviews/2026-12-18-m1-offline-daily-loop.md`.
- [x] Verification: `npm run check` passes; UI build 74.29 KB gzip JS / 3.36 KB
      gzip CSS (budgets 100 KB / 20 KB); Tauri `build --debug --no-bundle`
      succeeds; live desktop smoke added two tasks via keyboard, completed one
      (green today square, footer "1 of 2 tasks done"), hid the panel (window
      shrank to 820 × 304 inner), reopened it (1140 × 340 inner), and confirmed
      both tasks + completion state survived a relaunch.
- [x] Senior review completed; findings fixed (timestamp precision mismatch,
      focus loss on add, keyed async loading for the React hooks lint rule,
      delete-while-editing edge case).

**Not exercised natively in the smoke run** (covered by unit/UI tests, listed
in the handoff): inline edit, delete + Undo, and year navigation inside the
Tauri webview. Linux runtime is still unverified.

**Explicitly out of scope (carried to M2+):** notes UI, server task endpoints,
sync, installers, midnight rollover, keyboard-accessible heatmap cells.

---

## M2 — Notes, heatmap depth & accessibility ✅ Done (2026-12-18)

**Goal:** make the heatmap a complete daily-reflection surface that works for
everyone, not just a static year picture.

**Design (ADR 0003):** the right-hand panel becomes a unified **Day panel** —
Today view (interactive tasks) or read-only detail for any selected day — plus a
collapsible **Daily note** section. Open-window height grows to 1140 × 420;
hidden stays 820 × 304.

**Delivered**

- [x] Core notes: `DayNote` model, `validate_day_note_body` (≤ 10,000 chars,
      formatting preserved), shared SQLite codec, `get_day_note` /
      `save_day_note`. Clearing (empty/whitespace body) wipes the body, sets a
      soft-delete tombstone, returns `None`; saving again revives the same row
      via UPSERT + RETURNING. 13 new core tests (notes CRUD, revive, file
      persistence, overlong rejection, Unicode/formatting).
- [x] Desktop: thin `get_day_note` / `save_day_note` commands; window open size
      updated to 1140 × 420 (min 360 × 300; hidden 820 × 304 unchanged).
- [x] Day panel UI: Today view + read-only day detail (`‹ Today` back pill, full
      date heading, weekday + completion count, Back resets to Today, selecting a
      day while hidden opens the panel, year change resets detail). Past tasks
      are non-interactive spans with accessible Completed/Open prefixes.
- [x] Daily note editor: collapsed one-row preview/prompt by default; expands to
      an auto-focused textarea; 500 ms debounced autosave, serialized save chain,
      blur/collapse/day-switch/panel-hide/year-change flush, "Saving…" → "Saved"
      status, draft-preserving Retry on save error, disabled editor + Try again
      on load error, clearing wipes the note. Hook tests cover debounce
      coalescing, clear, retry, typing after error, failed load safety, date
      switch flush, and slow-save ordering.
- [x] Keyboard-accessible heatmap: real day buttons with roving tabindex
      (single tab stop), arrows ±1/±7 days, Home/End to Jan 1/Dec 31, Enter/Space
      opens the day, clamped boundaries with `preventDefault`, complete
      screen-reader labels + group instructions, green halo for selected
      non-today day, single positioned tooltip on hover/focus (flips below top
      rows, clamps horizontally, hides on blur/leave/scroll/click). Memoised
      `DayCell`s with delegated events; active cell scrolls into view on change
      or resize.
- [x] Midnight rollover: DST-safe helpers, `useToday` timeout + focus/visibility
      resync + duplicate-day no-op, App "follow today"/"follow current year"
      state, task/summary refresh keyed by the new day, pending note flush for
      the old day, quick-add never disabled so focus survives.
- [x] Responsive/touch: stacked panel ≤ 920 px, 400 px height ≤ 640 px;
      coarse-pointer targets ~40–44 px and 16 px input text; 360 px demo
      viewport verified with no horizontal page overflow and heatmap scroller
      opening near today (active day today; scrollLeft 392 of max 404).
- [x] Accessibility evidence: two axe-core scans (Today + open note editor;
      day-detail + saved note) report zero violations (color-contrast disabled
      in jsdom; contrast measured separately); keyboard-only App flow from grid
      → day detail → note → save → remount passes; measured text contrast and a
      Machado-2009 CVD adjacent-level ΔE table are documented in `docs/ux.md`.
- [x] Verification: `npm run check` passes — **66 UI tests** (7 files; heatmap
      helpers 15, backend notes 8, heatmap component 10, note hook 8, rollover
      6, App 17, axe 2), **46 core + 5 desktop + 3 server** tests, **2 doctests**.
      UI production build **78.04 KB gzip JS / 4.31 KB gzip CSS** (budgets 100 KB
      / 20 KB). Tauri `build --debug --no-bundle` succeeds. Headless Edge/CDP
      visual pass on the production build at 1140 × 459, 820 × 304, 360 × 780
      confirmed notes, day detail, tooltip, compact view, and stacked mobile
      layout.
- [x] Senior review recorded:
      `docs/reviews/2026-12-18-m2-notes-accessibility-review.md`; findings fixed
      (tooltip lingering after activation; midnight reload blurring quick-add;
      stale delegated callback when memo comparator ignored `onSelectDay`;
      redundant selected halo on today; test suite slowdown from unscoped role
      queries/axe contention; earlier draft issues).

**Not exercised natively in the desktop window for M2:** the note/day-detail
flow was verified through core/desktop/UI tests and the headless production-build
visual pass, not re-driven by mouse/keys automation inside Tauri. The final
desktop binary is built and left running for owner playtesting. Native
screen-reader session and real-device phone pass remain recommended (M5/M6).

**Explicitly out of scope / follow-ups:** adding/editing tasks on past days
(read-only), note-clear undo, remembering panel/note-open state across launches,
flush on Tauri close-requested, server task/note API + auth + PWA (M3), sync
(M4), installers (M5).

---

## M2.5 — Adaptive heat & per-task consistency ✅ Done (2026-12-18, owner-directed)

**Goal (owner request in the 2026-12-18 prompt):** make the overall heatmap
naturally lighten older smaller days as the yearly peak grows (like GitHub's
contribution graph), and add a tab that shows each individual task's consistency
heatmap so the owner can see whether they are actually completing it.

**Delivered** (design in ADR 0004; implemented across commits `fbb034b`,
`f63f72d` and the Tasks-tab/UI follow-ups)

- [x] Adaptive heat scale in core (`heat_scale`, `heat_level_for`): `scale =
      max(yearPeak, 8)` with ≥75%→4, ≥50%→3, ≥25%→2, any >0→1; floor 8 keeps
      the original low-volume thresholds (1/2–3/4–5/6+). Integer ratios; yearly
      scope; live today count joins the peak; TS mirror updated for optimistic
      recoloring/demo. `buildHeatmapWeeks` accepts explicit `yearPeak` so the
      adaptive levels are actually rendered.
- [x] Core routines: migration 0002 `routines` + `tasks.routine_id` + partial
      unique index; daily recurring definitions lazily materialized as ordinary
      tasks via `list_day_tasks`; create/rename/archive (permanent, soft-deletes
      open occurrences from archive date, preserves completed history);
      consistency stats + 365/366-day flags computed in core; shared
      `Routine`/`RoutineDay`/`RoutineHeatmap`/`RoutineStats` domain types.
- [x] Desktop: `list_routine_heatmaps`, `create_routine`, `rename_routine`,
      `archive_routine` commands; `list_tasks` materializes today's occurrences.
- [x] UI Tasks tab: header ARIA tablist (Overview / Tasks, arrow/Home/End
      keys); `ConsistencyBoard` cards with rename, two-step inline archive
      confirmation, all-time %, Last 30 days, Current streak, Best streak, and
      compact full-year `RoutineHeatmap` (`role="img"` summary + per-cell titles;
      fits 360 px via 4 px cells); Today shows routine occurrences with a DAILY
      badge and no per-copy edit/delete; Today toggle belongs to Overview only;
      keyboard focus stays on the tab returning to Overview; routine data loads
      only on the Tasks tab and refreshes Today after mutations.
- [x] Demo backend mirrors routine generation/consistency and adaptive
      summaries; HTTP/desktop adapters expose the same contract.
- [x] Tests: adaptive helper tests + App-level peak test; demo routine test;
      Tasks tab add/toggle/rename/archive + keyboard-tab App tests; axe scan
      with routine cards; core routine/adaptive tests; server full routine HTTP
      test. Final totals: 89 UI / 62 core / 12 server + 3 doctests.
- [x] Verification: seeded server + headless Edge/CDP confirmed levels Dec 1=4
      (peak 10), Dec 5=3 (5 tasks), Dec 10=2 (3 tasks), today=1 (2 tasks),
      Tasks cards (Exercise 83%, 40/48 days, 25/30 last30, 11-day streak; Read
      10 pages 69%, 20/29, 3-day streak), 360 px no horizontal overflow, real
      desktop PrintWindow screenshot refreshed.
- [x] Docs: ADR 0004, ARCHITECTURE, UX, README, HANDOFF, review, skill.

**Deliberately out of scope / follow-ups:** weekly or custom cadence routines,
unarchiving, pause schedules, per-task intensity (grid is binary done/missed),
per-task history notes; sync of routines in M4.

---

## M3 — Hosted web/PWA for phone ✅ Done (2026-12-18)

**Goal:** run one small server on a Linux PC (or Windows PC) and use Ularis from
a phone as an installable web app, without exposing data to the public internet.

**Phone approach (confirmed):** the v1 phone experience is the installable PWA
served by the self-hosted backend. The owner confirmed the PWA approach on
2026-12-18 ("yeah #3 good"). No app-store tooling or native wrapper is planned
for v1; it reuses the shared UI and needs no separate mobile codebase.

**Scope**

- Core: ready for concurrent server use (connection-per-request pattern or
  pool; WAL mode decision documented); reuse the same services as desktop.
- API: `/api/v1/tasks`, `/api/v1/days`/heatmap, `/api/v1/notes` mirroring M1/M2
  capabilities; consistent JSON errors; request size limits; tests.
- Security (ADR required before non-loopback binding): token-based auth or
  pairing, loopback-by-default kept, clear refusal or warning when binding
  non-loopback without auth, constant-time comparison, security headers (CSP,
  `X-Content-Type-Options`, referrer policy), rate limit on auth attempts,
  no secrets logged.
- PWA: manifest, icons (192/512), service worker caching the app shell, offline
  screen for the web client, theme colour; served by Axum from the built UI.
- UI transport: switch between Tauri `invoke` (desktop) and `fetch` (web) behind
  the existing backend interface.
- Ops docs: systemd unit for Linux, Windows Task Scheduler notes, reverse proxy
  / VPN guidance, backup notes for the server DB.

**Delivered** (design in ADR 0005; ops in `docs/hosting.md`)

- [x] Server state/DB: `AppState { Arc<Mutex<Database>>, AuthState }`; DB work in
      `spawn_blocking`; poisoned lock handled; single serialized connection (no
      pool/WAL in M3, rationale documented in ADR 0005); shares `ularis-core`.
- [x] API: `/api/v1/health`, `/auth/check`, `/tasks` (GET day materializes
      routines via `list_day_tasks`, POST create), `/tasks/{id}` PATCH/DELETE,
      `/tasks/{id}/toggle`, `/tasks/{id}/restore`, `/days?year=`, `/notes/{date}`
      GET/PUT (`null` clears), `/routines` GET/POST, `/routines/{id}` PATCH,
      `/routines/{id}/archive` POST. JSON errors `{code,message}` for validation,
      notFound, unauthorized, rateLimited, forbidden, payloadTooLarge, internal;
      malformed JSON/query/media type/unknown API maps JSON; 128 KiB body limit;
      storage errors sanitized + logged server-side; static SPA fallback never
      catches `/api`.
- [x] Security: ADR 0005. `ULARIS_AUTH_TOKEN` trimmed ≥16 chars; loopback
      allowed without token, **non-loopback startup refused without token**;
      Bearer auth on every route except public health; constant-time compare;
      failure rate limit 10/60 s → 429 (success resets); never logs token;
      strict CSP + nosniff/no-referrer/DENY/Permissions-Policy + API no-store;
      no CORS; Origin/Host guard rejects cross-site simple POSTs with 403;
      optional auth UX validates stored token and clears stale ones on 401.
- [x] UI transport: `TaskBackend` extended with routines; `httpBackend` over
      same-origin fetch with bearer header, null-note handling, mapped errors,
      localStorage token helpers; `Root` token gate (health probe, token entry,
      validation, stale-token handling, unreachable retry); runtime selection
      Tauri → HTTP in production browser; Vite dev / `?demo=1` → clearly badged
      demo backend. Mocked-fetch tests (8) + Root tests (5).
- [x] PWA: `manifest.webmanifest` (standalone, theme colour, 192/512 icons +
      maskable), `index.html` links/meta, `sw.js` (network-first navigation with
      cached shell fallback, cache-first same-origin static assets, never caches
      `/api`/non-GET/cross-origin), `offline.html` first-visit fallback, SW only
      registered in production non-Tauri builds. Icons reuse desktop mark.
- [x] Mobile/phone polish: phone header wraps (`max-width: 100%`) so tabs/year/
      Today do not overflow at 360 px; Tasks board single column; routine
      full-year grids fit with 4 px cells and labels wrap; verified both
      Overview and Tasks at 360 px with `scrollWidth = innerWidth = 360`,
      `(pointer: coarse)` true, plus 1140×459 desktop server screenshots.
- [x] Ops docs: `docs/hosting.md` — build, env vars, token generation, Linux
      systemd unit + hardening, Windows Task Scheduler wrapper, Caddy/nginx
      HTTPS reverse-proxy and Tailscale/VPN guidance, Host-preservation rule,
      phone install steps, backup/restore, upgrades, troubleshooting.
- [x] Verification: server **12 tests** (auth config/constant-time, protected
      routes + bearer, rate limit, Origin/Host guard, JSON 404, static security
      headers, task CRUD/toggle/revive, validation/malformed JSON/query/ids,
      oversized body 413 JSON, note save/clear, routine over-HTTP flow); live
      debug server smoke on Windows (health authRequired true/false, 401 vs 200,
      0.0.0.0 without token config error, manifest/SW/icon MIME, custom headers,
      full task/toggle/note/routine flow); headless Edge/CDP against built UI +
      real server with seeded throwaway DB (token gate wrong/right, stored token
      + reload, adaptive levels, routine cards, service worker active/allowing
      offline cached-shell unreachable screen, back online remount). UI **89
      tests across 9 files**; production build **83.34 KB gzip JS / 5.79 KB gzip
      CSS / 0.49 KB gzip HTML** (budgets 100 KB / 20 KB met). `npm run check`
      passed. Desktop `build --debug --no-bundle` succeeded; real desktop
      screenshot refreshed.
- [x] Docs: ADR 0005, hosting, ARCHITECTURE, UX, development, README, roadmap,
      HANDOFF, review.

**Exit-criteria status and honest gaps**

- Phone on the same LAN loads the UI over HTTP(S), can be installed as a PWA
  from an HTTPS/localhost origin, and can add/complete tasks and notes against
  the server: implemented and verified with headless Edge/CDP at phone widths
  against the real server (including token gate and service worker/offline
  shell). **Physical phone home-screen install and real-device touch were not
  exercised** (documented; recommended in M6/manual pass). Plain LAN HTTP works
  online but cannot register SW/install a PWA by browser rule — `hosting.md`
  explains HTTPS/VPN options.
- Non-loopback binding without auth is blocked: enforced in `main.rs` before
  binding (exit code 2) and verified live.
- API integration tests + mocked-fetch UI tests pass; live smoke steps
  documented in `development.md`/`hosting.md`.
- Web/PWA budgets measured and met (83.34 KB gzip JS ≤ 100 KB; 5.79 KB gzip CSS
  ≤ 20 KB).
- Not verified: HTTPS reverse proxy on a real Linux host, Linux runtime,
  remote GitHub CI, startup/memory/RSS budgets, native screen reader.
- Known trade-offs: single shared token + global auth-failure limiter; service
  worker is shell-only (no offline writes until M4 sync); one serialized DB
  connection; routine/past-day GET materialization side effect.

---

## M3.5 — Heatmap auto-fit & Large/Compact toggle ✅ Done (2026-12-19, owner-directed)

**Goal (owner request in the 2026-12-19 prompt):** scale the GitHub-style
heatmap larger to fit within the white heatmap card area, while also offering a
toggle for a smaller heatmap/window.

**Owner choices from focused sizing questions:** auto-fit **square** cells to
fill the card width (vertical whitespace remains at 420 px height); a separate
**Large / Compact** heatmap-size toggle where Compact also hides the panel and
shrinks the desktop window to heatmap-only 820 × 304, and Large restores the
prior window/panel state. The Today panel toggle keeps its existing job.

**Delivered** (design in ADR 0006)

- [x] Pure `fitHeatmapMetrics(availableWidth, weekCount)` helper in
      `heatmap.ts`: reserves 32 px weekday column/gap, solves largest square
      cell filling card width across gap candidates 2–6 px targeting 22% gap
      ratio, floors to 0.01 px to avoid overflow, caps cell at 24 px, falls
      back to original 10 px / 3 px + existing horizontal scroller below the
      fitted minimum (so phones keep readable/touchable cells).
- [x] `ContributionHeatmap` auto-fit: `size` prop (`large` default, `compact`
      fixed), `useFittedCellMetrics` layout-effect measure + guarded
      ResizeObserver on `.heatmap-stage`, inline `--cell`/`--gap` in Large
      only, `data-size` attr, active-cell visibility re-check on size/fit
      changes; weekday/month labels clamp gently with cell size; existing
      keyboard/tooltip/aria model untouched.
- [x] `App` sizing state machine: `heatmapSize` default large; `panelVisible =
      panelOpen && heatmapSize === 'large'`; Compact hides panel, flushes note,
      resets selected day, requests compact window (false) while remembering
      `panelOpen`; Large restores remembered panel state and window; Today
      toggle from Compact exits to Large + panel open; selecting a day from
      Compact opens detail in Large; Tasks tab still widens and returning
      Overview restores compact false or large memory; size/Today toggles render
      on Overview only; quick-add autofocus disabled during size switch so
      focus stays on the activated header toggle.
- [x] Header segmented `Heatmap size` group (`role="group"`, `aria-label`) with
      Large/Compact `aria-pressed` buttons using existing AA/AAA green tint
      token pair; 36 px coarse targets; wraps within 360 px phone header with
      no page overflow.
- [x] Tests: heatmap helper +3 (fallback, 666 px boundary, desktop fill/leap
      year/cap), component +2 (`data-size`, compact no inline vars, mocked
      754 px fit applies vars), App +4 (default Large + Compact→Large restore,
      Today-from-Compact, hidden panel memory + day selection from Compact,
      Tasks ≥ Compact round-trip). Full UI suite now **98 tests / 9 files**;
      Rust unchanged **62 core + 5 desktop + 12 server + 3 doctests**.
- [x] Verification: `npm run check` passed; build **83.90 KB gzip JS / 5.88 KB
      gzip CSS / 0.49 KB gzip HTML** (budgets met). Headless Edge/CDP sizing
      measurements: 1140 Large 11.66 px/2 px filling 754 px stage with no
      horizontal scroll, Compact 10 px/3 px + panel hidden; 1400 Large 12.56/3;
      800 Large 10.84/2 no page overflow; 360 phone fallback 10/3 scroll +
      `docWidth=innerWidth=360`. Hosted seeded server/CDP rerun (dynamic local
      date 2026-12-19) kept token gate/adaptive/routines/SW-offline/mobile
      checks green and refreshed screenshots. Tauri `build --debug --no-bundle`
      succeeded; seeded real desktop `PrintWindow` refreshed
      `docs/assets/today-panel.png` showing Large/Compact + Today controls and
      fitted grid; clean final binary left running for playtest.
- [x] Docs: ADR 0006, roadmap v0.6, ARCHITECTURE, UX, development, README,
      HANDOFF, review `2026-12-19-heatmap-sizing-review.md`, verify-ularis
      skill, refreshed screenshots.

**Deliberately out of scope / follow-ups:** rectangular height-filling cells,
zoom/pan beyond the existing phone horizontal scroller, persisting Large/Compact
preference across launches, new desktop window dimensions (reuse 1140 × 420 /
820 × 304). M4 sync's future ADR is now number **0009** (after 0007 layout
persistence and 0008 desktop widget frame).

---

## M3.6 — Layout persistence & custom desktop widget frame ✅ Done (2026-12-19, owner-directed)

**Goal (owner request in the 2026-12-19 prompt):** keep the Large/Compact and
Today-panel layout states across relaunches, and restyle the desktop OS window
chrome as a rounded widget with a punch-out-card border. Owner explicitly asked
for a commit checkpoint before the window-chrome experiment so it can be
reverted if not desired.

**Owner choices from focused questions:** persist **layout state** (Large/Compact
+ Today panel open/closed; launch opens matching window size; year follows
today, selected day/note/tab reset; Overview launches). The "OS taskbar" request
meant a **custom desktop window frame** (frameless rounded widget window,
custom window controls), not an in-app dock. The initial frame used a separate
28 px title rail and notched outer border; the **owner follow-up (v0.8)** asked
to remove the titlebar and hole punches, integrate minimize/maximize/close onto
the existing header button line with the same spacing/styling (logo left,
buttons right), and keep rounded-card styling. Final design has no title rail
or notches, header acts as drag row, and logical window is 1164×444 / 844×328
(min 384×324) preserving 1140×420 / 820×304 content geometry.

**Delivered**

- [x] Checkpoint ordering: existing M3.5 state saved at `4a4ed76`; layout
  persistence committed separately at `9495760` (ADR 0007); visual frame
  experiment committed separately at `4b356d7`, then refined per owner
  follow-up at `b35e7b6` (ADR 0008 amended; frame spans both commits). Reverting
  both frame commits returns to the native-titlebar build while keeping
  remembered layout state.
- [x] **Layout persistence (ADR 0007):** localStorage `ularis.layout` JSON
  `{heatmapSize, panelOpen}`; safe per-field parsing + fallback to Large/panel
  open on missing/corrupt/blocked storage; App lazy init + save effect; on
  desktop relaunch requests `setTaskPanelOpen(false)` once only when stored
  layout is Compact or panel hidden (Large+open uses launch default with no
  extra IPC); tests for helper round-trip/fallback/blocked storage and 3 App
  relaunch/persistence tests.
- [x] **Custom desktop window frame (ADR 0008, amended):** Tauri window
  `decorations:false, transparent:true, shadow:false`, final logical sizes
  **1164×444** with-panel / **844×328** compact / min **384×324** plus synced
  Rust constants so the rounded card (1140×420 / 820×304) keeps the approved
  content working geometry (main 1104×340 / 784×224). `desktopWindow.ts`
  wrappers over `@tauri-apps/api/window` (minimize, toggle-maximize +
  isMaximized, close, startResizeDragging, onResized) with minimal window
  capability permissions (`start-dragging`, `start-resize-dragging`, `minimize`,
  `toggle-maximize`, `close`) and no new Rust commands/plugins/network/CSP.
- [x] **Header-integrated controls + `DesktopResizeHandles`:** separate title
  rail removed; existing `.app-header` is the title row and carries
  `data-tauri-drag-region="deep"` only in desktop shell (brand/empty area drags
  and double-click maximizes; Tauri clickable-tag guard keeps buttons working;
  brand grab cursor, header user-select none). Window controls render as a pill
  group at the end of `.header-actions` matching year-nav/icon-button spacing
  and styling: 26 px circular Minimize, Maximize/Restore, Close buttons
  (labelled group "Window controls", focus/hover states, close danger hover);
  existing top buttons shift left to make room. 8 invisible pointer-only resize
  handles (4 px edges / 8 px corners) omitted when maximized. Only rendered when
  `backend.mode==='local'`; browser/PWA/demo layout unchanged.
- [x] **Rounded card styling kept, notches removed:** `html.desktop-shell`
  transparent body; `.desktop-stage` 12 px transparent margin + CSS drop-shadow;
  `.app.app--desktop` paper card radius 22 px with inset ring box-shadow (no
  layout-consuming border), padding 14/18/18 + gap 12 matching browser rhythm,
  inset 5 px hairline `::after`, maximized edge-to-edge mode, and desktop-shell
  flex overrides keeping compact card filling correctly under the ≤920 px
  browser breakpoint. Titlebar vars/rules and mask/punch-out notch CSS removed
  (no hole punches). `main.tsx` adds desktop-shell class synchronously in Tauri
  to avoid background flash.
- [x] **Accessibility/tests:** 4th axe scan for desktop frame passes zero
  violations with color-contrast disabled in jsdom (integrated window controls
  sit inside the existing header landmark with labelled group/buttons; the
  earlier titlebar-region landmark workaround was removed). DesktopFrame tests
  (3) cover `DesktopWindowControls` handlers/restore label + resize handles; App
  desktop-shell test verifies no titlebar/drag-zone, header drag attr only local
  mode, controls nested in `.header-actions`, 8 handles, browser path has none.
  Full suite **109 UI tests across 11 files**; Rust unchanged **62 core + 5
  desktop + 12 server + 3 doctests**; lint/typecheck/fmt/clippy clean;
  `npm run check` passed. Build **88.85 KB gzip JS / 6.40 KB gzip CSS / 0.49 KB
  gzip HTML** (raw 292.53 KB / 31.95 KB; budgets 100/20 met; JS grew ~5 KB from
  M3.5 due persistence + @tauri window API — monitor M4/M6 headroom).
- [x] **Runtime verification (real Tauri/WebView2, refined frame):** debug
  binary launched with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223`
  and driven via CDP + WinAPI on seeded data: Large 1164×444/card 1140×420/
  header 1104×36/main 1104×340; brand right 233, actions x558..1134 (width 576),
  window controls x1044..1134 (width 90), Today x957..1036, all same row,
  `headerFits=true`, `controlsInActions=true`, no titlebar/drag-zone,
  `maskImage=none`, radius 22 px, dragRegion deep, 8 handles; Maximize →
  1920×1040 work area, radius 0, `data-maximized=true`, handles 0, label
  Restore; Restore → 1164×444; trusted header-brand double-click maximizes;
  Compact → 844×328/card 820×304/main 784×224, brand right 226/actions
  x238..814 (12 px gap), window controls x724..814, header fits with
  `docWidth=844`, radius 22 px, handles 8, panel hidden; back Large →
  1164×444; Close exits process; zero console errors. Seeded real `PrintWindow`
  captures composited over neutral gradient with rounded clip (no notch cutouts)
  refreshed `docs/assets/today-panel.png` and `docs/assets/compact-heatmap.png`;
  seeded DB removed; final clean binary launched from empty DB (1164×444, PID
  24740) and left running for owner playtest.
- [x] Docs: ADR 0007, ADR 0008 (amended with history), roadmap v0.7/v0.8,
  README, ARCHITECTURE, UX, development, HANDOFF, both 2026-12-19 reviews
  (`layout-and-widget-frame` initial + `frame-header-integration` follow-up),
  verify-ularis skill, refreshed Large/Compact screenshots.

**Known gaps / out of scope:** native pointer drag-move from header and
edge/corner drag-resize not automated (callbacks/permissions tested, trusted
CDP header-brand double-click maximize verified, buttons runtime-verified;
owner playtest covers dragging/resizing); PrintWindow cannot capture alpha so
screenshots were composited over neutral backdrop with rounded 22 px clip (no
notches), actual desktop transparency relies on Tauri `transparent:true` +
transparent CSS (owner visual check in running app); Linux frameless/transparent
compositing unverified; layout preference per device (localStorage, not synced),
Compact/panel-hidden relaunch shrinks after first mount; M4 sync's ADR is now
**0011** after ADRs 0009 (scheduling) and 0010 (exports).

---

## M3.7 — Day-specific scheduling & schedule heatmap markers ✅ Done (2026-12-19, owner-directed)

**Goal (owner request):** include a day-to-day tracker showing only tasks
scheduled for specific days (for someone who only does X on Y days), with both
weekday recurring routines and future one-off tasks, and a heatmap
colour/gradient treatment. Owner chose "both" schedule models and approved the
agent's accessible plan.

**Delivered** (design in ADR 0009; review
`docs/reviews/2026-12-19-day-specific-scheduling-review.md`)

- [x] Migration 0003 `routines.weekdays_mask` (7-bit ISO Monday..Sunday mask,
  default 127 = daily, CHECK 1..127); existing routines/history unchanged.
  Domain `Routine.weekdays` list 1..7 + validation/mask helpers; daily
  `create_routine` wrapper preserved; `create_routine_with_weekdays`.
- [x] Weekday-aware materialization, archive cleanup, stats and streaks
  (scheduled occurrence streak skipping off days; today grace only when today
  scheduled; best streak compares immediate previous scheduled day; rolling
  30-day + heatmap day flags). Core tests cover Mon/Wed/Fri partial/full flow
  and validation; demo backend mirrors and tested.
- [x] Backward-compatible APIs: desktop `create_routine` and HTTP
  `POST /api/v1/routines` accept optional `weekdays` (omit = daily); responses
  include `weekdays`; no new commands/routes/permissions/plugins/network.
  Server HTTP test verifies weekdays round-trip, scheduled/unscheduled
  materialization and empty-list 400 validation.
- [x] Tasks tab: renamed "Recurring tasks"; compact 7-button weekday picker
  (`aria-pressed`, default all = daily, disabled Add when none) creates weekday
  routines; schedule labels "Daily/Weekdays/Weekends/Mon, Wed, Fri" in card
  meta; Today occurrences show `Routine` badge.
- [x] Today quick-add date field (defaults today, follows midnight when unset,
  `min=today`, rejects past; status announces future date, resets to today):
  schedules one-off tasks on existing `task_date`; today's list shows only
  tasks for today; future task appears read-only in that day's detail until it
  becomes Today. App tests cover both.
- [x] Main heatmap accessible secondary schedule marker: Overview loads routine
  flags on both tabs (refreshed after routine occurrence toggles); teal-blue
  corner dot with shape states (solid all done, half some, hollow missed/open,
  faint upcoming), updated aria labels, tooltip schedule line, `Scheduled`
  legend and caption; green adaptive intensity untouched (no colour-only
  meaning). Bundle remains under budgets.
- [x] Verification: `npm run check` passes — **115 UI tests / 11 files** (6 new),
  **64 core + 5 desktop + 13 server** tests + 3 doctests, lint/typecheck/fmt/
  clippy clean; build CSS 34.40 KB raw / **6.77 KB gzip**, JS 297.21 KB raw /
  **90.40 KB gzip**, HTML 0.99 KB / 0.49 KB gzip (hashes
  `index-BWJUteHp.css`, `index-DrTvU3DY.js`); Tauri debug build + seeded
  WebView2 CDP verified Overview date row/panel fit, today schedule marker
  aria/legend/Routine badge, Tasks heading/weekday picker fit, Compact
  844×328 exact geometry, zero console errors; refreshed desktop + hosted
  screenshots; clean final binary left running.
- [x] Docs: ADR 0009, ADR 0010 (export plan), roadmap v0.10, review, README,
  ARCHITECTURE, UX, development, HANDOFF, verify-ularis skill, refreshed
  screenshots.

**Known gaps / out of scope:** schedule cannot be edited after creation in
M3.7; future one-off tasks are read-only in day detail until their date;
heatmap schedule marker covers recurring routine schedules, not future one-off
pre-indication; schedule meta labels are English; startup/memory budgets still
unmeasured.

---

## M3.8 — Click-to-export notes & printable year overview ✅ Done (2026-12-19, owner-directed)

**Goal (owner request):** task/day notes downloadable by click (no OS drag-out
needed; right-click optional) and the entire year downloadable as a year-end
overview showing heatmap, data, notes, and tasks. Owner delegated overview
contents and format priority to agent recommendation (ADR 0010).

**Delivered** (ADR 0010; review `docs/reviews/2026-12-19-exports-deploy-packaging-review.md`)

- [x] Click-accessible download buttons: task-row `Export task "…"` (Today and
  day-detail rows, including routine rows), day-panel header `Export day`
  (disabled until loaded; flushes pending daily-note draft and includes current
  draft/tasks), heatmap footer `Download year overview`. Blob/anchor helper
  (`features/export/download.ts`) works in browser/PWA and desktop; **real
  Tauri WebView2 click downloaded correct Markdown file to Downloads** (test
  file removed), no native drag-out plugin/capability, no deps.
- [x] Pure builders (`features/export/builders.ts`): task Markdown (title/date/
  status/type/notes verbatim), day Markdown (completion, checkbox tasks,
  routine tag, task notes, daily note), self-contained printable HTML year
  overview (year heading/generated date, stats, inline SVG heatmap with legend
  + schedule dots, routine cards schedule/stats/mini-grids, chronological day
  log tasks/task notes/daily notes, print CSS, no external URLs); `escapeHtml`
  and safe filename sanitization tested with `<script>`/quote injection,
  Unicode/newlines; filenames `ularis-task-YYYY-MM-DD-slug.md`,
  `ularis-day-YYYY-MM-DD.md`, `ularis-YYYY-overview.html`.
- [x] Read-only data path: core `YearExport { year, tasks, notes }` +
  `get_year_export` (active tasks ordered date/creation + active notes ordered
  date, invalid year/corrupt data errors, tests); desktop command
  `get_year_export` (no new permissions); server `GET /api/v1/export?year=`
  (auth/no-store via existing middleware + test); UI `TaskBackend.getYearExport`
  across tauri/http/demo + tests; no 365-request loop.
- [x] Verification: full `npm run check` passes — **125 UI tests / 12 files**
  (new `builders.test.ts` 5 tests, backend/http export tests, App export click
  tests incl. note flush), **67 core + 5 desktop + 14 server** tests + 3
  doctests, lint/typecheck/fmt/clippy clean. Build CSS 35.08 KB raw / **6.83 KB
  gzip**, JS 311.26 KB raw / **95.07 KB gzip**, HTML 0.99 KB / 0.49 KB gzip
  (hashes `index-D-3wmjEv.css`, `index-BPnlve5P.js`; under 100/20 budgets,
  ~4.9 KB JS headroom remains — monitor). Real release Tauri CDP verified
  export buttons/footer fit Large 1164×444 and Compact 844×328, Tasks intact,
  zero console errors; refreshed desktop + hosted screenshots; clean final
  release portable binary left running.
- [x] Docs: ADR 0010 implemented status, roadmap v0.11, review, README,
  ARCHITECTURE, UX, development, HANDOFF, skill, hosting.
- **Out of scope / follow-ups:** native OS drag-out; baked `.pdf` generator
  (print/Save as PDF from HTML for now, needs owner approval if wanted after
  budget check); zip archives; task-note editing UI beyond including existing
  task notes data.

---

## M3.9 — Built-in desktop Phone host + standalone host script ✅ Done (2026-12-20, owner-directed)

**Goal (owner request):** create an exe/script that builds and hosts the PWA on
desktop Windows or Linux; if possible embed the local server in the desktop app
behind a toggleable "Phone" button (like heic-converter) so with Tailscale this
PC can serve Ularis to a phone anywhere on the tailnet.

**Delivered** (ADR 0013; review `docs/reviews/2026-12-20-phone-host-review.md`)

- [x] Desktop shell now depends on `ularis-server`/`axum`/`tokio` (workspace
  `uuid` gained `v4` for random tokens; no new external crates) and embeds a
  token-protected PWA/API server started/stopped by thin Tauri commands
  `start_phone_host`, `stop_phone_host`, `get_phone_host_status` (no new
  capability permissions/plugins). Server opens a separate SQLite connection to
  the same local DB (schema v3), always enforces the shared server auth token,
  binds the first free port in `4173–4182` on `0.0.0.0`, and shuts down
  gracefully via oneshot + process exit.
- [x] Token is a persistent 64-hex-char random value stored in
  `%APPDATA%\com.ularis.desktop\phone-host-token.txt` (mode 600 on Unix); delete
  while closed to rotate. URL detection probes Tailscale MagicDNS route
  (`100.100.100.100:53`) then LAN default route, dedupes IPv4s, appends
  localhost; on this PC returns `http://100.64.0.10:4173/` (Tailscale),
  `http://192.168.1.10:4173/` (LAN), `http://127.0.0.1:4173/`.
- [x] Desktop-only header **Phone** pill (matching Today/pill styling,
  `aria-pressed`, disabled while busy, fits Compact header with 27 px brand gap)
  opens a labelled modal dialog with all URLs, read-only token select-all +
  Copy button, hint, **Stop phone access**, and **Close**. Clicking Phone while
  on reopens the dialog; Stop closes port/dialog and clears pressed state;
  browser/PWA never shows the Phone button/dialog.
- [x] `npm run package:windows` copies `apps/ui/dist` to
  `release/Ularis/web/` so the portable release exe can serve the PWA; README
  documents keeping folder together, Phone button/token file, and host script.
- [x] `npm run host:pwa` (`scripts/host-pwa.mjs`, Windows/Linux) builds UI +
  release server (`--no-build` optional), shares the same app-data DB/token or
  honors `ULARIS_DB_PATH`/`ULARIS_AUTH_TOKEN`, binds `0.0.0.0:4173`, prints
  Tailscale/LAN/localhost URLs + token, forwards Ctrl+C; verified full build +
  health/auth tasks + clean stop.
- [x] Verification: `npm run check` passes — **125 UI tests / 12 files**, **67
  core + 6 desktop + 14 server** tests + 3 doctests; build CSS 38.00 KB raw /
  **7.21 KB gzip**, JS 314.91 KB raw / **95.97 KB gzip**, HTML 0.99 KB / **0.50
  KB gzip** (hashes `index-IRBrGYZk.css`, `index-CzglABQ_.js`; ~4.0 KB JS
  headroom — monitor); release portable folder includes `web/`; real Tauri CDP
  + HTTP verified Phone button/dialog/URLs/token, Stop/port close, health
  authRequired true, unauth 401, token 200, index relative assets/manifest,
  Tailscale-IP health 200, zero console errors; standalone script verified.
- [x] Docs: ADR 0013, review, roadmap v0.12/M3.9, README, ARCHITECTURE, UX,
  development, hosting, HANDOFF, skill, refreshed desktop screenshots.
- **Limits:** built-in server is plain HTTP (tailnet/LAN encrypted by Tailscale
  or trusted LAN; token protects API); PWA install/offline still needs HTTPS
  reverse proxy (`deploy/` + `docs/hosting.md`), phone hardware remote test not
  performed; desktop UI doesn't live-refresh phone writes until M4 sync.

---

## M5 - Packaging & installers (In progress - Windows portable + NSIS done; Linux `.deb`/AppImage built/launch-smoke verified v0.20; real-desktop/clean-VM checks remaining)

**v0.11/v0.12 delivered (ADR 0012/0013):** `npm run package:windows` builds
Tauri release `--no-bundle` and creates git-ignored `release/Ularis/` with
`Ularis.exe`, `web/` PWA assets (for the embedded Phone host), `README.txt`,
`Create Desktop Shortcut.cmd` and creates `Desktop\Ularis.lnk`; verified launch
from clean DB (window 1164×444), shortcut target, runtime download/UI/Phone
host, data preserved in `%APPDATA%\com.ularis.desktop`. Remaining M5 scope
below (Linux packages, CI artifact builds/checksums, versioning/changelog).

---

## M4 — Sync (Done 2026-12-20 — phase 1 merge engine + `/api/v1/sync`; phase 2 desktop reqwest client/settings/UI/schema guard/live refresh; ADR 0014)

**Goal:** use Ularis on desktop and phone with the same history, even when one
side was offline. The owner asked for sync to be an early priority for daily
use; it now follows immediately after the hosted web/PWA so phone data and
desktop data can converge before packaging/hardening.

**Phase 1 delivered (2026-12-20, ADR 0014):**

- Core full-snapshot merge engine (`crates/core/src/domain/sync.rs`,
  `storage/sync_repo.rs`): tasks/notes/routines include tombstones; pure
  deterministic symmetric last-write-wins union (total row order starts at
  `updated_at` with fixed field tiebreak); validation/normalization of incoming
  rows before merging; atomic replacement transaction; same-id task tombstones
  and cross-device routine-occurrence collisions (same `(routine_id, task_date)`
  different ids collapse to the greater row, winner id propagates); schema
  version `SYNC_SCHEMA_VERSION = 3` mismatch rejection before touching data.
- Server `POST /api/v1/sync`: authenticated full-snapshot merge returning the
  canonical merged snapshot including `schemaVersion`; route-specific 4 MiB
  body limit (ordinary routes stay 128 KiB); JSON validation errors including
  schema mismatch; integration test covers auth, merge visibility via ordinary
  reads, LWW, >128 KiB snapshot, validation, and mismatch 400.
- Review: `docs/reviews/2026-12-20-sync-engine-review.md`.

**Phase 2 delivered (2026-12-20, ADR 0014; owner chose Rust `reqwest` +
reuse of server access token):**

- Desktop `apps/desktop/src-tauri/src/sync.rs` + thin async Tauri commands
  `get_sync_info`, `save_sync_settings`, `sync_now`, `auto_sync`;
  owner-approved `reqwest` 0.13.5 in desktop crate (`json` + `rustls`, 20 s
  timeout), no new JS/Tauri plugin permissions. Settings stored locally at
  `sync-settings.json` (server URL validated http/https, no credentials/query/
  fragment; token ≥16 chars no whitespace; device name ≤80; Unix mode 600);
  token never logged/bundled; saving resets fingerprint. Sync posts full
  snapshot with Bearer token to `{server}/api/v1/sync`, merges canonical response
  into local DB, records FNV-1a last-synced fingerprint for pending/auto skip,
  and returns calm `synced`/`offline`/`error` outcomes (unreachable, 401/403,
  413 >4 MiB, 429, bad JSON) without blocking local logging.
- Desktop-only footer **Sync** button (hidden in browser/PWA) showing
  unconfigured/pending/syncing/synced/offline/error + accessible modal dialog
  (Server URL, Access token, Device name, status `role=status`, inline
  `role=alert` errors, Save/Sync now/Close). Auto-sync triggers ~1.5 s after
  local data changes settle, on focus/online, and 30 s retry while configured.
  Successful sync refreshes today's tasks, heatmap summaries, routines,
  past-day tasks, and reloads an unedited daily note so pulled server changes
  appear without restart.
- Tests/verification: full `npm run check` exit 0 — **128 UI tests across 13
  files** (3 new `SyncControls.test.tsx`), **70 core + 9 desktop + 15 server**
  unit tests + **3 doctests**; build **97.38 KB gzip JS / 7.36 KB gzip CSS /
  0.50 KB HTML** (`index-BlrXCzFo.css`, `index-BFIMXPuJ.js`; ~2.6 KB JS
  headroom remains — monitor). Real release desktop (`release/Ularis`, 16.45 MB
  + `web/`) CDP + token-protected server verified manual push/pull, pulled server
  task + day note appearing live, offline message with local task intact,
  restore sync, auto-sync push, compact 844×328 fit (footer 746×34, Sync 65×24,
  header gap 27, docWidth 844), zero console errors; Large/Compact screenshots
  refreshed; final clean release PID 23564 left running from empty DB.
- Review: `docs/reviews/2026-12-20-desktop-sync-client-review.md`.

**Original scope / exit criteria (status):**

- ADR first: sync topology, auth/pairing, conflict resolution, deletion
  handling via tombstones, clock-skew assumptions, limits. *(Delivered ADR
  0014 phase 1+2.)*
- API: authenticated push/pull endpoints with cursors; server-side validation;
  idempotent retries; transactional writes. *(Delivered as full-snapshot
  `POST /api/v1/sync`; cursors deferred as accepted personal-scale choice.)*
- Desktop: pairing screen/settings, manual "sync now", automatic sync when
  local changes exist and server reachable, clear status (synced/pending/offline/
  error) that never blocks local use. *(Delivered phase 2.)*
- Tests: simulated two-device create/edit/delete/conflict, offline queue replay,
  auth failure, schema version mismatch. *(Core/server snapshots simulate two
  devices incl. tombstones/conflicts; desktop real-server test covers auth
  failure/idempotence/offline/auto skip; real UI run covers offline replay/
  auto-sync/live pull refresh; schema mismatch rejected in core/server.)*
- Exit criteria: two clients converge after offline edits; no data loss in
  tested conflicts; desktop usable with server off/misconfigured; security
  review recorded. *(Met for simulated/verified flows; honest limits: LWW clock
  skew, token reuse/no per-device revocation, 4 MiB cap, tombstones never
  purged, phone PWA remains online-only with no offline phone write queue, no
  physical second-desktop/real-phone remote run.)*

---

## M4.5 — Physical day tags & scan station (In progress — phase 1 + one-off task transfer done 2026-12-20, owner-directed; ADR 0015)

**Goal:** bring the heatmap calendar into the physical world with a small set
of reusable unique-ID tags (7 weekly or 31 monthly) linked to days, scannable
by phone (QR/NFC) or an always-open PC station to open that day and complete
undone tasks, saving to the app and syncing.

**Phase 1 delivered (2026-12-20, ADR 0015):**

- Stays in Ularis (recommended, not a separate calendar app): tags are thin
  physical pointers to days/tasks; optional station helper later is a small
  companion module sharing Ularis DB/API/auth/sync.
- `day_tags` migration 0004 + core repo/validation (UUIDv7 opaque ID, optional
  label ≤80, optional assigned_date, tombstones) + sync schemaVersion 4
  (`SyncDayTag` LWW merge, assignments/tombstones propagate; old clients fail
  clearly 400).
- Authenticated server routes `/api/v1/day-tags` GET/POST and
  `/api/v1/day-tags/{id}` GET resolve/PATCH/DELETE; desktop Tauri commands
  `list_day_tags`, `get_day_tag`, `create_day_tag`, `rename_day_tag`,
  `assign_day_tag`, `delete_day_tag`, `render_day_tag_qr`; shared backend
  `resolveDayTag` for desktop/HTTP.
- QR/NFC payload is only `{validated base}/?tag={uuid}` (no dates/tasks/token).
  App reads `?tag=` after existing auth on phone/PWA and resolves via backend;
  unassigned/unknown gives calm error; opens Overview/Large + Day panel.
- Past day detail rows now have completion checkboxes (future stays read-only)
  updating heatmap summaries/routine stats; **transfer/reschedule for one-off
  tasks delivered in v0.17** (Move arrow + lazy Move task dialog, core/server/
  desktop/HTTP/demo `transferTask`, routine occurrences rejected/hidden, lists +
  heatmap refresh; review `2026-12-20-task-transfer-review.md`).
- Desktop-only **Settings → Day tags** item (v0.16 header menu; originally footer
  button) opens lazy-loaded dialog (create/rename/
  assign/delete, scan/open field, tag URL base stored locally, Download QR
  labels printable HTML with local Rust `qrcode` SVG + same URLs/NFC NDEF
  note). Browser/PWA hides Tags; initial JS 98.80 KB gzip + 3.10 KB lazy chunk.
- Recommended hardware: phone camera QR/NFC NTAG213/215 NDEF URI into HTTPS
  Tailscale/PWA; PC USB 2D QR/NFC keyboard-wedge reader emitting URL+Enter into
  focused scan field; dedicated always-open station helper/OS deep-link is
  phase 2 after hardware validation.
- Security audit recorded in `docs/reviews/2026-12-20-security-audit.md` with
  fixes applied alongside feature: sync rejects redirects (tested), server CSP
  `object-src 'none'` + COOP/CORP, Tauri CSP hardening, HSTS in deploy
  templates, private-file creation permissions, CSPRNG token doc. Physical tag
  design uses opaque IDs + auth-protected resolve + local QR + escaped sheet.
- Review: `docs/reviews/2026-12-20-physical-day-tags-review.md`.
- Verified: `npm run check` exit 0 — **132 UI tests/14 files + 73 core + 12
  desktop + 16 server + 3 doctests**; lint/tsc/fmt/clippy clean. Build initial
  **98.80 KB gzip JS / 7.45 KB CSS / 0.50 KB HTML** (`index-CpBAqKV_.js`,
  `index-CkdBWi70.css`) + lazy **3.10 KB gzip** `TagsDialog-1kPMHfYF.js`.
  Real release portable (`Ularis.exe` 16,742,912 bytes + `web/`) CDP + seeded
  DB verified Tags/Sync/Year footer fit Large and Compact 844×328 (footer
  746×34; Tags 42×24, Sync 53×24, Year 98×24 inside; header brand gap 27;
  docWidth 844); Tags dialog create/assign 2026-12-09, actual QR download
  13,674 bytes containing `<svg`/tag ID/label/NFC note; scan `?tag=` URL opened
  Dec 9, 2026 past day and completed open Exercise task; zero console errors;
  screenshots refreshed.

**Remaining phase 2 / follow-ups (hardware deferred until owner has funds):**

- **Owner decision (2026-12-20):** defer purchases/hardware implementation
  until funds are available; the recommended path is approved and will be
  implemented then:
  - Recommended physical setup: **NTAG213/215 NFC NDEF tags + printed QR
    labels** (reusable 7 weekly or 31 monthly opaque `?tag=<uuid>` URLs);
    phone camera QR/NFC tap into the hosted HTTPS Tailscale PWA; PC **USB 2D
    QR/NFC keyboard-wedge reader** emitting URL+Enter into the Tags dialog scan
    field.
  - Always-open PC station helper: keyboard-wedge focus capture / OS URL
    deep-link / autostart-kiosk option without risky global keyboard hooks; add
    an optional in-app NFC write flow (Web NFC Android Chrome or NFC Tools/NDEF
    workflow); validate on actual purchased hardware and run physical
    QR/NFC/phone playtests.
- ~~Transfer/reschedule task to another day~~ **Done 2026-12-20 for one-off
  tasks** (Move dialog, core/server/desktop/UI; routine occurrences rejected/
  hidden; review `2026-12-20-task-transfer-review.md`).
- Physical tag hardware tests and owner playtest; watch tight initial JS
  headroom (~0.5 KB at v0.17). M5 Linux/CI/versioning + M6 hardening/v1 remain
  separately pending.

---

## M5 — Packaging & installers (In progress — v0.18 release engineering; v0.20 NSIS completion + Linux `.deb`/AppImage launch-smoke 2026-12-21)

**Goal:** install Ularis like a normal app on Windows, and produce repeatable
Linux builds.

**v0.20 progress (2026-12-21):** MIT `LICENSE` + metadata/license page; explicit
NSIS config (currentUser, English, installer icon, embedded WebView2
bootstrapper, publisher `Ularis`, GitHub homepage); NSIS install 0.19.0 ->
create task -> upgrade 0.20.0 preserving DB -> uninstall preserving app data
verified on current Windows profile (installer 6,503,681 bytes SHA-256
`5f5b1922...75b4`, unsigned); portable `Ularis.exe` 16,790,016 bytes SHA-256
`8e4c7e40...50da`, SHA256SUMS 14/14; GitHub remote/CI first run success
(`50737516433`); full `npm run check` exit 0. **Linux bundles built and
smoke-verified (Ubuntu 24.04 WSL2):** `Ularis_0.20.0_amd64.deb` 7,396,918 bytes
SHA-256 `483f835a...5eede3` (`libwebkit2gtk-4.1-0, libgtk-3-0`) and
`Ularis_0.20.0_amd64.AppImage` 85,445,112 bytes SHA-256 `6a9475bf...76d8d2`,
copied with `SHA256SUMS.txt` to git-ignored `release/linux/`; `npm run check`
passed on Linux (136 UI + 74 core + 13 desktop + 18 server + 3 doctests);
extracted `.deb` and AppImage launched under Xvfb+openbox (`Ularis` window
1164x444, empty 61,440-byte schema-v4 DB in `~/.local/share/com.ularis.desktop/`);
Linux release server health 0.20.0 authRequired true, `/` 200,
unauth tasks 401, bearer `[]`. Added `docs/install.md`. Remaining before Done:
real Linux compositor frameless/transparency/resize check + clean-VM
package-manager install, optional separate clean Windows VM/interactive wizard
visual check, install-guide owner sign-off, release tag/publish decision; repo
workflows are local-only/git-ignored (2026-12-21 hygiene cleanup).

**v0.18 progress (2026-12-20):** single-source version `0.18.0` across npm
workspaces/Cargo/Tauri/package-lock/CHANGELOG + `npm run version:check` in
`npm run check`; `CHANGELOG.md`; `docs/release.md` release checklist;
`release/Ularis/SHA256SUMS.txt` (14 file hashes) in the portable folder;
NSIS installer script built `Ularis_0.18.0_x64-setup.exe` (4,599,566 bytes,
SHA-256 `45736a06...b479`); Linux `.deb`/AppImage npm script; CI dependency
audit job (npm production audit passes locally, RustSec cargo audit configured);
tag release workflow producing Windows/Linux workflow artifacts + checksums
(not yet run on GitHub). Remaining before Done: clean-profile Windows
installer install/upgrade/uninstall verification, Linux `.deb`/AppImage build +
runtime verification via CI/Linux host, first GitHub CI/release run, and owner
release sign-off/go decision.

**Scope**

- Windows: NSIS (and/or MSI) installer via `tauri build`; verify install,
  upgrade, uninstall, data folder preserved; WebView2 requirement documented.
- Linux: `.deb` and AppImage (or distro-appropriate packages) built in CI or a
  documented Linux environment; runtime dependencies listed.
- Versioning: single source of truth for app version (likely Tauri/Cargo and
  package manifests aligned); release checklist; changelog.
- CI: builds artifacts on tags, runs full checks, attaches checksums; code
  signing explicitly out of scope unless owner decides later.
- Docs: install guides for end users and build-from-source guide.

**Exit criteria**

- A clean Windows machine/user profile can install, launch, create a task, and
  uninstall following only the README/docs.
- Linux artifact builds and launches in a clean environment (CI or VM notes).
- Release checklist executed once and recorded.

---

## M6 - Hardening & v1.0 (In progress / partial)

**Goal:** confidence to call it 1.0 and leave it running every day.

**Progress through v1.0.0:** MIT license done v0.20.0; JSON backup/restore
done v0.23.0; desktop rolling backups done v0.25.0; backup/sync v4 fixture +
policy and maintenance scripts (`check:bundle`, `audit:deps`, `version:bump`,
`release:verify`) done v0.26.0; Tasks CSV export (viewed year active tasks)
done v0.27.0; recurring routine weekday schedule editing (no schema bump, ADR
0016) done v0.28.0; scheduled server JSON backups + corrupt-DB recovery
guidance (ADR 0017) done v0.29.0; measured performance/a11y evidence + live
axe audit + Settings menu label-in-name fix done v0.30.0; startup, bundle,
server RSS and toggle pass (details in `docs/performance-a11y-evidence.md`);
owner revised the desktop idle-memory budget on 2026-12-23 (ADR 0018: ≤350 MB
summed working set / ≤250 MB private commit on the Windows WebView2
reference; measured 334.3 / 187.4 MB passes); security audit done; axe tests +
keyboard paths exist; `check:bundle` enforces 100 KB JS / 20 KB CSS gzip
budgets. Browser-local IndexedDB static PWA mode + validated schema-v4
JSON backup/restore + explicit **Use this browser only**/`?local=1` selection
+ **Browser only** badge + real Chrome static/offline/axe smoke done v0.31.0
(ADR 0019; schema v5 store since v0.33.0 upgrades v4).
**Owner-added backlog item (2026-12-23): Disability accessibility pass** —
assisted/automated portion done **v0.32.0** (ADR 0020: shared modal focus/
Escape/trap/restore across all dialogs, forced-colors heat/routine/focus
states, 24 px non-heatmap targets, conditional aria-controls, TagsDialog row
labels; Chrome/WebView2 axe 0 violations; 168 UI/18 files; initial JS 98.92 KB
Vite / 97.76 KB check, CSS 8.31/8.24 KB; evidence
`docs/disability-accessibility-pass.md` + `docs/assets/forced-colors-v0.32.png`).
**v0.33.0** added the approved **"waiting on / delegated to" task metadata**
(ADR 0021: optional 120-char `waitingOn`, inline edit field, open-row chip,
`Waiting on others (N)` filter, Markdown/HTML/CSV export support, migration
0005 + schema v5 with lossless v4 backup/sync/browser-local upgrade and
`backup-v5.json`; 171 UI/18 files + 79 core + 4 backup-compat; initial JS
99.45 KB Vite / 98.28 KB check, CSS 8.48/8.40 KB; release WebView2 smoke axe 0
+ forced colors). **v0.34.0** added the desktop-only **Always on top** pin
(ADR 0022: `Settings -> Always on top` Off/On, two core window permissions,
`ularis.alwaysOnTop` localStorage restored on launch, browser/PWA hidden; no
new dependency; 176 UI/19 files; 99.68 KB Vite / 98.50 KB check, CSS
8.48/8.40 KB; release WebView2 smoke Off/On/relaunch OS pin + axe 0).
**v0.35.0** code-growth simplification pass (shared offline
`backendHelpers.ts`, lazy demo backend out of the initial bundle, dead/internal
helper cleanup, no feature/schema/dependency change; 178 UI/19 files; 97.47 KB
Vite / 96.36 KB check, CSS 8.48/8.40 KB; Chrome static + WebView2 smokes axe 0,
zero exceptions).
**v0.36.0** completed approved simple-improvement #4: delete/Undo shows an
accessible 4 s "Task restored." status with retry on restore failure, and
Today/day-detail empty/first-run hints are clearer; UI-only, no schema/
dependency change; 180 UI/19 files; 97.67 KB Vite / 96.58 KB check, CSS
8.52/8.44 KB; Chrome static + WebView2 smokes axe 0, zero exceptions.
**v0.37.0** completed approved simple-improvement #8 (ADR 0023): hosted
`ularis-hosted-cache` IndexedDB snapshot, local-first offline writes/reload,
debounced `POST /api/v1/sync` merge with in-flight edit guard, offline reopen +
direct-HTTP fallback, neutral sync badge/live refresh, online-only backup
restore; 188 UI/20 files; 98.18 KB Vite / 97.04 KB check, CSS 8.53/8.46 KB; real
server offline/reconnect + static/WebView2 smokes axe 0, zero exceptions. Owner
moved **QR pairing for Sync/Phone** to last (pending opt-in/short-lived token
design).
**v0.38.0** completed the accessibility quick pass (ADR 0024): owner chose
documented exception + alternatives for heatmap 10–24 px WCAG 2.2 2.5.8 (keep
dense grid; keyboard/day-detail/Day alternatives; no strict conformance claim)
and a live owner-guided pass deferred to daytime after manual Narrator audio
check. Fixed weekday/Undo/routine-confirm targets, completed-title hover/focus
contrast, inline task/routine + delete/Undo/restore + modal focus return
(`data-autofocus`), gate status/autofocus/describedby, Always on top
`menuitemcheckbox`, Share preview `role="img"`, and quick-add polite
announcement; 195 UI/21 files; 98.76 KB Vite / 97.62 KB check, CSS 8.54/8.47 KB;
live Chrome audit 0 target failures/0 axe, static/WebView2/hosted smokes.
**v0.39.0** verified and pinned the **Node 22 LTS toolchain** (Node 22.24.0 /
npm 10.9.9; `engines.node >=22.12.0` in package/lock; `.nvmrc` and
`.node-version` 22.24.0; clean `npm ci` 248 packages/0 vulnerabilities; full
`npm run check` exit 0 with 195 UI/21 and identical UI asset hashes; Windows
portable/NSIS rebuilt + static/WebView2/hosted 0.39.0 smokes passed under Node
22; `release:verify` passed; `clean:debug` freed 6.72 GB; clean release PID
31176; no app behavior/schema/server/dependency change; review
`docs/reviews/2026-12-25-node-22-lts-toolchain-v0.39-review.md`).
**v0.40.0** built the **static app hub** locally (ADR 0025): plain HTML/CSS
hub source under `hub/`, config `hub/site.json` (canonical
`https://apps.nottco.com/`, optional donation slot hidden, app build array),
`npm run build:hub` -> `hub/dist/` (hub at `/`, Ularis production UI at
`/ularis/`), `preview:hub`, and dependency-free `check:hub` wired into
`npm run check`. Hub output 196,826 B (0 JS) + Ularis copy 468,679 B; live
Chrome axe 0 desktop 1280/mobile 360 (22 passes each), no 360 overflow,
non-inline controls ≥24/44 px, 0 scripts/0 external requests, demo/local links
open Demo · not saved / Browser only + service worker ready. Full check/
smokes passed at 0.40.0 (195 UI/21, identical bundle); Windows artifacts rebuilt
(portable SHA `de31e6c0…81dc`, NSIS `505479dd…c0f7`, PID 19944). Cloudflare
Pages deployment/DNS, GitHub Release upload, second app card and donation URL
remain owner ops. Review `docs/reviews/2026-12-25-static-app-hub-v0.40-review.md`.
**v0.41.0** added **finite recurring routines** (ADR 0026): optional inclusive
`routines.end_date` (migration 0006) + Tasks-tab Repeat select (Ongoing,
1 week = 7 inclusive days, 2 weeks, 1 month, Custom end date), ENDED read-only
cards keeping history, stats cutoff/streak 0 after the end date, core validation,
Tauri/HTTP/browser-local/demo parity; sync/backup schema **v6** with lossless
v4/v5 upgrades + `backup-v6.json`. Components of `npm run check` passed at
0.41.0: 200 UI/21 + 82 core + 5 backup-compat + 14 desktop + 24 server lib +
1 server main + 3 doctests; bundle 99.56 KB Vite / 98.40 KB check (1.60 KB
headroom), CSS 8.63/8.54 KB; browser/WebView2/hosted smokes axe 0; Windows
artifacts portable SHA `9fcfaf13…2071`, NSIS `f82c7886…3e78`, PID 18172.
Review `docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md`.
**v0.42.0** implemented **Projects + focused accessible timeline** (ADR 0027;
research `docs/projects.md`): migration 0007 `projects`/`project_dependencies`
+ task `project_id`/`parent_task_id`/`end_date`/`is_milestone`; one-level
subtasks/milestones/parent completion roll-up; finish-to-start dependencies
with cycle/duplicate rejection and minimal forward date push; delete project
detaches tasks/dependencies; Tauri/HTTP/browser-local/demo/hosted parity; lazy
Projects tab + lazy Tasks consistency board; accessible task table + original
SVG timeline (Week/Month zoom, bars/milestones/arrows/Today line) + Project
badges in Today; schema/sync **v7** with lossless v6/v5/v4 upgrades +
`backup-v7.json`. Full `npm run check` exit 0 at 0.42.0: 209 UI/22 + 87 core
+ 7 backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests;
bundle 96.83 KB Vite / 95.72 KB check (4.28 KB headroom), CSS 10.54/10.43 KB;
browser/WebView2/hosted smokes axe 0; Windows artifacts portable SHA
`5a066af2…aff8` (17,586,688 B), NSIS `38a52e1f…1392` (6,697,868 B), PID
27276. Limits: FS only, inclusive calendar days, parent dates not auto-spanning
children, no resources/costs/baselines/critical path/drag yet. Review
`docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`.
**v1.0.0** fixed the v0.42 project limits (ADR 0028; research
`docs/projects.md`): per-project working weekdays (default every day) +
non-working dates, FS/SS/FF/SF dependencies with 0-3650 working-day lag,
parent date auto-span, derived critical path, baseline save/update/clear +
timeline bars, optional assignee/flat cost/currency total, pointer drag move/
resize + accessible table editor; migration 0008 + sync/backup v8 with
lossless v7/v6/v5/v4 upgrades + `backup-v8.json`. Full `npm run check` exit 0
at 1.0.0: 215 UI/22 + 94 core + 8 backup-compat + 14 desktop + 25 server lib +
1 server main + 3 doctests; bundle 97.05 KB Vite / 95.95 KB check JS (4.04 KB
headroom), CSS 11.17/11.04 KB, HTML 0.49 KB; browser/WebView2/hosted smokes
axe 0/zero exceptions; Windows artifacts portable SHA `c6b713b0...6463`
(17,991,680 B), NSIS `98ab94db...fd66` (6,787,602 B), `release:verify` pass,
`clean:debug` 10.69 GB, PID 27684; tag `v1.0.0` annotated/pushed. Owner-
accepted known issues in `docs/known-issues.md`; review
`docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md`.
v1.0.0 is tagged; remaining owner-accepted known issues/ops are recorded in
`docs/known-issues.md` (Linux artifacts v0.24.0, owner live Narrator/keyboard
+ external disabled-user/native AT sessions, clean-VM checks, unsigned
installers, Cloudflare hub deployment/GitHub Release upload, hosted-sync/off-
device encrypted backups, QR pairing last, native mobile decision/future
roadmap).

**v1.1.0** continues assistive measures and ships auto-updating installers
(ADR 0029): Rust `check_for_updates`/`install_update` commands with
`tauri-plugin-updater` 2.14.1 + pinned public key + GitHub Releases
`latest.json` endpoint; lazy `UpdateDialog` prompting before install, progress
live region/progress bar, portable-copy manual notice, optional launch check
default On (`ularis.updates.autoCheck`); public tag release workflow with
`workflow_dispatch` dry-run building Windows/Linux artifacts + updater
signatures and publishing GitHub Release + `latest.json`; optional Windows
Authenticode certificate secrets + `windows-signing.mjs` +
`release:verify --require-signed`; accessibility skip link/shortcut
metadata/modal `inert`/`prefers-contrast: more`/focus/status/error
descriptions. Full `npm run check` exit 0 at 1.1.0: 224 UI/23 + 94 core + 8
backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests; bundle
97.60 KB Vite / 96.52 KB check JS, CSS 11.48/11.35 KB, HTML 0.49 KB; release
WebView2 smoke axe 0/zero exceptions; local unsigned artifacts portable SHA
`9b20fa9f...a770` (19,445,760 B) / NSIS `c04496c1...b8ad` (7,137,942 B) +
`Ularis_1.1.0_x64-setup.exe.sig`. **Published v1.1.0:** secret
`TAURI_SIGNING_PRIVATE_KEY` configured; dry-run run `52022612375` green; tag
`v1.1.0` on `5d7e9a0` / run `52024140503` published
https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0 with Windows portable
zip 7,592,732 B SHA `56a3e170...2584`, NSIS 7,125,126 B SHA `393fa37f...b4a7`
+ `.exe.sig`, Linux .deb 8,596,616 B SHA `f1f53e85...9f83`, AppImage
91,392,504 B SHA `c3131a24...7b22` + `.AppImage.sig`, checksums and
`latest.json` 4,720 B; manifest signatures/asset hashes verified; live portable
update check reports "Ularis 1.1.0 is up to date." Real upgrade test: temporary
signed 1.0.9 test NSIS (not published; version restored) installed, live manifest
prompted 1.1.0, Install update upgraded installed exe 1.0.9 -> 1.1.0 (restarted,
DB preserved), test uninstalled/portable restored. Owner backburnered Authenticode
certificate (no monthly subscription): published Windows builds remain unsigned;
integrity uses Tauri updater signature + HTTPS + published SHA256SUMS manifests
(SHA-256 does not replace SmartScreen trust). Remaining owner ops: clean-VM/real
Linux checks, optional free SignPath/paid cert if revisited;
human live assistive-tech sessions deferred (see `docs/known-issues.md`,
`docs/signing.md`, review `docs/reviews/2026-12-26-v1.1.0-assistive-and-updater-review.md`).

**Scope**

- Measure and record all performance budgets on reference hardware (startup,
  memory, bundle, server RSS); optimize or formally re-negotiate budgets with
  the owner.
- Backup/export/import: portable JSON (and optionally CSV) export and restore,
  documented backup steps for desktop and server databases. (JSON backup/
  restore done v0.23.0; desktop rolling backups done v0.25.0; v4 fixture +
  policy done v0.26.0; Tasks CSV export done v0.27.0; routine weekday
  schedule editing done v0.28.0 (schema stays v4); server scheduled JSON
  backups + corrupt-DB recovery guidance done v0.29.0 (ADR 0017);
  browser-local IndexedDB static PWA mode + validated JSON backup/restore done
  v0.31.0 (ADR 0019). Daily-note/import CSV coverage and browser-to-server
  sync remain future.)
- Accessibility audit (keyboard-only run, screen-reader smoke test, contrast
  verification); security review/threat model of server and sync.
- **Disability accessibility pass (owner-added 2026-12-23; assisted/automated
  portion done v0.32.0, ADR 0020; quick pass v0.38.0, ADR 0024):** shared
  modal focus/Escape/trap/restore, forced-colors heat/routine/focus states,
  24 px non-heatmap targets, conditional aria-controls, TagsDialog row labels,
  live Chrome/WebView2 axe 0 and accessibility-tree/reflow/reduced-motion
  evidence in `docs/disability-accessibility-pass.md`. v0.38.0 quick pass:
  owner chose documented exception + alternatives for heatmap 10–24 px 2.5.8
  (ADR 0024); fixed weekday/Undo/routine-confirm 24 px targets, completed-title
  contrast, task/routine/delete/Undo/modal focus returns, gate status/focus/
  description, Always on top checkbox semantics, Share preview role, quick-add
  live announcement; 195 UI/21 files; live Chrome audit 0 target failures/axe 0;
  static/WebView2/hosted smokes. Remaining human pass: owner live Narrator/
  keyboard session (deferred to daytime) + disabled participants and real
  NVDA/JAWS/Narrator/VoiceOver/TalkBack, switch/voice control, low-vision
  zoom/reflow/high-contrast, motor/cognitive/ADHD load, phones, reduced motion;
  record findings/fixes.
- Crash/restart resilience, corrupt-DB guidance (done v0.29.0: `docs/hosting.md` ?7 + server startup error hint), log redaction check.
- Decide whether native mobile wrappers are worth it versus the PWA.
- Add the chosen open-source LICENSE file (done v0.20.0: MIT `LICENSE` with
  manifest metadata verified by `version:check`).
- Update README, screenshots, docs; tag `v1.0.0` (done 2026-12-26).

**Exit criteria**

- [x] All budgets measured and passing or explicitly waived by the owner.
- [x] Export → wipe → import restores tasks, notes, and heatmap exactly.
- [x] Known-issues list is empty or owner-accepted; v1.0 tag and release notes (owner-accepted list in `docs/known-issues.md`; v1.0.0 tagged).

---

## Future / owner-approved backlog (post-v1 direction, 2026-12-21)

Owner direction (2026-12-21): all simple improvements from
`docs/product-research.md` are approved in principle; **#11 shareable progress
card** was prioritized and implemented in **v0.21.0**; OpenCode agent
integration is recorded here as a future item; market/Todoist drawbacks and the
launch/get-the-word-out procedure live in `docs/product-research.md`.

### OpenCode agent integration — small plan (future, not started)

**Goal:** let the owner's own OpenCode agent (any model/provider, including free
or Go tiers; no Ularis-hosted AI service and no API keys stored in Ularis)
complete tasks that are possible with computer tools, while Ularis stays
local-first and user-approved.

- **Eligible tasks:** opt-in only — e.g., `#agent` in the task title first, then
  an explicit `agentEligible` task flag when schema v5 lands. Start with one-off
  tasks; skip routines, physical/hardware, private/sensitive, ambiguous, or
  irreversible work. Good examples: research with sources, draft/write text,
  summarize notes, make a plan/checklist, produce a file/link, code/doc edits in
  the user's workspace.
- **Phase 0 — recipe (no app code, smallest):** run the local Ularis server on
  loopback with a token (`ULARIS_BIND=127.0.0.1:4173 ULARIS_AUTH_TOKEN=...`
  or `npm run host:pwa` / desktop Phone access localhost URL), document an
  OpenCode custom command/agent prompt that lists `#agent` tasks via existing
  `/api/v1` routes (`GET /api/v1/tasks?date=`, `PATCH /api/v1/tasks/{id}` for
  notes/title, `POST /api/v1/tasks/{id}/toggle`), completes one task, appends a
  concise result to its task note, and marks it done. No new runtime deps.
- **Phase 1 — tiny local MCP adapter:** add a small script/package
  (`scripts/ularis-mcp.mjs` or separate) over stdio using the token-protected
  local `/api/v1` API, exposing `list_tasks`, `get_task`, `update_task_note`,
  `complete_task` only (no delete/bulk/secret access); OpenCode config snippet in
  docs; allowlist `#agent` tasks only when enabled; tests for validation/auth.
  No UI bundle growth.
- **Phase 2 — optional UI/audit:** `agentEligible`/`agentStatus` task fields
  (migration + sync schema bump + server/API tests), desktop "Agent access"
  toggle that explicitly enables the loopback server/MCP scope, result review
  (approve/reopen), and an audit trail. Ularis never executes shell/external
  actions itself; OpenCode uses its own tools/permissions; user reviews outputs.
  No cloud agent execution or hosted LLM keys in Ularis.
- **Limits:** model quality/cost/rate limits depend on OpenCode's provider; only
  tool-doable tasks; no physical/real-world tasks; offline needs a local model;
  agent off by default.

### Simple improvements backlog (all approved 2026-12-21)

- [x] **#11 Shareable progress card / business card** (v0.21.0, Settings ->
  Share card; original widget layout, SVG + standalone HTML page, optional
  name/tagline/link, privacy-safe totals + heatmap only).
- [x] **Portable JSON backup/restore** for desktop + hosted server (v0.23.0:
  `Settings -> Backup`, core `restore_sync_snapshot`, `GET`/`PUT
  /api/v1/backup`, Tauri commands, lazy dialog; end-to-end CDP verified).
- [x] **Browser-local IndexedDB backend (static PWA enabler) + backup UI**
  (v0.31.0, ADR 0019: lazy `browserLocalBackend` storing canonical snapshot
  in `ularis-browser`; schema v5 store with v4 upgrade since v0.33.0; explicit
  `?local=1`/`?local=0` + remembered preference + unreachable **Use this
  browser only**; **Browser only** badge; validated JSON export/import and
  browser-specific Backup dialog; real Chrome static/offline/axe smoke passed;
  no browser-to-server sync yet).
- [x] Server scheduled JSON backups + corrupt-DB recovery guidance (v0.29.0:
  env-driven `ULARIS_BACKUP_DIR`/`INTERVAL_HOURS`/`KEEP`, schema-v5 snapshots
  (v4 restores) at startup + interval, private atomic writes, canonical-only pruning,
  runtime smoke/restore verified; `docs/hosting.md` recovery procedures +
  clearer server open error; ADR 0017); off-machine/encrypted copies and
  status UI remain follow-ups.
- [x] Automatic rolling desktop backups + status/folder in `Settings -> Backup`
  (v0.25.0: 7 daily JSON copies, launch refresh, canonical-name pruning, tests
  + CDP verified).
- [x] `npm run clean:debug` + recurring cleanup note for build/debug disk
  growth (v0.25.0: trims debug/release caches/PDBs, preserves release
  deliverables; owner requested note to remove debugs as they pile up).
- [x] **Task notes editor UI** (v0.22.0: inline title + notes form on Today
  one-off tasks, 4,000-char notes, save/clear tested) + lazy-loaded export
  builders (initial JS 99.73 → 96.46 KB gzip).
- [x] Global keyboard shortcuts + lazy shortcut sheet (v0.24.0: `N`/`T`/`1`/`2`/`?`,
  Settings item, input/dialog guards, tested + CDP verified).
- [x] Maintenance audit (`docs/maintenance-audit.md`: risks/problems/calendar/
  streamlining) + public `CONTRIBUTING.md` (v0.24.0); follow-up automation
  items listed there.
- [x] Maintenance hardening (v0.26.0): v4 backup/sync fixture + policy
  (`docs/backup-compatibility.md`), `check:bundle` budget gate in `check:ui`,
  `audit:deps`, `version:bump`, `release:verify`, Cargo.lock version check.
- [x] Tasks CSV export (v0.27.0): Settings -> Tasks CSV for viewed year's
  active tasks; lazy builder, RFC 4180 escaping + formula guards, scrollable
  Settings menu, tested + CDP download verified.
- [x] Recurring routine weekday schedule editing (v0.28.0): active routine
  cards get an **Edit schedule** inline Mon-Sun picker; core
  `set_routine_weekdays` + Tauri/HTTP/demo parity, stale open-occurrence cleanup,
  today materialization, completed history kept, archived rejected, no schema
  bump (ADR 0016), tested + CDP verified; moving an individual routine
  occurrence remains future.
- [x] **"Waiting on / delegated to" chip/filter** (v0.33.0, ADR 0021: optional
  120-char `waitingOn` field trimmed/validated in core/UI/browser-local/demo;
  inline edit input, open-row **Waiting on …** chip, `Waiting on others (N)`
  filter resetting on day switch; task/day Markdown, Year overview HTML and
  trailing Tasks CSV `waiting_on` exports; migration 0005 + sync schema v5 with
  lossless v4 restore/merge/browser-local upgrade, v4/v5 fixtures and atomic
  rejection; forced-colors styling, 24 px filter target; 171 UI/18 + 79 core
  + 4 backup-compat tests; release WebView2 CDP smoke axe 0/zero exceptions;
  portable/NSIS rebuilt; selected from owner-approved simple improvements).
- [x] Desktop **Always on top** pin toggle (v0.34.0, first slice of the
  reminder/tray/always-on-top/quick-add-hotkey backlog, ADR 0022): desktop
  Settings **Always on top** Off/On item with matching accessible name and
  menu-open focus, native `setAlwaysOnTop`/`isAlwaysOnTop` wrapper, two added
  core window permissions, WebView2 localStorage `ularis.alwaysOnTop` restored
  on launch/cleared on refusal, browser/PWA hidden; 176 UI/19 + release
  WebView2 smoke (OS pin true/false, graceful relaunch restore, axe 0 Off/On);
  portable/NSIS rebuilt. Daily reminders, tray icon, and global quick-add hotkey
  remain future (new Tauri plugins/owner decisions).
- [x] Code-growth simplification pass (v0.35.0, no feature/schema/dependency
  change): shared `backendHelpers.ts` (demo -208 / browser-local -202 lines),
  lazy `demoBackend` chunk + `Root` gate states, dead `Routine::is_daily` and
  internal-helper exports removed, Settings menu row dedup, no dead CSS found,
  schema-v4 comment fixes; 178 UI/19 + Chrome static + release WebView2 smokes;
  portable/NSIS rebuilt; review
  `docs/reviews/2026-12-24-simplification-pass-v0.35-review.md`.
- [x] Undo restore feedback + clearer empty/first-run hints (v0.36.0, approved
  simple-improvement #4): 4 s "Task restored." status after Undo, restore
  failure keeps/restarts Undo bar with sanitized alert for retry, Undo disables
  only while restoring, accent-strong 7.58:1 + forced-colors border, clearer
  Today/day-detail empty copy; 180 UI/19 + Chrome static/WebView2 smokes axe 0;
  portable/NSIS rebuilt; review
  `docs/reviews/2026-12-24-undo-restore-feedback-v0.36-review.md`.
- [x] Hosted offline cache + offline PWA writes (v0.37.0, approved
  simple-improvement #8, ADR 0023): separate `ularis-hosted-cache` IndexedDB
  snapshot, local-first mutations/reload, 350 ms debounced `POST /api/v1/sync`
  merge with version/lock in-flight guard, online/focus/visibility retry,
  `ularis.hostedCache=ready` offline reopen + direct-HTTP fallback, neutral
  header sync badge + `ularis-hosted-synced` live refresh, online-only backup
  restore; 188 UI/20 + real server offline/reconnect + static/WebView2 smokes
  axe 0; portable/NSIS rebuilt; review
  `docs/reviews/2026-12-24-hosted-offline-cache-v0.37-review.md`. Owner moved
  **QR pairing** decision to last.
- [x] Accessibility quick pass + owner heatmap target-size decision (v0.38.0,
  ADR 0024): owner chose documented exception + alternatives for heatmap
  10–24 px WCAG 2.2 2.5.8; fixed weekday/Undo/routine-confirm 24 px targets,
  completed-title hover/focus contrast, inline task/routine + delete/Undo/
  restore + modal focus return, gate status/autofocus/describedby, Always on
  top menuitemcheckbox, Share preview role=img, quick-add live announcement;
  195 UI/21 + live Chrome audit 0 target failures/0 axe + static/WebView2/
  hosted smokes; review
  `docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md`; owner
  live Narrator/keyboard session deferred to daytime, external/native sessions
  remain open.
- [x] Performance + accessibility evidence pass (v0.30.0): measured release
  startup/bundle/server RSS/toggle pass; live axe found + fixed Settings menu
  WCAG 2.1 label-in-name violation (0 violations after, 6 states); evidence in
  `docs/performance-a11y-evidence.md`; desktop idle memory 334 MB working set
  / 187 MB private commit; owner revised the budget to ≤350 MB working set /
  ≤250 MB private commit (ADR 0018) and the measured result passes.
- [ ] Daily reminder/notification + tray icon + global quick-add hotkey (new
  Tauri plugins/owner platform decisions; always-on-top done v0.34.0);
  shareable card refinements; real Linux desktop memory/compositor/clean-VM
  checks (M6); optional browser-local off-device backup/encryption follow-ups;
  static browser-local arbitrary-server sync; **QR pairing for Sync/Phone
  (moved to last by owner 2026-12-24)**.
- [ ] **Disability accessibility pass (owner-added 2026-12-23; assisted/
  automated v0.32.0, ADR 0020; quick pass v0.38.0, ADR 0024):** done —
  modal focus/Escape/trap/restore across all dialogs, forced-colors heat/
  routine/focus states, 24 px non-heatmap targets, conditional aria-controls,
  Tags labels, Chrome/WebView2 axe 0 violations, accessibility tree/reflow/
  reduced-motion/forced-colors evidence (`docs/disability-accessibility-pass.md`,
  `docs/assets/forced-colors-v0.32.png`, 168 UI/18 tests at v0.32.0);
  v0.38.0 quick pass fixed weekday/Undo/routine-confirm 24 px targets,
  completed-title contrast, inline/routine/delete/Undo/modal focus return,
  gate status/focus/describedby, Always on top menuitemcheckbox, Share preview
  role=img, quick-add live announcement (195 UI/21, live Chrome audit 0 target
  failures/0 axe, static/WebView2/hosted smokes). Heatmap 10–24 px target-size
  decision resolved as documented exception + alternatives (ADR 0024; no strict
  2.5.8 claim). Remaining — owner live Narrator/keyboard session (deferred to
  daytime) + disabled participants and real assistive technology (NVDA/JAWS/
  Narrator full session/VoiceOver/TalkBack, switch/voice control, low-vision/
  motor/cognitive/ADHD load, phones).
- [x] Static app hub source + complete deployable build (v0.40.0, ADR 0025):
  plain HTML/CSS hub at `hub/` + `site.json` (canonical apps.nottco.com,
  donation hidden, app build array), `npm run build:hub` -> `hub/dist/` (hub at
  `/`, Ularis at `/ularis/`), `preview:hub`, `check:hub` wired into
  `npm run check`; live Chrome axe 0 desktop/mobile, demo/local + static/
  WebView2/hosted 0.40 smokes; docs `docs/hub.md`; review
  `docs/reviews/2026-12-25-static-app-hub-v0.40-review.md`.
- [x] Finite recurring routines (v0.41.0, ADR 0026): optional inclusive
  `routines.end_date` migration 0006 + Repeat presets Ongoing/1 week/2 weeks/
  1 month/Custom end date, ENDED read-only cards keep history, core validation/
  stats cutoff/reschedule rejection, Tauri/HTTP/browser-local/demo parity,
  schema/sync v6 with lossless v4/v5 upgrades + `backup-v6.json`; 200 UI/21 +
  82 core + 5 backup-compat + 24 server tests, browser/WebView2/hosted smokes
  axe 0; artifacts/PID 18172; review
  `docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md`.
- [x] Projects + focused accessible timeline (v0.42.0, ADR 0027): lazy
  Projects tab + lazy Tasks board, one subtask level with parent roll-up,
  milestones, finish-to-start dependencies with cycle/duplicate rejection and
  forward date push, accessible task table + original SVG timeline (Week/Month
  zoom, bars/milestones/arrows/Today line), project tasks remain normal
  Today/heatmap tasks, migration 0007/schema-sync v7 with lossless v6/v5/v4
  upgrades + `backup-v7.json`, all backends parity; 209 UI/22 + 87 core + 7
  backup-compat + 25 server tests, browser/WebView2/hosted smokes axe 0;
  artifacts/PID 27276; research `docs/projects.md`; review
  `docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`; no
  resources/costs/baselines/critical path/drag yet.
- [x] v1.1.0 desktop updater + release workflow + accessibility hardening
  (ADR 0029): Rust `check_for_updates`/`install_update`, signed GitHub Releases
  `latest.json` + prompt/progress dialog + optional launch check, public tag
  release workflow (Windows/Linux artifacts + updater signatures + GitHub
  Release + `latest.json`), optional Windows Authenticode secret path +
  `docs/signing.md`, skip link/`aria-keyshortcuts`/modal `inert`/
  `prefers-contrast: more`/focus/status/error descriptions; 224 UI/23 + same
  Rust counts; release WebView2 smoke axe 0/zero exceptions; unsigned artifacts
  portable SHA `9b20fa9f...a770` / NSIS `c04496c1...b8ad` + updater sig;
  review `docs/reviews/2026-12-26-v1.1.0-assistive-and-updater-review.md`;
  v1.1.0 GitHub Release published (tag on `5d7e9a0`, runs 52022612375/52024140503);
  real 1.0.9->1.1.0 upgrade via live manifest passed; owner backburnered
  certificate (unsigned accepted; updater signature + SHA-256 manifests);
  remaining owner ops: clean-VM and real Linux checks, optional cert/SignPath.
- [x] v1.0.0 project scheduling upgrades + final tag (ADR 0028): working
  weekdays/non-working dates, FS/SS/FF/SF + 0-3650 working-day lag, parent date
  auto-span, critical path, baselines, optional assignee/flat cost/currency,
  pointer drag move/resize + accessible table, migration 0008/schema-sync v8
  with lossless v7/v6/v5/v4 upgrades + `backup-v8.json`, all backends parity;
  215 UI/22 + 94 core + 8 backup-compat + 25 server tests; browser/WebView2/
  hosted smokes axe 0; Windows artifacts/PID 27684; owner-accepted known issues
  `docs/known-issues.md`; review
  `docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md`; annotated tag
  `v1.0.0`.
- [ ] Deploy the static app hub to Cloudflare Pages + custom domain
  `apps.nottco.com` (owner account/DNS; build `npm run build:hub`, output
  `hub/dist`, `NODE_VERSION=22.24.0`), upload downloads to GitHub Releases,
  add the planned second app card, and enable `donationUrl` in
  `hub/site.json` when chosen; GitHub Pages optional for non-commercial
  showcase (no commercial SaaS/e-commerce).
- [ ] Optional todoist-style imports/reminders/backup before attempting broader
  horizontal competition; keep the calm/local-first/physical-tag/ADHD wedge.

### Static app hub / browser-local PWA (browser-local done v0.31.0; hub source/build done v0.40.0; Cloudflare deploy owner ops)

- Browser-local PWA `TaskBackend` + JSON backup/import + offline PWA writes
  **done v0.31.0** (ADR 0019: lazy IndexedDB snapshot store, validated
  backup/restore, `?local=1`/"Use this browser only", **Browser only** badge,
  real Chrome offline/static smoke); **schema v5 store with v4 store upgrade
  done v0.33.0** (ADR 0021). Remaining follow-ups:
  optional "connect to self-hosted server" sync from browser mode and
  off-device/encrypted browser backups.
- Hub landing page **source + deployable build done v0.40.0** (ADR 0025,
  `docs/hub.md`): plain HTML/CSS at `hub/` + `site.json`, `build:hub` outputs
  `hub/dist/` with hub at `/` and Ularis at `/ularis/` (Browser only `?local=1`
  + Demo `?demo=1` links, docs/source, GitHub Releases, donation slot hidden);
  `check:hub` in `npm run check`; live Chrome axe 0 desktop/mobile. Cloudflare
  Pages deployment/DNS (`apps.nottco.com`), GitHub Release binary uploads,
  second app card, and donation URL remain owner ops. Cloudflare Workers + D1
  only if a paid hosted sync tier is validated later.

---

## Approval log

| Date | Change | Approved by |
| --- | --- | --- |
| 2026-12-18 | M0 defined and completed during bootstrap; M1–M6 drafted | M0: owner bootstrap request. M1–M6: initially pending |
| 2026-12-18 | **v0.2:** M1–M6 approved. M1 layout: Today list panel on the right with hide/open toggle (ADR 0002). Sync elevated to M4. Open-source intent confirmed (SPDX license TBD). PWA remains the default phone approach pending owner confirmation. | Owner (2026-12-18 prompt) |
| 2026-12-18 | **v0.3:** PWA phone approach confirmed by owner ("yeah #3 good"). M2 started. | Owner (2026-12-18 follow-up prompt) |
| 2026-12-18 | **v0.4:** M2 completed and verified (day notes, day detail, keyboard heatmap/tooltip, midnight rollover, responsive/a11y pass). M3 is next. | Agent (owner said "continue on to next"); M3 remains approved/not started |
| 2026-12-18 | **v0.5:** Owner requested adaptive GitHub-like heat scaling and a Tasks tab with per-task consistency heatmaps ("Go"), recorded as M2.5 owner-directed addition (ADR 0004). M2.5 and M3 completed and verified; M4 Sync is next. | Owner (2026-12-18 prompt); M2.5/M3 implemented and verified by agent |
| 2026-12-19 | **v0.6:** Owner approved the current build and requested scaling the heatmap large within the white card plus a toggle for smaller heatmap/window. Focused answers chose auto-fit square cells + separate Large/Compact toggle (Compact hides panel and shrinks to 820 × 304; Large restores prior window/panel state; Today toggle unchanged). Recorded as owner-directed M3.5 (ADR 0006), implemented and verified; M4 Sync remains next. | Owner (2026-12-19 prompt + sizing answers); M3.5 implemented and verified by agent |
| 2026-12-19 | **v0.7:** Owner requested keeping Large/Compact + panel layout states across relaunches and a stylized rounded-widget desktop OS frame with a punch-out-card border, explicitly asking for a checkpoint commit before the frame experiment. Focused answers chose layout-state persistence (Large/Compact + Today panel, matching launch window size) and a custom frameless rounded desktop window with a notched outer frame. Recorded as owner-directed M3.6 (ADR 0007 layout persistence, ADR 0008 desktop frame); committed separately (persistence `9495760`, frame `4b356d7`) and verified. M4 Sync remains next; its future ADR is 0009. | Owner (2026-12-19 prompt + frame/layout answers); M3.6 implemented and verified by agent |
| 2026-12-19 | **v0.8:** Owner follow-up on the frame: remove the separate titlebar and punch-out holes, shift the top button set and add Minimize/Maximize/Close onto that same header line with matching spacing/styling, keep logo left/buttons right, and keep rounded card styling. Integrated header window controls + header drag region, removed notch mask/titlebar vars, kept inset hairline/ring/shadow; window shrinks to 1164×444 / 844×328 (min 384×324) preserving 1140×420/820×304 content geometry. Committed `b35e7b6`; ADR 0008 amended, screenshots refreshed, 109 tests / 88.85 KB gzip JS pass, real WebView2 header-fit + controls runtime verified, clean final binary (PID 24740) left running. | Owner (2026-12-19 follow-up prompt); refinement implemented and verified by agent |
| 2026-12-19 | **v0.9:** Owner UI cleanup: remove tagline under "Ularis" and vertically center single-line title beside the logo. Removed `<p>`/brand-copy CSS, direct h1 in `.brand` flex row, regression assertions, docs/UX copy updated; 109 tests pass, 88.82 KB gzip JS / 6.38 KB gzip CSS, real Tauri brand geometry verified (mark/title center delta 0, header fits at 1164×444 and 844×328), screenshots refreshed, clean binary PID 27652 left running. | Owner (2026-12-19 prompt); cleanup implemented and verified by agent |
| 2026-12-19 | **v0.10:** Owner requested day-specific scheduling (tasks shown only on specific days; weekday routines + future one-off tasks; optional heatmap colour/gradient), click/right-click task/day note export as text/PDF (no drag-out needed), and full-year downloadable overview (heatmap/data/notes/tasks). Answers: follow agent plan/roadmap recommendation, **both** schedule types, export overview/format priority delegated to recommendation, export scope task+day notes. Recorded M3.7 (ADR 0009: weekday mask migration, future one-off task date UI, accessible teal-blue schedule marker/legend/tooltip/aria) and M3.8 (ADR 0010: click downloads, Markdown/text task/day + self-contained printable HTML year overview, no PDF dependency/drag-out) before M4 Sync; M3.7 implemented and verified (115 UI tests/11 files, 64 core + 5 desktop + 13 server + 3 doctests, JS 90.40 KB gzip / CSS 6.77 KB gzip, WebView2 runtime/header/panel fit, refreshed screenshots, clean binary left running). M3.8 is next; M4 sync ADR is now 0011. | Owner (2026-12-19 prompt + answers); M3.7 implemented and verified by agent; M3.8 approved not started |
| 2026-12-19 | **v0.11:** Owner requested a unique HTTPS URL for multi-app Linux hosting, a drag-and-drop built folder for apps folder with Desktop shortcut, and "build the rest". Implemented M3.8 exports (Markdown task/day + self-contained printable HTML year overview with core/desktop/server/HTTP/demo year snapshot; real Tauri download verified), relative-base UI + scope-relative PWA/API support for unique `/ularis/` path or subdomain with Caddy/nginx templates (prefix-stripping proxy runtime verified), and M5 Windows portable folder `release/Ularis/Ularis.exe` + README + shortcut helper + Desktop `Ularis.lnk` via `npm run package:windows` (release build verified from clean DB). 125 UI tests/12 files, 67 core + 5 desktop + 14 server + 3 doctests, JS 95.07 KB gzip/CSS 6.83 KB gzip; M5 In progress (Linux/CI remaining), M4 Sync ADR now 0014, M6 hardening/v1 next. | Owner (2026-12-19 prompt, "go"); M3.8 + URL support + Windows portable packaging implemented/verified by agent; M4/M6 remaining |
| 2026-12-20 | **v0.12:** Owner requested a desktop PWA build/host exe or script for Windows/Linux and a toggleable desktop "Phone" button starting a local server reachable via Tailscale. Added M3.9 built-in desktop Phone host (ADR 0013: embedded token-protected Axum PWA/API server in Tauri, persistent token file, ports 4173-4182 all interfaces, Tailscale/LAN URL detection, desktop-only Phone pill + accessible dialog with URLs/token/copy/Stop/Close, `release/Ularis/web/` packaging) and standalone `npm run host:pwa` cross-platform build+host script; verified with detected Tailscale IP `http://100.64.0.10:4173/`, 401/200 auth, static index/manifest, real Tauri dialog/stop/port close, standalone script; 67 core + 6 desktop + 14 server + 3 doctests, 125 UI/12 files, JS 95.97 KB gzip/CSS 7.21 KB gzip; refreshed desktop screenshots; clean release portable PID 7372 left running. M4 Sync ADR now 0014; remaining M5 Linux/CI + M6 still pending. | Owner (2026-12-20 prompt); M3.9 implemented/verified by agent; M4/M6 remaining |
| 2026-12-20 | **v0.13:** Owner asked to continue building and confirm commits are recorded with good history. M4 phase 1 delivered in separate commits: core sync snapshot merge engine (deterministic symmetric LWW union across tasks/notes/routines incl. tombstones, validation, atomic replace, routine-occurrence collision handling) and authenticated `POST /api/v1/sync` (4 MiB route limit, JSON validation, integration tests); ADR 0014 + review + docs/handoff. `npm run check` passes: 125 UI/12 files, 70 core + 6 desktop + 15 server + 3 doctests. M4 remains In progress: phase 2 desktop pairing/settings/network client/auto-sync/offline queue pending owner transport/dependency decision; remaining M5 Linux/CI + M6 pending. | Owner (2026-12-20 "continue build" prompt); M4 phase 1 implemented/verified by agent; M4 phase 2 + M5/M6 remaining |
| 2026-12-20 | **v0.14:** Owner chose direct Rust `reqwest` in the desktop crate + reuse of server access token for M4 phase 2; completed M4 Sync: desktop sync settings/commands/manual+auto sync/offline/error status/FNV-1a pending fingerprint/live UI refresh, `SYNC_SCHEMA_VERSION = 3` mismatch rejection, desktop-only footer Sync button + accessible dialog (browser hidden), refreshed desktop screenshots. Verified full `npm run check` exit 0 (128 UI/13 files + 70 core + 9 desktop + 15 server + 3 doctests; build 97.38 KB gzip JS/7.36 KB CSS/0.50 KB HTML; release portable 16,448,512 bytes + web/), real release desktop + token-protected server CDP push/pull/note refresh/offline/restore/auto-sync/compact fit/zero console errors; final clean release PID 23564 left running. M4 Done; remaining M5 Linux/CI/versioning + M6 hardening/v1. | Owner (2026-12-20 transport/credential choices); M4 phase 2 implemented/verified by agent; M5 remaining + M6 pending |
| 2026-12-20 | **v0.15:** Owner requested physical wall-calendar QR/NFC day tags (7–31 reusable, unique IDs linked to days, scan on phone/always-open PC opens day, complete undone tasks, sync; recommend hardware/station; security audit utmost priority; keep in Ularis vs separate app). Added owner-directed **M4.5 Physical day tags & scan station** (ADR 0015) and delivered phase 1: `day_tags` migration 0004/core repo/validation, sync schemaVersion 4 + tombstones, auth-protected `/api/v1/day-tags` routes + desktop tag/QR commands, `?tag=` deep-link resolution after auth, interactive past-day completion checkboxes + heatmap/routine refresh, lazy desktop footer Tags dialog (create/assign/delete/scan field/QR printable sheet via local Rust qrcode), recommended QR/NFC NTAG NDEF + keyboard-wedge workflow, and security audit with fixes (sync rejects redirects, CSP object-src/COOP/CORP, Tauri CSP hardening, HSTS templates, private-file perms, CSPRNG token doc). Verified `npm run check` exit 0: 132 UI/14 files + 73 core + 12 desktop + 16 server + 3 doctests; build 98.80 KB initial JS gzip + 3.10 KB lazy TagsDialog / 7.45 KB CSS / 0.50 KB HTML; release portable 16,742,912 bytes + web/, CDP verified tags dialog/assign/actual QR download/scan opens Dec 9 2026 past day and completes open Exercise task/compact footer fit/zero console errors; screenshots refreshed. M4.5 In progress (phase 1 done; always-open station helper, in-app NFC write, transfer/reschedule action, physical hardware tests pending); M5 remaining + M6 pending. | Owner (2026-12-20 request + follow-up answers, "Continue/Go"); phase 1 implemented/verified by agent; phase 2 + hardware tests + M5/M6 remaining |
| 2026-12-20 | **v0.16:** Owner asked to refine footer Scheduled/Tags/Sync/Year overview styling and consolidate actions into a Settings dropdown (Phone included if recommended), then continue as planned. Applied recommendation: header **Settings** pill/menu holds desktop Phone access/Day tags/Sync/Year overview (browser/PWA only Year overview), keyboard + outside-click/Escape + focus management, status meta; removed footer action pills and header Phone pill so footer is Today stat + plain legends only. Verified `npm run check` exit 0 (132 UI/14 files + 73 core + 12 desktop + 16 server + 3 doctests); build initial 99.18 KB gzip JS (`index-Bsg7N9-G.js`) + lazy 3.11 KB TagsDialog (`TagsDialog-RreKoaWS.js`) / 7.48 KB CSS (`index-MUpsmxSz.css`) / 0.50 KB HTML (~0.8 KB initial JS headroom); release portable rebuilt 16,742,912 bytes, runtime CDP verified menu 232×153 inside viewport/items/keyboard focus/ArrowDown/Escape/Tags+Sync+Phone dialogs open+stop/compact Settings 85×34 brand gap 17 footer 746×27 headerFits true/zero console errors; screenshots refreshed; final clean release PID 34448 left running from empty schema-v4 DB 61,440 bytes. | Owner (2026-12-20 prompt); recommendation/menu implemented/verified by agent; plan continues M4.5 phase 2 + M5 + M6 |
| 2026-12-20 | **v0.17:** Continued plan with M4.5 phase 2 **task transfer** (owner earlier asked "complete if it wasn't done, or have a transfer ability"): core `Database::transfer_task` preserves title/notes/completion/created, bumps updated_at, same-date no-op, rejects routine occurrences validation; authenticated `POST /api/v1/tasks/{id}/transfer`; desktop command + shared backend `transferTask` (Tauri/HTTP/demo); compact Move arrow on one-off Today/past rows + lazy `MoveTaskDialog` (date input min today, defaults, inline errors, busy, Move task/Close) refreshing today/past lists + heatmap; routine/future rows hide Move. Commits `9a405c0` (core/server) + `8069eee` (desktop/UI/package); review `2026-12-20-task-transfer-review.md`; docs ADR 0015/roadmap v0.17/README/ARCHITECTURE/UX/development/HANDOFF/skill. Verified `npm run check` exit 0: 133 UI/14 files + 74 core + 12 desktop + 17 server + 3 doctests; build initial 99.50 KB gzip JS (`index-BklRs4hZ.js`) + lazy MoveTaskDialog 1.02 KB (`MoveTaskDialog-BICGPmbh.js`) + TagsDialog 3.10 KB (`TagsDialog-xBFJYuap.js`) / 7.52 KB CSS (`index-DvCVP5RG.css`) / 0.50 KB HTML (~0.5 KB headroom); release portable 16,772,608 bytes; runtime CDP verified Dec 8 past one-off task moved to Today, routine row no Move arrow, past/today refresh, details/default date, zero console errors; final clean PID 33400 left running from empty schema-v4 DB 61,440 bytes. | Owner (2026-12-20 "continue as per plan" after UI refinement); transfer implemented/verified by agent; M4.5 remaining hardware/station/NFC write/physical tests + M5/M6 pending |
| 2026-12-20 | **v0.18:** Owner asked to defer remaining M4.5 physical hardware work in the roadmap until funds are available, confirming the recommended physical scanner/NFC path will be implemented then; also asked to verify the "Ularis" name and suggest fitting alternatives, then continue. Recorded M4.5 hardware deferral/remaining recommended path in roadmap/ADR 0015; public name research (`docs/name-research.md`) found "Tabular" (working name) in active use by multiple products/stores/registries (Databricks Tabular, tabular.email, Tabular Editor, tablature app, App Store CSV scanner, npm/crates `tabular`, registered domains/GitHub handle) and listed preliminary-checked candidates **Fernwins / Plotfern / Yeargrove / Tallyear** (plus Heatfern caveat) pending owner decision (no rename performed). Continued M5 release engineering: aligned single-source version **0.18.0** across npm workspaces/Cargo/Tauri/package-lock + `scripts/check-version.mjs` (`npm run version:check` in `npm run check`), `CHANGELOG.md`, `docs/release.md`; updated portable script with version/README/hardware deferral/integrity + `release/Ularis/SHA256SUMS.txt` (14 files verified, exe SHA-256 `914b4ca4...de8f`); added `package:windows:installer` (NSIS built `Ularis_0.18.0_x64-setup.exe` 4,599,566 bytes, SHA-256 `45736a06...b479`) and `package:linux` scripts; CI added version check + npm prod/RustSec audit job; added tag release workflow `.github/workflows/release.yml` (not yet run on GitHub). Verified `npm run check` exit 0 (133 UI/14 files + 74 core + 12 desktop + 17 server + 3 doctests, version 0.18.0, lint/typecheck/fmt/clippy clean; UI build hashes unchanged), exe FileVersion/ProductVersion 0.18.0, clean final release PID 33560 running from empty 61,440-byte schema-v4 DB. M5 remains In progress (Linux/CI runs + installer clean-profile verification pending); M6 pending. | Owner (2026-12-20 deferral + name check + "Continue"); name research/release engineering implemented and verified by agent; hardware deferred pending funds; rename decision requested before public release |
| 2026-12-21 | **v0.19.0 Ularis rename (executed content):** Owner selected **Ularis** (derived from Tabularis), asked for additional names based on that derivation, and chose **safe migration** + **root-folder rename after content commits**. Public checks in `docs/name-research.md`: "Tabularis" is taken by active Tauri+React desktop SQL client `tabularis.dev`; **Ularis** has no active task-tracker product match (npm/crates free; `.app`/`.io` no DNS; `.com` registered/active by Ualaris LLC email-domain use; GitHub handle taken; music track "Ularis" by KoRs and solo dev alias Ularis Badler, no active task-tracker product found); derived candidates **Tularion** (cleanest namespace), **Ularisio**, **Ularion** (agency caveat), **Ularity** (publishing caveat), Ularisly/Ularisian caveat. `docs/rename-plan.md` records resolved decisions, inventory, staged commits, verification, rollback. Content rename commit `9a679bb`: UI/PWA strings/titles/manifest/export+QR filenames, `@ularis/*` npm workspaces, `ularis-*` crates/lib/binary, Tauri identifier `com.ularis.desktop`, release folder `release/Ularis`/`Ularis.exe`, release/CI/deploy artifacts/templates (`nginx-ularis.conf.example`, `/ularis/` examples), docs/skill `verify-ularis`, version `0.19.0` + CHANGELOG; safe migrations: desktop one-time copy legacy `com.tabular.desktop/tabular.db`+sync settings+phone token to new `com.ularis.desktop/ularis.db` when absent (legacy untouched, existing new DB never overwritten; desktop test added), server `ULARIS_*`/`ularis.db` with legacy `TABULAR_*`/existing working-dir `tabular.db` fallbacks (server main config test added), host:pwa legacy env/data copy, UI `ularis.authToken`/`ularis.layout`/`ularis.tagBaseUrl` legacy `tabular.*` read/migration tests; restored CSS `tabular-nums`. Verified `npm run check` exit 0: version check 0.19.0 + 136 UI/14 files + 74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests; lint/typecheck/fmt/clippy clean; build initial 99.60 KB gzip JS (`index-DPxIVI1W.js`, ~0.40 KB headroom) + lazy MoveTaskDialog 1.02 KB (`MoveTaskDialog-5Gcog_el.js`) + TagsDialog 3.16 KB (`TagsDialog-DDNJeKqT.js`) / 7.52 KB CSS (`index-DvCVP5RG.css`) / 0.50 KB HTML. Root folder moved `C:\path\to\Tabular` -> `C:\path\to\Ularis` (old folder removed; old release/Tabular + Tabular NSIS artifact removed); rebuilt `release/Ularis/Ularis.exe` 16,789,504 bytes FileVersion/ProductVersion 0.19.0 SHA-256 `b91f6e39b4fe6cdaf14228b219f23493993d914ac6723b2015bc6841998b2582`, `SHA256SUMS.txt` 14/14 verified, `Ularis.lnk` verified/old `Tabular.lnk` removed; NSIS `Ularis_0.19.0_x64-setup.exe` 4,604,548 bytes SHA-256 `ec5b1e8c4de855e458e43fedc8354b1e4cc40b0431f944d058015b86969f84a5` (unsigned, not installed); release server health `ularis-server` 0.19.0 authRequired true; seeded Tauri CDP title/brand Ularis Large 1164x444/Compact 844x328; hosted m3-visual service-worker/offline green; all 7 screenshots recaptured with Ularis branding; legacy migration runtime verified (new 61,440-byte `ularis.db` copied from legacy empty `com.tabular.desktop/tabular.db`, legacy untouched); final clean release launched from renamed folder PID **23000**, title Ularis, empty schema-v4 DB 61,440 bytes. Review `docs/reviews/2026-12-21-tabular-to-ularis-rename-review.md`; `docs/rename-plan.md` final checklist marked executed. Remaining M5 Linux/CI runs + clean-profile NSIS install/upgrade/uninstall + formal Ularis trademark/domain/store clearance + license; M4.5 hardware deferred pending owner funds; M6 pending. | Owner (2026-12-21 name Ularis + derived recommendations + safe migration + root-folder rename after content commits); content rename + migrations + folder refactor + release rebuild/verification completed by agent; M5 remaining/M6 next |
| 2026-12-21 | **v0.20.0:** Owner supplied GitHub remote `https://github.com/OopsieLazy/ularis.git`, asked how complete NSIS was, and decided not to pursue trademark registration (site can live under nottco on Cloudflare; open-source license acceptable). Added MIT `LICENSE` (Copyright (c) 2026 Ularis contributors) + license/repository/homepage/bugs metadata in root/workspace package manifests, Cargo workspace/member crates, and Tauri bundle (publisher Ularis, GitHub homepage, licenseFile license page); `version:check` verifies MIT/LICENSE. Completed NSIS config: currentUser install, English/no selector, installer icon, silent embedBootstrapper WebView2, license page, metadata; version 0.20.0. Verified NSIS silently on current Windows profile: install 0.19.0 -> launch installed app -> add task via CDP (DB SHA 4d5c99...) -> upgrade 0.20.0 exit 0 (registry 0.20.0/Publisher Ularis/URLInfoAbout GitHub, exe FileVersion/ProductVersion 0.20.0, DB hash unchanged) -> launch installed 0.20.0 task marker present -> silent uninstall removed install dir/registry/Desktop+Start Menu shortcuts while preserving app-data DB hash and legacy com.tabular.desktop folder; restored clean DB/WebView2 profile. Rebuilt portable `Ularis.exe` 16,790,016 bytes 0.20.0 SHA-256 `8e4c7e40...50da` SHA256SUMS 14/14; NSIS `Ularis_0.20.0_x64-setup.exe` 6,503,681 bytes SHA-256 `5f5b1922...75b4` (unsigned; removed old 0.19 installer); final clean portable PID **22976** window 1164x444 Large title Ularis from clean empty 61,440-byte DB; Desktop Ularis.lnk -> portable exe, old Tabular.lnk absent, install dir absent. Full `npm run check` exit 0 (version 0.20.0 + 136 UI/14 files + 74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests; build initial 99.60 KB gzip JS ~0.40 KB headroom). GitHub repo public `main` pushed; first CI run `50737516433` (ff98f26) success for UI/Rust/Dependency audits; v0.20 code-only commit `0e27bd1` CI failed Verify version metadata because CHANGELOG 0.20.0 heading was in docs commit—docs commit includes CHANGELOG and follow-up CI run recorded in HANDOFF. Review `docs/reviews/2026-12-21-nsis-license-release-review.md`. Later 2026-12-21: Linux `.deb`/AppImage built in WSL Ubuntu 24.04 (deb 7,396,918 bytes SHA-256 `483f835a...5eede3`; AppImage 85,445,112 bytes SHA-256 `6a9475bf...76d8d2`; local `release/linux/SHA256SUMS.txt`), full `npm run check` passed on Linux, `.deb`/AppImage launched under Xvfb+openbox (`Ularis` 1164x444 + empty 61,440-byte schema-v4 DB), Linux release server health/auth smoke passed, `docs/install.md` added; workflows/AI tooling untracked+git-ignored and owner personal paths/private IPs sanitized in commit `43915e5`. Remaining: real Linux compositor/frameless check + clean-VM package install, optional separate clean Windows VM/interactive installer check, install-guide owner sign-off, code signing/MSI/auto-update/GitHub Release out of scope, M4.5 hardware deferred until owner funds, M6 hardening/v1. | Owner (2026-12-21 GitHub remote + complete NSIS + no trademark/nottco/Cloudflare + open-source license); license/NSIS/Linux build/GitHub/CI work implemented and verified by agent; M5 real-desktop/clean-VM sign-off + M6 next |
| 2026-12-21 | **v0.21.0:** Owner approved all simple improvements (prioritizing #11 shareable progress card/business card in original UI layout), asked for OpenCode agent integration plan as a future roadmap item, and asked for Todoist competitiveness/drawbacks, recommended model, and getting-the-word-out procedure. Implemented lazy **Share progress card** dialog (`Settings -> Share card`): SVG + standalone HTML card in original widget layout with year heatmap/stats + optional name/tagline/link, privacy-safe (no task titles/notes/routine names), lazy chunk 3.86 KB gzip, initial JS 99.73 KB gzip (~0.27 KB headroom), 141 UI/15 files tests. Added future backlog section (OpenCode Phase 0 recipe / Phase 1 local MCP adapter / Phase 2 optional UI audit; simple improvements; static hub/PWA) and updated `docs/product-research.md` with Todoist competition/drawbacks + launch playbook. | Owner (2026-12-21 "GO/continue", all simple improvements good, roadmap future OpenCode plan); share card + docs implemented/verified by agent; remaining simple improvements/static hub/OpenCode integration future, M6 next |
| 2026-12-22 | **v0.22.0:** Owner said "continue with improvements". Implemented inline **task notes editor** on Today one-off task rows (`DayPanel` edit form adds optional multi-line Task notes ≤4,000 chars; `useTaskData.updateTaskDetails` saves title+notes/clears notes with rollback; Escape cancels; notes reopen prefilled/export/sync; new App test => **142 UI/15 files**). Lazy-loaded task/day/year export builders (`builders-DrDLT4OI.js` 4.40 KB gzip) freeing initial JS budget: **96.46 KB gzip** (~3.54 KB headroom vs 100 KB, down from 99.73), lazy MoveTaskDialog 1.02 + TagsDialog 3.18 + ShareCardDialog 3.88, CSS 7.72 KB, HTML 0.49 KB; full `npm run check` exit 0 on Windows + Linux WSL (142 UI/15 + 74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests). Rebuilt artifacts: portable exe 16,794,112 bytes SHA-256 `22b7c331...c610a` (SHA256SUMS 16/16), NSIS `Ularis_0.22.0_x64-setup.exe` 6,510,376 bytes SHA-256 `bc21f2b1...5315` (unsigned), Linux deb 7,405,466 bytes SHA-256 `fd4b5d1a...27e0` + AppImage 85,469,688 bytes SHA-256 `d6306b04...6257`, `.deb` Xvfb+openbox launch smoke `Ularis` 1164x444 + 61,440-byte DB; release portable CDP runtime verified notes save/reopen/cancel with zero exceptions; review `docs/reviews/2026-12-22-task-notes-lazy-exports-v0.22-review.md`. | Owner (2026-12-22 "continue with improvements"); task notes + lazy exports implemented/verified by agent; remaining approved improvements/static hub/OpenCode integration future, M5 real-display/clean-VM + M6 next |
| 2026-12-22 | **v0.23.0:** Owner said "Alright continue, after rebuild portable and update desktop shortcut." Implemented portable JSON **backup & restore** (`Settings -> Backup`; desktop + hosted server; hidden in demo): core `Database::restore_sync_snapshot` validates schema/rows then atomically replaces tasks/notes/routines/day_tags; server `GET`/`PUT /api/v1/backup` (Bearer auth + 4 MiB limit); Tauri `export_backup`/`import_backup`; `TaskBackend.exportBackup`/`importBackup` in Tauri/HTTP/demo; lazy `BackupDialog` downloads `ularis-backup-YYYY-MM-DD.json`, reads selected JSON, requires explicit confirmation, errors/status, App refreshes tasks/heatmap/routines/past day/note after restore. Tests: core restore, server backup route auth/export/restore/atomic validation, HTTP mapping, App dialog export/restore/invalid JSON → **144 UI/15 files**, **75 core + 13 desktop + 18 server lib + 1 server main + 3 doctests**; full `npm run check` exit 0 on Windows + Linux WSL. Build initial JS 96.71 KB gzip (`index-hbENe9ki.js`, ~3.29 KB headroom) + lazy BackupDialog 1.46 KB, builders 4.40, ShareCard 3.87, Tags 3.18, MoveTask 1.02; CSS 7.80 KB, HTML 0.49 KB. Rebuilt portable `Ularis.exe` **16,850,432 bytes** SHA-256 `7e42f76f...56f3` (SHA256SUMS 17/17 verified, FileVersion 0.23.0); Desktop `Ularis.lnk` -> `release\Ularis\Ularis.exe` verified; NSIS `Ularis_0.23.0_x64-setup.exe` 6,519,256 bytes SHA-256 `4557c7cd...6563` (unsigned; old 0.22 removed); Linux `Ularis_0.23.0_amd64.deb` 7,447,378 bytes SHA-256 `b14b8e70...d802` + AppImage 85,506,552 bytes SHA-256 `634245f8...7c4fb3` in `release/linux/`; `.deb` Xvfb+openbox launch smoke `Ularis` 1164x444 + 61,440-byte DB. Release portable CDP end-to-end verified backup download -> add extra task -> restore file -> restored task present/extra gone, zero exceptions (DB backup/restored; test download removed). Review `docs/reviews/2026-12-22-backup-restore-v0.23-review.md`. | Owner (2026-12-22 "Alright continue, after rebuild portable and update desktop shortcut"); backup/restore + artifacts implemented/verified by agent; remaining approved improvements/static hub/OpenCode integration future; M5 real-display/clean-VM + M6 next |
| 2026-12-22 | **v0.24.0:** Owner said "continue, run program for test when done. We will also do a maintenance audit, trying to streamline and improve human intervention maintenance on the software, what problems may arise? etc." Implemented global keyboard shortcuts (`N` open Today/focus quick-add, `T` Today, `1`/`2` Overview/Tasks, `?` shortcut sheet, Escape closes; ignored in inputs/dialogs/Settings menu) + lazy `ShortcutsDialog` (0.80 KB gzip) + Settings -> Shortcuts; new App shortcut test (**145 UI/15 files**). Added `docs/maintenance-audit.md` (maintenance surfaces, problems/risks, calendar, streamlining recommendations) and public `CONTRIBUTING.md`. Full `npm run check` exit 0 Windows + Linux WSL (145 UI/15 + 75 core + 13 desktop + 18 server lib + 1 server main + 3 doctests); build initial JS **97.03 KB gzip** (`index-D8-KQiUh.js`, ~2.97 KB headroom), CSS 7.90 KB (`index-DfAAH2rj.css`). Rebuilt artifacts: portable exe **16,849,920 bytes** SHA-256 `af54c00b...40a7` (SHA256SUMS 18/18 verified, FileVersion 0.24.0), Desktop `Ularis.lnk` -> `release\Ularis\Ularis.exe` verified; NSIS `Ularis_0.24.0_x64-setup.exe` 6,524,190 bytes SHA-256 `b8f243f9...2297` (unsigned; old 0.23 removed); Linux `Ularis_0.24.0_amd64.deb` 7,449,200 bytes SHA-256 `468a016c...f9a8` + AppImage 85,502,456 bytes SHA-256 `1379f927...5491`; `.deb` Xvfb+openbox launch smoke passed. Release portable CDP verified shortcuts + left clean app running **PID 30564** (`Ularis`, responding, 61,440-byte schema-v4 DB). Review `docs/reviews/2026-12-22-keyboard-shortcuts-v0.24-review.md`. | Owner (2026-12-22 "continue... maintenance audit..."); shortcuts + audit/contributing + artifacts/runtime verified by agent; audit recommendations/remaining improvements/static hub/OpenCode integration future; M5 real-display/clean-VM + M6 next |
| 2026-12-22 | **v0.25.0:** Owner said "continue, making note to remove debugs as they pile up." Implemented automatic rolling desktop backups: each launch after DB open/migrate writes/refreshes `<app data>/backups/ularis-auto-YYYY-MM-DD.json` (schema v4 JSON snapshot, private 0600 Unix perms, same-day overwrite), retains newest **7** canonical auto files without touching manual/unrelated files, logs failure without blocking startup; Tauri `get_backup_status` + `TaskBackend.getBackupStatus` (null for HTTP/demo); Settings -> Backup shows last date/count/folder and restore-from-folder hint; lazy `BackupDialog` 1.70 KB. Desktop helper test covers snapshot schema/title/notes, prune/keep manual+malformed, private mode, status, same-day refresh, invalid date; App status test => **146 UI/15 files**, **14 desktop tests** (75 core + 18 server lib + 1 server main + 3 doctests). Full `npm run check` exit 0 Windows; initial JS **97.07 KB gzip** (`index-Dpi9QTpF.js`, ~2.93 KB headroom), CSS 7.96 KB (`index-rECaZ3_K.css`), HTML 0.50 KB. Runtime CDP end-to-end: seeded task PID 4844 -> relaunch PID 10384 refreshed 417-byte backup with task -> Settings -> Backup status `Automatic backups: 1 of 7 daily copies saved (latest 2026-12-22)` + folder, zero exceptions; clean appdata restored, final clean PID 26612 running with 89-byte empty auto backup + 61,440-byte DB. Rebuilt portable `release/Ularis/Ularis.exe` **16,916,480 bytes** SHA-256 `db9eb26a...1eec` (SHA256SUMS 18/18 verified, FileVersion 0.25.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.25.0_x64-setup.exe` 6,536,349 bytes SHA-256 `8ca469ee...7800` (unsigned; old 0.24 removed); Linux v0.25.0 artifacts not rebuilt (WSL Ubuntu removed in disk cleanup; `release/linux/` remains v0.24.0). Added `npm run clean:debug` (`scripts/clean-debug.mjs`) to remove target debug/build caches/PDBs/stale tabular files while preserving `release/`, executables, NSIS bundle; documented recurring cleanup in README/CONTRIBUTING/development/maintenance-audit/release; earlier cleanup cut repo directory ~42.4 GB -> ~323 MB and removed 21.68 GB WSL distro (confirmed Ularis-only). Review `docs/reviews/2026-12-22-rolling-backups-v0.25-review.md`. | Owner (2026-12-22 "continue, making note to remove debugs as they pile up"); rolling backups + cleanup script/docs + Windows artifacts/runtime verified by agent; server scheduled backups/corrupt-DB recovery + remaining backlog/M5 real-display/clean-VM + M6 next |
| 2026-12-22 | **v0.26.0:** Owner said "Continue with next" after roadmap/current-position review. Added checked-in v4 backup/sync fixture `crates/core/tests/fixtures/backup-v4.json` + `crates/core/tests/backup_compat.rs` integration tests (2 tests; exact restore, active+tombstone coverage, explicit `SYNC_SCHEMA_VERSION = 4` guard) + `docs/backup-compatibility.md` policy; added `scripts/check-bundle-budget.mjs` (`check:bundle`, wired into `check:ui`; entry JS 95.94 KB / CSS 7.88 KB gzip by zlib level-9; Vite 97.07/7.96 KB), `scripts/audit-deps.mjs` (`audit:deps`: 0 npm vulnerabilities, RustSec 1 allowed warning chrono unmaintained RUSTSEC-2026-0543), `scripts/bump-version.mjs` (`version:bump`, used for 0.25->0.26 across 8 files + CHANGELOG; dry-run/same-version refusal tested), `scripts/verify-release-artifacts.mjs` (`release:verify`; pre-rebuild failure + post-rebuild pass), and `check-version` Cargo.lock validation. Full `npm run check` exit 0 Windows: version check + 146 UI/15 + `check:bundle` + 75 core unit + 2 core integration + 14 desktop + 18 server lib + 1 server main + 3 doctests. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,917,504 bytes** SHA-256 `05152eeec3c5d16639fc32d0369875cde2f95dcc9319ae983ceed605eaae907e` (SHA256SUMS 18/18 verified, FileVersion/ProductVersion 0.26.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.26.0_x64-setup.exe` 6,539,556 bytes SHA-256 `e02b88ab6df1c0db6741d5912e82a338c1ee7dda0463e7a52d94a57f0ade4855` (unsigned; old 0.25 removed); Linux v0.26 not rebuilt (WSL removed; release/linux v0.24 manifest verified). Release portable CDP verified title + Settings -> Backup auto status, zero exceptions; clean PID **20376** left running (61,440-byte DB + 89-byte auto backup). Review `docs/reviews/2026-12-22-maintenance-hardening-v0.26-review.md`; docs/README/CONTRIBUTING/development/install/release/architecture/maintenance-audit updated. | Owner (2026-12-22 "Continue with next"); maintenance scripts + fixture/policy + Windows artifacts/runtime verified by agent; Node 22/clean-VM/server scheduled backups/remaining UI backlog + M6/v1 next |
| 2026-12-22 | **v0.28.0:** Owner said "continue" after v0.27.0. Implemented the approved backlog item recurring routine weekday schedule editing: core `Database::set_routine_weekdays(id, weekdays, today)` (validates ISO weekdays, rejects archived routines, updates existing v4 `weekdays_mask` with no migration/sync bump, soft-deletes open occurrences not matching the new mask, keeps completed history, materializes today if newly due) + 2 core tests; desktop Tauri `update_routine_schedule`; server Bearer-protected `PATCH /api/v1/routines/{id}/schedule` `{weekdays, today}` + HTTP test; demo/HTTP adapters + tests; `useRoutineData.updateSchedule`; active routine cards get an **Edit schedule** calendar action with inline Mon-Sun weekday picker, Save/Cancel, Escape cancel, zero-day guard and App Today refresh + test => **150 UI/15 files**. Full `npm run check` exit 0 Windows at 0.28.0: version/Cargo.lock + 150 UI/15 + `check:bundle` PASS (96.62 KB JS / 7.94 KB CSS level-9; Vite 97.77 KB / 8.02 KB, HTML 0.50 KB; lazy builders 4.63 KB/ShareCard 3.87/Tags 3.18/Backup 1.70/MoveTask 1.02/Shortcuts 0.80) + 77 core unit + 2 core integration + 14 desktop + 19 server lib + 1 server main + 3 doctests. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,967,680 bytes** SHA-256 `76089b35d5ecd70340c4ad932f566997f11d282fb13a3368e93af6d350cee3e9` (SHA256SUMS 18/18 verified, FileVersion 0.28.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.28.0_x64-setup.exe` 6,550,811 bytes SHA-256 `116c40b2479c084faae726565ca22613d9cbcb2d3d4971d16d6462bb8df7e593` (unsigned; old 0.27 removed); portable README Settings/Recurring tasks refreshed; `release:verify` passed; `clean:debug` freed 7.25 GB. Runtime CDP on release portable added daily `Gym`, moved schedule to Monday only -> card `Mon . no scheduled days yet`, Today empty, marker null; added Tuesday back -> card `Mon, Tue . 0% all-time (0/1 days)`, Today `Gym` open + Routine badge, marker `open`, zero exceptions; clean appdata restored, final clean PID **24376** left running. Linux v0.28 not rebuilt (WSL removed; release/linux v0.24 manifest verified). Review `docs/reviews/2026-12-22-routine-schedule-editing-v0.28-review.md`; ADR 0016 + ADR 0009 amendment; README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/product-research/CONTRIBUTING/HANDOFF updated. | Owner (2026-12-22 "continue"); routine weekday schedule editing + tests + Windows artifacts/runtime verified by agent; remaining M6/backlog next |
| 2026-12-22 | **v0.27.0:** Owner said "Continue, reverify the documents so that you are on track." Re-verified current-state docs first (commit `4c6227f`: roadmap M5/M6 status + M6 progress, HANDOFF milestone/PID/portable README accuracy/remote note, maintenance audit counts/checklist/commands, architecture sizes, development/product-research), relaunched clean v0.26 app PID 3420. Then implemented **Tasks CSV export**: Settings -> Tasks CSV downloads viewed year active tasks as `ularis-YYYY-tasks.csv` via `getYearExport(year)` + lazy builders (`buildTasksCsv`/`tasksCsvFilename`), deterministic date/created/id ordering, RFC 4180 quoting for commas/quotes/newlines, formula-injection guards for `= + - @` tab/CR, columns date/title/notes/completed/completed_at/routine/created_at/updated_at/id; Settings menu now scrolls within viewport (`max-height: calc(100vh - 96px)`). Tests: builder CSV escaping/sorting/formula test + App Settings CSV download test -> **148 UI/15 files**. Full `npm run check` exit 0 Windows at 0.27.0: version/Cargo.lock + 148 UI/15 + `check:bundle` PASS (entry JS 96.06 KB / CSS 7.88 KB gzip level-9; Vite 97.19 KB / 7.96 KB, HTML 0.49 KB) + 75 core unit + 2 core integration + 14 desktop + 18 server lib + 1 server main + 3 doctests. Rebuilt Windows artifacts: portable exe **16,916,992 bytes** SHA-256 `1939051e4bf98620f3be12e42c26c7d02ba33681f5bda6d6fb41a06b632bb757` (SHA256SUMS 18/18 verified, FileVersion 0.27.0), Desktop shortcut verified; NSIS `Ularis_0.27.0_x64-setup.exe` 6,538,769 bytes SHA-256 `4c9997d1abfa1db002590503cc44f992c86b2da234dd0161dc62b8b346c46998` (unsigned; old 0.26 removed); Linux v0.27 not rebuilt (WSL removed; release/linux v0.24 manifest verified). `release:verify` passed. Runtime CDP seeded `CSV smoke, "task"` -> Settings -> Tasks CSV -> downloaded `ularis-2026-tasks.csv` with quoted title/expected columns, zero exceptions; clean appdata restored, final clean PID **34812** left running (61,440-byte DB + 89-byte auto backup). Review `docs/reviews/2026-12-22-tasks-csv-v0.27-review.md`; docs README/CHANGELOG/ARCHITECTURE/development/install/release/maintenance-audit/HANDOFF updated. | Owner (2026-12-22 "Continue, reverify the documents so that you are on track"); docs re-verification + CSV export + Windows artifacts/runtime verified by agent; remaining M6/backlog (reminders/tray/hotkey, waiting-on, server backups, a11y/perf, static hub) next |
| 2026-12-23 | **v0.29.0:** Owner said "continue" on 2026-12-23 after v0.28.0. Implemented M6/backlog server scheduled JSON backups + corrupt-DB recovery guidance: new `crates/server/src/backup.rs` + lib re-exports; opt-in `ULARIS_BACKUP_DIR` (unset disables), `ULARIS_BACKUP_INTERVAL_HOURS` default 24 (1-168), `ULARIS_BACKUP_KEEP` default 7 (1-365) with startup validation exit 2; immediate startup backup + periodic loop via existing tokio `time` feature (no new crates), pretty schema-v4 `Database::export_sync_snapshot` JSON named `ularis-server-YYYY-MM-DDTHH-MM-SS-mmmZ.json` (UTC), private temp+rename (0600 files/new folder 0700 Unix), canonical-only pruning, failures logged + retried, DB work on `spawn_blocking`; 4 new server tests (config defaults/overrides/invalid, filename parser, schema-v4/private/prune/refresh/zero-retention, scheduler initial+periodic); server `Database::open` failure prints path/error/`docs/hosting.md (Backups and restore)` + exit 2; docs/hosting.md env table/systemd/Task Scheduler/backups-recovery-troubleshooting updated. Full `npm run check` exit 0 Windows at 0.29.0: version/Cargo.lock + 150 UI/15 (bundle unchanged: initial JS 97.77 KB gzip, CSS 8.02 KB, check 96.62/7.94) + 77 core unit + 2 core integration + 14 desktop + 23 server lib + 1 server main + 3 doctests. Runtime server smoke: health 0.29.0; startup wrote `ularis-server-2026-12-23T06-57-54-387Z.json` schemaVersion 4 (89 bytes); created task then `PUT /api/v1/backup` with file restored empty snapshot (tasks 1 -> 0); `ULARIS_BACKUP_KEEP=0` exit 2 config error; corrupt DB exit 2 with recovery guidance. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,977,408 bytes** SHA-256 `519c7a1317e2df0af24ca4de338a9960295082720886790bf1de39daaddf1931` (SHA256SUMS 18/18 verified, FileVersion/ProductVersion 0.29.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.29.0_x64-setup.exe` 6,549,207 bytes SHA-256 `838b749738afd6cc3709b891f74b83a851c8d302bfd70a93a460cf5f3222c076` (unsigned; old 0.28 removed); `release:verify` passed; `clean:debug` freed 7.69 GB; Linux v0.29 not rebuilt (WSL removed; release/linux v0.24 manifest verified). Desktop release CDP smoke: title, no demo badge, Today Dec 23 2026 empty, Settings menu + Backup dialog open/close, zero exceptions; clean appdata restored, clean PID **32020** left running (61,440-byte DB + 89-byte auto backups 2026-12-22/23). ADR 0017 + review `docs/reviews/2026-12-23-server-backups-v0.29-review.md`; README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/product-research/CONTRIBUTING/HANDOFF updated. | Owner (2026-12-23 "continue"); server scheduled backups + corrupt-DB guidance + tests/smokes/Windows artifacts verified by agent; remaining M6/backlog next |

| 2026-12-23 | **v0.30.0:** Owner said "continue" on 2026-12-23 after v0.29.0. Completed M6 measured performance/a11y evidence pass: release portable on Ryzen 5 2600 / 16 GB / Windows 10 22H2 / WebView2 159.0.4402.72; cold fresh-profile spawn-to-load 625.1 ms (<=1.5 s), warm 5-run median 521.9 ms / max 584.5 ms (<=800 ms), JS 97.81 KB Vite / 96.65 KB check (<=100 KB), CSS 8.02/7.94 KB (<=20 KB), release server idle 10.16 MB working set / 1.79 MB private (<=30 MB), toggle 4.6 ms pass; desktop idle memory 334.3 MB summed working set / 187.4 MB private commit (Ularis + 6 WebView2 processes) vs 120 MB budget **not met** (owner budget revision/optimization decision needed). Live axe-core audit of release WebView2 found serious WCAG 2.1 2.5.3 label-in-name mismatch on 7 desktop Settings menu items; fixed accessible names to include visible label + metadata with explicit whitespace text nodes (`Phone access Off`, `Day tags QR / NFC`, `Sync Off`, `Year overview HTML ? print to PDF`, `Tasks CSV Spreadsheet`, `Share card SVG / HTML`, `Backup JSON`), unconfigured Sync menu meta shows Off; new desktop menu accessible-name/axe test + updated App/SyncControls queries => **151 UI/15 files**. Live axe rerun on rebuilt release: **0 violations** across Overview empty/task, Settings menu, Backup dialog, Tasks routine card, Shortcuts dialog; zero exceptions. Full `npm run check` exit 0 at 0.30.0: 151 UI/15 + 77 core unit + 2 core integration + 14 desktop + 23 server lib + 1 server main + 3 doctests; bundle initial `index-Bs_B4At_.js` 97.81 KB gzip / check 96.65. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,977,408 bytes** SHA-256 `59f61075340a05da275d9bd39308ef1d941b7629c08b379a90a398f167d2d31a` (SHA256SUMS 18/18, FileVersion/ProductVersion 0.30.0), Desktop shortcut verified; NSIS `Ularis_0.30.0_x64-setup.exe` 6,548,977 bytes SHA-256 `888607fec8f0ebe227c6389938b623397cd89b3571eb0251ecb89989e910dde0` (unsigned; old 0.29 removed); `release:verify` passed; `clean:debug` freed 6.72 GB; Linux v0.30 not rebuilt (WSL removed, release/linux v0.24 manifest verified). Clean release left running PID **12844** (61,440-byte DB + 89-byte auto backups 2026-12-22/23). Evidence `docs/performance-a11y-evidence.md` + review `docs/reviews/2026-12-23-performance-a11y-evidence-v0.30-review.md`; README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/product-research/CONTRIBUTING/HANDOFF updated. | Owner (2026-12-23 "continue"); M6 evidence + live a11y fix + tests/smokes/Windows artifacts verified by agent; remaining desktop memory budget owner decision, manual screen-reader pass, native mobile decision, v1 tag |

| 2026-12-23 | **Desktop idle-memory budget revision (ADR 0018):** Owner selected **Revise desktop memory budget** from the next-step options after v0.30.0. Updated local `deepseek.md` §5 budget to **≤350 MB summed process-tree working set and ≤250 MB private commit on the Windows 10/11 WebView2 reference** (Tauri host + all WebView2 children; clean release after 20 s idle). Measured v0.30.0 clean release: 334.3 MB working set / 187.4 MB private commit at 20 s (333.9/213.7 at 6 s; 7-process tree) passes revised budget with ~15.7 MB working-set / ~62.6 MB private headroom; original 120 MB pre-measurement budget was not met. ADR 0018 + review `docs/reviews/2026-12-23-desktop-memory-budget-revision-review.md`; updated performance evidence, README, maintenance audit, product research, development, release, UX, CHANGELOG follow-up, HANDOFF. No runtime code/version/artifact changes; v0.30.0 release remains current, paired clean app PID 12844 running. Linux desktop memory measurement remains future M5/Linux check; remaining v1 work: manual screen-reader/contrast pass, real Linux/clean-VM checks, native-mobile decision, final known-issues/tag v1.0.0. | Owner (2026-12-23 selection "Revise desktop memory budget"); budget revision + docs verified by agent; no code/artifact changes |
| 2026-12-23 | **v0.31.0 Browser-local IndexedDB static PWA + Disability accessibility pass added to list:** Owner said "continue to next, also adding to the list disability accessibility pass" after the v0.30.0 budget revision. Implemented the approved browser-local/static PWA backlog item (ADR 0019): lazy `browser` backend (`apps/ui/src/data/browserLocalBackend.ts`, 5.11 KB gzip chunk) storing canonical schema-v4 JSON snapshot in IndexedDB `ularis-browser` -> `kv` -> `snapshot`, serialized mutation queue + draft validation + rollback on failed write, validated backup import/export, tasks/notes/routine schedule/archive/summaries/year export/day-tag resolve, no new dependency/schema/sync/Rust change. Root selection: unreachable-server gate adds **Use this browser only** (separate-store warning), `?local=1` selects/remembers `ularis.storageMode=browser`, `?local=0` clears it, Tauri ignores preference, `?demo=1` stays in-memory demo; lazy dynamic import protects bundle. Header **Browser only** badge + browser-specific Backup dialog copy. Tests: browserLocalBackend 7 (reload persistence, shared v4 fixture import/canonical export/exact restore, invalid backup rejection/unchanged data, write-failure rollback, concurrent creates, routine schedule/archive, corrupt store/note clear-revive) + browserMode 1 + Root +3 + App +1 => **163 UI/17 files**; full `npm run check` exit 0 at 0.31.0 (77 core unit + 2 core `backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS entry JS 97.15 KB / CSS 7.94 KB gzip; Vite 98.33 KB / 8.02 KB, HTML 0.49 KB). Real Chrome static smoke on production `apps/ui/dist`: unreachable gate -> Use this browser only -> Browser only badge -> create task -> reload persisted -> Settings -> Backup downloaded `ularis-backup-2026-12-23.json` v4 (1 task) -> axe-core 0 violations (28 passes) -> offline reload served service-worker cached shell + persisted task; zero exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,981,504 bytes** SHA-256 `0020dda2853122552b96d0f511141689db940068abc2a47717a23e5acc59d3db` (`SHA256SUMS.txt` 19/19 verified, FileVersion/ProductVersion 0.31.0; new `web/assets/browserLocalBackend-H9ODTf9B.js`), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.31.0_x64-setup.exe` **6,553,491 bytes** SHA-256 `573ad729051b233b849070e00aaf5c469b10e85673698a45b46eea40462a688b` (unsigned; old 0.30 removed); `release:verify` passed; Linux v0.31 not rebuilt (WSL removed; v0.24 manifest 2/2 with expected no-v0.31 note). Desktop release CDP smoke (clean appdata backed up/restored): title, no mode badge, Overview/Settings/Backup desktop copy, live axe 0 violations in 3 states, zero exceptions. ADR 0019 + review `docs/reviews/2026-12-23-browser-local-static-pwa-v0.31-review.md`; README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/roadmap/HANDOFF updated; **Disability accessibility pass** added to roadmap/product-research/HANDOFF lists as owner-requested. | Owner (2026-12-23 "continue to next, also adding to the list disability accessibility pass"); browser-local backend + validation/backup/offline smoke + tests + Windows artifacts/desktop smoke verified by agent; remaining Disability accessibility pass, browser-to-server sync/off-device backup follow-ups, real Linux/clean-VM checks, native-mobile decision, v1 tag |
| 2026-12-23 | **v0.32.0 Assisted/automated Disability accessibility pass:** Owner continued to the next item after v0.31.0 and asked whether all commits are tracked on main (verified clean `main` at `680b62a` pushed to `origin/main`; local-only ignored workflow/AI files intentionally untracked). Audited real Chrome static build + desktop WebView2 release via CDP accessibility tree/keyboard/forced-colors/reduced-motion/320px reflow/target sizes/axe; found and fixed: Backup dialog opened focused on BODY, Escape did not close and Tab escaped behind (all dialogs lacked shared focus contract) -> `features/a11y/modalFocus.ts` wired to Backup/Move/Share/Shortcuts/Tags/Phone host/Sync dialogs (focus-in, Tab trap, Escape unless busy, trigger/fallback focus restore); forced-colors collapsed heat/routine encoding and inputs lost focus outline -> system Canvas/CanvasText mixes 0/24/46/70/100% + Highlight focus/schedule/routine border/fill CSS; quick-add date 23 px/task title 20.9 px/checkbox 16 px below 24 px -> date height 24, title min-height 24, checkbox 16 px inside 24x24 label hit target; dangling tab/settings aria-controls -> conditional; TagsDialog row names include tag label + `role="group"`. Tests: `modalFocus.test.tsx` 4 + `a11y.test.tsx` Backup focus/Escape integration 1 => **168 UI/18 files**; full `npm run check` exit 0 at 0.32.0 (77 core + 2 backup_compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS entry JS 97.76 KB / CSS 8.24 KB gzip; Vite 98.92/8.31 KB, HTML 0.50 KB; initial `index-DLi5b3AK.js`, CSS `index-C2FuXCM7.css`). Chrome static: axe 0 violations (29 passes; incomplete manual-review documented), AX 562 nodes/384 interactive/0 empty names, 320 px reflow no page overflow, reduced-motion 1e-05s, forced-colors five distinct grayscale legend levels + capture `docs/assets/forced-colors-v0.32.png`; WebView2 release: modal focus/Escape/focus-return + forced-colors verified, axe 0 on Overview/Backup/Tasks settled, zero exceptions; remaining human pass + heatmap 10–24 px 2.5.8 owner decision documented in `docs/disability-accessibility-pass.md`. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,985,600 bytes** SHA-256 `41aa418055ce1e9eb08673b9528c614764c97a2f8b623dbf30f8e4e7c3303896` (19/19 checksums, FileVersion/ProductVersion 0.32.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.32.0_x64-setup.exe` **6,556,057 bytes** SHA-256 `43a6d4b43291d815168f0a1ec3b01b0cdfc467c8491156eae210a62983098a2c` (unsigned; old 0.31 removed); `release:verify` passed; `clean:debug` freed 6.50 GB; Linux v0.32 not rebuilt (WSL removed; v0.24 manifest 2/2 with expected note); clean release PID **36048** left running. ADR 0020 + evidence + review `docs/reviews/2026-12-23-disability-accessibility-pass-v0.32-review.md`; README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/roadmap/HANDOFF updated. | Owner (2026-12-23 "continue with next"); assisted/automated disability pass + tests + Chrome/WebView2 smokes + Windows artifacts verified by agent; remaining human Disability pass, heatmap 2.5.8 decision, real Linux/clean-VM, native mobile decision, v1 tag |

| 2026-12-23 | **v0.33.0:** Owner said "next?" after the v0.32.0 Disability pass. Implemented the approved backlog item **"waiting on / delegated to" task metadata** (ADR 0021): optional trimmed 120-char `waitingOn` task field (`waiting_on` SQLite column, migration 0005; `Task`/`SyncTask` JSON), inline edit input, open-row chip, `Waiting on others (N)` filter (open waiting tasks only, resets on day switch, chips hidden on completion while text stays), Markdown/HTML/CSV exports (trailing `waiting_on` column), HTTP/Tauri/demo/browser-local adapters, forced-colors styles. Schema bumped to v5 with explicit lossless v4→v5 upgrade (default `waitingOn` empty) for core restore/merge, backup routes/desktop import, and browser-local load/import; kept `backup-v4.json`, added `backup-v5.json`, v3/v6+ reject atomically; old v0.32 sync peers reject v5 responses clearly and must update both sides. Full `npm run check` exit 0 at 0.33.0: version/Cargo.lock + **171 UI tests/18 files** + `check:bundle` PASS (entry JS 98.28 KB / CSS 8.40 KB gzip; Vite 99.45/8.48 KB, HTML 0.49 KB; initial `index-B4cgoZ4u.js`, CSS `index-CEFr42z3.css`; lazy `browserLocalBackend-De2p6922.js` 5.25 KB, `builders-BSUwTNmd.js` 4.75 KB, `ShareCardDialog-Cp0b0jBq.js` 3.93 KB, `TagsDialog-B_v4E624.js` 3.26 KB, `BackupDialog-BS3o5o5Z.js` 1.86 KB, `MoveTaskDialog-DqsswZtS.js` 1.09 KB, `ShortcutsDialog-DJ8AFuY9.js` 0.87 KB) + **79 core unit + 4 core `backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests**. Release WebView2 CDP smoke (clean appdata backed up/restored): added tasks, edited waiting text to Alex, chip/filter, Tauri export schemaVersion 5 + waitingOn, axe 0 violations on active/empty filter (28/26 passes), forced-colors pressed filter, completing cleared chip/count, zero exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **17,038,848 bytes** SHA-256 `18b155774c210a83f9d1dbe5faa7daa560782f10dbae798125ce2360c93c0da0` (19/19, FileVersion/ProductVersion 0.33.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.33.0_x64-setup.exe` **6,565,430 bytes** SHA-256 `e6afda025046c8679a124668d9667f4727b36c88b69ceae8139217c0a5c48212` (unsigned; old 0.32 removed); `release:verify` passed; `clean:debug` freed **9.18 GB**; clean v0.33 release left running PID **13784** (migrated schema-v5 DB + auto backups; legacy folder untouched); Linux v0.33 not rebuilt (WSL removed; v0.24 manifest 2/2). ADR 0021 + review `docs/reviews/2026-12-23-waiting-on-task-metadata-v0.33-review.md`; README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/backup-compatibility/HANDOFF updated. | Owner (2026-12-23 "next?"); waiting-on metadata/schema v5 + tests/smokes/Windows artifacts verified by agent; remaining human Disability accessibility pass + heatmap 10–24 px decision, Linux/clean-VM, Node 22, signing/hosted-sync decisions, browser-to-server sync/off-device backups, final v1 tag |

| 2026-12-24 | **v0.35.0:** Owner asked "continue, do a simplification pass (check and see if code is growing to large and if features can be combined, trimmed or even functions that have been left behind)". Audited code size/duplication/dead code and kept all approved features (demo/browser-local/HTTP/desktop are distinct tested transports). Shared `apps/ui/src/data/backendHelpers.ts` (287 lines) replaces ~410 duplicated lines across `demoBackend.ts` (-208) and `browserLocalBackend.ts` (-202); demo reuses `sortTasks` and validates notes like core; lazy-loaded demo backend via `shouldUseDemoBackend()` + `Root` `opening-demo`/`demo-error` gate so production initial JS drops to 97.47 KB Vite / 96.36 KB check (from 99.68/98.50; 3.64 KB headroom); `App` backend prop required; removed dead `Routine::is_daily`; made internal helpers private; `SettingsMenuItem` dedup; fixed stale schema-v4 comments in server backup; CSS audit found no dead selectors/vars. Full `npm run check` exit 0 at 0.35.0: 178 UI/19 files (2 new Root lazy-demo tests) + 79 core unit + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; CSS 8.48/8.40 KB; lazy backendHelpers 1.10 KB, demoBackend 1.91 KB, browserLocal 4.57 KB, builders 4.73 KB, ShareCard 3.93 KB, Tags 3.27 KB, Backup 1.86 KB, MoveTask 1.08 KB, Shortcuts 0.87 KB. Chrome static smoke (`?demo=1`/`?local=1` lazy chunks, badges, task persistence, schemaVersion 5 backup, offline reload, axe 0, gate intact, zero exceptions) and release WebView2 smoke (hashed entry only/no offline chunks, task + schemaVersion 5 export, Settings `Always on top Off`, axe 0 default/menu, relaunch persistence, zero exceptions) passed. Rebuilt Windows artifacts: portable `Ularis.exe` **17,043,456 bytes** SHA-256 `0d4c4a3dd95cbaf0ac55e0fd2f6c85c3c0070e35e71a0171d514a5921c59fd29` (21/21 verified, FileVersion/ProductVersion 0.35.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.35.0_x64-setup.exe` **6,564,843 bytes** SHA-256 `ae45033b3a7f591f3971540dddb4c643f6119951e79154aab298a16907450188` (unsigned; old 0.34 removed); `release:verify` passed; `clean:debug` freed 8.97 GB; clean release PID 4492 left running (schema-v5 DB + backups 2026-12-22/23/24; legacy untouched); Linux v0.35 not rebuilt (WSL removed; v0.24 manifest 2/2). Review `docs/reviews/2026-12-24-simplification-pass-v0.35-review.md`; README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/HANDOFF updated. | Owner (2026-12-24 "continue, do a simplification pass..."); simplification/audit + tests/smokes/Windows artifacts verified by agent; remaining human Disability pass + heatmap 10–24 px decision, tray/reminders/hotkey, Linux/clean-VM, Node 22, signing/hosted sync, browser sync/off-device backups, native mobile, final v1 tag |

| 2026-12-24 | **v0.36.0:** Owner said "verify that the build is fully functioning, then continue." Re-verified v0.35 build: `npm run check` exit 0 (178 UI/19), `release:verify` 21/21, production static Chrome smoke pass, clean release PID 4492 responding. Implemented approved simple-improvement #4: delete/Undo now shows a 4 s accessible "Task restored." `role="status"` confirmation after successful restore; restore failure keeps/restarts the 6 s Undo bar with sanitized error alert so retry works; Undo button disables only while restoring; restored bar uses accent-strong 7.58:1 + forced-colors border; Today/day-detail empty copy clarifies next action and green grid reward. No dependency/schema/sync/backend-contract change. Tests: updated delete/Undo + new restore-failure/retry, notice-replacement, empty-copy assertions => 180 UI/19 files + 79 core unit + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; full `npm run check` exit 0 at 0.36.0; bundle 97.67 KB Vite / 96.58 KB check, CSS 8.52/8.44 KB (3.42 KB/11.56 KB check headroom); lazy backendHelpers 1.10, demoBackend 1.92, browserLocal 4.57, builders 4.73, ShareCard 3.93, Tags 3.27, Backup 1.86, MoveTask 1.09, Shortcuts 0.87 KB. Chrome static smoke (`?demo=1`/`?local=1` lazy chunks, empty hints, delete/Undo restored notice, persistence, v5 backup, offline reload, axe 0, gate, zero exceptions) and release WebView2 smoke (hashed entry only/no offline chunks, empty hint, delete bar axe 0 26 passes, restored notice, task + v5 export, Settings menu, axe 0 default/menu 28 passes, relaunch persistence, zero exceptions) passed. Rebuilt Windows artifacts: portable `Ularis.exe` **17,043,456 bytes** SHA-256 `33f1ad2e1dc92dcb37c7ff1891a6b1902f1b41520b6d1e3e822645687c1489a1` (21/21 verified, FileVersion/ProductVersion 0.36.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.36.0_x64-setup.exe` **6,565,019 bytes** SHA-256 `862223f7a23a83c5f6382e141717e2af85a29eced088bd23e8e5f1e6856c7835` (unsigned; old 0.35 removed); `release:verify` passed; `clean:debug` freed 8.93 GB; clean release PID 36624 left running (schema-v5 DB + 89-byte backup 2026-12-24; legacy untouched); Linux v0.36 not rebuilt (WSL removed; v0.24 manifest 2/2). Review `docs/reviews/2026-12-24-undo-restore-feedback-v0.36-review.md`; README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/HANDOFF updated. | Owner (2026-12-24 "verify that the build is fully functioning, then continue."); re-verification + approved #4 polish + tests/smokes/Windows artifacts verified by agent; remaining human Disability pass + heatmap target-size decision, tray/reminders/hotkey, QR pairing/offline phone/browser sync, Linux/clean-VM, Node 22, signing/hosted sync, native mobile, final v1 tag |

| 2026-12-24 | **v0.37.0 + owner ordering:** Owner said "continue, move QR pairing decision to last." Updated product-research/backlog ordering accordingly (QR pairing deferred to last; still needs opt-in/short-lived token design). Continued with approved simple-improvement #8 (ADR 0023): hosted `ularis-hosted-cache` IndexedDB snapshot separate from static `ularis-browser`, lazy `hostedOfflineBackend` wrapper with local-first mutations, 350 ms debounced `POST /api/v1/sync` merge, version/lock guard for edits during sync, online/focus/visibility retry, `Root` initial hosted sync + direct-HTTP fallback and `ularis.hostedCache=ready` offline reopen, neutral header sync badge + `ularis-hosted-synced` live refresh, online-only backup restore with ambiguous-failure cache reset. No dependency/server-route/schema/sync-wire change. Full `npm run check` exit 0 at 0.37.0: 188 UI/20 files (new hostedOfflineBackend 5 + Root +2 + App +1) + 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; bundle 98.18 KB Vite / 97.04 KB check, CSS 8.53/8.46 KB (2.96 KB check headroom); lazy hostedOfflineBackend 1.68 KB, backendHelpers 1.10, demoBackend 1.93, browserLocal 4.58, builders 4.74, ShareCard 3.94, Tags 3.27, Backup 1.86, MoveTask 1.09, Shortcuts 0.87 KB. Real `ularis-server` 0.37 Chrome smoke: token gate, online task server sync, offline write + "Offline · saved here", offline reload restored both tasks from IndexedDB while server only had online task, reconnect merged offline task schemaVersion 5 + cleared badge, axe 0 online/offline, zero exceptions; static demo/browser-local smoke and release WebView2 smoke passed. Rebuilt Windows artifacts: portable `Ularis.exe` **17,047,552 bytes** SHA-256 `49094d3d00ad17e82102ac765d17489946e244faedbeabd5fea55c254cea1afe` (22/22 verified, FileVersion/ProductVersion 0.37.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.37.0_x64-setup.exe` **6,566,008 bytes** SHA-256 `e337f6512a4c1644c2448232d9c63066657c99c457e00f088c8a26002ab1f1e6` (unsigned; old 0.36 removed); `release:verify` passed; `clean:debug` freed 6.73 GB; clean release PID 34480 left running (schema-v5 DB + 89-byte backup 2026-12-24; legacy untouched); Linux v0.37 not rebuilt (WSL removed; v0.24 manifest 2/2). ADR 0023 + review `docs/reviews/2026-12-24-hosted-offline-cache-v0.37-review.md`; README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/HANDOFF updated. | Owner (2026-12-24 "continue, move QR pairing decision to last"); QR pairing moved last + hosted offline cache + tests/smokes/Windows artifacts verified by agent; remaining human Disability pass + heatmap target-size decision, tray/reminders/hotkey, QR pairing last, static browser-local sync, Linux/clean-VM, Node 22, signing/hosted sync, native mobile, final v1 tag |

| 2026-12-25 | **v0.38.0 Accessibility quick pass + owner heatmap decision:** Owner said "Awesome lets rock the disability pass, ask defining questions as we go." Asked defining questions: owner chose live owner-guided pass (keyboard + Narrator first, safe test tasks; centering ADHD/cognitive, screen reader, keyboard/motor, low-vision/contrast), fix concrete barriers now, built-in Windows tools, and **documented exception + alternatives** for heatmap 10–24 px WCAG 2.2 2.5.8. Late-night Narrator check: Win+Ctrl+Enter did not launch Narrator; system volume 60% unmuted, voices installed; manual Narrator.exe + SAPI test confirmed audio and owner heard Narrator; owner deferred live session to daytime ("Do quick pass yourself then we can circle back and test in the day"). Quick assisted/native pass fixed: weekday picker 20×26→24×26, Undo + routine schedule/archive-confirm min-height 24; completed task title muted (5.77:1 white, 5.38:1 hover/focus tint vs 4.26:1); task edit save/cancel, delete→Undo→restored task, routine rename/schedule/archive focus returns; modal dialogs use data-autofocus so trigger captured before focus moves (Move Escape returns to Move, not quick-add); gate loading/token role=status + error Try-again autofocus + token aria-describedby; Always on top menuitemcheckbox + aria-checked; Share preview role=img; quick-add sr-only polite "Task added: <title>". Tests: new focusReturn.test.tsx 5 + modalFocus +1 + Root +1 => **195 UI/21 files** + 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; full `npm run check` exit 0 at 0.38.0; bundle 98.76 KB Vite / 97.62 KB check (2.38 KB headroom), CSS 8.54/8.47 KB. Live Chrome audit: 0 target failures across all views/dialogs/routine states/mobile 390/gate, 0 axe violations, 392 interactive AX/0 empty names, 320/390 no overflow, forced colors/reduced motion, contrast checks pass. Static demo/browser-local, release WebView2 (delete→Undo→title focus, menuitemcheckbox aria-checked false, axe 0 26/28/28, relaunch) and real ularis-server 0.38.0 hosted offline/reconnect (axe 0 28/28) smokes passed. Windows artifacts: portable **17,047,552 bytes** SHA-256 `044e118e79c2da281fb5dfea2c0e46c5cbe46736c092a7b7f60637e10ed96637` (22/22, 0.38.0), NSIS `Ularis_0.38.0_x64-setup.exe` **6,571,227 bytes** SHA-256 `a5e6c7720590ba9ddfbf02054fb1441f402d6275f903014d938fe1242663f64f` (unsigned; old 0.37 removed); release:verify passed; clean:debug freed 6.72 GB; clean release PID 33852 (DB 61,440 bytes; backups 12-24 + 12-25; legacy untouched); Linux v0.38 not rebuilt (WSL removed). ADR 0024 + review `docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md`; docs updated. | Owner (2026-12-24/25 defining answers + "Do quick pass yourself then we can circle back and test in the day"); quick pass + tests/smokes/Windows artifacts verified by agent; owner live Narrator/keyboard session deferred to daytime + external disabled-user/native assistive-tech sessions remain open; no strict heatmap 2.5.8 claim |

| 2026-12-25 | **v0.39.0 Node 22 LTS toolchain verification:** Owner said "continue as needed" after v0.38.0. Completed approved maintenance-audit follow-up (Node 22 LTS): moved `engines.node` + `package-lock.json` root metadata to **>=22.12.0** (Node 20 EOL Apr 2026), added `.nvmrc` and `.node-version` pinned to verified **22.24.0**, installed/switched via nvm-windows from Node 20.20.2 to **Node 22.24.0 / npm 10.9.9**, updated README/CONTRIBUTING/development/release/install/ARCHITECTURE/UX/performance evidence/maintenance audit/product-research/roadmap/HANDOFF/CHANGELOG. Clean `npm ci` exit 0 (248 packages, 251 audited, 0 vulnerabilities, no engine warnings) and full `npm run check` exit 0 at 0.39.0: **195 UI/21 files** + 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; bundle identical `index-qpgwB43A.js` 98.76 KB Vite / 97.62 KB check (2.38 KB headroom), `index-C7BUn_6A.css` 8.54/8.47 KB. Static demo/browser-local, WebView2 (delete/Undo focus, Always on top menuitemcheckbox aria-checked false, axe 0 26/28/28, relaunch) and real `ularis-server` 0.39.0 hosted offline/reconnect (axe 0 28/28) smokes passed with zero exceptions. Rebuilt Windows artifacts under Node 22: portable `release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256 `3881cc1c6f2e94e827d4efa6a59ecf5b9a7310aab165b9b424aca4c28ab7d29a` (22/22, FileVersion/ProductVersion 0.39.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.39.0_x64-setup.exe` **6,568,483 bytes** SHA-256 `d6b43ec963708682d0c027ad3d6ebb5d1b00636c9851363996c6331831ac736d` (unsigned; old 0.38 removed); `release:verify` passed; `clean:debug` freed 6.72 GB; clean release PID **31176** (DB 61,440 bytes; backups 2026-12-24 + 2026-12-25; legacy untouched); Linux v0.39 not rebuilt (WSL removed; v0.24 manifest 2/2). Review `docs/reviews/2026-12-25-node-22-lts-toolchain-v0.39-review.md`. No app behavior/schema/server/runtime-dependency/UX change. | Owner (2026-12-25 "continue as needed"); Node 22 verification/pinning + clean npm ci + full check/smokes/Windows artifacts verified by agent; Node 20 EOL risk closed; remaining owner live Narrator/keyboard session + external Disability sessions, other v1 items unchanged |

| 2026-12-25 | **v0.40.0 Static app hub:** Owner asked "whats next", chose **Static app hub**, then defined: canonical `https://apps.nottco.com/`, Ularis only now (second app planned; structure ready), donations hidden for now, complete deployable output. Added `hub/` plain HTML/CSS (no JS/remote assets/external fonts/cookies/trackers) + `hub/site.json` (canonical URL, optional donation URL null, apps build array) + local screenshots/favicon + `scripts/build-hub.mjs`/`check-hub.mjs`/`serve-hub.mjs` + `build:hub`/`preview:hub`/`check:hub` (hub build/check wired into `npm run check`, `hub/dist` git-ignored) + `docs/hub.md` Cloudflare Pages steps. Hub output: `index.html` 10,200 B + `styles.css` 11,667 B + assets 174,959 B = 196,826 B (0 JS) + Ularis copy 468,679 B at `hub/dist/ularis/`. `check:hub` PASS (8 local refs, Ularis app at /ularis/, 4 assets, donation hidden). Live Chrome smoke: desktop 1280/mobile 360 axe 0 (22 passes each), no horizontal overflow at 360, non-inline controls ≥24 px (primary ≥44 px), 3 images loaded with alt, 0 scripts/0 external requests, canonical/title/lang/main/nav/skip, no donation link; `/ularis/?demo=1` opened Demo · not saved; `/ularis/?local=1` opened Browser only + service worker ready; zero exceptions. Full `npm run check` under Node 22.24.0 exit 0 at 0.40.0: **195 UI/21 files** + 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests + hub build/check PASS; app bundle unchanged (`index-qpgwB43A.js` 98.76/97.62 KB, `index-C7BUn_6A.css` 8.54/8.47 KB). Static browser, release WebView2 (focus/Undo/Always on top checkbox, axe 0 26/28/28, relaunch) and real `ularis-server` 0.40.0 hosted offline/reconnect (axe 0 28/28) smokes passed. Rebuilt Windows artifacts under Node 22: portable `release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256 `de31e6c0000cb211e7ed474023cc987427c1d33d95adefdad511d37feec281dc` (22/22, FileVersion/ProductVersion 0.40.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.40.0_x64-setup.exe` **6,566,294 bytes** SHA-256 `505479dd4a6eab95bb5aecba6cf909a96a6617cdd697667957bfdad1e298c0f7` (unsigned; old 0.39 removed); `release:verify` passed; `clean:debug` freed 9.14 GB; clean release PID 19944 (DB 61,440 bytes; backups 2026-12-24 + 2026-12-25; legacy untouched); Linux v0.40 not rebuilt (WSL removed; v0.24 manifest 2/2). ADR 0025 + review `docs/reviews/2026-12-25-static-app-hub-v0.40-review.md`; docs updated. | Owner (2026-12-25 "whats next" -> Static app hub + four defining answers); hub source/build/check/smokes/Windows artifacts verified by agent; Cloudflare Pages deployment/DNS + GitHub Release upload, second app card, donation URL remain owner ops |

| 2026-12-25 | **v0.41.0 Finite recurring routines + owner-approved Projects/Gantt direction:** Owner asked to "continue, addition: reoccurring tasks (like if i want record a new video everyday for a week) simple and easy to add, and projects for larger tasks to be split into (use gnatt charts as a reference --> research into features that could be included into tabular without infringing...)". Defining answers: End date + presets (Recommended); New Projects tab; Normal tasks in a project; One subtask level; Focused timeline; Routines first then projects. Implemented v0.41.0 (ADR 0026): migration 0006 `routines.end_date` nullable inclusive; `Routine.endDate`; `create_routine_with_schedule` + validation (end >= start, at least one selected weekday in window); materialization/stats cutoff and current streak 0 after end; reschedule rejection; Tauri/HTTP/browser-local/demo parity; Tasks-tab Repeat select (Ongoing, 1 week = start + 6 days, 2 weeks, 1 month clamped, Custom end date) + ENDED badge/read-only history; sync/backup schema **v6** with lossless v5/v4 upgrades + `backup-v6.json` + migration test. Tests: **200 UI/21 files** + **82 core + 5 backup-compat + 14 desktop + 24 server lib + 1 server main + 3 doctests**; components of `npm run check` passed at 0.41.0 (fmt/clippy/tests + UI lint/typecheck/tests/build/bundle + hub build/check); bundle **99.56 KB Vite / 98.40 KB check** JS (`index-YPbSzEpU.js`, 1.60 KB headroom), CSS **8.63/8.54 KB** (`index-p6qVX1_P.css`), HTML 0.50 KB. Browser smoke (demo/local/gate, v6 backup, offline, axe 0 28/28), release WebView2 smoke (Undo/focus, Tauri backup schema 6, menu, axe 0 26/28/28, relaunch), hosted `ularis-server` 0.41.0 smoke (offline/reconnect, axe 0 28/28, schema 6) zero exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **17,017,856 bytes** SHA-256 `9fcfaf1344d130e79c4d43260c0fb3f6d4f2b6242c4829acdf548aa135082071` (22/22, FileVersion/ProductVersion 0.41.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.41.0_x64-setup.exe` **6,573,492 bytes** SHA-256 `f82c7886f987cc1e70c5879667fd17922c6b97c2d7f56cff5cf112f99d993e78` (unsigned; old 0.40 removed); `release:verify` passed; `clean:debug` freed **9.73 GB**; clean release PID **18172** (DB 61,440 bytes; backups 12-24 89 B + 12-25 617 B; legacy untouched); Linux v0.41 not rebuilt (v0.24 manifest 2/2). ADR 0026 + review `docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md`; docs updated. Gantt/projects research: generic functional features (timeline bars, milestones, progress, finish-to-start links, critical path, baselines, etc.) are public-domain/generic ideas; implement original code/CSS/SVG, no copied assets/code/trade dress/proprietary formats, no runtime dependency; v0.42 focused timeline scope queued. | Owner (2026-12-25 addition + six defining answers); routines implementation/tests/smokes/artifacts verified by agent; Projects + focused timeline next (v0.42.0); Cloudflare hub deployment/DNS, GitHub Release upload, second app card, donation URL, live Narrator/keyboard + external accessibility sessions remain owner ops/pending |

| 2026-12-25 | **v0.42.0 Projects + focused accessible timeline (ADR 0027):** Owner defining choices (new lazy Projects tab, normal project tasks, one subtask level, focused timeline, routines first then projects) implemented after v0.41.0. Research in `docs/projects.md` (generic Gantt features/IP boundaries; public-domain lineage, original code/CSS/SVG, no copied assets/branding/proprietary formats/deps). Migration 0007 `projects`/`project_dependencies` + task `project_id`/`parent_task_id`/`end_date`/`is_milestone`; core project CRUD/summary/detail, one-level subtasks/milestones, parent completion roll-up, finish-to-start duplicate/self/cross-project/cycle validation + topological minimal forward date push, project/parent delete detach, transfer rejection; Tauri commands + Bearer HTTP `/api/v1/projects` routes; browserLocal/demo/hosted-offline parity. Sync/backup schema **v7** with lossless v6/v5/v4 upgrades, duplicate active dependency edge collapse, migration v6→v7 test, `backup-v7.json` fixture. UI: third **Projects** tab lazy chunk; Tasks ConsistencyBoard also lazy; project cards/workspace, create/rename/delete confirm, task/milestone/subtask form, accessible table with inline edit/delete confirm, dependencies form/list, original inline SVG timeline (bars/progress, milestone diamonds, arrows, Today line, Week/Month zoom, horizontal scroll region, aria summary/tooltips, forced-colors); Project badges in Today/day detail (Move hidden). Tests: **209 UI/22 files** (new App project workflow, demo/browser-local/HTTP project tests, 4 pure project/timeline helper tests) + **87 core + 7 backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests**; full `npm run check` exit 0 at 0.42.0; bundle **96.83 KB Vite / 95.72 KB check** JS (`index-CpJQwUcH.js`, 4.28 KB headroom), CSS **10.54/10.43 KB** (`index-pvD9uEzm.css`, 9.57 KB headroom), HTML 0.49 KB; lazy ProjectsBoard 7.00, ConsistencyBoard 3.63, projectHelpers 2.36, schedule 1.08, browserLocal 6.21, demoBackend 2.93 KB gzip. Browser smoke (demo project/subtask/dependency/timeline flow axe 0 30, compact 844 header fits three tabs, 360 mobile reflow/axe 0 31, browser-local v7 backup/offline, gate), release WebView2 smoke (Tauri project commands + lazy ProjectsBoard, project axe 0 29, Project badge in Today, relaunch persisted smoke + project task) and hosted `ularis-server` 0.42.0 offline/reconnect (axe 0 28/28, schema 7) zero exceptions. Artifacts: portable `release/Ularis/Ularis.exe` **17,586,688 bytes** SHA-256 `5a066af271191672193cc496fa7100299f162b720cd0d7f18aec751ed4cabfe8` (25/25, FileVersion/ProductVersion 0.42.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.42.0_x64-setup.exe` **6,697,868 bytes** SHA-256 `38a52e1fd5d5ec9dd1a5ff003b4eea0a8ca9424c701b6d43c5707c99fd2c1392` (unsigned; old 0.41 removed); `release:verify` passed; `clean:debug` freed **7.47 GB`; clean release PID **27276** (106,496-byte schema-v7 DB; backups 2026-12-24 89 B + 2026-12-25 617 B + 2026-12-26 768 B; legacy untouched); Linux v0.42 not rebuilt (WSL removed; v0.24 manifest 2/2). ADR 0027 + research `docs/projects.md` + review `docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`; docs updated. Boundaries/limits: FS only, inclusive calendar days, parent dates not auto-spanning children, generic-parent delete detaches subtasks (Undo restores parent only), no resources/costs/baselines/critical path/drag; no new runtime deps/telemetry. | Owner (2026-12-25 project defining answers after v0.41.0); project/timeline implementation/tests/smokes/artifacts verified by agent; Cloudflare hub deploy/DNS, GitHub Release upload, second app card, donation URL, live Narrator/external accessibility sessions, M4.5 hardware, Linux/clean-VM, signing/hosted sync, final v1 tag remain owner ops/pending |

| 2026-12-26 | **v1.0.0 project scheduling upgrades + final tag (ADR 0028):** Owner asked to fix the known v0.42 project limits and complete the final tag, choosing: **all listed, lightweight**; **per-project working weekdays default every day + non-working dates**; **optional assignee + flat cost**; **tag v1.0.0 with owner-accepted known issues**. Implemented migration 0008 + schema/sync v8 with lossless v7/v6/v5/v4 upgrades + `backup-v8.json`; per-project working weekdays/non-working dates/currency; FS/SS/FF/SF dependencies with 0-3650 working-day lag and working-day normalization; parent date auto-span + completion roll-up; derived critical path IDs badges/highlights; baseline save/update/clear + timeline bars; optional task assignee/flat cost cents + project total; pointer drag move/resize + accessible table editing; Tauri/HTTP/browser-local/demo/hosted parity (settings/baseline routes/commands + extended task/dependency bodies). Tests: **215 UI/22 files** + **94 core + 8 backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests**; full `npm run check` exit 0 at 1.0.0; bundle **97.05 KB Vite / 95.95 KB check** JS (`index-C9kDLKge.js`, 4.04 KB headroom), CSS **11.17/11.04 KB** (`index-DjITTnNN.css`), HTML 0.49 KB; lazy ProjectsBoard 10.56 / projectHelpers 4.18 / browserLocal 7.14 / demo 3.44 / hostedOffline 1.82 KB gzip. Browser smoke (settings/calendar/metadata/baseline/FS+lag/critical/real pointer drag move+resize/parent auto-span axe 0 30; compact 844; 360 mobile axe 0 31; local v8/offline axe 0 28; gate), release WebView2 smoke (Tauri project settings/task/baseline/dependency/critical/schema-8 backup axe 0 31; relaunch persisted project/task) and hosted `ularis-server` 1.0.0 smoke (offline/reconnect axe 0 28/28, schema 8) all zero exceptions/errors. Windows artifacts rebuilt under Node 22.24.0: portable `release/Ularis/Ularis.exe` **17,991,680 bytes** SHA-256 `c6b713b0aafc054a4bb90be242f7ed2ad95e9ed1032ae774edb9e3aaf3ef6463` (25/25, FileVersion/ProductVersion 1.0.0), NSIS `Ularis_1.0.0_x64-setup.exe` **6,787,602 bytes** SHA-256 `98ab94db2f096e152a89194eb489480f7114bf0458989a0a2ac56e447dbefd66` (unsigned; old 0.42 removed); `release:verify` passed; `clean:debug` freed **10.69 GB**; clean release PID **27684** (106,496-byte schema-v8 DB; backups 12-24 89 B + 12-25 617 B + 12-26 879 B); Linux v1.0.0 not rebuilt (owner-accepted known issue; v0.24 manifest 2/2). ADR 0028 + docs/projects.md + docs/known-issues.md + review; local skills project-scheduling/release-tag; annotated tag `v1.0.0` pushed. Known issues owner-accepted: Linux v0.24 artifacts, human live assistive-tech sessions deferred, unsigned installers, owner ops/hosted-offline backup follow-ups. | Owner (2026-12-26 scope/tag answers); scheduling/schema/UI/drag implementation, tests, smokes, Windows artifacts, tag verified by agent; Linux/human AT/owner ops remain accepted known issues |

| 2026-12-26 | **v1.1.0 desktop updater + release workflow + accessibility hardening (ADR 0029):** Owner asked to "continue assistive measures, and begin signed installers (with auto update), whether it is watching for changes on git repo or etc"; answered **Accessibility hardening now**, **GitHub Releases + prompt**, **GitHub Actions on tags**, and asked certificate prices/lone-exe trade-off. Implemented `tauri-plugin-updater` 2.14.1 Rust-only commands `check_for_updates`/`install_update`, pinned public key + GitHub `latest.json` endpoint, lazy `UpdateDialog` prompt/progress/portable notice/optional launch check (default On, `ularis.updates.autoCheck`), public `.github/workflows/release.yml` tag pipeline (full check, Windows portable/NSIS + updater signature, Linux deb/AppImage + updater signature, GitHub Release + `latest.json` + CHANGELOG notes), `scripts/generate-updater-manifest.mjs`, optional Authenticode `windows-signing.mjs`/PFX workflow + `release:verify --require-signed`, `docs/signing.md`; accessibility skip link, `aria-keyshortcuts`, modal background `inert`, `prefers-contrast: more` tokens, Projects/Tasks focus returns + timeline hint describedby, loading statuses, token-gate `aria-invalid`/error description. Full `npm run check` exit 0 at 1.1.0: **224 UI/23** + 94 core + 8 backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests + hub build/check; bundle **97.60 KB Vite / 96.52 KB check** JS (`index-Ca1dkXN0.js`, 3.48 KB check headroom), CSS **11.48/11.35 KB** (`index-Dcs6Onju.css`), HTML 0.49 KB; lazy UpdateDialog 1.89 KB gzip. Release WebView2 smoke (skip link/shortcuts/prefers-contrast tokens, Check for updates dialog calm manifest error + header/main inert + focus inside + auto-check persistence + close restore, dialog axe 0 21, default axe 0 28, schema v8, zero exceptions). Rebuilt unsigned Windows artifacts: portable `Ularis.exe` **19,445,760 B** SHA-256 `9b20fa9f...a770` (26/26, 1.1.0), NSIS `Ularis_1.1.0_x64-setup.exe` **7,137,942 B** SHA-256 `c04496c1...b8ad` + updater signature `Ularis_1.1.0_x64-setup.exe.sig`; `release:verify` pass. GitHub secrets/certificate, v1.1.0 tag/Release and local Linux rebuild remain owner ops/CI; Tauri signing private key kept outside repo at `%USERPROFILE%\.tauri\ularis-updater.key`. | Owner (scope answers + cert question); implementation/tests/smoke/scripts/docs by agent; owner ops certificate/secrets/tag/Release remain |

| 2026-12-26 | **v1.1.0 hands-off release:** Owner said "what is next? i prefer hands off approach. Continue, get as close to release as possible." Agent configured repo secret `TAURI_SIGNING_PRIVATE_KEY` using existing GitHub credential, added `workflow_dispatch` dry-run (5d7e9a0), ran dry-run `52022612375` (verify/Windows/Linux all green, publish skipped), pushed annotated tag `v1.1.0` (tag 15c5f4c on 5d7e9a0) and tag run `52024140503` published GitHub Release https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0 with Windows portable zip 7,592,732 B SHA `56a3e170...2584`, NSIS 7,125,126 B SHA `393fa37f...b4a7` + .exe.sig, Linux .deb 8,596,616 B SHA `f1f53e85...9f83`, AppImage 91,392,504 B SHA `c3131a24...7b22` + .AppImage.sig, checksums, latest.json 4,720 B. Verified manifest signatures equal release .sig assets, downloaded NSIS hash matches, live portable Check for updates reports "Ularis 1.1.0 is up to date." (axe 0 21/28, zero exceptions); clean release PID 36732. Published Windows builds remain unsigned (no Authenticode cert); real installed old?new update transition/clean-VM/real Linux checks and cert purchase remain owner ops. | Owner ("hands off", get close to release); agent secret/dry-run/tag/release/verification; cert/real update install owner ops |

| 2026-12-26 | **v1.1.0 real upgrade test + certificate backburner:** Owner asked how to back up updater key, to run the real upgrade test, and to put the certificate on the backburner ("don't want to pay monthly --> swap with maybe sha 256 check?"). Built temporary signed v1.0.9 NSIS test installer locally (not published; version bump restored; test artifacts deleted), installed it, verified live manifest prompt showed 1.1.0, clicked Install update; Tauri verified/downloaded published CI installer and upgraded installed exe 1.0.9 -> 1.1.0 (restarted, DB 106,496 B preserved); relaunched installed app returned `{currentVersion:1.1.0, portable:false, available:null}`; uninstalled test install, restored Desktop shortcut to portable and relaunched portable PID 22452. Documented updater key backup steps in `docs/signing.md`. Recorded owner certificate backburner decision in ADR 0029/signing/known-issues: unsigned Windows builds accepted; integrity = Tauri updater signature + HTTPS GitHub Releases + published SHA256SUMS manifests; SHA-256 does not replace SmartScreen trust. | Owner (upgrade test request, certificate backburner, SHA-256 question); agent test/build/cleanup/docs |
