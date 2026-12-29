# Handoff — current project state

> **Every agent/session must read this after `docs/roadmap.md`.**
> Update this file at the end of every work chunk so the next agent can continue
> without chat history.

**v1.3.0 Human-friendly phone passphrase + release refresh (2026-12-29):**
Owner said the access code needs to be easier to input on the phone, "maybe
passphrase or something simpler". Asked a focused security/UX choice (one-scan
pairing vs word passphrase vs both); owner chose **Word passphrase**.
Implemented:
- **Phone passphrase generator:** new `apps/desktop/src-tauri/src/passphrase.rs`
  generates 7 lowercase words from a fixed 256-word list joined by `-`
  (56 bits; uniform bytes from two UUIDv4 values, skipping fixed version/variant
  bytes; no new dependency). `load_or_create_host_token` creates passphrases for
  new files and keeps existing tokens (including legacy 64-hex) so paired
  phones are not locked out; new command `rotate_phone_host_token` stops any
  running host and writes a fresh passphrase.
- **Phone dialog:** label now **Access token or passphrase**; **New passphrase**
  button stops/rotates/restarts the host and shows a live "New passphrase
  created. Enter it on your phone once." notice; hints say words can be entered
  with spaces or hyphens and capitalization does not matter. QR/URL behavior
  unchanged (address only, token never in QR/URL).
- **Phone gate:** Root label **Access token or passphrase**,
  input autocorrect/autocapitalize off, mobile `enterKeyHint="go"`,
  **Show/Hide** button (`aria-pressed`). `normalizeAccessTokenInput` in
  `httpBackend.ts` converts all-letter multi-word input to lowercase
  hyphen-separated passphrase form (e.g. `Amber cabin drift` ->
  `amber-cabin-drift`) before checkToken/storeToken; hex/opaque tokens stay
  unchanged.
- **Docs/version:** bumped **1.3.0** (schema/sync still **v8**); filled
  CHANGELOG; ADR 0013 amendment; updated README/ARCHITECTURE/UX/release/
  hosting/install/roadmap/known-issues and added review. Owner's existing
  `%APPDATA%\com.ularis.desktop\phone-host-token.txt` remains the old 64-hex
  token until they click **New passphrase** once (rotating requires entering
  the new passphrase once on each paired phone and updating Desktop Sync if it
  reused the old phone token).
- **Verification:** full `npm run check` exit 0 at 1.3.0: **232 UI tests/24
  files** + 94 core + 8 backup-compat + 18 desktop + 25 server lib + 1 server
  main + 3 doctests + hub build/check; bundle **97.63 KB check / 98.72 KB Vite**
  JS (`index-TD30Cfhq.js`, 2.37 KB check headroom), CSS **11.57/11.69 KB**
  (`index-rsg9sxQm.css`), HTML 0.49 KB. Release WebView2 smoke
  (`smoke-v130-desktop.mjs`, temp) zero exceptions: schedule dot centered; QR
  dialog loaded 2 reachable images; fresh token 7 words/32 chars; New
  passphrase rotated + restarted host + reloaded QRs; new token `/auth/check`
  200, old token 401; axe 0 (phone dialog 25 passes, default 30); schema v8.
  Rebuilt local Windows artifacts (unsigned expected, updater-signed): portable
  `release/Ularis/Ularis.exe` **19,480,576 bytes** SHA-256
  `58d8cf043991ee5e6f1613afdfb94a0b846f3e3804eda8a42da871ff292444a1`
  (26/26 hashes, FileVersion/ProductVersion 1.3.0), Desktop `Ularis.lnk ->
  release\Ularis\Ularis.exe`; NSIS `Ularis_1.3.0_x64-setup.exe` **7,147,035
  bytes** SHA-256
  `dd0783e663cb8298c48ec042804de4290368d928bd3b624b757506e126ad754a` +
  436-char `.sig` (stale 1.2.0 removed); `clean:debug` freed **7.71 GB**;
  `release:verify` passed. Review
  `docs/reviews/2026-12-29-phone-passphrase-v1.3.0-review.md`.
- **Final clean release running:** `release/Ularis/Ularis.exe` PID **11732**
  (schema-v8 DB 106,496 bytes; backups 2026-12-24 89 B + 2026-12-25 617 B +
  2026-12-26 879 B + 2026-12-29 4,127 B; existing 64-byte legacy phone token
  preserved until owner rotates). Not verified: physical phone typing/scan.
- **Published v1.3.0 (2026-12-29, owner approved):** committed `1c9e1af`
  (code/version/CHANGELOG) + `a181f4e` (docs) and pushed `main` + annotated tag
  `v1.3.0`. GitHub Actions Release run
  `https://github.com/OopsieLazy/ularis/actions/runs/52630370944` completed
  **success**; `releases/latest` is **v1.3.0** and live
  `releases/latest/download/latest.json` reports version **1.3.0** (3,596 B;
  signed Windows NSIS + Linux AppImage entries). Published assets:
  `ularis-1.3.0-windows-x64-portable.zip` 7,599,635 B,
  `Ularis_1.3.0_x64-setup.exe` 7,127,923 B + `.exe.sig`,
  `Ularis_1.3.0_amd64.deb` 8,617,800 B,
  `Ularis_1.3.0_amd64.AppImage` 91,388,408 B + `.AppImage.sig`, checksums +
  `latest.json`. Installed updater-capable v1.1.0+ apps now see 1.3.0 via the
  live manifest; portable `Ularis.exe` still updates manually. Installed-binary
  upgrade smoke not re-run this chunk.

**v1.2.0 Phone access QR + centered scheduled dot + release refresh (2026-12-29):**
Owner asked to verify release-update docs, add a QR code to Phone access
(typing an IP is tedious), center the scheduled task dot unless other dots
appear, and keep `release/` and the Desktop shortcut pointed at the exe. Read
`deepseek.md`, handoff/roadmap, `docs/release.md`, `docs/signing.md`, ADR
0013/0029, and the `release-tag`/`verify-ularis` skills. Implemented:
- **Phone access QR (ADR 0013 amendment):** new `render_phone_url_qr({ url })`
  Tauri command reuses the existing Rust `qrcode` crate (no new dependency) and
  accepts only plain http(s) addresses (rejects userinfo/query/fragment, so the
  64-char token is never placed in a URL/QR). Phone dialog renders local QR
  cards as CSP-safe `data:image/svg+xml` `<img>` previews for non-loopback
  Tailscale (`100.64.0.0/10`, label `Tailscale`) and Wi-Fi/LAN addresses only;
  loopback-only shows a calm hint. Helpers live in `desktopHost.ts`; dialog
  keeps URL list, token Copy, Stop/Close, and states the token is not in the QR.
- **Centered schedule dot (ADR 0009 amendment):** `.heatmap-cell[data-schedule]
  ::after` now uses `left/top:50%` + `translate(-50%,-50%)`; comment documents
  that any future multiple markers per cell should be laid out together.
- **Release refresh:** bumped single-source version to **1.2.0** (schema/sync
  remain **v8**); filled CHANGELOG; rebuilt Windows portable
  `release/Ularis/Ularis.exe` **19,467,264 bytes** SHA-256
  `0ce2dc1b7512ab2db0322ae4040ea1cd8d969c0650653aa2dc4585f7475c6e38`
  (26/26 `SHA256SUMS.txt`, FileVersion/ProductVersion 1.2.0, unsigned expected),
  Desktop `Ularis.lnk -> release\Ularis\Ularis.exe` verified; NSIS
  `Ularis_1.2.0_x64-setup.exe` **7,137,119 bytes** SHA-256
  `d8f8c5de1f08d3f95c7cf2e6225d608ef0b4d39daafb7d77c0c1d7bf506ca6e4` +
  updater `.sig` (436 chars), stale 1.1.0 installer/sig removed; `clean:debug`
  freed **10.45 GB**; `release:verify` passed. Local `release/linux/` remains
  v0.24.0 (no v1.2.0 Linux artifacts; accepted note/owner CI on tag).
- **Verification:** full `npm run check` exit 0 at 1.2.0: **229 UI tests/24
  files** (+ desktopHost helper tests + App QR/loopback tests) + 94 core + 8
  backup-compat + 15 desktop + 25 server lib + 1 server main + 3 doctests + hub
  build/check; bundle **97.25 KB check / 98.36 KB Vite** JS
  (`index-cbZJkHQK.js`, 2.75 KB check headroom), CSS **11.52/11.65 KB**
  (`index-BDlbvnpm.css`), HTML 0.49 KB. Release WebView2 smoke
  (`smoke-v120-desktop.mjs`, temp) passed zero exceptions: created daily routine
  via Tasks and confirmed schedule dot centered (11.65625 px cell, left/top
  5.82812 px, transform -2.5/-2.5); Phone access dialog rendered 2 reachable QR
  images (Tailscale + Wi-Fi/LAN, both loaded `naturalWidth` 185/198), token
  absent from dialog/QR, query URL rejected with validation message, Stop
  closed dialog; phone dialog axe 0 (25 passes), default axe 0 (30), backup
  schema v8. Review
  `docs/reviews/2026-12-29-phone-qr-schedule-dot-v1.2.0-review.md`; docs/ADR/
  release/known-issues updated.
- **Final clean release running:** `release/Ularis/Ularis.exe` PID **19136**
  (schema-v8 DB 106,496 bytes; auto backups 2026-12-24 89 B + 2026-12-25 617 B
  + 2026-12-26 879 B + 2026-12-29 4,127 B from this clean launch). No commit,
  tag, or GitHub Release publish was performed (owner step). Local
  `release-tag` skill step 4 was updated with the Desktop shortcut re-point
  check. Not verified: physical phone camera scan; real Linux v1.2.0 packages.

**Sync remote-pull fix (2026-12-26):** reported Windows/Linux desktop did not
receive Tailscale-phone additions automatically. Root cause: `auto_sync` passed
`only_if_pending=true` and `run_sync` skipped the HTTP request whenever the local
snapshot fingerprint matched the last sync; phone writes change only server state.
Fixed by removing the skip gate (`run_sync` always POSTs/merges; `sync_now` and
`auto_sync` share it) and adding a regression test creating a server-only task and
asserting auto sync pulls it. Verified `cargo fmt --all -- --check` exit 0 and
`cargo test -p ularis-desktop --lib sync` 4 passed. Note: this working tree also
contains unrelated pre-existing uncommitted owner work; this change touched only
the sync paths and added
`docs/reviews/2026-12-26-sync-remote-pull-fix.md` plus the ADR 0014 amendment.
Not verified on a physical iPhone/Tailscale network this session.

**v1.1.0 workflow exception (2026-12-26):** `.github/workflows/release.yml` is
published in the public repo (owner-approved tag-release pipeline); CI and
other local workflow files remain local-only/git-ignored.

**v1.1.0 Desktop updater + release workflow + accessibility hardening (2026-12-26):**
Owner asked to "continue assistive measures, and begin signed installers (with
auto update), whether it is watching for changes on git repo or etc"; answers:
**Accessibility hardening now**, **GitHub Releases + prompt**, **GitHub Actions
on tags**, plus the question of certificate costs vs a lone exe. Implemented
**ADR 0029** (signing guide `docs/signing.md`):
- **Hands-off release done (2026-12-26):** after the owner asked to continue
  hands-off as close to release as possible, the agent used the existing GitHub
  credential to set repository secret `TAURI_SIGNING_PRIVATE_KEY` (private key
  remains outside the repo), added `workflow_dispatch` dry-run support
  (`5d7e9a0`, publish only on `v*` tags), ran dry-run workflow
  `52022612375` (verify + Windows + Linux all successful; publish skipped),
  then tagged `v1.1.0` on `5d7e9a0` (tag object `15c5f4c`). Tag workflow run
  `52024140503` succeeded and published
  https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0 with Windows portable
  zip 7,592,732 B SHA-256 `56a3e170...2584`, NSIS `Ularis_1.1.0_x64-setup.exe`
  7,125,126 B SHA-256 `393fa37f...b4a7` + `.exe.sig`, Linux
  `Ularis_1.1.0_amd64.deb` 8,596,616 B SHA-256 `f1f53e85...9f83`,
  `Ularis_1.1.0_amd64.AppImage` 91,392,504 B SHA-256 `c3131a24...7b22` +
  `.AppImage.sig`, `SHA256SUMS-windows/linux.txt` and `latest.json` (4,720 B).
  Verified published manifest signatures equal the release `.sig` assets,
  downloaded NSIS SHA-256 matches the manifest, and a live portable
  **Check for updates** against the published manifest reports "Ularis 1.1.0 is
  up to date." All published Windows builds remain **unsigned** (no Authenticode
  certificate supplied). Also downloaded the published CI NSIS installer
  (7,125,126 B, SHA-256 matched), silently installed it on the current Windows
  profile (exit 0 -> `%LOCALAPPDATA%\Ularis\ularis-desktop.exe`), launched the
  installed app and verified direct `check_for_updates` returned
  `{currentVersion:"1.1.0", portable:false, available:null}` and the dialog
  showed "Ularis 1.1.0 is up to date."; closed, silently uninstalled (exit 0,
  install folder removed, `%APPDATA%` schema-v8 DB 106,496 B preserved),
  recreated the Desktop shortcut to portable and relaunched portable as PID
  **26912** (backups 12-24 89 B + 12-25 617 B + 12-26 879 B).
- **Real upgrade test + certificate backburner (2026-12-26):** owner asked how
  to back up the updater key, to run the real upgrade test, and to put the
  certificate on the backburner ("don't want to pay monthly --> swap with maybe
  sha 256 check?"). Built a temporary signed v1.0.9 NSIS test installer locally
  (temporary version bump restored immediately with clean git tree; test
  artifacts deleted; never published), installed it, verified its updater
  checked the live manifest and showed "Ularis 1.0.9 is installed. Version 1.1.0
  is available", clicked **Install update**; Tauri verified/downloaded the
  published CI 1.1.0 installer and upgraded the installed exe 1.0.9 -> 1.1.0
  (19,417,088 B; restarted as PID 34596), preserving the 106,496-byte schema-v8
  DB; relaunched installed app returned
  `{currentVersion:"1.1.0", portable:false, available:null}`; then silently
  uninstalled the test install, removed test 1.0.9 artifacts, restored the
  Desktop shortcut to portable and relaunched portable as PID **22452**.
  Owner backburnered the Authenticode certificate (no recurring monthly
  subscription): published Windows builds remain unsigned/SmartScreen warning
  accepted; update integrity uses the Tauri updater signature + HTTPS GitHub
  Releases + published `SHA256SUMS-windows/linux.txt` (SHA-256 is manual
  download verification, not a SmartScreen trust substitute). Updater-key backup
  steps added to `docs/signing.md`.
- **Desktop updater:** `tauri-plugin-updater 2.14.1` as a desktop-only Rust
  dependency (no JS dependency or plugin permission); pinned public key +
  endpoint `https://github.com/OopsieLazy/ularis/releases/latest/download/latest.json`;
  Rust commands `check_for_updates`/`install_update`; lazy `UpdateDialog`
  1.89 KB gzip with checking/up-to-date/available/error/progress/installed
  states, role=status/alert, labelled native progress, explicit **Install
  update**/**Later**, portable-copy manual-update notice, and optional launch
  check (default On, `ularis.updates.autoCheck`; offline quiet). No git repo
  watching, no silent installation. Portable `Ularis.exe` is detected and
  auto-install is disabled; NSIS-installed app can install automatically.
- **Release automation:** public `.github/workflows/release.yml` on `v*` tags
  (tag/version + full check; Windows portable/NSIS + updater signature; Linux
  `.deb`/AppImage + updater signature; optional Windows PFX import;
  `verify-release-artifacts`; `scripts/generate-updater-manifest.mjs` writes
  `latest.json` + CHANGELOG notes; `gh release create` publishes all assets).
  `scripts/windows-signing.mjs` + `package:windows:installer` pass optional
  `certificateThumbprint`/`signCommand` config; `verify-release-artifacts`
  reports Authenticode and checks `.exe.sig`; `--require-signed` enforces
  Valid signatures. Free Tauri updater keypair generated locally; public key in
  `tauri.conf.json`, private key outside repo at
  `%USERPROFILE%\.tauri\ularis-updater.key`; its content is configured as
  GitHub secret `TAURI_SIGNING_PRIVATE_KEY`, no password). No Authenticode
  certificate exists yet; published v1.1.0 Windows builds remain unsigned.
- **Accessibility hardening:** skip link to focusable `<main id="main-content">`;
  `aria-keyshortcuts` on tabs/quick-add; `useModalFocus` sets sibling `inert`
  while dialogs are open (restored before focus returns); `prefers-contrast:
  more` tokens/borders; ProjectsBoard focus after project/task create/delete;
  timeline hint `aria-describedby`; loading `role=status`; token-gate
  `aria-invalid`/error description. Human live AT sessions remain deferred.
- **Verification:** final full `npm run check` exit 0 at 1.1.0: **224 UI/23
  files** + 94 core + 8 backup-compat + 14 desktop + 25 server lib + 1 server
  main + 3 doctests + hub build/check; bundle **97.60 KB Vite / 96.52 KB check**
  JS (`index-Ca1dkXN0.js`, 3.48 KB check headroom), CSS **11.48/11.35 KB**
  (`index-Dcs6Onju.css`), HTML 0.49 KB; lazy `UpdateDialog-C58--u-1.js` 1.89 KB.
  Release WebView2 smoke (`smoke-v110-desktop.mjs`) passed zero exceptions:
  skip link focus/visibility/main move, aria-keyshortcuts 1/2/3/N,
  prefers-contrast `--muted` #586a5e -> #3f5045, Settings -> Check for updates
  dialog before publish (calm manifest error because no Release existed yet) and
  post-publish rerun against the live release ("Ularis 1.1.0 is up to date.");
  header/main inert; focus inside; auto-check default On and persistence; close
  restores inert/focus), dialog axe 0 21 passes, default axe 0 28 passes, schema
  v8.
- **Local artifacts (unsigned):** portable `release/Ularis/Ularis.exe`
  **19,445,760 bytes** SHA-256
  `9b20fa9fbfe37bd40eb719c3010ad5cdcf2d5467547533a3b7dbcec95732a770`
  (26/26 `SHA256SUMS.txt`, FileVersion/ProductVersion 1.1.0), Desktop
  `Ularis.lnk` verified; NSIS `Ularis_1.1.0_x64-setup.exe` **7,137,942
  bytes** SHA-256
  `c04496c12ada17479f3153222714e7aade07f61d5738b27415a21c7de4e4b8ad` plus
  updater signature `Ularis_1.1.0_x64-setup.exe.sig` (436 chars);
  `release:verify` passed (Authenticode NotSigned notes expected); clean
  release PID **35932** (schema-v8 DB 106,496 bytes; backups 2026-12-24 89 B +
  2026-12-25 617 B + 2026-12-26 879 B); Linux local artifacts remain v0.24.0
  (CI workflow builds v1.1.0 Linux on tag). Review
  `docs/reviews/2026-12-26-v1.1.0-assistive-and-updater-review.md`; ADR 0029;
  `docs/signing.md`; published release
  assets/evidence in the hands-off paragraph and `docs/signing.md`. Still open
  (owner ops): clean-VM/real Linux checks and optional free SignPath/paid
  Authenticode certificate if revisited (certificate backburnered 2026-12-26;
  unsigned accepted; Tauri signature + SHA-256 manifests). Real installed
  upgrade 1.0.9 -> 1.1.0 passed.
  Also includes separate sync remote-pull fix commit `eaffd7d`.

**Repo hygiene (2026-12-21):** untracked and git-ignored local-only tooling/
workflow files (`.github/workflows/`, `.opencode/`, `AGENTS.md`, `deepseek.md`,
`docs/skills.md`) so the public repo contains product source and docs only;
local copies remain on the owner's machine. Sanitized owner local paths
(`C:\path\to\Ularis`/`Tabular`) and private Tailscale/LAN IPs
(`100.64.0.10`/`192.168.1.10`) in tracked files. Secret scan found no real
secrets (only dummy test tokens; no `.env`/DB/token/settings files tracked).
History was not rewritten per owner choice.

**Linux M5 follow-up (2026-12-21):** built `.deb`/AppImage in Ubuntu 24.04 WSL2
with full Linux `npm run check` exit 0: `Ularis_0.20.0_amd64.deb` 7,396,918
bytes SHA-256 `483f835a9f37438d9347ff4e839e9ac976f501acf729d15f0fa1fe38015eede3`
(depends `libwebkit2gtk-4.1-0, libgtk-3-0`) and
`Ularis_0.20.0_amd64.AppImage` 85,445,112 bytes SHA-256
`6a9475bfbd2a13c8e9d8cc4540f4af359c5d47854c5a633d5685c8316276d8d2`; copied with
`SHA256SUMS.txt` to git-ignored `release/linux/`. Extracted `.deb` binary and
AppImage (`APPIMAGE_EXTRACT_AND_RUN=1`) both launched under Xvfb+openbox:
`Ularis` window 1164x444, WebKit processes alive, empty 61,440-byte schema-v4 DB
at `~/.local/share/com.ularis.desktop/ularis.db`. Linux release server health
`ularis-server` 0.20.0 authRequired true, `/` 200, unauth tasks 401, bearer `[]`.
Added end-user `docs/install.md`. Remaining M5 limits: real Linux desktop
compositor (frameless/transparent window + resize), clean Linux VM
package-manager install, optional separate clean Windows VM/interactive wizard
visual, install-guide owner sign-off, release tag/publish decision.
**Status update 2026-12-22:** the WSL Ubuntu 24.04 distro was removed during disk
cleanup after confirming it held only Ularis build/test data; latest local
Linux artifacts in `release/linux/` are v0.24.0. v0.25.0-v0.28.0 rebuilt
Windows artifacts only; rebuild on Linux/WSL when Linux packaging is needed.

**v1.0.0 Project scheduling upgrades + final tag (2026-12-26):**
Owner asked to fix the v0.42 project limits and complete the final tag; owner
chose **all listed, lightweight**, **per-project working weekdays (default
every day) + explicit non-working dates**, **optional assignee + flat cost**,
and **tag v1.0.0 with owner-accepted known issues** (`docs/known-issues.md`).
Implemented **ADR 0028** (research updated in `docs/projects.md`; local skills
`project-scheduling` + `release-tag` added):
- Migration 0008 + sync/backup **v8** (lossless v7/v6/v5/v4 upgrades +
  `backup-v8.json`): project `work_weekdays_mask`/`non_working_dates`/`currency`/
  `baseline_saved_at`; task `assignee`/`cost_cents`/`baseline_start_date`/
  `baseline_end_date`; dependency `dependency_type`/`lag_days`.
- Core: working-day calendar; FS/SS/FF/SF dependency validation + 0-3650
  working-day lag; topological minimal forward push preserving working-day
  duration; parent date auto-span + completion roll-up; legacy parent edges
  ignored, new parent endpoints rejected; baseline save/clear; derived critical
  path IDs; TS lazy mirror in `projectHelpers.ts`.
- Transport/UI: HTTP `PATCH /projects/{id}/settings`,
  `POST/DELETE /projects/{id}/baseline`, extended task/dependency bodies;
  Tauri `update_project_settings`, `save_project_baseline`,
  `clear_project_baseline`, extended commands; demo/browser-local/hosted
  parity. Keyed `ProjectSettingsPanel` (working days, non-working dates,
  currency); task create/edit assignee/cost; table Details chips; dependency
  type/lag selectors + meta; Critical badges/arrow/baseline timeline visuals;
  pointer drag move/resize + polite live region; parent derived dates disabled
  with note; table remains keyboard editor.
- Verification: full `npm run check` exit 0 at 1.0.0: **215 UI/22 files** +
  **94 core + 8 backup-compat + 14 desktop + 25 server lib + 1 server main + 3
  doctests**; hub build/check PASS; bundle **97.05 KB Vite / 95.95 KB check**
  JS (`index-C9kDLKge.js`, 4.04 KB check / 2.95 KB Vite headroom), CSS
  **11.17/11.04 KB** (`index-DjITTnNN.css`, 8.96 KB check headroom), HTML 0.49
  KB; lazy `ProjectsBoard` 10.56, `projectHelpers` 4.18,
  `browserLocalBackend` 7.14, `demoBackend` 3.44, `hostedOfflineBackend`
  1.82 KB gzip. Browser smoke (`smoke-v100-browser.mjs`: settings/calendar/
  metadata/baseline/FS+lag/critical/real pointer drag move+resize/parent
  auto-span axe 0 30, compact 844 three tabs fit, 360 mobile axe 0 31, local v8
  backup/offline axe 0 28, gate; zero exceptions), release WebView2 smoke
  (`smoke-v100-desktop.mjs`: Tauri project commands/settings/baseline/
  dependency/critical + lazy ProjectsBoard, schema-8 backup with project, axe 0
  26/31/28/28, relaunch persisted task/project) and hosted
  `ularis-server` 1.0.0 smoke (`smoke-v100-hosted.mjs`: offline/reconnect axe
  0 28/28, schemaVersion 8; zero exceptions).
- Artifacts under Node 22.24.0: portable `release/Ularis/Ularis.exe`
  **17,991,680 bytes** SHA-256
  `c6b713b0aafc054a4bb90be242f7ed2ad95e9ed1032ae774edb9e3aaf3ef6463`
  (25/25 `SHA256SUMS.txt`, FileVersion/ProductVersion 1.0.0), Desktop
  `Ularis.lnk` verified; NSIS `Ularis_1.0.0_x64-setup.exe` **6,787,602
  bytes** SHA-256
  `98ab94db2f096e152a89194eb489480f7114bf0458989a0a2ac56e447dbefd66`
  (unsigned; old 0.42 removed); `release:verify` passed; `clean:debug` freed
  **10.69 GB** and `release:verify` re-passed; clean release PID **27684**
  (schema-v8 DB 106,496 bytes; backups 2026-12-24 89 B + 2026-12-25 617 B +
  2026-12-26 879 B; legacy untouched); Linux v1.0.0 not rebuilt
  (owner-accepted known issue; v0.24 manifest 2/2). Review
  `docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md`; ADR 0028;
  `docs/known-issues.md`; `docs/projects.md`; tag **v1.0.0** annotated and
  pushed. Owner-accepted known issues: Linux v0.24 artifacts, human live AT
  sessions deferred, unsigned installers, owner ops/hosted-offline backup
  follow-ups.

**v0.42.0 Projects + focused accessible timeline (2026-12-25):**
Owner directed projects for larger tasks split into subtasks using Gantt charts
as a reference, with IP-safe research for a solo offline/online-local app; owner
chose the recommended defining options after v0.41.0: **new lazy Projects tab**,
**project tasks are normal tasks**, **one subtask level**, **focused timeline**,
and routines first then projects. Research/scope/IP boundaries live in
`docs/projects.md` (generic Gantt functional features implemented originally;
no copied code/assets/branding/trade dress/proprietary formats; no new runtime
dependency).
Implemented **v0.42.0 Projects + focused timeline (ADR 0027)**:
- Migration 0007 `projects` + `project_dependencies` + task `project_id`,
  `parent_task_id`, `end_date` (inclusive nullable), `is_milestone`; unique
  active dependency pair index. Core `storage/project_repo.rs` owns project
  CRUD/summary/detail, one-level subtasks/milestones (same-project non-milestone
  parent; no subtask-of-subtask, no end date on milestone, no routine
  occurrences), parent completion roll-up (parent toggle toggles direct
  children), finish-to-start dependency validation (reject self/cross-project/
  missing/duplicate/cycles) and tournament topological minimal forward date push
  (pred end + 1 day, preserve duration, never pull earlier). Deleting a project
  detaches active tasks as ordinary tasks; deleting a parent detaches active
  subtasks and removes touching dependencies; `transfer_task` rejects project
  tasks.
- Tauri commands + Bearer HTTP routes `/api/v1/projects` (list/create),
  `/projects/{id}` (detail/rename/delete), `/projects/{id}/tasks` (create),
  `/projects/{id}/tasks/{task_id}` (edit), `/projects/{id}/dependencies`
  (add), `/projects/{id}/dependencies/{dependency_id}` (remove); existing task
  toggle/delete/restore apply to project tasks. Browser-local/demo/hosted-offline
  adapters mirror the rules via lazy `projectHelpers.ts`.
- Sync/backup schema **v7** with lossless v6/v5/v4 upgrades (empty project
  arrays, null/false task project fields; v5 routine endDate null; v4 waitingOn
  empty), duplicate active dependency edge collapse on merge, `backup-v7.json`
  fixture, and sync/merge tests.
- UI: third **Projects** tab lazy chunk (`ProjectsBoard` 7.00 KB gzip + shared
  `projectHelpers` 2.36 KB), Tasks `ConsistencyBoard` also lazy (3.63 KB), so
  initial JS dropped; project cards/workspace, create/rename two-step delete,
  task/subtask/milestone form, accessible task table with inline edit/delete
  confirm and Escape/focus handling, dependency form/list, original inline SVG
  timeline (bars/progress fills, milestone diamonds, dependency elbow arrows,
  Today dashed line, Week 24 px/min 14 days and Month 9 px/min 45 days zoom,
  horizontal scroll, `role="img"` summary/tooltips, forced-colors overrides);
  project tasks remain ordinary tasks in Today/day detail/heatmap with a
  **Project** badge and hidden Move arrow; shortcuts sheet adds `3`.
  Compact 844 px header fits three tabs; 360 px reflows with internal timeline
  scroll.
Tests/verification: **209 UI/22 files** (new App lazy Projects workflow test,
demo/browser-local/HTTP project tests, 4 pure project/timeline helper tests),
**87 core** (+ projects/migration tests), **7 backup-compat**, 14 desktop,
**25 server lib**, 1 server main, 3 doctests; full `npm run check` exit 0 at
0.42.0. Bundle **96.83 KB Vite / 95.72 KB check** JS (`index-CpJQwUcH.js`;
4.28 KB check / 3.17 KB Vite headroom), CSS **10.54/10.43 KB**
(`index-pvD9uEzm.css`; 9.57 KB headroom at 20 KB), HTML 0.49 KB; lazy
`ProjectsBoard` 7.00, `ConsistencyBoard` 3.63, `projectHelpers` 2.36,
`schedule` 1.08, `hostedOfflineBackend` 1.78, `demoBackend` 2.93,
`browserLocalBackend` 6.21, `builders` 4.76 KB gzip plus dialogs. Browser
smoke (`smoke-v042-browser.mjs`: demo project/subtask/dependency/timeline flow
axe 0 30, compact 844 three tabs fit, 360 mobile reflow + internal scroll axe 0
31, browser-local v7 backup/offline reload, gate; zero exceptions/errors),
release WebView2 smoke (Tauri project commands + lazy ProjectsBoard, project
axe 0 29, Today Project badge, delete bar/default/menu axe 0 26/28/28, relaunch
persisted task + project task; zero exceptions/errors) and hosted
`ularis-server` 0.42.0 smoke (online/offline/reconnect, axe 0 28/28,
schemaVersion 7; zero exceptions/errors) passed. Rebuilt Windows artifacts under
Node 22.24.0: portable `release/Ularis/Ularis.exe` **17,586,688 bytes** SHA-256
`5a066af271191672193cc496fa7100299f162b720cd0d7f18aec751ed4cabfe8`
(25/25 `SHA256SUMS.txt`, FileVersion/ProductVersion 0.42.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.42.0_x64-setup.exe` **6,697,868 bytes**
SHA-256
`38a52e1fd5d5ec9dd1a5ff003b4eea0a8ca9424c701b6d43c5707c99fd2c1392`
(unsigned; old 0.41 removed); `release:verify` passed; `clean:debug` freed
**7.47 GB**; clean release PID **27276** (schema-v7 DB 106,496 bytes; backups
2026-12-24 89 B + 2026-12-25 617 B + 2026-12-26 768 B; legacy untouched);
Linux v0.42 not rebuilt (WSL removed; v0.24 manifest 2/2). Review
`docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`; ADR 0027;
research `docs/projects.md`; README/CHANGELOG/ARCHITECTURE/UX/development/
install/release/maintenance-audit/product-research/roadmap/backup-compatibility
updated. Known limits: finish-to-start only, no lag/SS/FF/SF, no resources/
costs/baselines/critical path/drag yet; inclusive calendar days; parent dates
not auto-spanning; generic-parent delete detaches subtasks (Undo restores parent
only); localized short month labels not added.

**v0.41.0 Finite recurring routines + owner-approved Projects/Gantt direction (2026-12-25):**
Owner asked to "continue, addition: reoccurring tasks (like if i want record a
new video everyday for a week) simple and easy to add, and projects for larger
tasks to be split into (use gnatt charts as a reference --> research into
features that could be included into tabular without infringing, again this is
a solo (offline/online-local app) not hack/interfaceable)." Defining answers
(all recommended): optional **end date + presets**; **new lazy Projects tab**;
project tasks are **normal tasks** in Today/day detail/heatmap; **one subtask
level**; **focused timeline**; routines first (v0.41.0) then Projects
(v0.42.0). Gantt/IP research recorded in docs: Gantt charts are public-domain
in origin, generic functional features (bars, milestones, progress,
finish-to-start links, critical path, baselines, etc.) are safe to implement
with original code/CSS/SVG; do not copy another product's code/assets/branding/
trade dress or proprietary formats; no runtime dependency; first timeline
tier excludes resources/costs/baselines/critical path.
Implemented **v0.41.0 finite recurring routines (ADR 0026)**:
- Migration 0006 `routines.end_date` TEXT NULL (inclusive; NULL ongoing);
  domain `Routine.endDate`, `create_routine_with_schedule` shared creation
  path validates end >= start and at least one selected weekday in window;
  materialization/stats cutoff at end date; current streak 0 once today > end;
  ended routines reject rescheduling. Existing routines/backups unchanged.
- Tasks-tab quick-add Repeat select (Ongoing, 1 week = start + 6 days, 2 weeks,
  1 month clamped, Custom end date) + custom date input; Ended badge, muted
  read-only cards, end-date meta, no actions; history/consistency preserved.
- Tauri `create_routine`, HTTP `POST /api/v1/routines`, and Tauri/HTTP/
  browser-local/demo backends accept optional `endDate`; browser-local parses
  schemas 4/5/6 and writes canonical v6.
- Sync/backup schema **v6** with lossless v5 upgrade (routine endDate null) and
  v4 upgrade (also waitingOn empty); new `backup-v6.json` fixture + coverage.
Tests/verification: **200 UI/21 files** (new 1-week quick-add, ended card, demo
finite routine, browser-local v6/finite, HTTP endDate tests), **82 core** (+3),
**5 backup-compat** (+1), 14 desktop, **24 server lib** (+1), 1 server main, 3
doctests. Components of `npm run check` passed at 0.41.0 (version check, UI
lint/typecheck/tests/build/bundle, hub build/check, cargo fmt/clippy/test).
Bundle **99.56 KB Vite / 98.40 KB check** JS (`index-YPbSzEpU.js`; 0.44 KB
Vite / 1.60 KB check headroom), CSS **8.63/8.54 KB** (`index-p6qVX1_P.css`),
HTML 0.50 KB. Browser smoke (demo/local/gate, v6 backup, offline reload, axe 0
28/28), release WebView2 smoke (Undo/focus, Tauri backup schema 6, menu,
Always on top checkbox, axe 0 26/28/28, relaunch) and hosted
`ularis-server` 0.41.0 smoke (online/offline/reconnect, axe 0 28/28, schema 6)
all zero exceptions. Rebuilt Windows artifacts under Node 22.24.0: portable
`release/Ularis/Ularis.exe` **17,017,856 bytes** SHA-256
`9fcfaf1344d130e79c4d43260c0fb3f6d4f2b6242c4829acdf548aa135082071`
(22/22, FileVersion/ProductVersion 0.41.0); NSIS
`Ularis_0.41.0_x64-setup.exe` **6,573,492 bytes** SHA-256
`f82c7886f987cc1e70c5879667fd17922c6b97c2d7f56cff5cf112f99d993e78`
(unsigned; old 0.40 removed); `release:verify` passed; `clean:debug` freed
**9.73 GB**; clean release PID **18172** (DB 61,440 bytes; backups 2026-12-24
89 B + 2026-12-25 617 B; legacy untouched); Linux v0.41 not rebuilt (WSL
removed; v0.24 manifest 2/2). Review
`docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md`; ADR 0026;
README/CHANGELOG/ARCHITECTURE/development/install/release/maintenance-audit/
product-research/roadmap/HANDOFF/backup-compatibility updated. **Next: v0.42.0
Projects + focused accessible Gantt-style timeline (ADR 0027).**

**v0.40.0 Static app hub (2026-12-25):**
Owner asked "whats next" and chose **Static app hub**, then answered four
defining questions: canonical site **https://apps.nottco.com/**; Ularis at
**/ularis/**; Ularis as the only launch card (second app planned, structure
ready); **donations hidden** for now behind a config slot; and **complete
deployable output** (hub page + Ularis build + deploy notes + local smoke
checks, no runtime dependencies). Added:
- `hub/index.html`, `hub/styles.css`, `hub/assets/` (3 existing screenshots +
  SVG favicon), and `hub/site.json` (single config: siteUrl, donationUrl null,
  apps build array). Plain HTML/CSS, no scripts, no inline handlers, no
  external fonts/requests, no cookies/analytics.
- `scripts/build-hub.mjs` validates config, injects canonical/OG/eyebrow and
  optional donation link, clears `hub/dist`, copies hub assets and each
  configured app build into `hub/dist/<path>/`. `scripts/check-hub.mjs`
  validates built hub links/assets/app outputs, canonical injection, image
  alt/dimensions, one h1/landmarks, no scripts/remote assets/inline handlers,
  and donation state. `scripts/serve-hub.mjs` previews loopback-only.
- npm scripts `build:hub`, `preview:hub`, `check:hub`; `npm run check` now
  runs hub build + hub check after UI/bundle checks. `hub/dist/` explicit in
  `.gitignore`.
- `docs/hub.md` with Cloudflare Pages steps (connect repo main, build
  `npm run build:hub`, output `hub/dist`, `NODE_VERSION=22.24.0`, custom
  domain `apps.nottco.com`) and ADR 0025/review.
Hub build output: `index.html` 10,200 B + `styles.css` 11,667 B + assets
174,959 B = **196,826 B** (0 JS), plus Ularis production UI copy 468,679 B at
`hub/dist/ularis/`. `check:hub` PASS (8 local refs, Ularis app, 4 assets,
donation hidden). Live Chrome smoke: desktop 1280/mobile 360 axe 0 (22 passes
each), no 360 overflow, non-inline controls ≥24 px (primary ≥44 px), 3 images
loaded with alt, 0 scripts/0 external requests, canonical/title/lang/main/nav/
skip link, no support link; `/ularis/?demo=1` opened Demo · not saved;
`/ularis/?local=1` opened Browser only with service worker ready; zero
exceptions. Full `npm run check` under Node 22.24.0 exit 0 at **0.40.0**:
**195 UI/21 files** + 79 core + 4 backup-compat + 14 desktop + 23 server lib +
1 server main + 3 doctests + hub build/check PASS; app bundle unchanged
(`index-qpgwB43A.js` 98.76/97.62 KB, `index-C7BUn_6A.css` 8.54/8.47 KB).
Static browser, release WebView2 (focus/Undo/Always on top checkbox, axe 0
26/28/28, relaunch) and real `ularis-server` 0.40.0 hosted offline/reconnect
(axe 0 28/28) smokes passed. Rebuilt Windows artifacts under Node 22.24.0:
portable `release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256
`de31e6c0000cb211e7ed474023cc987427c1d33d95adefdad511d37feec281dc`
(22/22 checksums, FileVersion/ProductVersion 0.40.0), Desktop `Ularis.lnk`
verified; NSIS `Ularis_0.40.0_x64-setup.exe` **6,566,294 bytes** SHA-256
`505479dd4a6eab95bb5aecba6cf909a96a6617cdd697667957bfdad1e298c0f7`
(unsigned; old 0.39 removed); `release:verify` passed; `clean:debug` freed
**9.14 GB**; clean release PID **19944** (DB 61,440 bytes; backups 2026-12-24
+ 2026-12-25; legacy untouched); Linux v0.40 not rebuilt (WSL removed; v0.24
manifest 2/2 expected note). No app UI code/schema/server/runtime dependency
changed. **Remaining owner ops:** deploy `hub/dist` to Cloudflare Pages +
attach `apps.nottco.com`; upload binaries to GitHub Releases; add planned
second app card; enable `donationUrl` when chosen. Review
`docs/reviews/2026-12-25-static-app-hub-v0.40-review.md`;
README/CHANGELOG/ARCHITECTURE/development/install/release/maintenance-audit/
product-research/roadmap/HANDOFF updated.

**v0.39.0 Node 22 LTS toolchain verification (2026-12-25):**
Owner said "continue as needed" after v0.38.0. Completed the approved
maintenance-audit follow-up / backlog item **Node 22 LTS** (Node 20 reached
end-of-life in April 2026): moved `engines.node` in root `package.json` and
root `package-lock.json` metadata from `>=20.19.0` to **`>=22.12.0`** (Vite
8 Node 22 line requirement), added **`.nvmrc`** and **`.node-version`** both
pinned to verified **`22.24.0`**, and installed/switched via nvm-windows from
Node 20.20.2 to **Node v22.24.0 / npm 10.9.9** (existing Node 20.20.2 and
24.12.0 remain installed for other projects). Clean `npm ci` exit 0 (248
packages, 251 audited, 0 vulnerabilities, no engine warnings); full
`npm run check` exit 0 at **0.39.0** with **195 UI tests / 21 files** + 79
core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3
doctests; bundle identical to v0.38.0 (initial JS 98.76 KB Vite / 97.62 KB
check, `index-qpgwB43A.js`, 2.38 KB headroom; CSS 8.54/8.47 KB,
`index-C7BUn_6A.css`; HTML 0.49 KB). Static demo/browser-local smoke,
release Windows WebView2 smoke (delete→Undo→restored-title focus, Always on
top menuitemcheckbox aria-checked false, axe 0 26/28/28, relaunch) and real
`ularis-server` 0.39.0 hosted offline/reconnect smoke (axe 0 28/28) passed
with zero exceptions. Rebuilt Windows artifacts under Node 22.24.0: portable
`release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256
`3881cc1c6f2e94e827d4efa6a59ecf5b9a7310aab165b9b424aca4c28ab7d29a`
(22/22 checksums, FileVersion/ProductVersion 0.39.0), Desktop `Ularis.lnk`
verified; NSIS `Ularis_0.39.0_x64-setup.exe` **6,568,483 bytes** SHA-256
`d6b43ec963708682d0c027ad3d6ebb5d1b00636c9851363996c6331831ac736d`
(unsigned; old 0.38 removed); `release:verify` passed; `clean:debug` freed
**6.72 GB**; clean release PID **31176** (DB 61,440 bytes; backups 2026-12-24
89 B + 2026-12-25 269 B; legacy untouched); Linux v0.39 not rebuilt (WSL
removed; v0.24 manifest 2/2 expected note). No app behavior, schema, server
route, runtime dependency, or UX change. Review
`docs/reviews/2026-12-25-node-22-lts-toolchain-v0.39-review.md`;
README/CONTRIBUTING/CHANGELOG/ARCHITECTURE/UX/development/install/release/
maintenance-audit/performance evidence/product-research/roadmap/HANDOFF
updated. Remaining items unchanged (owner live Narrator/keyboard session
deferred to daytime + external Disability/native sessions, tray/reminders/
hotkey, static browser-local sync, off-machine/encrypted backups, real Linux/
clean-VM, signing/hosted sync, native mobile vs PWA, final v1 tag).

**v0.38.0 Accessibility quick pass + owner heatmap decision (2026-12-25):**
Owner said "Awesome lets rock the disability pass, ask defining questions as
we go." Defining answers: **live owner-guided pass** (keyboard + Narrator
first; safe test tasks; center ADHD/cognitive load, screen reader, keyboard/
motor, low-vision/contrast), **fix concrete barriers now** (small/medium UI-
CSS-ARIA-copy with tests/budget; larger redesigns separately), **documented
exception + alternatives** for heatmap 10–24 px WCAG 2.2 2.5.8 (ADR 0024:
keep dense hero grid; 24 px controls, keyboard roving, day detail and
quick-add Day field alternatives; no strict conformance claim), built-in
Windows tools (Narrator/Magnifier/OSK/forced-colors/keyboard/zoom/reflow).
Late-night start: Win+Ctrl+Enter did not start Narrator (volume 60% unmuted,
voices installed); manual `Narrator.exe` + SAPI test confirmed audio and owner
heard it, then deferred the task-by-task session to daytime ("too late right
now for this pass. Do quick pass yourself then we can circle back and test in
the day."). Quick assisted/native pass ran and fixed: weekday picker 20×26 →
**24×26**, Undo + routine schedule/archive-confirm min-height **24 px**;
completed task title `--faint` 4.26:1 on hover/focus tint → `--muted`
**5.38:1** (5.77:1 white); inline task edit Escape/save, delete → Undo →
restored task, failed restore refocus Undo, Undo timeout → quick-add only if
focused; routine rename/schedule/archive focus returns (archive confirm opens
on Cancel, confirm focuses archived heading `tabIndex=-1`); modal dialogs use
`data-autofocus` instead of React `autoFocus` so `useModalFocus` captures the
real trigger (Move Escape returns to Move button, not quick-add); Root gate
loading/token `role=status`, unreachable/browser/demo-error Try again
autofocus, token `aria-describedby` copy+hint; Settings Always on top becomes
`menuitemcheckbox` + `aria-checked` (arrow nav includes checkboxes); Share
preview `role=img`; quick-add persistent sr-only polite `aria-live` announces
"Task added: <title>" while focus stays in input. Tests: new
`focusReturn.test.tsx` 5 + modalFocus +1 + Root +1 => **195 UI tests / 21
files** (79 core + 4 `backup_compat` + 14 desktop + 23 server lib + 1 server
main + 3 doctests); `npm run check` exit 0 at **0.38.0**; bundle **98.76 KB
Vite / 97.62 KB check** (`index-qpgwB43A.js`; 2.38 KB check headroom), CSS
**8.54/8.47 KB** (`index-C7BUn_6A.css`), HTML 0.49 KB; lazy
`hostedOfflineBackend-CPl9CSyr.js` 1.67, `backendHelpers-CVOTVXdo.js` 1.10,
`demoBackend-Ce5OR-J8.js` 1.93, `browserLocalBackend-BfrEEOsA.js` 4.58,
`builders-CcXu4KjH.js` 4.74, `ShareCardDialog-nLb8H8no.js` 3.95,
`TagsDialog-BhumyoZk.js` 3.28, `BackupDialog-DpvQWcO_.js` 1.86,
`MoveTaskDialog-CpaGSgWV.js` 1.09, `ShortcutsDialog-CcVoZoEp.js` 0.87 KB.
Live Chrome audit (1280/640/320/390 coarse touch): 0 non-heatmap target
failures across Overview/Tasks/Settings/dialogs/edit/Undo/restored/routine
schedule+archive/mobile/gate; 0 axe violations; 392 interactive AX / 0 empty
names; 320/390 no horizontal overflow; forced colors/reduced motion intact;
contrast waiting chip 6.87, filter/sync 5.77, restored 7.58, completed title
5.77/5.38:1. Static demo/browser-local smoke, release WebView2 smoke (delete→
Undo→title focus, Always on top menuitemcheckbox aria-checked false, axe 0
26/28/28, relaunch) and real `ularis-server` 0.38.0 hosted offline/reconnect
smoke (axe 0 28/28) passed. Rebuilt Windows artifacts: portable
`release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256
`044e118e79c2da281fb5dfea2c0e46c5cbe46736c092a7b7f60637e10ed96637`
(22/22 checksums, FileVersion/ProductVersion 0.38.0), Desktop `Ularis.lnk`
verified; NSIS `Ularis_0.38.0_x64-setup.exe` **6,571,227 bytes** SHA-256
`a5e6c7720590ba9ddfbf02054fb1441f402d6275f903014d938fe1242663f64f`
(unsigned; old 0.37 removed); `release:verify` passed; `clean:debug` freed
**6.72 GB**; clean release PID **33852** (DB 61,440 bytes; backups 2026-12-24
89 B + 2026-12-25 269 B; legacy untouched). Linux v0.38 not rebuilt (WSL
removed; v0.24 manifest 2/2). ADR 0024 + review
`docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md`;
README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/
product-research/roadmap/disability evidence/HANDOFF updated. **Remaining:**
owner live Narrator/keyboard session deferred to daytime + external disabled
participants/native screen readers/switch/voice/phones; heatmap 10–24 px
documented exception (ADR 0024) no strict 2.5.8 claim; other v1 items.

**v0.37.0 Hosted offline cache + offline PWA writes (2026-12-24):**
Owner said "continue, move QR pairing decision to last." Updated backlog order
so QR pairing for Sync/Phone is last/future (still needs opt-in/
short-lived token design), then implemented approved simple-improvement #8
(ADR 0023): hosted phone/PWA now uses a separate IndexedDB database
`ularis-hosted-cache` via lazy `apps/ui/src/data/hostedOfflineBackend.ts`
(4.19 KB raw / 1.68 KB gzip chunk), wrapping the existing browser snapshot
engine. Mutations save locally first and return immediately; a 350 ms debounced
`POST /api/v1/sync` merges via the existing authenticated schema-v5 LWW
endpoint, with an exclusive/version guard so edits during an in-flight sync are
never overwritten and retry on online/focus/visibility/next edit. Failed syncs
keep local data. `Root.tsx` opens the wrapper after hosted health/token checks
(`opening-hosted`) with direct-HTTP fallback if IndexedDB/sync is unavailable,
and reopens a saved copy offline when health fails via `ularis.hostedCache=ready`
(`opening-offline`). `App.tsx` shows neutral `Syncing…` / `Offline · saved here`
/ `Sync error` badge while unsynced and refreshes live views on
`ularis-hosted-synced`. Backup export uses local snapshot; restore requires
connectivity and uses existing `PUT /api/v1/backup` + local replace with cache
clear on ambiguous network failure. No dependency/server-route/schema/sync-wire
change; static `?local=1` `ularis-browser` store stays isolated. Tests: new
`hostedOfflineBackend.test.ts` 5 (initial pull/persist, offline write/reconnect,
failure retry, edit during sync not overwritten, backup restore online/offline),
Root +2 (saved-copy reopen, cache setup fallback), App +1 (badge + sync refresh)
=> **188 UI tests / 20 files**; full `npm run check` exit 0 at **0.37.0**
(79 core unit + 4 core `backup_compat` + 14 desktop + 23 server lib + 1 server
main + 3 doctests). Bundle: initial JS **98.18 KB Vite / 97.04 KB check**
(326.71 KB raw, `index-B2FRALnv.js`, 2.96 KB check headroom), CSS **8.53/8.46
KB** (`index-BPtgMTDS.css`; 11.54 KB headroom), HTML 0.50 KB; lazy
`hostedOfflineBackend-DVEWhzI5.js` 1.68 KB, `backendHelpers-BzXWKqCM.js` 1.10
KB, `demoBackend-B_2KCoTa.js` 1.93 KB, `browserLocalBackend-oNsH3LDp.js`
4.58 KB, `builders-BP-3iizj.js` 4.74 KB, `ShareCardDialog-SotEHoYu.js` 3.94 KB,
`TagsDialog-DmE5Wkru.js` 3.27 KB, `BackupDialog-CUMNzKHu.js` 1.86 KB,
`MoveTaskDialog--RkaZyfW.js` 1.09 KB, `ShortcutsDialog-tNZL_D3A.js` 0.87 KB.
Real `ularis-server` 0.37.0 Chrome smoke (fresh temp DB/token,
`ULARIS_WEB_DIR=apps/ui/dist`): token gate opened hosted app no badge; created
Online task v037, server backup confirmed; axe 0 online; emulated offline
`navigator.onLine=false`, created Offline task v037 + "Offline · saved here"
badge, axe 0 offline; offline reload via service worker restored both tasks from
IndexedDB while server still had only online task; back online/online event
merged Offline task into server (schemaVersion 5, both titles) and cleared
badge; zero exceptions/errors. Static demo/browser-local smoke unchanged (lazy
chunks, empty hint, delete/Undo notice, v5 backup, offline reload, axe 0, gate)
and release WebView2 smoke passed (hashed entry/no offline chunks, empty hint,
delete bar axe 0 26, restored notice, v5 export, Settings menu, axe 0 28/28,
relaunch persistence). Rebuilt Windows artifacts: portable
`release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256
`49094d3d00ad17e82102ac765d17489946e244faedbeabd5fea55c254cea1afe`
(`SHA256SUMS.txt` 22/22 verified, FileVersion/ProductVersion 0.37.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.37.0_x64-setup.exe` **6,566,008 bytes**
SHA-256
`e337f6512a4c1644c2448232d9c63066657c99c457e00f088c8a26002ab1f1e6`
(unsigned; old 0.36 removed); `release:verify` passed; `clean:debug` freed
**6.73 GB**; clean v0.37.0 release launched without CDP left running **PID
34480** (61,440-byte schema-v5 DB + 89-byte auto backup 2026-12-24; legacy
`com.tabular.desktop` untouched; always-on-top default Off). Linux v0.37 not
rebuilt (WSL removed; v0.24 manifest 2/2). ADR 0023 + review
`docs/reviews/2026-12-24-hosted-offline-cache-v0.37-review.md`;
README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/
product-research/roadmap/portable README/HANDOFF updated. Remaining limits
unchanged except QR pairing explicitly moved to last by owner; human
Disability pass + heatmap size decision, tray/reminders/global hotkey, static
browser-local arbitrary-server sync, real Linux/clean-VM, Node 22, signing/
hosted sync, native mobile vs PWA, final v1.0.0 tag.

**v0.36.0 Undo restore feedback + clearer empty hints (2026-12-24):**
Owner said "verify that the build is fully functioning, then continue." First
re-verified v0.35.0: `npm run check` exit 0 (178 UI/19 + same Rust counts),
`release:verify` 21/21, production static Chrome smoke passed, running release
PID 4492 responding. Then completed approved simple-improvement #4 (UI-only
over the existing soft-delete/restore contract): successful Undo in Today now
shows a 4 s accessible "Task restored." `role="status"` confirmation in the
in-flow status slot; restore failure keeps/restarts the 6 s Undo bar with the
sanitized error alert so the user can retry; Undo disables only while restoring;
restored bar uses `--accent-strong` (7.58:1) and forced-colors gives the bar and
Undo button a visible border. Today empty copy now reads "Nothing here yet. Add
one small thing above to start the day. Completed tasks turn the grid green.";
day-detail empty copy reads "No tasks on this day. Pick another date on the
grid, or leave a note below." No dependency/schema/sync/backend-contract change.
Tests: updated delete/Undo assertion + new restore-failure/retry,
restored-notice replacement, and empty-copy assertions => **180 UI tests / 19
files**; full `npm run check` exit 0 at **0.36.0** (79 core unit + 4 core
`backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests).
Bundle: initial JS **97.67 KB Vite / 96.58 KB check** (325.06 KB raw,
`index-BIIy2FDQ.js`, 3.42 KB check headroom), CSS **8.52/8.44 KB**
(`index-MwVOWHwC.css`; 11.56 KB headroom), HTML 0.50 KB; lazy chunks
`backendHelpers-Di58b5An.js` 1.10 KB, `demoBackend-DIiuhMcp.js` 1.92 KB,
`browserLocalBackend-jNCyzhAf.js` 4.57 KB, `builders-BS6iZkHf.js` 4.73 KB,
`ShareCardDialog-BudBM3Ez.js` 3.93 KB, `TagsDialog-CvU2EcFg.js` 3.27 KB,
`BackupDialog-71vWRvm8.js` 1.86 KB, `MoveTaskDialog-DayxUdJa.js` 1.09 KB,
`ShortcutsDialog-BfpUaKle.js` 0.87 KB. Production static Chrome smoke:
`?demo=1`/`?local=1` lazy chunks, empty hints, delete/Undo restored notice,
persistence, schemaVersion 5 backup, offline reload, axe 0 (28 passes each),
unreachable gate intact, zero exceptions. Release WebView2 smoke (appdata +
local profile backed up/restored): hashed entry only/no offline chunks, empty
hint, delete bar axe 0 (26 passes), "Task restored." notice, task +
`export_backup` schemaVersion 5, Settings menu intact, axe 0 default/menu (28
passes each), graceful relaunch persisted task, zero exceptions. Rebuilt
Windows artifacts: portable `release/Ularis/Ularis.exe` **17,043,456 bytes**
SHA-256
`33f1ad2e1dc92dcb37c7ff1891a6b1902f1b41520b6d1e3e822645687c1489a1`
(`SHA256SUMS.txt` 21/21 verified, FileVersion/ProductVersion 0.36.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.36.0_x64-setup.exe` **6,565,019 bytes**
SHA-256
`862223f7a23a83c5f6382e141717e2af85a29eced088bd23e8e5f1e6856c7835`
(unsigned; old 0.35 removed); `release:verify` passed; `clean:debug` freed
**8.93 GB**; clean v0.36.0 release launched without CDP left running **PID
36624** (61,440-byte schema-v5 DB + 89-byte auto backup 2026-12-24; legacy
`com.tabular.desktop` untouched; always-on-top default Off). Linux v0.36 not
rebuilt (WSL removed; v0.24 manifest 2/2 with expected note). Review
`docs/reviews/2026-12-24-undo-restore-feedback-v0.36-review.md`;
README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/
product-research/roadmap/portable README/HANDOFF updated. Remaining limits
unchanged (human Disability pass + heatmap size decision, tray/reminders/global
hotkey, QR pairing/offline phone/browser sync, real Linux/clean-VM, Node 22,
signing/hosted sync, native mobile vs PWA, final v1.0.0 tag).

**v0.35.0 code-growth simplification pass (2026-12-24):**
Owner asked to "continue, do a simplification pass (check and see if code is
growing to large and if features can be combined, trimmed or even functions
that have been left behind)". Audited source growth/duplication/dead code and
kept all approved user-facing features (offline demo, browser-local, HTTP and
desktop transports have distinct tested contracts). Code total: **33,349 ->
33,289 lines** across tracked code files (-60 including tests; -99 production
lines excluding new tests) after moving ~410 duplicated offline-backend lines
into new shared `apps/ui/src/data/backendHelpers.ts` (validation, ISO weekday
scheduling, routine heatmap formulas, `toDayNote`/`toRoutine`) imported by
`demoBackend.ts` (-208 lines) and `browserLocalBackend.ts` (-202); demo now
reuses UI `sortTasks` and validates note length like core. The in-memory demo
backend is no longer in the initial production bundle: `backend.ts` exposes
`shouldUseDemoBackend()`, `Root.tsx` dynamic-imports `demoBackend` for Vite
dev/`?demo=1` with `opening-demo`/`demo-error` retry gate states, and
`App.tsx` requires a backend prop; `Root.test.tsx` adds 2 tests (lazy success
without server probe; failure + retry). Also removed dead `Routine::is_daily`
in core, made internal-only TS/Rust helpers private, collapsed 8 repeated
Settings menu rows into `SettingsMenuItem` (App -22 lines), corrected stale
schema-v4 comments in `crates/server/src/backup.rs` to v5, and verified CSS has
no dead selectors or unused custom properties after accounting for dynamic
template classes. No new dependency/schema/sync/network/user-facing feature.
Full `npm run check` exit 0 at **0.35.0**: version/Cargo.lock +
lint/typecheck/fmt/clippy clean; **178 UI tests / 19 files**, **79 core unit +
4 core `backup_compat` + 14 desktop + 23 server lib + 1 server main + 3
doctests**. Bundle improved: initial JS **97.47 KB Vite / 96.36 KB check**
(324.28 KB raw, `index-CRUefY2d.js`, 3.64 KB check headroom; -2.14 KB check vs
v0.34.0); CSS unchanged **8.48/8.40 KB** (`index-CEFr42z3.css`; 11.60 KB
headroom), HTML ~0.50 KB; lazy chunks share `backendHelpers-DY67DlCx.js`
1.10 KB + `demoBackend-D3TNJ4jj.js` 1.91 KB (demo),
`browserLocalBackend-DOBnquxS.js` 4.57 KB (+ helper),
`builders-BHTLhmIl.js` 4.73 KB, `ShareCardDialog-RvcqLB0M.js` 3.93 KB,
`TagsDialog-Dav_koAb.js` 3.27 KB, `BackupDialog-XeqyGFxS.js` 1.86 KB,
`MoveTaskDialog-Cw9wJmv-.js` 1.08 KB, `ShortcutsDialog-amt4rHW0.js` 0.87 KB.
Production static Chrome smoke: `?demo=1` loaded demo+helper lazy chunks,
showed Demo badge, created task, axe 0 (28 passes); `?local=1` loaded
browserLocal+helper lazy chunks, Browser only badge, persisted task across
reload, exported schemaVersion 5 JSON backup (1 task), offline reload via
service worker succeeded, axe 0 (28 passes); `?local=0` static host still
offered unreachable gate with Try again / Use this browser only; zero
exceptions. Release WebView2 smoke (appdata + local profile backed up/
restored): fresh profile loaded only hashed entry `index-CRUefY2d.js`, CSS and
Tauri IPC resources (no demo/helper/browserLocal chunks); title Ularis, no
badge; created task; Tauri `export_backup` schemaVersion 5 with task; Settings
menu included `Always on top Off` + all existing actions; axe 0 on default and
Settings menu (28 passes each); graceful close + relaunch persisted task; zero
exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe`
**17,043,456 bytes** SHA-256
`0d4c4a3dd95cbaf0ac55e0fd2f6c85c3c0070e35e71a0171d514a5921c59fd29`
(`SHA256SUMS.txt` 21/21 verified, FileVersion/ProductVersion 0.35.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.35.0_x64-setup.exe` **6,564,843 bytes**
SHA-256
`ae45033b3a7f591f3971540dddb4c643f6119951e79154aab298a16907450188`
(unsigned; old 0.34 removed); `release:verify` passed; `clean:debug` freed
**8.97 GB**; clean v0.35.0 release launched without CDP left running **PID
4492** (61,440-byte schema-v5 DB + 89-byte auto backups 2026-12-22/23/24;
legacy `com.tabular.desktop` untouched; always-on-top default Off). Linux
v0.35 not rebuilt (WSL removed; v0.24 manifest 2/2 with expected note).
Review `docs/reviews/2026-12-24-simplification-pass-v0.35-review.md`;
README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/
product-research/roadmap/portable README/HANDOFF updated. Remaining limits
unchanged (human Disability pass + heatmap size decision, tray/reminders/global
hotkey, real Linux/clean-VM, Node 22, signing/hosted sync, browser sync/off-
device backups, native mobile vs PWA, final v1.0.0 tag); `App.tsx`/server
`lib.rs` remain largest modules for future tested splits.

**v0.34.0 Desktop "Always on top" pin toggle (2026-12-24):**
Owner said "continue" after v0.33.0. Delivered the first slice of the approved
reminders/tray/always-on-top/quick-add-hotkey backlog (ADR 0022): desktop-only
**Settings -> Always on top** menu item (`Off`/`On`, accessible name matches
label + meta, menu stays open with focus/state visible; browser/PWA hides it),
`setDesktopAlwaysOnTop` Tauri wrapper (`setAlwaysOnTop` + `isAlwaysOnTop`),
and exactly two added core window permissions
(`core:window:allow-set-always-on-top`, `core:window:allow-is-always-on-top`).
Preference `ularis.alwaysOnTop` lives in WebView2 localStorage, defaults Off,
restores on launch only when saved true, and reverts Off/clears the claim if the
window API refuses. No new dependency, schema, sync, network, or DB changes.
Tests: new `alwaysOnTopPreference.test.ts` 3 + App restore/toggle/refusal tests
2 + shell/a11y menu assertions => **176 UI/19 files**, **79 core unit + 4 core
`backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests**;
full `npm run check` exit 0 at **0.34.0**. Bundle: initial JS **99.68 KB Vite
/ 98.50 KB check** (1.50 KB headroom; `index-CRzEsJZV.js`), CSS unchanged
**8.48/8.40 KB** (`index-CEFr42z3.css`), HTML 0.50 KB; lazy
`browserLocalBackend-BvkNuna5.js` 5.25 KB, `builders-DzKEUFmv.js` 4.75 KB,
`ShareCardDialog-BmNrwmZj.js` 3.94 KB, `TagsDialog-DRflfduC.js` 3.26 KB,
`BackupDialog-CYoSo2rk.js` 1.86 KB, `MoveTaskDialog-6b5sFxTK.js` 1.09 KB,
`ShortcutsDialog-KxPrNNq6.js` 0.87 KB. Release WebView2 CDP smoke (Roaming
appdata + LocalAppData WebView2 profile backed up/restored): fresh Settings menu
showed `Always on top Off` with OS `plugin:window|is_always_on_top` false;
click On -> label On, `ularis.alwaysOnTop="true"`, OS pin true, menu open;
Off -> `"false"`, OS pin false; On again -> graceful window close + relaunch
restored saved On and OS pin true; cleanup Off; axe-core 0 violations in both
Off/On menu states (26 passes each), zero exceptions. Rebuilt Windows artifacts:
portable `release/Ularis/Ularis.exe` **17,043,456 bytes** SHA-256
`6c443d83915c0262b9764aa0e5663d912c8329d2d49451c740a1ab550986d3ea`
(`SHA256SUMS.txt` 19/19 verified, FileVersion/ProductVersion 0.34.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.34.0_x64-setup.exe` **6,567,697 bytes**
SHA-256
`e43686e5cf3d1e74e741214161096d817783d93c7bbfef3443b075cd716e9c6e`
(unsigned; old 0.33 removed); `release:verify` passed; `clean:debug` freed
**6.51 GB**; clean v0.34.0 release launched without CDP left running **PID
23456** (61,440-byte schema-v5 DB + 89-byte auto backups 2026-12-22 legacy /
2026-12-23 / 2026-12-24 v5; legacy `com.tabular.desktop` untouched); Linux v0.34
not rebuilt (WSL removed; v0.24 manifest 2/2 with expected note). New ADR 0022 +
review `docs/reviews/2026-12-24-desktop-always-on-top-v0.34-review.md`;
README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/
product-research/roadmap/portable README/HANDOFF updated. Tray icon, daily
reminder notifications, and global quick-add hotkey remain future work needing
new Tauri plugins/owner platform decisions; human Disability accessibility pass
+ heatmap 10–24 px target-size owner decision, real Linux/clean-VM checks,
browser-to-server sync/off-device backups, native mobile vs PWA, final
known-issues list and v1.0.0 tag remain.

**v0.33.0 "Waiting on / delegated to" task metadata — schema v5 (2026-12-23):**
Owner said "next?" after the v0.32.0 Disability pass. Implemented the approved
backlog item (ADR 0021) end to end: optional trimmed 120-char `waitingOn` task
field (`tasks.waiting_on` migration 0005, CHECK ≤120) with inline edit input,
open-row **Waiting on …** chip, and **Waiting on others (N)** filter (resets on
day switch; completed tasks hide chip/count while keeping saved text). Included
in task/day Markdown, printable Year overview HTML (escaped), trailing Tasks
CSV `waiting_on` column (formula-guarded), JSON backups and sync. Schema bumped
to **v5** (`SYNC_SCHEMA_VERSION = 5`); core restore/merge, HTTP/desktop backup
import and browser-local load/import explicitly accept **v4** and upgrade it by
defaulting `waitingOn` empty; v3/v6+ reject atomically. Kept
`backup-v4.json`; added `backup-v5.json`. Old v0.32 sync peers reject v5
responses clearly and must update both sides. Tests: new migration/validation/
update/merge checks, `backup_compat.rs` 4, browser-local v5 fixture/v4-store
upgrade tests, builders assertions, App edit/chip/filter/complete test =>
**171 UI/18 files**, **79 core unit + 4 core `backup_compat` + 14 desktop + 23
server lib + 1 server main + 3 doctests**; full `npm run check` exit 0 at
**0.33.0**. Bundle budgets still pass: initial JS **99.45 KB Vite / 98.28 KB
check** (1.73 KB headroom; `index-B4cgoZ4u.js`, CSS `index-CEFr42z3.css`
8.48/8.40 KB, HTML 0.49 KB; lazy `browserLocalBackend-De2p6922.js` 5.25 KB,
`builders-BSUwTNmd.js` 4.75 KB, `ShareCardDialog-Cp0b0jBq.js` 3.93 KB,
`TagsDialog-B_v4E624.js` 3.26 KB, `BackupDialog-BS3o5o5Z.js` 1.86 KB,
`MoveTaskDialog-DqsswZtS.js` 1.09 KB, `ShortcutsDialog-DJ8AFuY9.js` 0.87 KB).
Release WebView2 CDP smoke (clean temp appdata backed up/restored): added
tasks, edited waiting text to `Alex`, chip + filter (1), Tauri `export_backup`
returned schemaVersion 5 + `waitingOn: "Alex"`, axe-core 0 violations on active
filter (28 passes) and waiting-only empty state (26 passes), forced-colors
pressed filter Highlight/black, completing removed chip/count to 0, zero
exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe`
**17,038,848 bytes** SHA-256
`18b155774c210a83f9d1dbe5faa7daa560782f10dbae798125ce2360c93c0da0`
(`SHA256SUMS.txt` 19/19 verified, FileVersion/ProductVersion 0.33.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.33.0_x64-setup.exe` **6,565,430 bytes**
SHA-256
`e6afda025046c8679a124668d9667f4727b36c88b69ceae8139217c0a5c48212`
(unsigned; old 0.32 removed); `release:verify` passed; `clean:debug` freed
**9.18 GB**; clean v0.33.0 release launched without CDP left running **PID
13784** (61,440-byte migrated schema-v5 DB + 89-byte auto backups 2026-12-22
legacy/2026-12-23 v5; legacy `com.tabular.desktop` untouched); Linux v0.33 not
rebuilt (WSL removed; v0.24 manifest 2/2 with expected note). New ADR 0021 +
review `docs/reviews/2026-12-23-waiting-on-task-metadata-v0.33-review.md`;
README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/
product-research/roadmap/backup-compatibility/HANDOFF updated. Remaining:
**human Disability accessibility pass** (disabled participants/native screen
readers/switch/voice/phones), heatmap 10–24 px 2.5.8 target-size owner decision,
real Linux/clean-VM checks, browser-to-server sync/off-device backups, native
mobile vs PWA decision, final known-issues list and v1.0.0 tag.

**v0.32.0 Disability accessibility pass — assisted/automated portion
(2026-12-23):** Owner asked to continue to the next item and verified commits
are tracked on `main` (clean `main` at `680b62a` == `origin/main`; local-only
ignored workflow/AI files intentionally untracked). Ran an assisted/automated
Disability accessibility pass (ADR 0020) on real Chrome static PWA + release
WebView2: CDP accessibility tree, keyboard/Escape/focus, forced-colors,
reduced-motion, 320 px reflow, target sizes and axe-core. Found and fixed real
barriers: Backup opened with focus on BODY, Escape did not close and Tab
escaped behind; all dialogs lacked shared focus contract -> `features/a11y/
modalFocus.ts` wired to Backup/Move/Share/Shortcuts/Tags/Phone host/Sync
dialogs (focus-in, Tab trap, Escape unless busy, trigger/fallback focus
restore); forced-colors collapsed heat/routine encoding and input focus ->
system `Canvas`/`CanvasText` 0/24/46/70/100% heat levels + `Highlight` focus/
schedule/routine border/fill CSS; quick-add date 23 px/task title 20.9 px/
checkbox 16 px -> 24 px date, task-title min-height 24 px, 16 px checkbox in
24x24 label hit target; dangling `aria-controls` -> conditional; TagsDialog
row names include tag labels + `role="group"`. Tests: new
`modalFocus.test.tsx` 4 + `a11y.test.tsx` Backup focus/Escape integration 1
=> **168 UI tests/18 files**; full `npm run check` exit 0 at **0.32.0**
(77 core unit + 2 core `backup_compat` integration + 14 desktop + 23 server
lib + 1 server main + 3 doctests; `check:bundle` PASS entry JS 97.76 KB /
CSS 8.24 KB gzip; Vite 98.92/8.31 KB, HTML 0.50 KB; initial
`index-DLi5b3AK.js`, CSS `index-C2FuXCM7.css`; lazy
`browserLocalBackend-CXVxfSqM.js` 5.13 KB, `builders-BCJkyWcj.js` 4.64 KB,
`ShareCardDialog-u0gD8IjD.js` 3.93 KB, `TagsDialog-Bl-7fOtK.js` 3.27 KB,
`BackupDialog-B7srcNtX.js` 1.86 KB, `MoveTaskDialog-uSEzSW05.js` 1.09 KB,
`ShortcutsDialog-VpkVcPSP.js` 0.87 KB). Chrome static live axe 0 violations
(29 passes; incomplete manual-review items documented), AX 562 nodes / 384
interactive / 0 empty names, 320 px reflow no page overflow, reduced-motion
1e-05s, forced-colors five distinct grayscale legend levels + capture
`docs/assets/forced-colors-v0.32.png`; release WebView2 modal focus/Escape/
return + forced-colors verified, axe 0 violations on Overview/Backup/Tasks
settled, zero exceptions. Rebuilt Windows artifacts: portable
`release/Ularis/Ularis.exe` **16,985,600 bytes** SHA-256
`41aa418055ce1e9eb08673b9528c614764c97a2f8b623dbf30f8e4e7c3303896`
(`SHA256SUMS.txt` 19/19 verified, FileVersion/ProductVersion 0.32.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.32.0_x64-setup.exe` **6,556,057 bytes**
SHA-256 `43a6d4b43291d815168f0a1ec3b01b0cdfc467c8491156eae210a62983098a2c`
(unsigned; old 0.31 removed); `release:verify` passed; `clean:debug` freed
**6.50 GB**; clean v0.32.0 release launched without CDP left running **PID
36048** (61,440-byte schema-v4 DB + 89-byte auto backups 2026-12-22/23); Linux
v0.32 not rebuilt (WSL removed; v0.24 manifest 2/2). New ADR 0020 +
`docs/disability-accessibility-pass.md` + review
`docs/reviews/2026-12-23-disability-accessibility-pass-v0.32-review.md`;
README/CHANGELOG/ARCHITECTURE/UX/install/development/release/
maintenance-audit/product-research/roadmap/HANDOFF updated. Remaining:
**human Disability accessibility pass** (disabled participants/native screen
readers/switch/voice/phones), heatmap 10-24 px 2.5.8 target-size owner
decision, manual screen-reader/contrast evidence, real Linux/clean-VM checks,
browser-to-server sync/off-device backup follow-ups, native-mobile decision,
final known-issues list and v1.0.0 tag.

**v0.31.0 Browser-local IndexedDB static PWA + Disability accessibility pass
added to list (2026-12-23):** Owner said "continue to next, also adding to
the list disability accessibility pass" after the ADR 0018 budget revision.
Implemented the approved browser-local/static PWA backlog item (ADR 0019):
lazy-loaded `browser` backend (`apps/ui/src/data/browserLocalBackend.ts`,
**5.11 KB gzip lazy chunk**) storing a canonical **schema-v4 JSON snapshot**
in IndexedDB (`ularis-browser` -> `kv` -> `snapshot`), serialized mutation
queue + draft validation + rollback on failed writes, validated backup
import/export (shared `backup-v4.json` fixture, tombstones, day tags),
tasks/notes/routine schedule/archive/summaries/year export/day-tag resolve;
no new dependency, schema bump, sync wire change, or Rust change. Root
selection: unreachable-server gate adds **Use this browser only** (explicit
separate-store warning), `?local=1` selects/remembers
`ularis.storageMode=browser`, `?local=0` clears it, Tauri ignores preference,
`?demo=1` stays in-memory demo; lazy import protects budget. Header shows
**Browser only** badge; Backup dialog has browser-local copy warning that
clearing site data can erase browser data. Tests: new
`browserLocalBackend.test.ts` 7 + `browserMode.test.ts` 1 + Root +3 +
App +1 => **163 UI tests/17 files**; full `npm run check` exit 0 at
**0.31.0** (77 core unit + 2 core `backup_compat` integration + 14 desktop +
23 server lib + 1 server main + 3 doctests; `check:bundle` PASS entry JS
97.15 KB / CSS 7.94 KB gzip; Vite 98.33 KB / 8.02 KB, HTML 0.49 KB; `clean:debug`
freed **6.51 GB** after final builds; initial
`index-BUDmocR-.js`, CSS `index-B76EYM4G.css`; lazy
`browserLocalBackend-H9ODTf9B.js` 5.11 KB, `builders-BbqRtbK4.js` 4.63 KB,
`ShareCardDialog-CFuiT9F5.js` 3.88 KB, `TagsDialog-BwQowv8D.js` 3.18 KB,
`BackupDialog-BhDVIrq7.js` 1.78 KB, `MoveTaskDialog-CXEJ66Iv.js` 1.02 KB,
`ShortcutsDialog-CxoEczV9.js` 0.80 KB). Real Chrome static smoke on
production `apps/ui/dist` (`vite preview`): unreachable gate -> Use this
browser only -> Browser only badge -> create task -> reload persisted ->
Settings -> Backup downloaded `ularis-backup-2026-12-23.json` schema v4
(1 task) -> axe-core **0 violations** (28 passes) -> offline reload served
cached shell + persisted task; zero browser exceptions. Rebuilt Windows
artifacts: portable `release/Ularis/Ularis.exe` **16,981,504 bytes** SHA-256
`0020dda2853122552b96d0f511141689db940068abc2a47717a23e5acc59d3db`
(`SHA256SUMS.txt` **19/19** verified, FileVersion/ProductVersion 0.31.0, new
`web/assets/browserLocalBackend-H9ODTf9B.js`), Desktop `Ularis.lnk`
verified; NSIS `Ularis_0.31.0_x64-setup.exe` **6,553,491 bytes** SHA-256
`573ad729051b233b849070e00aaf5c469b10e85673698a45b46eea40462a688b`
(unsigned; old 0.30 removed); `release:verify` passed; Linux v0.31 not
rebuilt (WSL removed; `release/linux/` v0.24 manifest 2/2 with expected
no-v0.31 note). Desktop release CDP smoke (clean temp appdata backed up/
restored): title `Ularis - daily consistency tracker`, no mode badge,
Overview/Settings/Backup desktop copy, live axe **0 violations** in three
states, zero exceptions. New `docs/decisions/0019-browser-local-static-pwa.md`
+ review `docs/reviews/2026-12-23-browser-local-static-pwa-v0.31-review.md`;
README/CHANGELOG/ARCHITECTURE/UX/install/development/release/
maintenance-audit/product-research/roadmap/HANDOFF updated. Owner-requested
**Disability accessibility pass** added to roadmap M6 + simple-improvements
backlog + product-research/HANDOFF list (manual screen-reader/assistive-tech/
keyboard/switch/voice/low-vision/motor/cognitive/reduced-motion pass with
disabled participants where possible; not started). Clean v0.31.0 release
launched without CDP left running **PID 23972** (61,440-byte schema-v4 DB +
89-byte auto backups 2026-12-22/23). Remaining v1 work: Disability
accessibility pass, manual screen-reader/contrast pass, real Linux desktop
memory/compositor/clean-VM checks, browser-to-server sync/off-device backup
follow-ups, native-mobile vs PWA decision, final known-issues list and v1.0.0
tag.

**Desktop idle-memory budget revision (ADR 0018, 2026-12-23; v0.30.0 follow-up):**
Owner selected **Revise desktop memory budget** from the next-step options after
reviewing v0.30.0 evidence. Updated local `deepseek.md` §5 budget row to
**Idle desktop memory ≤ 350 MB summed process-tree working set and ≤ 250 MB
private commit on the Windows 10/11 WebView2 reference (Tauri host + all
WebView2 child processes; clean release after 20 s idle)**. Measured v0.30.0
clean release on Ryzen 5 2600 / 16 GB / Windows 10 Home 22H2 / WebView2
159.0.4402.72: **334.3 MB summed working set / 187.4 MB private commit at 20 s**
(333.9 MB / 213.7 MB at 6 s; 7-process tree) **passes revised budget** with
~15.7 MB working-set / ~62.6 MB private headroom; original pre-measurement
120 MB budget was not met. New ADR
`docs/decisions/0018-desktop-idle-memory-budget-revision.md` + review
`docs/reviews/2026-12-23-desktop-memory-budget-revision-review.md`; updated
`docs/performance-a11y-evidence.md`, README, CHANGELOG follow-up, UX,
development, release, maintenance-audit, product-research, roadmap, HANDOFF.
Docs/policy only: no runtime code/dependency/schema/version/artifact changes;
v0.30.0 remains current (`release:verify` re-passed; clean app PID 12844 still
running). Remaining v1 work: manual native screen-reader/contrast pass, real
Linux desktop memory/compositor/clean-VM checks, native-mobile vs PWA decision,
final known-issues list and v1.0.0 tag.

**v0.30.0 Performance/accessibility evidence + Settings menu label-in-name fix
(2026-12-23):** Owner said "continue"; completed the M6 measured-evidence pass
and live accessibility audit on the release portable. Measured on this machine
(AMD Ryzen 5 2600, 16 GB RAM, Windows 10 Home 22H2 build 19045, WebView2
159.0.4402.72, warm OS cache): cold fresh-profile process spawn to loadEventEnd
**625.1 ms** (<=1.5 s); warm 5-run median **521.9 ms**, max 584.5 ms (<=800
ms); initial JS **97.81 KB Vite / 96.65 KB check** (<=100 KB), CSS
**8.02/7.94 KB** (<=20 KB); release server idle **10.16 MB working set / 1.79
MB private** (<=30 MB); checkbox click -> today cell update **4.6 ms** pass.
**Desktop idle memory is 334.3 MB summed working set / 187.4 MB private commit
at 20 s (Ularis + 6 WebView2 processes) vs the 120 MB budget - not met;
owner decision requested at that time and resolved the same day per ADR 0018
(budget revised to ≤ 350 MB working set / ≤ 250 MB private
commit; measured passes - see entry above).** Live axe-core
audit of release WebView2 found a serious WCAG 2.1 2.5.3 label-in-name
violation on 7 desktop Settings menu items; fixed accessible names to include
visible label + metadata with explicit whitespace text nodes (`Phone access
Off`, `Day tags QR / NFC`, `Sync Off`, `Year overview HTML ? print to PDF`,
`Tasks CSV Spreadsheet`, `Share card SVG / HTML`, `Backup JSON`; unconfigured
Sync menu meta now `Off`; `Keyboard shortcuts` unchanged). Added desktop
Settings menu accessible-name + axe test, updated App/SyncControls queries ->
**151 UI/15 files**; full `npm run check` exit 0 at **0.30.0** (77 core unit +
2 core `backup_compat` integration + 14 desktop + 23 server lib + 1 server main
+ 3 doctests; `check:bundle` PASS entry JS 96.65 KB / CSS 7.94 KB gzip; Vite
97.81/8.02 KB, HTML 0.50 KB). Live axe rerun on rebuilt release: **0 violations**
across Overview empty/task, Settings menu, Backup dialog, Tasks routine card
and Shortcuts dialog, zero browser exceptions. Rebuilt Windows artifacts:
portable `release/Ularis/Ularis.exe` **16,977,408 bytes** SHA-256
`59f61075340a05da275d9bd39308ef1d941b7629c08b379a90a398f167d2d31a`
(SHA256SUMS 18/18 verified, FileVersion/ProductVersion 0.30.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.30.0_x64-setup.exe` 6,548,977 bytes
SHA-256 `888607fec8f0ebe227c6389938b623397cd89b3571eb0251ecb89989e910dde0`
(unsigned; old 0.29 removed); `release:verify` passed; `clean:debug` freed
6.72 GB; Linux v0.30 not rebuilt (WSL removed; v0.24 manifest 2/2 verified).
Clean v0.30 release launched without CDP left running **PID 12844**
(61,440-byte schema-v4 DB + 89-byte auto backups 2026-12-22/23). New
`docs/performance-a11y-evidence.md` + review
`docs/reviews/2026-12-23-performance-a11y-evidence-v0.30-review.md`;
README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/
product-research/roadmap/CONTRIBUTING/HANDOFF updated.

**v0.29.0 Server scheduled JSON backups + corrupt-DB recovery guidance
(2026-12-23):** Owner said "continue"; implemented the remaining backup
durability M6 item. New `crates/server/src/backup.rs` (re-exported from
`ularis-server`) adds an opt-in scheduler: `ULARIS_BACKUP_DIR` unset disables;
`ULARIS_BACKUP_INTERVAL_HOURS` default 24 (1-168); `ULARIS_BACKUP_KEEP` default
7 (1-365); invalid values fail startup exit 2. Immediate startup backup +
interval loop using existing tokio `time` feature (no new crates), writing
pretty schema-v4 `Database::export_sync_snapshot` JSON named
`ularis-server-YYYY-MM-DDTHH-MM-SS-mmmZ.json` (UTC) through private
temp+rename (0600 files / new folder 0700 Unix), pruning only canonical files,
logging failures and retrying, DB export on `spawn_blocking`. Server
`Database::open` failure now prints DB path + error +
`docs/hosting.md (Backups and restore)` and exits 2. `docs/hosting.md` ?3
env table/systemd/Task Scheduler and ?7-?9 backups/recovery/troubleshooting
updated (automatic JSON restore via hosted Settings -> Backup or
`PUT /api/v1/backup`, raw SQLite copy, desktop/server corrupt-DB steps,
schema-too-new, restore drills). 4 new server tests (config
defaults/overrides/invalid, filename parser, schema-v4/private/prune/refresh/
zero-retention, scheduler initial+periodic) => **150 UI/15 files**, **77 core
unit + 2 core `backup_compat` integration + 14 desktop + 23 server lib + 1
server main + 3 doctests**; full `npm run check` exit 0 Windows at **0.29.0**
(UI bundle unchanged: Vite initial JS 97.77 KB gzip `index-C6-J8F_6.js` / check
96.62 KB, CSS 8.02 KB `index-B76EYM4G.css` / check 7.94 KB, HTML 0.50 KB).
Runtime server smoke (debug 0.29.0 temp DB/backups, cleaned): health 0.29.0;
startup wrote `ularis-server-2026-12-23T06-57-54-387Z.json` 89 bytes
schemaVersion 4; created task then `PUT /api/v1/backup` with that file
restored empty snapshot (tasks 1 -> 0); `ULARIS_BACKUP_KEEP=0` exit 2 config
error; corrupt DB exit 2 with recovery message. Rebuilt Windows artifacts:
portable `release/Ularis/Ularis.exe` **16,977,408 bytes** SHA-256
`519c7a1317e2df0af24ca4de338a9960295082720886790bf1de39daaddf1931`
(SHA256SUMS 18/18 verified, FileVersion/ProductVersion 0.29.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.29.0_x64-setup.exe` 6,549,207 bytes
SHA-256 `838b749738afd6cc3709b891f74b83a851c8d302bfd70a93a460cf5f3222c076`
(unsigned; old 0.28 removed); `release:verify` passed (Linux v0.24 manifest
2/2 with expected no-v0.29 note; WSL removed). `npm run clean:debug` freed
7.69 GB. Desktop release CDP smoke: title `Ularis - daily consistency
tracker`, no demo badge, Today Dec 23 2026 empty, Settings menu all items,
Backup dialog opened/closed, zero exceptions; clean appdata restored, clean
release **PID 32020** left running (61,440-byte schema-v4 DB + 89-byte auto
backups 2026-12-22 + 2026-12-23). Review
`docs/reviews/2026-12-23-server-backups-v0.29-review.md`; ADR 0017 added.

**v0.28.0 Routine schedule editing (2026-12-22):** Owner said "continue" after
v0.27.0; scoped the approved backlog item "recurring routine schedule
editing/moving" (weekday schedule editing). Core `Database::set_routine_weekdays`
validates weekdays, rejects archived routines, updates the existing v4
`weekdays_mask` (no migration/schema/sync bump), soft-deletes open occurrences
no longer included, preserves completed history, and materializes today's
occurrence when newly scheduled. Desktop Tauri command
`update_routine_schedule`; server `PATCH /api/v1/routines/{id}/schedule`
(`{weekdays, today}`, Bearer-protected); demo/HTTP adapters + App/useRoutineData
refresh; active routine cards get an **Edit schedule** calendar action with
inline weekday picker, Save/Cancel, Escape cancel, zero-day guard. New core
tests, server route test, demo/HTTP tests, App test => **150 UI tests/15
files**, **77 core unit + 2 core `backup_compat` integration + 14 desktop + 19
server lib + 1 server main + 3 doctests**. Full `npm run check` exit 0 on
Windows at **0.28.0**: `check:bundle` PASS (entry JS 96.62 KB / CSS 7.94 KB
gzip level-9; Vite initial JS **97.77 KB** `index-C6-J8F_6.js`, ~2.23 KB
headroom; CSS 8.02 KB `index-B76EYM4G.css`, HTML 0.50 KB; lazy builders 4.63
KB, ShareCardDialog 3.87, TagsDialog 3.18, BackupDialog 1.70, MoveTaskDialog
1.02, ShortcutsDialog 0.80). Rebuilt Windows artifacts: portable
`release/Ularis/Ularis.exe` **16,967,680 bytes** SHA-256
`76089b35d5ecd70340c4ad932f566997f11d282fb13a3368e93af6d350cee3e9`
(`SHA256SUMS.txt` 18/18 verified, FileVersion/ProductVersion 0.28.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.28.0_x64-setup.exe` 6,550,811 bytes
SHA-256 `116c40b2479c084faae726565ca22613d9cbcb2d3d4971d16d6462bb8df7e593`
(unsigned; old 0.27 removed); portable README Settings list + recurring tasks
notes refreshed in packaging script. `npm run release:verify` passed (Linux
v0.24 manifest 2/2 with expected no-v0.28 note). Runtime CDP on release
portable: added daily `Gym`, edited schedule to Monday only -> card `Mon · no
scheduled days yet`, Today `Nothing here yet.`, today marker null; edited to
Mon/Tue -> card `Mon, Tue · 0% all-time (0/1 days)`, Today `Gym` open with
Routine badge, today marker `open`, zero exceptions; clean appdata restored,
final clean release **PID 24376** left running (61,440-byte DB + 89-byte auto
backup). `npm run clean:debug` after final builds freed 7.25 GB. Review
`docs/reviews/2026-12-22-routine-schedule-editing-v0.28-review.md`; ADR 0016
added + ADR 0009 amended. Linux v0.28 artifacts not rebuilt (WSL removed).
Trade-off: weekdays mask applies to the routine's whole span so past
consistency stats recalculate; completed occurrence history rows stay visible.

**v0.27.0 Tasks CSV export (2026-12-22):** first re-verified current-state
docs in commit `4c6227f` (roadmap M5/M6 status + M6 progress, HANDOFF current
milestone/app state, maintenance-audit counts/checklist/commands, architecture
sizes, development evidence, product-research) and relaunched clean app PID
3420. Added **Settings -> Tasks CSV**: exports the viewed year's active tasks
via `getYearExport(year)` + lazy export builder (`buildTasksCsv`,
`tasksCsvFilename`) as `ularis-YYYY-tasks.csv` with columns
`date,title,notes,completed,completed_at,routine,created_at,updated_at,id`,
deterministic date/created/id ordering, RFC 4180 quoting for commas/quotes/
newlines, and spreadsheet formula-injection guards (`= + - @` tab/CR prefixed
with apostrophe). Settings menu now scrolls within viewport
(`max-height: calc(100vh - 96px)`). New builder CSV test + App Settings CSV
download test => **148 UI tests/15 files**. Full `npm run check` exit 0
Windows at **0.27.0**: version/Cargo.lock check + 148 UI/15 + `check:bundle`
PASS (entry JS 96.06 KB / CSS 7.88 KB gzip zlib level-9; Vite 97.19 KB / 7.96
KB, HTML 0.49 KB) + 75 core unit + 2 core `backup_compat` integration + 14
desktop + 18 server lib + 1 server main + 3 doctests. Build: initial JS
**97.19 KB gzip** (`index-F1cigXvf.js`, raw 321.99 KB, ~2.81 KB Vite
headroom), lazy `builders-BzabiXfb.js` 4.63 KB, `BackupDialog-CbBwKmVL.js`
1.70 KB, `ShareCardDialog-x4bhyrog.js` 3.87 KB, `TagsDialog-BNlXgDiG.js` 3.18
KB, `MoveTaskDialog-HO525Uue.js` 1.02 KB, `ShortcutsDialog-Bwxpxflh.js` 0.80
KB, CSS `index-a9BAN5pq.css` 7.96 KB gzip, HTML 0.49 KB. Rebuilt Windows
artifacts: portable `release/Ularis/Ularis.exe` **16,916,992 bytes** SHA-256
`1939051e4bf98620f3be12e42c26c7d02ba33681f5bda6d6fb41a06b632bb757`
(`SHA256SUMS.txt` **18/18 verified**, FileVersion/ProductVersion 0.27.0),
Desktop `Ularis.lnk` verified; NSIS `Ularis_0.27.0_x64-setup.exe` **6,538,769
bytes** SHA-256
`4c9997d1abfa1db002590503cc44f992c86b2da234dd0161dc62b8b346c46998`
(unsigned; old 0.26 removed). `npm run release:verify` passed all checks.
Runtime CDP on v0.27 portable seeded `CSV smoke, "task"` via quick-add, clicked
Settings -> Tasks CSV, downloaded `ularis-2026-tasks.csv` with quoted title and
expected columns (zero exceptions); test download removed, clean appdata
restored, final clean app **PID 34812** left running with 61,440-byte schema-v4
DB + 89-byte auto backup. Linux v0.27.0 artifacts not rebuilt (WSL removed;
`release/linux/` keeps v0.24.0). Review
`docs/reviews/2026-12-22-tasks-csv-v0.27-review.md`.

**v0.26.0 Maintenance hardening (2026-12-22):** added checked-in
`crates/core/tests/fixtures/backup-v4.json` + `crates/core/tests/backup_compat.rs`
(2 integration tests: active + tombstone coverage for all four snapshot tables,
exact restore round-trip, explicit `SYNC_SCHEMA_VERSION = 4` guard) and
`docs/backup-compatibility.md` policy (keep fixtures, conversion or clear
rejection, tested upgrade path, two-bump deprecation window, sync-peer
guidance). Added dependency-free scripts: `scripts/check-bundle-budget.mjs`
(`npm run check:bundle`, wired into `check:ui`), `scripts/audit-deps.mjs`
(`npm run audit:deps`), `scripts/bump-version.mjs` (`npm run version:bump -- <ver>`
with `--date`/`--dry-run`; used live for 0.25.0 -> 0.26.0 updating 8 files +
CHANGELOG), and `scripts/verify-release-artifacts.mjs`
(`npm run release:verify`: portable hashes/README/exe version/shortcut, NSIS,
Linux manifest when present; `--allow-missing-installer`/`--require-linux`).
`scripts/check-version.mjs` now validates Cargo.lock workspace crate versions.
Full `npm run check` exit 0 on Windows at **0.26.0**: version check + **146 UI
tests/15 files** + `check:bundle` PASS (entry JS 321.29 KB raw / **95.94 KB
gzip** by zlib level-9, 4.06 KB headroom; CSS 7.88 KB; Vite report 97.07 KB /
7.96 KB / HTML 0.50 KB) + **75 core unit + 2 core `backup_compat` integration
+ 14 desktop + 18 server lib + 1 server main + 3 doctests**. `npm run
audit:deps`: 0 npm production vulnerabilities; RustSec `cargo audit` loaded
1683 advisories and reported 1 allowed warning (`chrono` 0.4.46 unmaintained,
RUSTSEC-2026-0543). Rebuilt Windows artifacts + shortcut: portable
`release/Ularis/Ularis.exe` **16,917,504 bytes** SHA-256
`05152eeec3c5d16639fc32d0369875cde2f95dcc9319ae983ceed605eaae907e`
(FileVersion/ProductVersion 0.26.0, `SHA256SUMS.txt` **18/18 verified**);
NSIS `Ularis_0.26.0_x64-setup.exe` **6,539,556 bytes** SHA-256
`e02b88ab6df1c0db6741d5912e82a338c1ee7dda0463e7a52d94a57f0ade4855`
(unsigned; old 0.25 removed). `npm run release:verify` failed pre-rebuild as
expected (stale 0.25 exe/README, missing 0.26 NSIS) then passed all checks
post-rebuild (Linux manifest 2/2 verified with expected "no v0.26.0 Linux
artifacts" note; `release/linux/` retains v0.24.0 because WSL removed).
Runtime CDP on v0.26 portable: title + Settings -> Backup automatic-backup
status `Automatic backups: 1 of 7 daily copies saved (latest 2026-12-22)` +
folder, zero exceptions; final clean app **PID 20376** left running with
61,440-byte schema-v4 DB + 89-byte auto backup. Review
`docs/reviews/2026-12-22-maintenance-hardening-v0.26-review.md`.

**v0.25.0 Automatic rolling backups + debug cleanup (2026-12-22):** desktop
setup now saves/refreshes `<app data>/backups/ularis-auto-YYYY-MM-DD.json`
after DB open/migrate on each launch using the same schema-v4 `SyncSnapshot` as
manual backup; newest **7** canonical automatic files are kept (same-day
overwrite, manual/unrelated/malformed files untouched, 0600 Unix perms,
failures logged without blocking startup). Tauri `get_backup_status` +
`TaskBackend.getBackupStatus` (HTTP/demo `null`); lazy `BackupDialog` (1.70 KB
gzip) shows latest date/count/folder and restore-from-folder hint. Desktop
helper test covers snapshot contents, retention, preservation, permissions,
status, same-day refresh, invalid dates; new App status test => **146 UI
tests/15 files**, **75 core + 14 desktop + 18 server lib + 1 server main + 3
doctests**. Full `npm run check` exit 0 on Windows; build initial JS **97.07 KB
gzip** (`index-Dpi9QTpF.js`, ~2.93 KB headroom), lazy
`BackupDialog-Dsi9XoPm.js` 1.70 KB, `ShortcutsDialog-H_z5DmA2.js` 0.80 KB,
`MoveTaskDialog-C5fKDNZb.js` 1.02 KB, `TagsDialog-rWw-BAhV.js` 3.18 KB,
`ShareCardDialog-YK3PxmjR.js` 3.87 KB, `builders-Dp73U1xx.js` 4.40 KB; CSS
7.96 KB (`index-rECaZ3_K.css`), HTML 0.50 KB. Added
`npm run clean:debug` (`scripts/clean-debug.mjs`) + recurring cleanup notes
(removed ~42 GB of build/debug caches earlier and 21.68 GB WSL Ubuntu distro
after confirming it was Ularis-only). Rebuilt Windows artifacts: portable
`release/Ularis/Ularis.exe` **16,916,480 bytes** SHA-256
`db9eb26ab4a42e3e76cc95f1bf4e64a0429d262c1c44855030c0adb158761eec`
(`SHA256SUMS.txt` **18/18 verified**, FileVersion/ProductVersion 0.25.0),
Desktop `Ularis.lnk` -> `release\Ularis\Ularis.exe` verified; NSIS
`Ularis_0.25.0_x64-setup.exe` **6,536,349 bytes** SHA-256
`8ca469ee440c26309aab264f19d506ce27c4b42a81026e538a89827d613c7800`
(unsigned; old 0.24 removed); Linux v0.25.0 artifacts not rebuilt (WSL removed;
`release/linux/` remains v0.24.0). Runtime CDP verified seed task -> relaunch
refreshed 417-byte backup with task -> Settings -> Backup showed
`Automatic backups: 1 of 7 daily copies saved (latest 2026-12-22)` + folder,
zero exceptions; clean app data restored, final clean app **PID 26612**
(`Ularis`, responding, 61,440-byte schema-v4 DB + 89-byte empty auto backup)
left running. Review
`docs/reviews/2026-12-22-rolling-backups-v0.25-review.md`.

**v0.24.0 Keyboard shortcuts + maintenance audit (2026-12-22):** global
shortcuts outside inputs/dialogs/Settings menu — `N` opens Today and focuses
quick-add, `T` returns to Today, `1`/`2` switch Overview/Tasks, `?` opens lazy
`ShortcutsDialog` (0.80 KB gzip), `Esc` closes; Settings -> Shortcuts also
opens it; heatmap keys unchanged. New App shortcut test => **145 UI tests/15
files**; full `npm run check` exit 0 Windows + Linux WSL (75 core + 13 desktop
+ 18 server lib + 1 server main + 3 doctests); build initial JS **97.03 KB
gzip** (`index-D8-KQiUh.js`, ~2.97 KB headroom) + lazy
`ShortcutsDialog-CWADrD6K.js` 0.80 KB, `BackupDialog-DEWEe_E7.js` 1.47 KB,
`MoveTaskDialog-TPUAtDJN.js` 1.02 KB, `TagsDialog-DiucF0ho.js` 3.18 KB,
`ShareCardDialog-B3ZD4XJz.js` 3.87 KB, `builders-BORzhhUa.js` 4.40 KB; CSS
7.90 KB (`index-DfAAH2rj.css`), HTML 0.49 KB. Added
`docs/maintenance-audit.md` (maintenance surfaces, risk/problem matrix,
recurring calendar, streamlining recommendations) and public
`CONTRIBUTING.md`. Rebuilt artifacts: portable `release/Ularis/Ularis.exe`
**16,849,920 bytes** SHA-256
`af54c00bd2b451725af2f81213fdcea431011d49f6d9ff4c29257af4c58c40a7`
(`SHA256SUMS` 18/18 verified, FileVersion 0.24.0); Desktop `Ularis.lnk` ->
`...\release\Ularis\Ularis.exe` verified; NSIS `Ularis_0.24.0_x64-setup.exe`
**6,524,190 bytes** SHA-256
`b8f243f91a255273748dc7a00f9b66f1b08d8003e9f88d5aefe586c54e202297`
(unsigned; old 0.23 removed); Linux `Ularis_0.24.0_amd64.deb` 7,449,200 bytes
SHA-256 `468a016c...f9a8` and `Ularis_0.24.0_amd64.AppImage` 85,502,456 bytes
SHA-256 `1379f927...5491` in `release/linux/` with SHA256SUMS; `.deb`
Xvfb+openbox launch smoke passed. Release portable CDP verified shortcuts
(panel hidden -> `2` Tasks -> `N` Today + quick-add focus -> `?` sheet ->
Escape -> Settings item/Close; zero exceptions) and the clean app (**PID
30564**, title `Ularis`, responding, 61,440-byte schema-v4 DB) was **left
running** for owner playtest. Review
`docs/reviews/2026-12-22-keyboard-shortcuts-v0.24-review.md`.

**v0.23.0 Portable JSON backup & restore (2026-12-22):** `Settings -> Backup`
(desktop + hosted server; hidden in demo) downloads a complete JSON snapshot
(`ularis-backup-YYYY-MM-DD.json`: tasks/task notes/daily notes/routines/day tags
incl. tombstones) and restores from a selected `.json` file with explicit
confirmation + exact replace. Core `Database::restore_sync_snapshot` validates
schema/rows then atomically replaces all tables; server `GET`/`PUT
/api/v1/backup` (Bearer auth + 4 MiB limit); Tauri `export_backup`/`import_backup`;
`TaskBackend.exportBackup`/`importBackup` in Tauri/HTTP/demo; lazy
`BackupDialog` 1.46 KB; App refreshes tasks/heatmap/routines/past day/note after
restore. Full `npm run check` exit 0 on Windows and Linux WSL at **0.23.0**:
**144 UI tests/15 files** + **75 core + 13 desktop + 18 server lib + 1 server
main + 3 doctests**; initial JS **96.71 KB gzip** (`index-hbENe9ki.js`, ~3.29
KB headroom), lazy `BackupDialog-DOf3Xg-m.js` 1.46 KB, `builders-Df6tU1G_.js`
4.40 KB, `ShareCardDialog-DN9-JTux.js` 3.87 KB, `TagsDialog-CloVfSqO.js` 3.18
KB, `MoveTaskDialog-BYe2bfrE.js` 1.02 KB, CSS 7.80 KB (`index-BuHvllx3.css`),
HTML 0.49 KB. Rebuilt artifacts: portable `release/Ularis/Ularis.exe`
**16,850,432 bytes** SHA-256
`7e42f76f9c32827274fa2f275d447c2ab6fa1b215ffbe8c48ebabc97dd5856f3`
(`SHA256SUMS` 17/17 verified, FileVersion 0.23.0); Desktop `Ularis.lnk` ->
`...\release\Ularis\Ularis.exe` verified; NSIS `Ularis_0.23.0_x64-setup.exe`
**6,519,256 bytes** SHA-256
`4557c7cd466cd3f56c167ffa20a16f7f5b648be696fd7b6ed9612b21d6a86563`
(unsigned; old 0.22 installer removed); Linux `Ularis_0.23.0_amd64.deb`
7,447,378 bytes SHA-256
`b14b8e70b9a5b0fecf1580aab183bfb23bf9ff28d80e9065f9fb479fef94d802` and
`Ularis_0.23.0_amd64.AppImage` 85,506,552 bytes SHA-256
`634245f8bf9ac3c20229334fb05bfaeb088b25a4d727cdac4a89b9c9bb7c4fb3` in
`release/linux/` with SHA256SUMS; `.deb` Xvfb+openbox launch smoke `Ularis`
1164x444 + 61,440-byte DB. Release portable CDP end-to-end verified backup
download (413 bytes, task + schemaVersion 4) -> add extra task -> restore from
file -> restored task present, extra task gone, zero exceptions (app-data DB
backed up/restored 61,440 bytes; test download removed). Review
`docs/reviews/2026-12-22-backup-restore-v0.23-review.md`.

**v0.22.0 Task notes editor + lazy export builders (2026-12-22):** Today
one-off task inline edit form now includes title + optional multi-line
`Task notes` (`TASK_NOTES_MAX_CHARS=4000`), saved/cleared with title via
`useTaskData.updateTaskDetails` (optimistic update/rollback, Escape cancels,
notes reopen prefilled/export/sync); export builders lazy-loaded by dynamic
import (`builders-DrDLT4OI.js` 4.40 KB gzip), cutting initial JS to **96.46 KB
gzip** (`index-BS3tkrqh.js`, raw 318.88 KB, ~3.54 KB headroom) with lazy
MoveTaskDialog 1.02 KB + TagsDialog 3.18 KB + ShareCardDialog 3.88 KB, CSS
7.72 KB (`index-CY9_baj3.css`), HTML 0.49 KB. Full `npm run check` exit 0 on
Windows and Linux WSL at **0.22.0**: **142 UI tests/15 files** (new task notes
save/reopen/clear test) + 74 core + 13 desktop + 17 server lib + 1 server main
+ 3 doctests. Rebuilt artifacts: portable `release/Ularis/Ularis.exe`
16,794,112 bytes SHA-256
`22b7c331fdb567e7d0e84ca8f1cabb4bf21a13839724c4398b2a037f961c610a`
(`SHA256SUMS` 16/16 verified, FileVersion 0.22.0), NSIS
`Ularis_0.22.0_x64-setup.exe` 6,510,376 bytes SHA-256
`bc21f2b1fdb7e1b5ed4705ee42b30c93c34001a769852afac3561168a11b5315`
(unsigned; old 0.21 removed); Linux `Ularis_0.22.0_amd64.deb` 7,405,466 bytes
SHA-256 `fd4b5d1a8e0b8692d702d6094a323e19a72d8d4255591396a2b6bd69b2b427e0`
and `Ularis_0.22.0_amd64.AppImage` 85,469,688 bytes SHA-256
`d6306b0461c3d675169984e8959e9bacece40939b0265d7d65972e4585986257` in
`release/linux/`; `.deb` Xvfb+openbox launch smoke `Ularis` 1164x444 + 61,440-
byte DB. Release portable CDP runtime verified task notes save/reopen/Escape
cancel with zero exceptions (app-data DB backed up/restored). Review
`docs/reviews/2026-12-22-task-notes-lazy-exports-v0.22-review.md`.

**v0.21.0 Share progress card (2026-12-21):** lazy `ShareCardDialog` +
`features/share/shareCard.ts` build a privacy-safe SVG/standalone HTML progress
card in Ularis's original rounded widget layout (brand, year heatmap, completed
tasks, active days, longest streak, routine count; optional display
name/tagline/http(s) link; no task titles/notes/routine names; escaped output).
`Settings -> Share card` works in desktop + browser/PWA; downloads
`ularis-YYYY-progress-card.svg` / `.html`. `npm run check` exit 0 at version
**0.21.0**: **141 UI tests/15 files** + 74 core + 13 desktop + 17 server lib +
1 server main + 3 doctests; initial JS **99.73 KB gzip** (`index-BO6C75hN.js`,
~0.27 KB headroom), lazy `ShareCardDialog-DCZuFsJx.js` 3.86 KB, MoveTaskDialog
1.02 KB, TagsDialog 3.16 KB, CSS `index-CWXdQu1I.css` 7.64 KB. Review
`docs/reviews/2026-12-21-share-card-v0.21-review.md`. **Release artifacts rebuilt
for 0.21.0:** portable `release/Ularis/Ularis.exe` **16,794,112 bytes**
SHA-256 `ffcecbc7e80c0397d3e44ea9b52ba9b48af37c17d251e3ef3fe9cb08d4245f82`
(SHA256SUMS 15/15 verified), NSIS `Ularis_0.21.0_x64-setup.exe` **6,507,810
bytes** SHA-256 `e184761f58e2f3252798a5ea65c64899a8c822b158afef27e63d559aec1dc218`
(unsigned; old 0.20 installer removed); Linux WSL `Ularis_0.21.0_amd64.deb`
7,403,138 bytes SHA-256 `dcd61149...c4b3` and
`Ularis_0.21.0_amd64.AppImage` 85,461,496 bytes SHA-256 `d7c1b550...9d36` in
`release/linux/` with SHA256SUMS; `.deb` Xvfb+openbox launch smoke
`Ularis` 1164x444 + 61,440-byte DB; portable CDP runtime verified Settings ->
Share card dialog/preview/name update/close, zero exceptions, screenshot
reviewed (buttons moved above preview for compact windows). Roadmap future
section now records the
OpenCode agent integration small plan (future) and approved simple-improvements
backlog; `docs/product-research.md` adds Todoist competition/drawbacks and the
launch/get-the-word-out procedure.

**Product research added (2026-12-21, no product code changed):**
`docs/product-research.md` covers task delegation (human/team vs AI/agentic
trends), simple high-value Ularis improvements, whether Ularis is a full web app
(desktop + self-hosted PWA yes; pure static build currently demo-only), market/
pricing context, SaaS vs free+donations recommendation, and a static app-hub
plan for GitHub Pages vs Cloudflare Pages (GitHub Pages bans commercial SaaS/
e-commerce but allows donation links; Cloudflare Pages static is free/unlimited
and commercial-friendly; GitHub Releases for binaries; browser IndexedDB backend
+ JSON backup/import would make Ularis a real static PWA). Superseded by
v0.31.0 (ADR 0019): browser-local IndexedDB backend + JSON backup/import
implemented; static hub deployment remains future.

**Last updated:** 2026-12-26 (**v1.1.0 desktop updater released + release workflow + accessibility hardening** - ADR 0029; schema unchanged v8. Configured GitHub secret `TAURI_SIGNING_PRIVATE_KEY` and pushed annotated tag `v1.1.0` on `5d7e9a0` (tag `15c5f4c`); dry-run run `52022612375` and tag release run `52024140503` succeeded; public Release https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0 has Windows portable/NSIS + updater signature and Linux .deb/AppImage + updater signatures + latest.json (4,720 B); published builds remain unsigned (no cert). Final `npm run check` exit 0: 224 UI/23 + 94 core + 8 backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests + hub; bundle 97.60 KB Vite / 96.52 KB check JS, CSS 11.48/11.35 KB, HTML 0.49 KB; post-release live portable update check reports "Ularis 1.1.0 is up to date."; real installed 1.0.9 -> 1.1.0 upgrade via live manifest passed; clean release PID **22452**, schema-v8 DB 106,496 B. Owner backburnered Authenticode certificate (unsigned accepted; Tauri signature + SHA-256 manifests); still owner ops: clean-VM/real Linux checks, optional free SignPath/paid cert; local Linux artifacts remain v0.24.0 while CI release publishes Linux 1.1.0. Review `docs/reviews/2026-12-26-v1.1.0-assistive-and-updater-review.md`. Earlier v1.0.0 project scheduling + final tag ADR 0028 (tag v1.0.0) and v0.42-v0.20 milestones remain recorded below.

**Earlier v0.20.0 release evidence:** root MIT `LICENSE` with
license/repository/homepage metadata in package/Cargo/Tauri manifests and
`version:check` MIT/LICENSE assertions; explicit NSIS config (`currentUser`,
English, installer icon, silent `embedBootstrapper` WebView2, publisher
`Ularis`, GitHub homepage, MIT license page); NSIS install 0.19.0 -> add task
via CDP -> upgrade 0.20.0 preserving DB/task -> verify installed 0.20.0 ->
silent uninstall preserving app data/legacy folder verified on current Windows
11 profile; rebuilt portable `release/Ularis/Ularis.exe` 16,790,016 bytes
(FileVersion/ProductVersion 0.20.0, SHA-256 `8e4c7e40...50da`, SHA256SUMS
14/14) and NSIS `Ularis_0.20.0_x64-setup.exe` 6,503,681 bytes (6.20 MiB,
SHA-256 `5f5b1922...75b4`, unsigned; old 0.19 installer removed); public GitHub
remote `https://github.com/OopsieLazy/ularis` pushed, first CI run `50737516433`
on v0.19 rename commit succeeded for UI/Rust/Dependency audits; final clean
release was last verified running as **PID 22976** in Large 1164x444 from clean
empty schema-v4 DB 61,440 bytes (not running at last check 2026-12-21 after the
Linux build chunk; relaunch `release/Ularis/Ularis.exe` for playtest).
Commits `0e27bd1` (v0.20.0 code/config) + v0.20 docs evidence
commit (CHANGELOG included to fix a code-only commit CI version-metadata
failure). Review `docs/reviews/2026-12-21-nsis-license-release-review.md`.
On top of v0.19.0 Ularis rename/folder refactor (`6e30050`/`9a679bb`/`6b6e292`/
`ff98f26`, review `2026-12-21-tabular-to-ularis-rename-review.md`), v0.18
release engineering, and M4.5 hardware deferral pending owner funds.)
**Branch:** `main`
**Current milestone:** **M5 Packaging & installers - In progress (Windows + Linux
v1.1.0 published on GitHub Release; unsigned; owner Authenticode
certificate/cloud signer and clean-VM/real Linux checks remain)** and **M6
Hardening & v1.0 - Done (v1.0.0, 2026-12-26; known issues owner-accepted)**
with **v1.1.0 desktop updater + release automation + accessibility hardening
released/published (ADR 0029)**. **M5** current state: tag workflow built and
published Windows portable/NSIS + updater signature, Linux .deb/AppImage +
updater signature, checksums and latest.json on GitHub Release
https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0 (run `52024140503`;
dry-run `52022612375`); local Linux artifacts remain v0.24.0. **M6** includes
v1.1.0 updater/prompt/GitHub Releases manifest, release workflow, accessibility
hardening, and prior v1.0.0/v0.42/v0.41/v0.40/v0.39/v0.38/v0.32/v0.30 evidence.
**M4.5 Physical day tags & scan station - In progress/blocked** (phase 1 +
one-off transfer done 2026-12-20; recommended NFC/QR station helper, optional
in-app NFC write, physical hardware tests deferred until owner funds). All
earlier milestones M0-M4, M3.5-M3.9, and M4.5 phase 1/transfer are **Done**;
details/evidence in tables/log below.
**Running app / artifact state:** **v1.1.0 Ularis** release portable is **running as
PID 22452** (left running for owner playtest at last check 2026-12-26 after installed-release + real-upgrade smoke), window
title `Ularis`, responding, using the schema-v8 DB
`%APPDATA%\com.ularis.desktop\ularis.db` (106,496 bytes; no migration change;
no sync settings/phone token/tag base; Always on top Off/default) and the
restored WebView2 profile. Portable folder contains `Ularis.exe`
**19,445,760 bytes** (FileVersion/ProductVersion **1.1.0**, ProductName/
CompanyName `Ularis`, SHA-256
`9b20fa9fbfe37bd40eb719c3010ad5cdcf2d5467547533a3b7dbcec95732a770`), `web/`
PWA assets, `README.txt` (Version 1.1.0; Settings/Recurring tasks/waiting-on/
Always on top/updates/projects/phone/Sync/day tags/Move/Integrity notes),
`SHA256SUMS.txt` (**26 files, all 26 verified**; excludes itself), and
`Create Desktop Shortcut.cmd`; only `release/Ularis` remains. Desktop shortcut
is `%USERPROFILE%\Desktop\Ularis.lnk` -> `...\release\Ularis\Ularis.exe`.
Local NSIS installer at `target/release/bundle/nsis/Ularis_1.1.0_x64-setup.exe`
(**7,137,942 bytes**, SHA-256
`c04496c12ada17479f3153222714e7aade07f61d5738b27415a21c7de4e4b8ad`, unsigned;
current-user/embedded WebView2/MIT license page; silent install verified at
v0.20.0) plus updater signature `Ularis_1.1.0_x64-setup.exe.sig` (436 chars).
Published GitHub Release (tag `v1.1.0` on `5d7e9a0`, tag object `15c5f4c`)
assets differ in byte hash/size from local rebuilds: Windows portable zip
7,592,732 B SHA-256 `56a3e170...2584`, NSIS 7,125,126 B SHA-256
`393fa37f...b4a7` + `.exe.sig`, Linux .deb 8,596,616 B SHA-256
`f1f53e85...9f83`, AppImage 91,392,504 B SHA-256 `c3131a24...7b22` +
`.AppImage.sig`, checksums and `latest.json` (4,720 B; both platform
signatures matched release `.sig`, downloaded NSIS hash matched). Published
Windows artifacts remain unsigned. Embedded UI: `index-Ca1dkXN0.js` +
`index-Dcs6Onju.css` + lazy chunks including `UpdateDialog-C58--u-1.js` 1.89
KB. Tauri updater public key is in `apps/desktop/src-tauri/tauri.conf.json`;
private key is outside the repo at `%USERPROFILE%\.tauri\ularis-updater.key`
and is configured as GitHub Actions secret `TAURI_SIGNING_PRIVATE_KEY` (no
password; back up the key). Automatic backup files in
`%APPDATA%\com.ularis.desktop\backups\`: `ularis-auto-2026-12-24.json` 89 B,
`ularis-auto-2026-12-25.json` 617 B, `ularis-auto-2026-12-26.json` 879 B
(schema-v8 JSON, plain personal data, not encrypted). Browser-local IndexedDB
`ularis-browser` schema-v8 snapshot, hosted offline cache
`ularis-hosted-cache`, layout `ularis.layout`, Always on top
`ularis.alwaysOnTop`, updater launch preference `ularis.updates.autoCheck`
(default true/absent), tag base `ularis.tagBaseUrl`, auth token
`ularis.authToken` unchanged. Server scheduled backups (ADR 0017) still write
schema-v8 snapshots. `release/linux/` holds local v0.24.0 artifacts (2/2
manifest); CI built/published Linux v1.1.0 packages on the GitHub Release.
Public tag workflow `.github/workflows/release.yml` supports
`workflow_dispatch` dry-runs without publishing; other workflows stay
local-only. Repository origin `https://github.com/OopsieLazy/ularis`
(`main` pushed with v1.1.0 commits; annotated tag `v1.1.0` pushed; GitHub
Release published; follow-up docs evidence commit after tag). **Blocking questions / owner decisions resolved:** Rename to **Ularis** (safe
migration + folder refactor, v0.19.0) done; **MIT License** adopted (v0.20.0);
owner will **not pursue trademark registration** and may host project pages
under **nottco** on Cloudflare; GitHub repo
`https://github.com/OopsieLazy/ularis` pushed and CI green on `main`. **v0.30.0
desktop idle-memory budget decision resolved (2026-12-23):** owner selected
**Revise desktop memory budget**; ADR 0018 revised `deepseek.md` §5 to
≤350 MB summed process-tree working set / ≤250 MB private commit on the Windows
10/11 WebView2 reference (measured 334.3 MB / 187.4 MB at 20 s passes; original
120 MB not met; no optimization work funded). **v0.31.0 browser-local static
PWA implemented (ADR 0019)**, **v0.32.0 assisted/automated Disability
accessibility pass done (ADR 0020)**, **v0.33.0 "waiting on / delegated to"
task metadata + schema v5 done (ADR 0021)**. **v0.34.0 desktop Always on top
pin toggle done (2026-12-24, ADR 0022):** desktop Settings Off/On pin using two
added core window permissions and `ularis.alwaysOnTop` localStorage restored on
launch; browser/PWA hidden. **v0.35.0 code-growth simplification pass done
(2026-12-24, no ADR/feature/schema/dependency change):** shared
`backendHelpers.ts`, lazy demo backend out of the initial bundle, dead/internal
cleanup, Settings menu row dedup, CSS audit clean. **v0.36.0 Undo restore
feedback + clearer empty hints done (2026-12-24, approved simple-improvement
#4, UI-only):** 4 s "Task restored." status, failure retry keeps Undo bar,
clearer Today/day-detail empty copy. **v0.37.0 hosted offline cache + offline
PWA writes done (2026-12-24, ADR 0023):** separate `ularis-hosted-cache`
IndexedDB, local-first mutations, `/api/v1/sync` merge/offline reopen, status
badge, live refresh. Owner moved **QR pairing** to last. **v0.38.0
accessibility quick pass + owner heatmap decision done (2026-12-25, ADR
0024):** owner chose documented exception + alternatives for heatmap 10–24 px
2.5.8 and live owner-guided pass deferred to daytime; fixed 24 px weekday/Undo/
routine-confirm targets, completed-title contrast, inline/routine/modal/
delete/Undo focus return, gate status/autofocus/describedby, Always on top
menuitemcheckbox, Share preview role=img, quick-add live announcement; 195
UI/21 tests, live Chrome audit 0 target failures/0 axe, static/WebView2/hosted
smokes. **v0.40.0 static app hub done (2026-12-25, ADR 0025):** plain HTML/CSS
hub at `hub/`, `build:hub` -> `hub/dist/` (hub at `/` + Ularis at `/ularis/`,
canonical `apps.nottco.com`, donation hidden, 0 JS/0 remote requests),
`check:hub` wired into `npm run check`; live Chrome axe 0 desktop/mobile,
demo/local links verified; Cloudflare Pages deployment/DNS + GitHub Release
upload remain owner ops. Daily reminders, tray icon,
and global quick-add hotkey were **not** implemented: they need new Tauri
plugins/features and owner platform/UX decisions (notification/tray close
behavior/hotkey choice).
**Human** owner live Narrator/keyboard session (deferred to daytime) +
disabled-user/native screen-reader/switch/voice/phone pass and manual native
screen-reader/contrast evidence remain; heatmap 10–24 px decision resolved as
documented exception + alternatives (ADR 0024). Static hub Cloudflare
deployment/DNS + GitHub Release upload, second app card, and donation URL are
owner ops. Other remaining optional/next
items: (1) **M4.5 hardware** - purchase funds/timing for the approved NFC/QR
tag + scanner station (deferred); (2) **M5/M6** - real Linux desktop
compositor/frameless check, clean Linux VM package-manager install, optional
Windows VM/interactive installer visual check, install-guide sign-off, release
tag/publish decision; human **Disability accessibility pass** + manual native
screen-reader/contrast evidence; real Linux desktop memory measurement;
browser-local off-device/encrypted backup + browser-to-server sync follow-ups;
native mobile vs PWA decision; owner-accepted known issues in
`docs/known-issues.md` and v1.0.0 tag; owner simple-improvements backlog
(static app hub, reminders/tray/global quick-add hotkey, QR pairing, offline
phone writes, CSV import/daily notes, Node 22 LTS, Projects + focused timeline
v0.42.0 done,
clean-VM/real-Linux checks, signing/auto-update decisions, share-card
refinements, off-machine/encrypted backups + restore drills; OpenCode agent
integration plan future). Owner playtest sign-off requested on v1.0.0 project scheduling (calendar/dependencies/lag/baseline/critical/assignee-cost/drag; schema v8), v0.42 projects/timeline (new Projects tab; schema v7), v0.41 finite routines (Repeat presets/Ended cards; schema v6), v0.40 static hub (preview locally;
deploy when ready), v0.38 accessibility quick pass (targets/focus/contrast/
Always on top checkbox), v0.37 hosted offline cache/
offline writes, v0.36 delete/Undo restore feedback + empty hints,
v0.35 lazy demo, v0.34 Always on top pin (Settings Off/On,
relaunch restore), v0.33 waiting-on flow, v0.32
accessibility fixes, browser-local **Browser only** mode, Settings menu/a11y,
schedule edit, shortcuts, Backup, Share card, task notes, Tags/scan, Move task,
portable folder, NSIS installer, and `npm run host:pwa`. Known limits:
original pre-measurement 120 MB desktop idle-memory budget not met;
owner-revised ≤350 MB working set / ≤250 MB private commit budget (ADR 0018)
passes at 334.3/187.4 MB with ~15.7 MB working-set headroom; initial JS
headroom ~0.44 KB Vite (99.56/100 KB) / 1.60 KB check:bundle; lazy hosted
offline backend 1.68 KB + shared backendHelpers 1.38 KB + demoBackend 1.97 KB +
browserLocalBackend 4.71 KB + builders 4.74 KB + ShareCardDialog 3.95 KB +
TagsDialog 3.28 KB + BackupDialog 1.86 KB + MoveTaskDialog 1.09 KB +
ShortcutsDialog 0.87 KB; CSS 8.54 KB / 20 KB check (8.63 Vite);
browser-local data is per browser
profile/origin and erased by clearing site data unless backed up, no automatic
backup status or browser-to-server sync yet; **heatmap cells remain 10–24 px
(documented WCAG 2.2 2.5.8 exception + alternatives, ADR 0024; no strict
conformance claim)**; owner live Narrator/keyboard session deferred to daytime;
external disabled-user/native screen-reader/switch/voice/phone session not yet
run; waiting-on is free-text metadata only (no assignee accounts,
notifications/reminders, due dates or team sharing; completed rows hide the
chip but keep saved text; old v0.32 sync peers reject v5 responses clearly);
Always on top is a normal window hint (OS fullscreen/exclusive or other
topmost windows may cover it; Linux compositor behavior untested; preference
per WebView2 profile, not synced/backed up); tray/reminders/global quick-add
hotkey not implemented; LWW clock skew, token reuse/no per-device revocation,
4 MiB cap, unbounded tombstones, hosted phone PWA online-only; routine
weekdays edit applies to whole span; server backups stay on-host/plaintext
unless copied off (HTTP restore limited to 4 MiB, raw SQLite fallback
documented); real Linux compositor/resize, clean-VM installs and NSIS wizard/
clean-VM untested; NSIS unsigned; historical security residuals in
`docs/reviews/2026-12-20-security-audit.md` (global rate limit, shared token,
plain HTTP option; historical CI dependency scans passed before workflows were
untracked).

---

## 1. What exists and works right now

### Commit timeline on `main` (remote: `origin` = `https://github.com/OopsieLazy/ularis.git`, pushed public)

| Commit | Summary |
| --- | --- |
| `c2dcf6e` | `chore: bootstrap foundation and heatmap skeleton` (M0) |
| `9b619aa` | `docs: approve roadmap, add agent skills rule, plan right-hand task panel` |
| `dfa1d76` | `feat(core): add task repository and heatmap summaries` |
| `cdbe69a` | `feat(desktop): expose task commands and panel window sizing` (M1) |
| `be4c5c9` | `feat(ui): wire real tasks into the heatmap with a hideable Today panel` |
| `528e89d` | `fix(ui): keep quick-add placeholder contrast at AA` |
| `97875cb` | `docs: complete M1 review, handoff, and real desktop screenshots` |
| `3c27bbc` | `docs: confirm PWA phone approach and start Milestone 2` |
| `757a11a` | `feat(core): add daily note storage with soft-delete clear and revive` |
| `d5b0294` | `feat(desktop): expose daily note commands and roomier open window` |
| `10b42a3` | `feat(ui): add day notes, day detail, and keyboard-accessible heatmap` |
| `81992aa` | `docs: complete M2 review, handoff, walkthrough docs, and fresh screenshots` |
| `fbb034b` | `feat(core): add recurring routines, consistency stats, and adaptive heat scale` (M2.5) |
| `f63f72d` | `feat(desktop): expose routine consistency commands and materialize daily occurrences` (M2.5) |
| `433a6b4` | `feat(ui): add adaptive Tasks consistency tab, HTTP transport, token gate, and PWA shell` (M2.5 + M3 UI/PWA) |
| `9b34a13` | `feat(server): add token-protected task/note/routine API, security middleware, and PWA host` (M3) |
| `39bab54` | `docs: record M2.5/M3 decisions, hosting guide, review, screenshots, and handoff` |
| `eb91dcb` | `feat(ui): auto-fit large heatmap and add Large/Compact size toggle` (M3.5 owner-directed) |
| `4a4ed76` | `docs: record M3.5 auto-fit heatmap and Large/Compact toggle decisions, review, screenshots, and handoff` |
| `9495760` | `feat(ui): persist Large/Compact heatmap size and Today panel layout across launches` (M3.6 checkpoint before frame experiment) |
| `4b356d7` | `feat(desktop): add frameless rounded widget window with custom titlebar and punch-out frame` (M3.6 initial experimental frame with 28 px title rail + notches; superseded by `b35e7b6`, revertible together with it) |
| `b35e7b6` | `refactor(desktop): integrate window controls into header line and remove punch-out notches` (M3.6 frame refinement after owner follow-up: existing header is title row, window controls pill in header, rounded card kept, logical sizes 1164×444 / 844×328 / min 384×324) |
| M3.6 close-out docs commit | ADR 0007 + 0008 (amended), roadmap v0.7/v0.8/M3.6, README/ARCHITECTURE/UX/development/handoff, 2026-12-19 layout/widget-frame + frame-header-integration reviews, refreshed real desktop Large/Compact screenshots (rounded clip, no notches), verify-ularis skill update |
| `ee2766c` | `feat(ui): simplify header brand to centered title beside logo` (v0.9 tagline removal; single-line title centered with logo) |
| `08d1f92` | `docs: record v0.9 brand cleanup and refresh screenshots, sizes, and handoff` |
| M3.7 implementation + docs commits | Weekday routine scheduling (migration 0003/core/desktop/server/demo/UI), future one-off task date quick-add, accessible schedule heatmap markers/legend/tooltip/aria, 115 UI tests + 64 core + 5 desktop + 13 server + 3 doctests, real WebView2 runtime + refreshed screenshots, ADR 0009 (implemented), ADR 0010 (M3.8 export plan), roadmap v0.10, review, docs/handoff, final clean binary (PID 29192) left running |
| v0.12 Phone host commit | M3.9 embedded desktop Phone server toggle + standalone host script: desktop depends on `ularis-server`/`axum`/`tokio`/uuid v4, thin `start_phone_host`/`stop_phone_host`/`get_phone_host_status` commands, persistent 64-hex token file, server auth always required, bind `0.0.0.0` ports 4173–4182, Tailscale/LAN URL detection, desktop-only Phone pill + accessible dialog with URLs/token/copy/Stop/Close, package script copies `web/` assets + README update, `npm run host:pwa` cross-platform build+host script, tests/desktop 6 + App Phone assertions, release portable rebuilt (12,646,912 bytes + web/), real Tailscale IP HTTP/CDP runtime + standalone script verification, refreshed desktop screenshots, clean release PID 7372 left running; docs ADR 0013/review/roadmap v0.12/M3.9/README/ARCH/UX/dev/hosting/skill/HANDOFF are in this same docs commit | **M3.9 Done; M4 Sync ADR 0014 + remaining M5/M6 pending** |
| `727fd5b` | `feat(core): add sync snapshot merge engine for tasks, notes, and routines` (M4 phase 1, ADR 0014): sync wire types + export/merge snapshot engine, deterministic symmetric LWW union, validation/atomic replace, routine-occurrence collision handling, unit tests) |
| `5511d67` | `feat(server): add authenticated POST /api/v1/sync snapshot merge endpoint` (M4 phase 1): sync subrouter 4 MiB body limit, Bearer-protected merge handler, integration test for auth/LWW/visibility/large snapshot/validation) |
| M4 phase 1 docs commit | ADR 0014 (full-snapshot LWW merge engine + `/api/v1/sync`; phase 2 desktop client/settings/network dependency decision), senior review `2026-12-20-sync-engine-review.md`, roadmap v0.13/M4 In progress phase 1 done, README/ARCHITECTURE/development/verify-ularis skill/HANDOFF updates; no UI/desktop changes so release portable PID 7372 stays running unchanged | **M4 Sync In progress (phase 1 done); phase 2 desktop client/settings pending owner transport/dependency decision; remaining M5 Linux/CI + M6 pending** |
| `1e239fb` | `feat(sync): version sync snapshots and reject schema mismatches` (M4 phase 2): `SYNC_SCHEMA_VERSION = 3` wire field/default, core validation before merge, server JSON 400 mismatch test + core atomicity test) |
| `b2ba41e` | `feat(desktop): add Rust reqwest sync client, settings, and manual/auto sync commands` (M4 phase 2, ADR 0014): owner-approved reqwest/rustls/json in desktop crate, `sync.rs` settings validation/persistence + FNV-1a fingerprint/offline outcomes, thin Tauri commands `get_sync_info`/`save_sync_settings`/`sync_now`/`auto_sync`, real-server/desktop tests, portable README sync note) |
| `78f2f2e` | `feat(ui): add desktop-only Sync control/dialog and refresh live data after sync` (M4 phase 2): footer Sync status button (browser/PWA hidden), accessible Sync dialog (URL/token/device/status/errors/Save/Sync now/Close), desktopSync wrappers, auto-sync trigger/debounce/focus/online/30s retry, post-sync refresh of tasks/summaries/routines/past-day/unedited note, SyncControls tests |
| M4 phase 2 docs commit | ADR 0014 updated to implemented phase 1+2 with owner reqwest/token decisions/limits/verification; senior review `2026-12-20-desktop-sync-client-review.md`; roadmap v0.14/M4 Done/M5/M6 next; README/ARCHITECTURE/UX/development/hosting/skill/HANDOFF updated; refreshed Large/Compact screenshots with Sync footer button; final clean release PID 23564 left running | **M4 Sync Done; remaining M5 Linux/CI/versioning + M6 hardening/v1** |
| `2babd15` | `feat(sync): add physical day tag mappings, sync schema v4, and authenticated day-tag routes` (M4.5 phase 1 + security hardening): migration 0004 `day_tags`, core DayTag repo/validation/sync `SyncDayTag` LWW/tombstones + schemaVersion 4, server day-tag CRUD/resolve routes + tests, CSP `object-src 'none'` + COOP/CORP header hardening + assertions |
| `1eb438f` | `feat(desktop): add physical day tag QR/NFC station, scanned-day completion, lazy Tags dialog, and sync/security hardening` (M4.5 + audit): desktop tag/QR commands (`tags.rs` local qrcode), sync redirect rejection test, private-file creation perms, Tauri CSP hardening, UI `?tag=` deep links, past-day completion checkboxes/heatmap refresh, lazy desktop Tags dialog/QR sheet, tag tests, Cargo qrcode/reqwest deps, portable README tag/hardware section |
| v0.34.0 Always on top commit | `feat(desktop): add Always on top pin toggle (v0.34.0)`: desktop-only Settings `Always on top Off/On` menu item (matching accessible name, stays open on toggle), `setDesktopAlwaysOnTop` wrapper in `data/desktopWindow.ts` (`setAlwaysOnTop` + `isAlwaysOnTop`), `features/window/alwaysOnTopPreference.ts` + tests (localStorage `ularis.alwaysOnTop`, default Off, blocked-storage safe), App mount restore/refusal fallback/toggle handler, two added core window permissions `allow-set-always-on-top`/`allow-is-always-on-top`, App/shell/a11y tests, version 0.34.0 manifests/Cargo/Tauri/locks/CHANGELOG + portable README Always on top note | **v0.34.0 Always on top slice done; 176 UI/19 + 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS (98.50 KB JS / 8.40 KB CSS gzip; Vite 99.68/8.48 KB); release WebView2 smoke Off/On/relaunch OS pin + axe 0 (26 passes Off/On)/zero exceptions; portable 17,043,456 bytes SHA `6c443d83...6d3ea` (19/19), NSIS 6,567,697 bytes SHA `e43686e5...e9c6e`; `clean:debug` 6.51 GB; clean app PID 23456; Linux v0.24.0; tray/reminders/global hotkey remain future** |
| Sync remote-pull fix commit | `eaffd7d` `fix(sync): always merge remote snapshots so phone additions pull automatically`: `run_sync(state)` always POST+merges for manual+auto triggers; server-only task regression test; ADR 0014 amendment + review `docs/reviews/2026-12-26-sync-remote-pull-fix.md` |
| v1.1.0 desktop updater + release workflow + accessibility code commit | `feat(updates): add desktop GitHub Releases updater, release workflow, signing scaffold, and accessibility hardening (v1.1.0)`: tauri-plugin-updater 2.14.1 + Rust commands + pinned key/endpoint; lazy UpdateDialog/desktopUpdater + App integration + tests/CSS; skip link/modal inert/prefers-contrast/focus/status/gate fixes; public release.yml, windows-signing/package-installer/generate-updater-manifest, release:verify Authenticode+signature checks; version 1.1.0/Cargo.lock/CHANGELOG |
| v1.1.0 release dry-run + tag commit | `5d7e9a0` `ci(release): allow manual dry-run builds before tagging a release` (manual workflow_dispatch builds without publish; dry-run run `52022612375` green), annotated tag `v1.1.0` object `15c5f4c` pushed; release run `52024140503` published GitHub Release https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0 with Windows/Linux artifacts + latest.json |
| v1.1.0 updater/accessibility docs commit | `docs: record v1.1.0 updater, release workflow, signing guide, and accessibility evidence`: ADR 0029, docs/signing.md, review `docs/reviews/2026-12-26-v1.1.0-assistive-and-updater-review.md`, README/ARCHITECTURE/UX/development/install/release/maintenance-audit/product-research/roadmap/known-issues/HANDOFF/accessibility evidence updates |
| v1.0.0 project scheduling commit | `feat(projects): add working calendars, typed dependencies, baselines, critical path, resources, and drag editing (v1.0.0)`: migration 0008 + sync/backup schema v8 + `backup-v8.json`; working calendar/FS-SS-FF-SF lag/parent auto-span/critical path/baselines/assignee-cost/baseline fields; Tauri/HTTP/browser-local/demo/hosted routes+commands; keyed settings panel, task metadata/baseline/critical/dependency/drag UI + CSS; version 1.0.0/CHANGELOG; tests |
| v1.0.0 project scheduling docs/tag commit | `docs: record v1.0.0 project scheduling evidence, known issues, and tag`: ADR 0028 + project research update + `docs/known-issues.md` + review `docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md`; README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/product-research/roadmap/backup-compatibility/HANDOFF; annotated tag `v1.0.0` |
| v0.42.0 Projects + timeline commit | `feat(projects): add projects, subtasks, milestones, dependencies, and focused timeline (v0.42.0)`: migration 0007 `projects`/`project_dependencies` + task fields; `domain/project.rs`, `storage/project_repo.rs`, task roll-up/delete/transfer rules, sync schema v7 + v6/v5/v4 upgrades + `backup-v7.json`, project HTTP/Tauri routes, browser-local/demo/hosted-offline parity, lazy `ProjectsBoard` + pure `projects.ts`/`projectHelpers.ts`, accessible task table + original SVG timeline (Week/Month/Today line), Today Project badge/Move hidden, lazy Tasks board, shortcuts/tab 3, styles/package README; version 0.42.0 |
| v0.42.0 Projects + timeline docs commit | `docs: record v0.42.0 projects and focused timeline evidence and handoff`: new ADR 0027 + research `docs/projects.md` + review `docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`; updated README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/product-research/roadmap/backup-compatibility/HANDOFF; `docs/projects.md` Gantt/IP boundaries |
| v0.41.0 finite routines commit | `feat(routines): add finite recurring tasks with end-date presets (v0.41.0)`: migration 0006 `routines.end_date`, domain/core schedule validation/stats/materialization, schema/sync v6 with v5/v4 upgrades + `backup-v6.json`, server/Tauri create endpoint `endDate`, UI Repeat presets/Ended cards, browser-local v6/demo parity, version 0.41.0 manifests/Cargo/Tauri/locks/CHANGELOG | **v0.41.0 finite routines done; 200 UI/21 + 82 core + 5 backup-compat + 24 server tests; bundle 98.40 KB check / 99.56 KB Vite JS, CSS 8.54/8.63 KB; browser/WebView2/hosted smokes axe 0; Windows portable 17,017,856 B SHA 9fcfaf13…2071 (22/22), NSIS 6,573,492 B SHA f82c7886…3e78; clean:debug 9.73 GB; PID 18172; Projects + timeline next v0.42.0** |
| v0.41.0 finite routines docs commit | `docs: record v0.41.0 finite recurring tasks evidence and handoff`: new ADR 0026 + review `docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md`; updated README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/product-research/roadmap/backup-compatibility/HANDOFF | **v0.41.0 docs/evidence/current state recorded; end-date editing/occurrence counts future; Projects + focused timeline next** |
| v0.40.0 static app hub commit | `feat(hub): add static app hub for apps.nottco.com (v0.40.0)`: new `hub/` source (plain HTML/CSS + site.json canonical/donation/apps + screenshots/favicon), `scripts/build-hub.mjs`/`check-hub.mjs`/`serve-hub.mjs`, `build:hub`/`preview:hub`/`check:hub` + check wiring, hub/dist git-ignore; version 0.40.0 manifests/Cargo/Tauri/locks/CHANGELOG | **v0.40.0 static hub done; hub output 196,826 B (0 JS) + Ularis copy 468,679 B; check:hub PASS; live Chrome axe 0 desktop/mobile (22 passes each), no 360 overflow, 0 external requests/scripts, demo/local links verified; full check 195 UI/21 + Rust counts + hub build/check; static/WebView2/hosted 0.40 smokes axe 0/zero exceptions; portable 17,047,552 bytes SHA de31e6c0…81dc (22/22), NSIS 6,566,294 bytes SHA 505479dd…c0f7; clean:debug 9.14 GB; clean release PID 19944; Cloudflare deployment/DNS + GitHub Release upload owner ops** |
| v0.40.0 static app hub docs commit | `docs: record v0.40.0 static app hub evidence and handoff`: new ADR 0025 + review `docs/reviews/2026-12-25-static-app-hub-v0.40-review.md` + docs/hub.md; updated README/CHANGELOG/ARCHITECTURE/development/install/release/maintenance-audit/product-research/roadmap/HANDOFF | **v0.40.0 evidence/review/deploy notes/current-state docs recorded; deployment/GitHub Releases/second-app/donation remain owner ops** |
| v0.39.0 Node 22 toolchain commit | `build(toolchain): verify and pin Node 22 LTS (v0.39.0)`: package.json + root package-lock engines.node >=22.12.0; new .nvmrc/.node-version 22.24.0; version 0.39.0 manifests/Cargo/Tauri/locks/CHANGELOG; docs/CHANGELOG | **v0.39.0 Node 22 LTS verified; clean npm ci 248 packages/0 vulnerabilities; full check exit 0 (195 UI/21 + 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests); identical bundle 98.76/97.62 KB JS, CSS 8.54/8.47 KB; static/WebView2/hosted 0.39.0 smokes axe 0/zero exceptions; portable 17,047,552 bytes SHA 3881cc1c…7d29a (22/22), NSIS 6,568,483 bytes SHA d6b43ec9…736d; clean:debug 6.72 GB; clean release PID 31176; no app change** |
| v0.39.0 Node 22 toolchain docs commit | `docs: record v0.39.0 Node 22 LTS toolchain evidence and handoff`: new review `docs/reviews/2026-12-25-node-22-lts-toolchain-v0.39-review.md`; updated README/CONTRIBUTING/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/performance evidence/product-research/roadmap/HANDOFF | **v0.39.0 evidence/review/current-state docs recorded; Node 20 EOL risk closed; remaining v1 items unchanged** |
| v0.38.0 accessibility quick pass commit | `feat(ui): fix accessibility targets, focus return, and semantics (v0.38.0)`: 24 px weekday/Undo/routine-confirm targets, completed-title muted contrast, DayPanel edit/delete/Undo/restore focus + quick-add polite announcement, ConsistencyBoard rename/schedule/archive focus returns, modalFocus data-autofocus trigger capture + dialog prop swaps, Root gate status/autofocus/describedby, App Always on top menuitemcheckbox/aria-checked + menu arrow selector, Share preview role=img, CSS; tests focusReturn.test.tsx 5 + modalFocus +1 + Root +1 + App/a11y updated; version 0.38.0 manifests/Cargo/Tauri/locks/CHANGELOG | **v0.38.0 accessibility quick pass done; 195 UI/21 + 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS (97.62 KB JS / 8.47 KB CSS gzip; Vite 98.76/8.54 KB); live Chrome audit 0 target failures/0 axe; static/WebView2/hosted smokes axe 0/zero exceptions; portable 17,047,552 bytes SHA `044e118e…6637` (22/22), NSIS 6,571,227 bytes SHA `a5e6c772…f64f`; `clean:debug` 6.72 GB; clean app PID 33852; owner live Narrator session deferred to daytime** |
| v0.38.0 accessibility quick pass docs commit | `docs: record v0.38.0 accessibility quick pass evidence, ADR 0024, and handoff`: new ADR 0024 + review `docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md`; updated disability evidence/ADR 0020/README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/product-research/roadmap/HANDOFF | **v0.38.0 evidence/review/owner heatmap decision/current-state docs recorded; human owner live session + external/native testing remain open; no strict 2.5.8 claim** |
| v0.37.0 hosted offline cache commit | `feat(ui): add hosted offline cache and offline PWA writes (v0.37.0)`: new lazy `apps/ui/src/data/hostedOfflineBackend.ts` (separate `ularis-hosted-cache` IndexedDB via optional DB name, local-first mutation wrapper, 350 ms debounced `POST /api/v1/sync` merge, version/lock in-flight edit guard, online/focus/visibility retry, status subscription, online-only backup restore + ambiguous-failure cache reset), `browserLocalBackend` optional DB name, `httpBackend` `syncServerSnapshot`/`importServerBackup`, `browserMode` `ularis.hostedCache=ready`, optional `HostedSyncInfo`/`TaskBackend` sync hooks, `Root` hosted cache init/direct-HTTP fallback/offline reopen `opening-hosted`/`opening-offline`, `App` neutral sync badge + `ularis-hosted-synced` refresh, CSS; tests hostedOfflineBackend 5 + Root +2 + App +1; version 0.37.0 manifests/Cargo/Tauri/locks/CHANGELOG | **v0.37.0 hosted offline cache done; 188 UI/20 + 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS (97.04 KB JS / 8.46 KB CSS gzip; Vite 98.18/8.53 KB); real server offline/reconnect + static + WebView2 smokes axe 0/zero exceptions; portable 17,047,552 bytes SHA `49094d3d...1afe` (22/22), NSIS 6,566,008 bytes SHA `e337f651...1e6`; `clean:debug` 6.73 GB; clean app PID 34480; QR pairing moved last by owner** |
| v0.37.0 hosted offline cache docs commit | `docs: record v0.37.0 hosted offline cache evidence, ADR 0023, and handoff`: new ADR 0023 + review `docs/reviews/2026-12-24-hosted-offline-cache-v0.37-review.md`; moved QR pairing to last in product-research/roadmap; updated README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/roadmap/HANDOFF | **v0.37.0 evidence/review/ADR/current-state docs recorded; QR pairing last; no new dependency/server-route/schema/sync-wire change** |
| v0.36.0 undo/empty polish commit | `feat(ui): show Undo restore feedback and clearer empty hints (v0.36.0)`: `useTaskData` adds `undoBusy`/`restoreNotice` with in-flight guard, 4 s "Task restored." notice timer, failed restore keeps/restarts Undo bar for retry; `DayPanel` renders restored `role="status"` bar (accent-strong 7.58:1, forced-colors border), disables Undo only while restoring, updates Today/day-detail empty copy; CSS + App tests (restore failure/retry, notice replacement, empty hints); version 0.36.0 manifests/Cargo/Tauri/locks/CHANGELOG | **v0.36.0 polish done; 180 UI/19 + 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS (96.58 KB JS / 8.44 KB CSS gzip; Vite 97.67/8.52 KB); Chrome static + release WebView2 smokes axe 0/zero exceptions; portable 17,043,456 bytes SHA `33f1ad2e...489a1` (21/21), NSIS 6,565,019 bytes SHA `862223f7...c7835`; `clean:debug` 8.93 GB; clean app PID 36624; Linux v0.24.0** |
| v0.36.0 undo/empty docs commit | `docs: record v0.36.0 Undo restore feedback evidence, review, and handoff`: new `docs/reviews/2026-12-24-undo-restore-feedback-v0.36-review.md`; updated README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/roadmap/HANDOFF | **v0.36.0 evidence/review/current-state docs recorded; no schema/dependency change; remaining limits unchanged** |
| v0.35.0 simplification check commit | `refactor: simplify offline backends and lazy-load demo transport (v0.35.0)`: new shared `apps/ui/src/data/backendHelpers.ts` (validation, ISO weekday/routine formulas, `toDayNote`/`toRoutine`) used by `demoBackend.ts` (-208) and `browserLocalBackend.ts` (-202); demo reuses `sortTasks` and validates notes like core; `backend.ts` adds `shouldUseDemoBackend()`, `Root.tsx` lazy-imports demo for Vite dev/`?demo=1` with `opening-demo`/`demo-error` retry gate, `App` requires backend prop; `Root.test.tsx` +2 lazy-demo tests; dead `Routine::is_daily` removed; internal-only helpers private; `SettingsMenuItem` dedup; stale schema-v4 comments corrected to v5; version 0.35.0 manifests/Cargo/Tauri/locks/CHANGELOG | **v0.35.0 simplification/lazy demo done; 178 UI/19 + 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS (96.36 KB JS / 8.40 KB CSS gzip; Vite 97.47/8.48 KB; 3.64 KB JS headroom); Chrome static smoke `?demo=1`/`?local=1` lazy chunks/axe 0/offline/v5 backup + WebView2 smoke (no offline chunks, task/v5 export, Settings menu, axe 0, relaunch persistence) zero exceptions; portable 17,043,456 bytes SHA `0d4c4a3d...c59fd29` (21/21), NSIS 6,564,843 bytes SHA `ae45033b...0450188`; `clean:debug` 8.97 GB; clean app PID 4492; Linux v0.24.0** |
| v0.35.0 simplification docs commit | `docs: record v0.35.0 simplification pass evidence, review, and handoff`: new `docs/reviews/2026-12-24-simplification-pass-v0.35-review.md`; updated README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/roadmap/HANDOFF (test/bundle counts, lazy demo gate, backendHelpers, no-dead-CSS audit, limits) | **v0.35.0 evidence/review/current-state docs recorded; no feature/schema/dependency change; remaining limits unchanged** |
| v0.34.0 Always on top docs commit | `docs: record v0.34.0 desktop Always on top evidence, ADR 0022, and handoff`: new `docs/decisions/0022-desktop-always-on-top-toggle.md` + `docs/reviews/2026-12-24-desktop-always-on-top-v0.34-review.md`; updated README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/roadmap/HANDOFF/portable README | **Per-slice evidence documented; tray/reminders/global quick-add hotkey and previous human Disability/Linux/clean-VM/Node 22/signing/sync/v1 limits open** |
| v0.33.0 waiting-on metadata commit | `feat: add waiting-on task metadata and schema v5 compatibility (v0.33.0)`: migration 0005 `tasks.waiting_on` + validation (trim/120); `Task`/`SyncTask` `waitingOn`, `SYNC_SCHEMA_VERSION = 5`, v4→v5 restore/merge upgrade + atomic rejection; server/Tauri update field; `backup-v4.json` kept + `backup-v5.json` + `backup_compat.rs` 4; UI types/adapters/demo/browser-local schema-v5 + v4 upgrade; DayPanel inline Waiting on input/open-row chip/filter + styles/forced colors; Markdown/HTML/CSV exports; App/builder/backend/migration tests; version 0.33.0 manifests/Cargo/Tauri/locks/CHANGELOG + portable README | **v0.33.0 waiting-on metadata done; 171 UI/18 + 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS (98.28 KB JS / 8.40 KB CSS gzip; Vite 99.45/8.48 KB); release WebView2 smoke chip/filter/v5 backup export/axe 0/forced colors/zero exceptions; portable 17,038,848 bytes SHA `18b15577...c0da0` (19/19), NSIS 6,565,430 bytes SHA `e6afda02...48212`; `clean:debug` 9.18 GB; clean app PID 13784; Linux v0.24.0; human Disability pass + heatmap target-size decision remain** |
| v0.33.0 waiting-on metadata docs commit | `docs: record v0.33.0 waiting-on metadata evidence, ADR 0021, and handoff`: new `docs/decisions/0021-waiting-on-task-metadata.md` + `docs/reviews/2026-12-23-waiting-on-task-metadata-v0.33-review.md`; updated `docs/backup-compatibility.md` (v5 + v4→v5 conversion/sync-peer note), README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/roadmap/hosting/HANDOFF | **v4/v5 compatibility + evidence documented; remaining human Disability accessibility pass/heatmap 10–24 px owner decision, Linux/clean-VM, Node 22, signing/hosted sync, browser-to-server sync/off-device backups, final v1 tag open** |
| v0.32.0 disability accessibility pass commit | `feat(ui): improve modal focus, forced colors, and touch targets; docs: Disability accessibility pass (v0.32.0)`: new `features/a11y/modalFocus.ts` (focus-in/Tab trap/Escape unless busy/trigger+fallback restore) wired to Backup/Move/Share/Shortcuts/Tags/Phone host/Sync dialogs; forced-colors CSS for heatmap levels/schedule/routine states/focus outlines; quick-add date 24 px, task-title min-height 24 px, checkbox in 24x24 label hit target; conditional `aria-controls`; TagsDialog row labels + group; tests `modalFocus.test.tsx` 4 + `a11y.test.tsx` Backup integration 1 => **168 UI/18 files**; version 0.32.0 manifests/Cargo/Tauri/locks/CHANGELOG; evidence/review follow-up | **v0.32.0 assisted/automated Disability pass done; 168 UI/18 + 77 core + 2 `backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS (97.76 KB JS / 8.24 KB CSS gzip; Vite 98.92/8.31 KB); Chrome static axe 0/AX 384 interactive/0 empty names/reflow 320/reduced-motion/forced-colors capture; WebView2 modal focus/Escape/forced-colors/axe 0/zero exceptions; portable 16,985,600 bytes SHA `41aa4180...3896` (19/19), NSIS 6,556,057 bytes SHA `43a6d4b4...98a2c`; `clean:debug` 6.50 GB; clean app PID 36048; Linux still v0.24.0; human disabled-user/native screen-reader pass + heatmap 2.5.8 decision remain** |
| v0.32.0 disability accessibility pass docs commit | `docs: record v0.32.0 Disability accessibility pass evidence, ADR 0020, and review`: new `docs/disability-accessibility-pass.md`, `docs/decisions/0020-disability-accessibility-pass.md`, `docs/reviews/2026-12-23-disability-accessibility-pass-v0.32-review.md`, `docs/assets/forced-colors-v0.32.png`; updated README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/roadmap/HANDOFF | **Assisted/automated findings/fixes/evidence documented; human disabled-user/native screen-reader/switch/voice/phone pass remains unchecked on roadmap; next backlog options open** |
| v0.31.0 browser-local static PWA commit | `feat(ui): add browser-local IndexedDB backend for static PWA mode (v0.31.0)`: new lazy `apps/ui/src/data/browserLocalBackend.ts` (schema-v4 snapshot in IndexedDB `ularis-browser`, validated import/export, serialized mutation queue/rollback, task/note/routine/summary/year-export/day-tag resolve, `createBrowserLocalBackendWithPersistence` test seam) + `browserMode.ts` preference helpers; `Root.tsx` `?local=1`/`?local=0` + remembered `ularis.storageMode=browser` + unreachable **Use this browser only** gate + lazy import; `BackendMode` adds `browser`; `App.tsx` **Browser only** badge; `BackupDialog` browser copy; tests `browserLocalBackend.test.ts` 7 + `browserMode.test.ts` 1 + Root +3 + App +1 => **163 UI/17 files**; version 0.31.0 manifests/Cargo/Tauri/locks/CHANGELOG; review + docs follow-up | **v0.31.0 browser-local static PWA done; 163 UI/17 + 77 core + 2 `backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS (97.15 KB JS / 7.94 KB CSS gzip; Vite 98.33/8.02 KB); real Chrome static/offline/reload/backup smoke + axe 0; portable 16,981,504 bytes SHA `0020dda2...d3db` (19/19), NSIS 6,553,491 bytes SHA `573ad729...688b`; desktop smoke axe 0; clean app PID 23972; Linux still v0.24.0; Disability accessibility pass added to roadmap/backlog/HANDOFF list** |
| v0.31.0 browser-local static PWA docs commit | `docs: record browser-local static PWA evidence, ADR 0019, and Disability accessibility pass list item`: new `docs/decisions/0019-browser-local-static-pwa.md` + `docs/reviews/2026-12-23-browser-local-static-pwa-v0.31-review.md`; updated README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/roadmap/HANDOFF; roadmap M6 + simple-improvements backlog + product-research add `Disability accessibility pass` (owner-added 2026-12-23, not started) | **Docs/evidence recorded; browser-local static PWA verifies offline/IDB/backup; next choices include Disability accessibility pass, static app hub, reminders/tray/hotkey, waiting-on/delegated-to, Node 22/OpenCode plan, browser-to-server sync** |
| v0.30.0 desktop-memory budget revision docs commit | `docs: record owner desktop idle-memory budget revision (ADR 0018)`: new `docs/decisions/0018-desktop-idle-memory-budget-revision.md` + `docs/reviews/2026-12-23-desktop-memory-budget-revision-review.md`; updated local `deepseek.md` §5 row to ≤350 MB summed process-tree working set / ≤250 MB private commit on Windows 10/11 WebView2 reference; updated performance evidence, README, CHANGELOG follow-up, UX, development, release, maintenance-audit, product-research, roadmap, HANDOFF | **Desktop idle-memory budget revised by owner (ADR 0018): measured v0.30.0 334.3 MB WS / 187.4 MB private commit at 20 s passes (original 120 MB not met); docs/policy only, no code/version/artifact changes; v0.30.0 remains current, clean app PID 12844 running; remaining v1: manual screen-reader/contrast, real Linux desktop memory/compositor/clean-VM, native-mobile vs PWA decision, known-issues list + v1.0.0 tag** |
| v0.30.0 performance/a11y evidence + menu label fix commit | `fix(ui): include visible labels in Settings menu accessible names; docs: M6 performance/a11y evidence (v0.30.0)`: Settings menu accessible names include visible label + metadata with explicit `{' '}` text nodes (Phone access Off / Day tags QR / NFC / Sync Off / Year overview HTML ? print to PDF / Tasks CSV Spreadsheet / Share card SVG / HTML / Backup JSON; unconfigured Sync meta Off), helper functions + App/SyncControls/a11y test updates, new desktop menu accessible-name + axe test; version 0.30.0 manifests/Cargo/Tauri/locks/CHANGELOG; evidence doc + review/docs follow-up | **v0.30.0 evidence + a11y fix done; 151 UI/15 + 77 core + 23 server lib tests; live axe 0 violations; budgets: cold/warm/JS/CSS/RSS/toggle pass, desktop idle memory 334 MB WS / 187 MB private vs 120 MB needs owner decision; portable 16,977,408 bytes / NSIS 6,548,977 bytes; clean app left running PID 12844; Linux still v0.24.0** |
| v0.29.0 server backups commit | `feat(server): add opt-in scheduled JSON backups and recovery guidance (v0.29.0)`: new `crates/server/src/backup.rs` + lib re-exports (`ULARIS_BACKUP_DIR`/interval 24h 1-168/keep 7 1-365 config parsing, immediate+periodic scheduler via tokio time feature, schema-v4 pretty JSON snapshot, private atomic temp+rename, canonical-only pruning, logged retries, `spawn_blocking` export); main wires scheduler + clearer `Database::open` failure message/exit 2; 4 new server tests; workspace tokio `time` feature; version 0.29.0 manifests/Cargo/Tauri/locks/CHANGELOG; docs/hosting.md + ADR 0017/review follow-up | **v0.29.0 server backups + corrupt-DB guidance done; 150 UI/15 + 77 core + 23 server lib tests; portable 16,977,408 bytes / NSIS 6,549,207 bytes; clean app left running PID 32020; Linux still v0.24.0; schema stays v4** |
| v0.28.0 schedule editing commit | `feat: add recurring routine weekday schedule editing (v0.28.0)`: core `Database::set_routine_weekdays` (validate weekdays, reject archived, update existing v4 `weekdays_mask`, soft-delete open occurrences no longer due, keep completed history, materialize today when newly due) + 2 core tests; Tauri `update_routine_schedule`; server `PATCH /api/v1/routines/{id}/schedule` + route test; demo/HTTP adapters + tests; `useRoutineData.updateSchedule`; `ConsistencyBoard` Edit schedule calendar action/inline shared weekday picker/Save/Cancel/Escape/zero-day guard + App Today refresh; App test; version 0.28.0 manifests/Cargo/Tauri/locks/CHANGELOG; portable README Settings/Recurring tasks refresh; docs/ADR 0016/review follow-up | **v0.28.0 schedule editing done; 150 UI/15 files + 77 core unit; initial JS 97.77 KB gzip (2.23 KB Vite / 3.38 KB check headroom); portable/NSIS rebuilt; clean app left running PID 24376; Linux still v0.24.0; schema stays v4** |
| v0.27.0 CSV export commit | `feat(ui): add tasks CSV export (v0.27.0)`: `buildTasksCsv`/`tasksCsvFilename` in lazy builders (stable columns, deterministic ordering, RFC 4180 quoting, spreadsheet formula guards), App Settings -> Tasks CSV handler/menu + scrollable menu CSS, builder CSV + App CSV download tests, version 0.27.0 manifests/Cargo/Tauri/locks/CHANGELOG; docs/artifacts follow-up | **v0.27.0 Tasks CSV done; 148 UI/15 files; initial JS 97.19 KB gzip (2.81 KB Vite / 3.94 KB check headroom); portable/NSIS rebuilt; clean app left running PID 34812; Linux still v0.24.0** |
| v0.26.0 maintenance hardening commit | `chore(maintenance): add backup compatibility fixture, budget/audit/version/release checks (v0.26.0)`: v4 fixture + `backup_compat.rs` + `docs/backup-compatibility.md`; `check-bundle-budget`, `audit-deps`, `bump-version`, `verify-release-artifacts` scripts; `check:ui` bundle gate; `check-version` Cargo.lock validation; `package.json` scripts; version 0.26.0 manifests/Cargo/Tauri/locks/CHANGELOG; docs/tests follow-up | **v0.26.0 maintenance hardening done; 146 UI/15 + 2 core integration tests; check:bundle/audit:deps/release:verify passed; portable/NSIS rebuilt; clean app left running PID 20376; Linux artifacts still v0.24.0** |
| v0.25.0 auto backups/cleanup commit | `feat(desktop): add automatic rolling backups and debug cleanup (v0.25.0)`: desktop `create_rolling_backup`/`backup_status`/`get_backup_status` (launch JSON snapshots, newest 7 canonical files, private perms, same-day refresh, best-effort), `TaskBackend.getBackupStatus` Tauri/HTTP/demo, lazy `BackupDialog` auto status/folder, CSS, desktop helper + App status tests; version 0.25.0 manifests/Cargo/Tauri/locks/CHANGELOG; `scripts/clean-debug.mjs` + `npm run clean:debug`; docs/tests follow-up | **v0.25.0 rolling desktop backups + clean:debug done; 146 UI/15 files + 14 desktop tests; initial JS 97.07 KB gzip; portable/NSIS rebuilt; clean app left running PID 26612; Linux artifacts still v0.24.0** |
| v0.24.0 shortcuts/audit commit | `feat(ui): add keyboard shortcuts and lazy shortcut sheet (v0.24.0)`: App global keydown handler (`N` Today+focus quick-add, `T` Today, `1`/`2` tabs, `?` sheet, `Esc` close; guards inputs/dialogs/menu), lazy `ShortcutsDialog`, Settings -> Shortcuts, CSS, App shortcut test; version 0.24.0; `docs/maintenance-audit.md` + `CONTRIBUTING.md`; docs/artifacts follow-up | **v0.24.0 shortcuts + maintenance audit done; 145 UI/15 files; initial JS 97.03 KB gzip; portable/shortcut rebuilt; clean app left running PID 30564** |
| v0.23.0 backup restore commit | `feat: add portable JSON backup and restore (v0.23.0)`: core `Database::restore_sync_snapshot` + test, server `GET`/`PUT /api/v1/backup` + test, desktop `export_backup`/`import_backup`, `TaskBackend.exportBackup`/`importBackup` (Tauri/HTTP/demo), lazy `BackupDialog` (`Settings -> Backup`) + App refresh, `httpBackend` backup test + App dialog test; version 0.23.0 manifests/Cargo/Tauri/locks/CHANGELOG; artifacts/docs follow-up | **v0.23.0 backup/restore done; 144 UI/15 files + 75 core + 18 server lib; initial JS 96.71 KB gzip; portable + desktop shortcut updated; backlog remaining/static hub/OpenCode future** |
| v0.22.0 task notes commit | `feat(ui): add task notes editor and lazy-load export builders (v0.22.0)`: `DayPanel` inline edit form title + optional multi-line Task notes (4,000 chars, Escape cancels), `useTaskData.updateTaskDetails` save/clear with rollback, lazy dynamic `import('./features/export/builders')` in task/day/year export handlers, App notes test; version 0.22.0 across manifests/Cargo/Tauri/locks/CHANGELOG; docs/artifacts follow-up commit adds review/README/architecture/development/roadmap/HANDOFF/install/release evidence | **v0.22.0 task notes + lazy exports done; 142 UI/15 files; initial JS 96.46 KB gzip; backlog remaining/static hub/OpenCode future** |
| v0.21.0 share card commit | `feat(ui): add privacy-safe share progress card (v0.21.0)`: lazy `ShareCardDialog` + pure `shareCard.ts` SVG/standalone HTML builder, Settings -> Share card menu item + CSS, 5 builder tests + App dialog/download test; version 0.21.0 across manifests/Cargo/Tauri/locks/CHANGELOG; docs roadmap future backlog (OpenCode agent plan/simple improvements/static hub), product-research Todoist drawbacks/launch playbook, architecture/development/review/HANDOFF; full `npm run check` exit 0 (141 UI/15 files, build 99.73 KB gzip JS + 3.86 KB lazy ShareCardDialog) | **v0.21.0 share card done; future backlog approved; M5 real-display/clean-VM + M6 remain** |
| M4.5 phase 1 docs commit | ADR 0015 (owner decisions/recommendation why in Ularis, unique-ID QR/NFC mappings, sync v4, past-day completion, lazy Tags/QR sheet, hardware recommendation, limits), physical-tags review + security audit review (findings/fixes/residual risks), roadmap v0.15/M4.5 In progress/approval log, README/ARCHITECTURE/UX/development/hosting/verify-ularis skill/HANDOFF, refreshed Large/Compact screenshots with Tags+Sync footer; deploy HSTS templates; final clean release PID 32424 left running | **M4.5 phase 1 done; phase 2 hardware/station/NFC write/transfer + remaining M5 Linux/CI + M6 pending** |
| `e45f014` | `feat(ui): consolidate secondary actions into header Settings dropdown and clean footer legends` (v0.16): accessible Settings pill/menu (Arrow/Home/End/Escape/outside click/first-item focus), desktop Phone access/Day tags/Sync/Year overview items (browser/PWA Year overview only), removed footer action pills + header Phone pill, legend-only footer, updated App/SyncControls tests, released rebuilt/re-verified |
| v0.16 Settings docs commit | README/ARCHITECTURE/UX/development/roadmap v0.16/HANDOFF/verify-ularis skill + ADR 0014/0015 amendment notes + refreshed Large/Compact screenshots (Settings header, clean footer) + package README Settings instructions; final clean release PID 34448 left running from empty schema-v4 DB | **v0.16 Settings menu done; plan continues M4.5 phase 2 hardware/station/NFC write/transfer + M5/M6** |
| `9a405c0` | `feat(core): add one-off task transfer between days with server route` (M4.5 phase 2): `Database::transfer_task` preserves title/notes/completion/created, bumps `updated_at`, same-date no-op, rejects routine occurrences validation, heatmap summaries follow new date, NotFound unknown; core test; authenticated `POST /api/v1/tasks/{id}/transfer {taskDate}` route + integration test (old/new day lists, routine 400, bad date 400) |
| `8069eee` | `feat(ui): add Move task dialog and row arrows for one-off tasks` (M4.5 phase 2): desktop `transfer_task` command + shared backend `transferTask` (Tauri/HTTP/demo); compact Move arrow on one-off Today/past rows (hidden for routine/future read-only); lazy `MoveTaskDialog` (date min today, defaults, inline errors, busy, Move task/Close); App refresh of today/past lists + heatmap; App move test; styles; portable README; release rebuilt/re-verified |
| v0.17 transfer docs commit | ADR 0015 status/task-transfer amendment + review `docs/reviews/2026-12-20-task-transfer-review.md` + roadmap v0.17/approval log/status/M4.5 remaining + README/ARCHITECTURE/UX/development/HANDOFF/verify-ularis skill; final clean release PID 33400 left running from empty schema-v4 DB | **M4.5 phase 1 + one-off transfer done; remaining station helper/NFC write/physical hardware tests + M5/M6 pending** |
| `0553784` | `chore(release): align version 0.18.0 and add version check, checksums, and installer/Linux scripts` (v0.18 M5): root single-source version 0.18.0 across npm workspaces/package-lock/Cargo workspace/Cargo.lock/Tauri config, `scripts/check-version.mjs` (`npm run version:check` first in `npm run check`, checks member `version.workspace = true`), `CHANGELOG.md`, portable script version/README/integrity + `release/Ularis/SHA256SUMS.txt`, `package:windows:installer` (NSIS) and `package:linux` (`.deb`/AppImage) scripts; clean rebuild verified PID 33560 |
| `c9916da` | `ci: add dependency audits, version check, and tag release workflow for Windows/Linux artifacts` (v0.18): `ci.yml` version step + `security` job (npm production audit + `cargo install cargo-audit --locked` + `cargo audit`); new `release.yml` tag/manual workflow (tag vs manifest check, full `npm run check`, Windows portable zip/NSIS + checksums, Linux `.deb`/AppImage + checksums as workflow artifacts; read-only permissions); YAML parsed, **not yet run on GitHub** |
| v0.18 release docs commit | M4.5 hardware deferral (roadmap/ADR 0015/README/HANDOFF/skill), `docs/name-research.md` (Tabular taken; Fernwins/Plotfern/Yeargrove/Tallyear checked) + review `docs/reviews/2026-12-20-release-versioning-review.md` + `docs/release.md` + roadmap v0.18/approval log/status + ARCHITECTURE/UX/development/hosting/README/verify-ularis skill/HANDOFF; final clean v0.18 release PID 33560 left running | **v0.18 release engineering done; M4.5 hardware deferred pending owner funds; M5 Linux/CI runs + installer clean-profile verification + name/license decisions remain; M6 pending** |
| `6e30050` | `docs: record name research, Ularis rename plan, and owner decisions` (v0.19.0 planning): `docs/name-research.md` (Tabularis taken; Ularis + derived candidates), `docs/rename-plan.md` (safe migrations, inventory, staged commits, rollback) | Planned rename |
| `9a679bb` | `refactor: rename app, packages, crates, binary, UI/PWA, and release tooling to Ularis` (v0.19.0 content): `@ularis/*` npm workspaces, `ularis-*` crates, `ularis-desktop`/`Ularis.exe`, Tauri `com.ularis.desktop`, UI/PWA titles/strings, release/CI/deploy names, safe legacy data/env/DB/localStorage migrations, version 0.19.0 | Ularis content rename |
| `6b6e292` | `docs: rename documentation, skill, and handoff to Ularis` (v0.19.0): all `docs/*`, README, `CHANGELOG.md`, deploy templates, `docs/skills.md`, `.opencode/skills/verify-ularis/SKILL.md` renamed to Ularis; legacy notes retained | Ularis docs/skill rename |
| `ff98f26` | `docs: refresh Ularis screenshots and record v0.19 directory refactor, release, and handoff` (v0.19.0): all 7 `docs/assets/*.png` recaptured with Ularis brand, folder refactor `Desktop\Tabular` -> `Desktop\Ularis` evidence, release/NSIS/legacy-migration runtime, review `2026-12-21-tabular-to-ularis-rename-review.md`, handoff/roadmap/skill; first push to GitHub CI run `50737516433` success | **v0.19.0 rename done; M4.5 hardware deferred; M5 Linux/CI runs + NSIS verification + M6 pending** |
| `0e27bd1` | `chore(release): adopt MIT license and complete NSIS installer configuration (v0.20.0)` (v0.20.0 code/config): root `LICENSE` (MIT, Copyright (c) 2026 Ularis contributors), `license`/`repository`/`homepage`/`bugs` metadata in root + workspace `package.json`, Cargo workspace/member crates, Tauri bundle (`publisher: Ularis`, GitHub homepage, `licenseFile`); `scripts/check-version.mjs` verifies MIT + `LICENSE`; explicit Tauri NSIS/Windows config (`installMode: currentUser`, English/no selector, `installerIcon: icons/icon.ico`, `embedBootstrapper` silent WebView2, license page); version bumped to 0.20.0. CI run `50739122430` failed `Verify version metadata` because the `CHANGELOG.md` 0.20.0 heading lived in the following docs commit | v0.20.0 code commit |
| `2bb701d` | `docs: record green CI run for v0.20.0 release docs commit` (docs-only): recorded `d0a7ffc` green run; its own CI run `50740175465` failed UI checks on a race in the Move-task test (past-day panel asserted before refresh) — fixed next commit | CI exposed UI test race |
| `8dbe5f0` | `test(ui): await past-day panel refresh in Move task test` (test-only): wrap past-day `listTasks` check and `queryByText('Move me')` absence in `waitFor` so the test waits for `refreshPastDay()` after transfer; local full `npm run check` exit 0 (136 UI/14 files + Rust tests; build hashes unchanged); CI run `50740650843` UI checks + Dependency audits succeeded, Rust checks failed `merge_syncs_day_tags_assignments_and_tombstones` (same-ms timestamp tie; fixed in `40e7459`) | UI flake fixed; Rust CI flake diagnosed/fixed |
| `d4ef367` | `docs: record final green CI run on main` (docs-only): CI run `50741550703` UI checks + Dependency audits succeeded, Rust checks failed the same `merge_syncs_day_tags_assignments_and_tombstones` assertion (`left Some(2026-12-20)` vs `right Some(2026-12-21)` at `sync_repo.rs:540`) — exposed by create+reassign within the same millisecond | CI exposed Rust test same-ms tie |
| `40e7459` | `test(core): ensure day-tag sync merge test update is strictly newer` (test-only): sleep 3 ms past timestamp ms truncation before device B reassigns tag so strictly newer `updated_at` wins instead of equal-ms label tiebreak; local `npm run check:rust` exit 0 (fmt/clippy/74 core+13 desktop+17 server lib+1 server main+3 doctests); CI run `https://github.com/OopsieLazy/ularis/actions/runs/50742027430` completed **success** (UI checks, Rust checks, Dependency audits) | **All CI green on 40e7459** |
| `d0a7ffc` | `docs: record v0.20.0 MIT license, NSIS verification, GitHub CI, and handoff` (v0.20.0 release docs): `CHANGELOG.md` 0.20.0 + MIT/GitHub/owner-decision notes, README (source/license/CI/version 0.20.0/review link), `docs/name-research.md` (no trademark/nottco/MIT), `docs/release.md` (NSIS config + verified install/upgrade/uninstall + GitHub CI status), `docs/roadmap.md` (v0.20 approval log/status/M5 + M6), `docs/development.md` (v0.20 evidence/hashes/CI), `docs/ARCHITECTURE.md`, `.opencode/skills/verify-ularis/SKILL.md` (v0.20 expectations), `docs/HANDOFF.md`, review `docs/reviews/2026-12-21-nsis-license-release-review.md`; rebuilt portable 16,790,016 bytes + NSIS 6,503,681 bytes; final clean release PID 22976; fixes code-only commit CI version check; CI run `https://github.com/OopsieLazy/ularis/actions/runs/50739888344` completed **success** (UI checks, Rust checks, Dependency audits), later CI-exposed test flakes fixed in `8dbe5f0` (Move-task UI race) + `40e7459` (day-tag sync merge same-ms tie) with final green run `https://github.com/OopsieLazy/ularis/actions/runs/50742027430` on `40e7459` | **v0.20.0 MIT license + NSIS verification done; GitHub CI green on main; M5 Linux/release-workflow tag run + M6 remain; M4.5 hardware deferred** |
| v0.11 implementation + docs commits | M3.8 exports (`features/export` builders/download, App task/day/year controls, core YearExport + `get_year_export`, desktop command, HTTP `GET /api/v1/export?year=`, demo/HTTP parity, 125 UI tests/12 files + 67 core + 6 desktop + 14 server + 3 doctests; actual Tauri download verified), unique `/ularis/` path support (Vite relative base, relative index/manifest/SW scope, `apiBaseForBaseUri`, `deploy/` templates, path-proxy runtime verified), `npm run package:windows` portable `release/Ularis` + README + shortcut `.cmd` + Desktop `Ularis.lnk` (release build/exe verified, final clean PID 7372), ADR 0010 updated + 0011/0012 + review + roadmap v0.11/M3.8 Done/M5 In progress + docs/skill/handoff + refreshed screenshots | **M3.8 Done; M5 In progress (Windows portable done); M4 Sync + M6 remaining (ADR 0014)** |

### `ularis-core` (Rust) - working (94 unit tests + 8 `backup_compat` integration + 3 doctests)

- **Adaptive heat scale** (`crates/core/src/heatmap.rs`):
  `HEAT_BASELINE_PEAK = 8`, `heat_scale(year_peak) = max(peak, 8)`,
  `heat_level_for(completed, year_peak)` with integer 25/50/75% bands
  (≥75%→4, ≥50%→3, ≥25%→2, any >0→1; 0→0). Floor 8 preserves the original
  fixed thresholds for years with peak ≤8. `list_day_summaries(year)` computes
  the year's peak, returns adaptive `heatLevel` per day, groups by `task_date`,
  and omits quiet days (UI fills zero squares); corrupt data → `CorruptData`.
- **Tasks** (`task_repo.rs`): create (UUIDv7, ms-truncated UTC, trimmed 1–200
  title validation), pure `list_tasks(date)` oldest-first
  (`created_at ASC, id ASC`), transactional toggle, update (title + optional
  notes; `None` preserves notes), **one-off transfer** (`transfer_task(id,
  new_date)` preserves title/notes/completion/created, same-date no-op, rejects
  routine occurrences with validation, bumps `updated_at`; heatmap summaries
  follow new date), soft delete, restore, optional task notes ≤4,000 chars.
  `Task` includes `routine_id: Option<Uuid>`.
- **Daily notes** (`day_note_repo.rs` + `domain/day_note.rs`):
  `get_day_note(date) -> Option<DayNote>`; `save_day_note(date, body)` validates
  ≤10,000 chars, preserves non-empty formatting, clears blank bodies by wiping
  `body` + soft-delete tombstone returning `None`, and revives the same row
  (keeping `created_at`) on save; clearing a never-saved day creates no row.
- **Routines** (`domain/routine.rs`, `storage/routine_repo.rs`, migrations
  `0002_routines_and_task_links.sql` + `0003_routine_weekdays.sql`):
  - `Routine { id, title, start_date, archived_on, weekdays: Vec<u8>, timestamps }`
    recurring definitions; `weekdays` is ISO 1–7 (Mon–Sun) sorted/unique, all
    seven = daily; stored as `weekdays_mask` bit0=Mon..bit6=Sun default 127,
    CHECK 1..127. Helpers `weekdays_to_mask`/`weekdays_from_mask`/
    `mask_contains_date`; `Routine.is_scheduled_on(date)` = span && weekday.
    `tasks.routine_id` links occurrences; partial unique index
    `(routine_id, task_date)` prevents duplicate active occurrences.
  - `create_routine(title, start_date)` (all-days wrapper) and
    `create_routine_with_weekdays(title, start_date, &[u8])` validate title/
    weekdays, insert routine + materialize start day if scheduled atomically.
    `rename_routine(id, title)` updates routine and every non-deleted occurrence
    transactionally. `archive_routine(id, on_date)` rejects before start, is
    idempotent if already archived, sets exclusive `archived_on = on_date`,
    soft-deletes open occurrences on/after `on_date`, preserves completed
    history; archive is permanent (no unarchive).
  - `materialize_routine_tasks(date)` idempotently inserts open task rows for
    scheduled routines (`start_date <= date < archived_on`; NULL active) **whose
    weekdays_mask includes the date's weekday**. `list_day_tasks(date)` =
    materialize + pure `list_tasks(date)` (desktop command and HTTP
    `GET /tasks?date=` use this; one-off tasks may target any `task_date`
    including future days); `list_routines()`; `list_routine_heatmaps(year,
    today)`; `get_routine_heatmap(id, year, today)` returns every day of the
    year (`scheduled`, `completed`) + `RoutineStats { scheduledDays,
    completedDays, consistencyPercent, currentStreak, bestStreak,
    last30ScheduledDays, last30CompletedDays }`.
  - Stats definitions (weekday-aware): scheduled days count only selected
    weekdays in span start..cutoff (`archived_on - 1` if archived, else today);
    completed = scheduled days with non-deleted completed occurrence; percent
    rounded half-up; current streak walks consecutive **scheduled occurrences**
    skipping off days with today grace only when today is scheduled and open
    (archived = 0); best streak uses immediate previous scheduled date; rolling
    30-day window counts scheduled occurrences. Tests cover Mon/Wed/Fri
    partial/completed flow + validation.
- **Shared codec** (`storage/codec.rs`): `YYYY-MM-DD` dates, UTC RFC 3339 with
  ms precision (`now_utc()` truncated); used by task/note/routine repos.
- **Validation** (`validation.rs`): shared title (trim 1–200), task notes
  ≤4,000, daily note ≤10,000 (`DAY_NOTE_MAX_CHARS`).
- Errors: `Database`, `Migration`, `UnsupportedSchema`, `Validation`, `NotFound`,
  `CorruptData`. SQLite bundled; migrations 0001 + 0002 + 0003 + 0004 (schema v4 with `day_tags`);
  file-backed persistence tests for tasks, notes, routines.

### `ularis-desktop` (Tauri 2) - working (14 unit tests)

- **Frameless transparent rounded card widget (M3.6, ADR 0008 amended):**
  `tauri.conf.json` main window `decorations:false`, `transparent:true`,
  `shadow:false`, logical **1164 × 444** default (Large + Day panel open),
  **844 × 328** compact/panel-hidden, min **384 × 324**. Constants in `lib.rs`:
  `WINDOW_WITH_PANEL = (1164.0, 444.0)`, `WINDOW_COMPACT = (844.0, 328.0)` —
  keep in sync with config and CSS `--widget-margin` (12 px) plus the desktop
  card's browser-rhythm padding/gap (14/18/18 px, 12 px). The card is
  1140 × 420 / 820 × 304, i.e. exactly the approved working geometry with only
  the 12 px transparent shadow margin around it (header 36, main 1104 × 340 /
  784 × 224; min content 360 × 300). No separate titlebar/title rail or notch
  cutouts.
- **Capabilities:** `capabilities/default.json` grants `core:default` plus five
  narrow window actions for the header window controls/resize handles:
  `core:window:allow-start-dragging`, `allow-start-resize-dragging`,
  `allow-minimize`, `allow-toggle-maximize`, `allow-close`. No fs/shell/network/
  plugin permissions; no new Rust commands; CSP unchanged. The debug exe still
  owns a visible console window as well as the `Tauri Window` class main window.
- **Commands unchanged but sizing/scheduling updated:** `list_tasks` (calls
  `Database::list_day_tasks` so scheduled occurrences materialize), `create_task`
  (any `task_date`, including future one-offs), `update_task`, `toggle_task`,
  `transfer_task` (M4.5 phase 2 one-off move; preserves notes/completion/
  created, rejects routine occurrences), `delete_task`, `restore_task`,
  `list_day_summaries`, `get_day_note`,
  `save_day_note`, `list_routine_heatmaps`, `create_routine` (optional
  `weekdays: Option<Vec<u8>>` -> `create_routine_with_weekdays` when present,
  daily otherwise), `rename_routine`, `archive_routine`, `set_task_panel_open`
  (sizes widget window 1164×444 open / 844×328 closed). Thin wrappers over core;
  sanitised `CommandError`. No new commands/permissions. Window controls are
  handled in UI via `@tauri-apps/api/window` through the permissions above
  (`DesktopWindowControls`/`desktopWindow.ts`).
- **Custom chrome behavior:** native title bar removed; transparent body shows
  desktop only through rounded 22 px corners. The existing app header is the
  title/drag row: it carries `data-tauri-drag-region="deep"` only in desktop
  shell (brand/empty area drags + double-click maximizes via built-in Tauri
  handler, whose clickable-tag guard keeps header buttons working; brand gets a
  grab cursor, header text non-selectable). `DesktopWindowControls` renders a
  bordered pill group matching `.year-nav` at the end of `.header-actions` with
  three 26 px circular `.icon-button`-matching buttons — Minimize, Maximize↔
  Restore, Close (danger hover) — so the existing buttons shift left on the same
  line. 8 decorative pointer-only resize handles (4 px edges / 8 px corners)
  call `startResizeDragging`, hidden when maximized; card keeps rounded paper
  background/inset ring box-shadow/inset 5 px hairline `::after`/CSS drop shadow
  and removes margins/radius/ring/hairline/shadow when maximized (edge-to-edge
  work area). No mask/titlebar/drag-zone/notch CSS or markup. Browser/PWA never
  renders these wrappers/classes/controls/drag attr (Tauri only when
  `backend.mode === 'local'`).
- **Layout persistence (M3.6, ADR 0007):** UI localStorage `ularis.layout`
  stores `{heatmapSize, panelOpen}` in the WebView2 profile; on relaunch Compact
  or panel-hidden asks the shell for `set_task_panel_open(false)` once after
  mount; Large + panel-open relies on the launch default (no extra IPC).

### `apps/ui` (React 19 + TS 6 + Vite 8) - working (215 tests across 22 files)

- **Accessibility quick pass (v0.38.0, ADR 0024):** targets 24 px (weekday,
  Undo, routine confirm), completed-title muted contrast, focus returns in
  DayPanel/ConsistencyBoard/modalFocus (`data-autofocus` trigger capture),
  Root gate role=status/autofocus/describedby, Always on top
  menuitemcheckbox + aria-checked, Share preview role=img, quick-add polite
  announcement. Tests: new `focusReturn.test.tsx` 5 + modalFocus +1 + Root +1.
- **Hosted offline cache + offline PWA writes (v0.37.0, ADR 0023):**
  `data/hostedOfflineBackend.ts` (lazy) wraps the browser snapshot engine in
  IndexedDB `ularis-hosted-cache`: local-first mutations, 350 ms debounced
  `POST /api/v1/sync` merge with version/lock edit guard, online/focus/
  visibility retry, status hooks, online-only backup restore; `Root` initial
  sync + direct-HTTP fallback + `ularis.hostedCache=ready` offline reopen;
  `App` neutral sync badge + `ularis-hosted-synced` refresh. Tests:
  `hostedOfflineBackend.test.ts` 5 + Root +2 + App +1.
- **Undo restore feedback + clearer empty hints (v0.36.0, simple-improvement
  #4):** `useTaskData` adds `undoBusy`/`restoreNotice`: successful Undo shows
  a 4 s "Task restored." `role="status"` notice; failed restore keeps/restarts
  the 6 s Undo bar with the sanitized error alert for retry; `DayPanel` disables
  Undo only while restoring, renders the restored bar (7.58:1, forced-colors
  border), and updates Today/day-detail empty copy. Tests cover failure/retry,
  notice replacement, and empty hints (180 UI/19).
- **Offline helper sharing + lazy demo (v0.35.0, no ADR):** `data/backendHelpers.ts`
  holds shared validation, ISO weekday/routine formulas, and
  `toDayNote`/`toRoutine` for `demoBackend.ts` and `browserLocalBackend.ts`;
  `Root.tsx` lazy-imports `demoBackend` for Vite dev/`?demo=1`
  (`opening-demo`/`demo-error` retry gate) and `App.tsx` requires a `backend`
  prop; `Root.test.tsx` (10 tests) includes lazy demo success + failure/retry;
  dead `Routine::is_daily` removed and CSS audit found no dead selectors/vars.
- **Waiting on / delegated to metadata (v0.33.0, ADR 0021):** `Task`/`UpdateTaskInput`
  carry `waitingOn` (trimmed ≤120 chars; `TASK_WAITING_ON_MAX_CHARS`); all
  adapters (Tauri/HTTP/demo/browser-local) and `useTaskData.updateTaskDetails`
  round-trip it, with optional omitted-field semantics (empty string clears).
  `DayPanel` adds the inline **Waiting on** input, open-row **Waiting on …**
  chip, and `Waiting on others (N)` filter (`aria-pressed`, resets via
  `waitingOnlyDate` on day switch); forced-colors styles in `styles.css`.
  Exports include Markdown lines/tag/escaped HTML/CSV trailing `waiting_on`;
  tests in `App.test.tsx` (edit/chip/filter/complete), `builders.test.ts`,
  `browserLocalBackend.test.ts` (v4 store upgrade + v5 fixture/validation),
  and adapters. Evidence ADR 0021 + review.
- **Desktop Always on top pin (v0.34.0, ADR 0022):** App shows a desktop-only
  Settings menu item `Always on top Off/On` (accessible name matches visible
  label + meta; menu stays open so state/focus remain visible; `aria-disabled`
  while busy). `data/desktopWindow.ts setDesktopAlwaysOnTop` calls Tauri
  `setAlwaysOnTop` then `isAlwaysOnTop` and returns the applied boolean or
  `null` outside Tauri/failure; `features/window/alwaysOnTopPreference.ts`
  persists `ularis.alwaysOnTop` in localStorage (default Off, blocked-storage
  safe). App restores only saved true on launch, reverts Off/clears on refusal,
  and updates state+storage only on applied results. Tests:
  `alwaysOnTopPreference.test.ts` (3), App restore/toggle + refusal tests (2),
  updated shell/a11y menu assertions. Evidence ADR 0022 + review.
- **Accessibility/modal focus (v0.32.0, ADR 0020):** `features/a11y/modalFocus.ts`
  exports `useModalFocus`: focus into dialog, Tab/Shift+Tab trap, Escape close
  unless busy, trigger/fallback focus restore. Wired to Backup, MoveTask,
  ShareCard, Shortcuts, Tags, Phone host and Sync dialogs; forced-colors CSS
  lives at the end of `styles.css`; 24 px non-heatmap targets. Evidence
  `docs/disability-accessibility-pass.md`.
- **Backend boundary (`src/data/`):**
  - `types.ts`: `Task`, `DaySummary`, `DayNote`, `Routine` (weekdays ISO 1-7),
    `RoutineDay`, `RoutineStats`, `RoutineHeatmap`, `YearExport`, `DayTag`,
    `BackupStatus`, `HostedSyncInfo`, `BackendMode = 'local' | 'http' | 'demo' | 'browser'`, and
    `TaskBackend` (tasks incl. transfer, summaries, notes, routines/schedule
    edit, year export, backup import/export/status, day-tag resolve, panel
    toggle); `DAY_NOTE_MAX_CHARS`/`TASK_NOTES_MAX_CHARS`.
  - `backend.ts` runtime selection: Tauri (`__TAURI_INTERNALS__`) ->
    `tauriBackend`; hosted HTTP -> lazy `hostedOfflineBackend.ts` wrapping
    `httpBackend.ts` (same-origin `/api/v1`, bearer token from
    `localStorage['ularis.authToken']` with legacy `tabular.authToken`
    migration) with direct-HTTP fallback; `shouldUseDemoBackend()` detects
    Vite dev/`?demo=1` and `Root.tsx` dynamically imports `demoBackend.ts`
    (plus `browserLocalBackend.ts` for `?local=1`/remembered
    `ularis.storageMode=browser`; unreachable-gate **Use this browser only**;
    `?local=0` clears). Tauri ignores browser preference and never loads demo,
    hosted-offline, or browser-local chunks.
  - `tauriBackend.ts`: IPC adapter including routine/schedule, transfer, tags,
    backup export/import/status, and `setTaskPanelOpen`.
  - `httpBackend.ts`: same-origin `/api/v1` fetch matching server routes;
    Bearer token localStorage helpers; auth probe/check; 401 clears token;
    429/network/non-JSON error mapping; 204 handling. Tests in
    `httpBackend.test.ts`.
  - `backendHelpers.ts` (v0.35.0): shared pure helpers for offline
    adapters (title/notes/waiting-on/day-note validation, ISO weekday and
    routine consistency formulas, `toDayNote`/`toRoutine` projectors).
  - `demoBackend.ts`: lazy-loaded in-memory badged **Demo · not saved** adapter
    mirroring task CRUD/undo, note clear/revive, routine
    materialization/stats/archive/schedule, adaptive summaries and year export;
    shares `backendHelpers.ts` and UI `sortTasks`; tests in `backend.test.ts`.
  - `browserLocalBackend.ts` (v0.31.0, lazy **4.57 KB gzip** + shared 1.10 KB
    `backendHelpers`; schema v5 since v0.33.0): durable browser-local
    `TaskBackend` (mode `browser`) storing one
    canonical schema-v5 JSON snapshot in IndexedDB `ularis-browser` -> `kv` ->
    `snapshot` (saved v4 stores upgrade with empty `waitingOn`); serialized
    mutation queue + draft validation + rollback on failed writes; validated
    `importBackup` (schema/UUID/date/time/weekday/waiting-on/limits/duplicates/
    active-empty-note) and `exportBackup`; task/note/routine schedule/archive/
    stats/year-export/day-tag resolve; `getBackupStatus` returns null;
    `createBrowserLocalBackendWithPersistence` is the test seam. Tests in
    `browserLocalBackend.test.ts` (10).
  - `browserMode.ts`: `?local=1`/`?local=0` override + safe
    `ularis.storageMode=browser` preference + `?demo` detection helpers. Tests (1).
  - `hostedOfflineBackend.ts` (v0.37.0, lazy 4.19 KB raw / 1.68 KB gzip):
    hosted offline cache in `ularis-hosted-cache` IndexedDB; local-first
    TaskBackend mutations, debounced `POST /api/v1/sync` merge, in-flight edit
    guard, retry, status hooks, online-only backup restore. Tests in
    `hostedOfflineBackend.test.ts` (5).
  - `errors.ts`: `BackendError` + user-safe `toBackendError`/`toUserMessage`.
- **Root token gate / lazy demo / hosted cache / browser-local choice (`Root.tsx`,
  `Root.test.tsx` 12 tests):** production HTTP mode probes `/api/v1/health`; if `authRequired`
  and no saved token -> token gate (password input, Unlock disabled when
  empty/busy, inline `role="alert"` on wrong token); saved token validated via
  `/api/v1/auth/check`, cleared/explained if stale; unreachable -> friendly
  card with **Try again** + **Use this browser only** (separate-store warning)
  and browser-local errors show **Try again** + **Use a server instead**.
  Browser-local mount loads the lazy IndexedDB backend and shows the
  **Browser only** badge; token never logged or placed in URLs. Hosted-shaped
  mounts lazy-load `hostedOfflineBackend` after auth (falling back to direct
  HTTP on setup failure) and reopen a saved offline copy when health fails.
- **PWA shell:** `main.tsx` registers `/sw.js` only when production and not
  Tauri; `public/manifest.webmanifest`, `public/sw.js` (precache shell/offline;
  navigations network-first cached shell fallback then `offline.html`; static
  same-origin GET cache-first; never caches `/api/*`, non-GET, cross-origin),
  `public/offline.html`, `public/icons/icon-192.png` + `icon-512.png`;
  `index.html` manifest/theme/apple-touch-icon/description links. With
  browser-local IndexedDB, offline reload serves the cached shell + persisted
  data (verified real Chrome static smoke v0.31.0).
- **App shell (`App.tsx`):**
  - Header: brand, ARIA Overview/Tasks `tablist` (roving tabindex,
    ArrowLeft/Right/Home/End, `aria-controls`, `aria-selected`), optional demo
    badge, year switcher, **Large/Compact** heatmap-size toggle (`role="group"
    aria-label="Heatmap size"`, two `aria-pressed` buttons) and **Today** toggle
    — both only on Overview.
  - **M3.5 sizing state + M3.6 persistence (ADR 0006/0007):**
    `heatmapSize: 'large' | 'compact'` + `panelOpen` are initialized lazily
    from `features/layout/layoutPreference.ts` (`localStorage['ularis.layout']`;
    per-field validated; defaults Large + panel open; safe fallback if corrupt/
    blocked) and saved by effect whenever either changes. `panelVisible =
    panelOpen && heatmapSize === 'large'`. Compact flushes note, resets picked
    date to Today, hides DayPanel, leaves `panelOpen` memory, and requests
    `setTaskPanelOpen(false)` (compact window). Large restores `panelOpen` and
    requests `setTaskPanelOpen(panelOpen)`. Today toggle uses
    `aria-pressed={panelVisible}`; from Compact it calls `openPanel()` which
    switches to Large + panel open + window true. Selecting a heatmap day while
    hidden/Compact also opens in Large. Tasks tab widens (`true`); returning to
    Overview requests `compact ? false : panelOpen`; size/Today toggles hidden
    on Tasks. Size switch sets `autoFocusQuickAdd(false)` so focus stays on the
    header toggle. **On launch**, if stored layout is Compact or panel hidden,
    a mount effect calls `setTaskPanelOpen(false)` once to restore the compact
    window; Large + panel-open makes no extra resize IPC. Selected year/day,
    note editor, and active tab remain session-only.
  - **M3.6 custom desktop frame (ADR 0008 amended):** `isDesktopShell =
    backend.mode === 'local'`; `main.tsx` adds `html.desktop-shell` synchronously
    in Tauri; App toggles that class in an effect, tracks `windowMaximized` via
    `subscribeDesktopWindowMaximized` (onResized/isMaximized), and for desktop
    renders `.desktop-stage` > `.app.app--desktop` containing
    `DesktopResizeHandles` (8 handles, omitted when maximized), then the normal
    `<header class="app-header" data-tauri-drag-region="deep">` (brand left;
    `.header-actions` with tabs/year/Large-Compact/Today and
    `DesktopWindowControls` appended — a labelled `Window controls` pill group
    with Minimize / Maximize↔Restore / Close buttons), then `main`.
    `data-maximized="true"` on stage/card switches CSS to edge-to-edge.
    Browser/PWA/demo renders plain `.app` with no wrappers/controls/drag attr/
    handles/classes.
  - Tabs: Overview = heatmap + optional DayPanel; Tasks = full-width
    ConsistencyBoard. Switching to Tasks flushes note and asks desktop window
    to widen (`setTaskPanelOpen(true)`); returning restores Compact false or
    Large panel state and disables quick-add autofocus (`autoFocusQuickAdd=false`)
    so focus stays on the tab. `useRoutineData` is enabled on both tabs (was
    Tasks-only): Overview uses routine day flags for the secondary schedule
    marker; hook exposes `refresh` and App refreshes after toggling a routine
    occurrence.
  - Adaptive heatmap: merges loaded summaries with live today's completed
    count, computes `yearPeak`, passes to `buildHeatmapWeeks(year, heatmapDays,
    yearPeak)`; footer annual/today stats; legend unchanged. App also builds
    `scheduleByDate` (`Map<date,{scheduled,completed}>`) from routine heatmap
    days + live Today tasks, passes as `scheduleDays` to ContributionHeatmap;
    footer adds `Scheduled` legend mark.
  - Routine mutations call `refreshTasks()` after board reload so Today
    reflects created/renamed/archived occurrences; weekday routines only
    materialize/show on selected days.
  - Existing M2 state preserved: `useToday` midnight rollover,
    `pickedDate`/`viewedYear` follow semantics, note flush on day switch/panel
    hide/year change/tab switch, panel open/close window sizing.
- **Tasks tab (`features/routines/`):**
  - `ConsistencyBoard.tsx`: heading "Recurring tasks", quick-add input + compact
    7-button weekday picker (`role="group" aria-label="Days scheduled"`,
    `aria-pressed`, Mon–Sun all selected default = daily, full weekday labels) +
    "+" ("Add a recurring task to track…"), loading/empty states, two-column
    card grid (single column ≤640/phone). Cards: h3 title + ARCHIVED pill, meta
    line `{Daily|Weekdays|Weekends|Mon, Wed, Fri} · X% all-time
    (completed/scheduled days)` (or `… · no scheduled days yet`), stat boxes
    Last 30 days / Current streak / Best streak, rename/archive icon buttons,
    inline rename input (Enter/Save, Escape cancels, aria "Edit recurring task
    title"), two-step inline archive confirmation (`role="group"`, "Stop
    tracking future days? History stays visible.").
  - `schedule.ts`: pure `WEEKDAY_OPTIONS`, `ALL_WEEKDAYS`, `toggleWeekday`,
    `formatWeekdaySchedule`, `formatWeekdayNames` helpers.
  - `RoutineHeatmap.tsx`: full-year mini grid reusing `buildHeatmapWeeks(year,
    [])` + `monthLabels`; cell states done/done-today/missed/today/future/off
    driven by weekday-aware `scheduled` flags (off days stay transparent);
    native `title` tooltips; single `role="img"` summary label; useEffect
    scrolls to newest weeks as tiny-screen fallback; responsive 4 px/1 px cells
    at ≤640 px fit the year.
  - `useRoutineData.ts`: keyed `{backend, year, today}`, `enabled` guard
    (App passes true on both tabs), create(title, weekdays)/rename/archive call
    backend + reload board before resolving, `refresh` exposed, reports safe
    errors via shared banner.
- **DayPanel / tasks:** today's routine occurrences show small **Routine** badge
  and no per-copy edit/delete buttons (checkbox toggle still works); routine
  title click doesn't enter inline edit; quick-add has compact `Day` date row
  below (`scheduleDate` null follows today, min today, rejects past dates,
  future add shows polite "Task added for <date>." notice and resets date);
  `useTaskData.addTask(title, taskDate = today)` creates with chosen date and
  only inserts into today's list when `taskDate === todayIso`; day detail past
  tasks support completion toggles + Move arrow (future stays read-only);
  `autoFocusQuickAdd` prop controls quick-add autofocus; `useTaskData.refreshTasks`
  added; note autosave/rollover unchanged. **M4.5/v0.16/v0.17:** Settings
  dropdown header menu (desktop Phone access/Day tags/Sync/Year overview;
  browser/PWA Year overview only), lazy TagsDialog/QR sheet/scan parsing,
  `?tag=` deep-link resolution after auth, past-day completion + heatmap
  refresh, compact region refresh, compact footer legends only, and lazy
  `MoveTaskDialog` with Move arrows on one-off Today/past rows (routine/future
  rows hide it; App refreshes today/past lists + heatmap summaries after move;
  dialog validates today/future + changed date, inline errors, busy guard).
- **Heatmap helpers (`heatmap.ts`):** `HEAT_BASELINE_PEAK=8`, `heatScale`,
  adaptive `levelForCompleted(completed, yearPeak=0)`, `buildHeatmapWeeks(year,
  days=[], yearPeak=0)` recomputes levels with explicit peak; comments updated.
  `levelForCompleted` remains TS mirror for demo/optimistic rendering. M3.5
  adds `HeatmapSize`, `HEATMAP_WEEKDAY_RESERVE=32`, `HEATMAP_MIN_CELL=10`,
  `HEATMAP_MAX_CELL=24`, `HeatmapFitMetrics`, pure `fitHeatmapMetrics(
  availableWidth, weekCount)` (gaps 2–6 targeting 22% gap/cell, floor to
  0.01 px, fallback 10/3 below fitted min). M3.7 adds `ScheduleDayInfo`,
  `ScheduleCellState` (`done|partial|missed|open|upcoming`),
  `scheduleCellStateFor(date, info, highlightDate)`.
- **ContributionHeatmap sizing/markers:** accepts `size?: 'large' | 'compact'`
  (default large) and optional `scheduleDays?: ReadonlyMap<string,
  ScheduleDayInfo>`; `useFittedCellMetrics` layout effect measures
  `.heatmap-stage` and follows with guarded ResizeObserver; applies inline
  `--cell`/`--gap` on figure in Large only; `data-size` attr; active-cell
  visibility effect includes fit/size. Schedule marker: cell `data-schedule`
  attr + CSS teal-blue corner dot (solid/half/hollow/faint hollow), extended
  aria label, tooltip schedule line, updated caption; footer legend/schedule
  mark in App. Keyboard model unchanged.
- **Styles (`styles.css`):** new `.view-tabs`/`.view-tab`/`.tab-panel`,
  `.size-toggle`/`.size-toggle-button` (green-tint active via accent-strong on
  #e7f2e9; hidden on Tasks; 36 px coarse), `.consistency-board`/toolbar/add
  form/empty state/routine grid/card/title/archived badge/stats/confirm/
  actions/months/weeks/cell states/badge, `.task-title--routine`,
  `.gate-screen/card/form/input/button/hint/error` token gate; heatmap
  weekday/month font sizes + month height use `clamp()` based on `--cell`
  (default 10 px unchanged). **M3.6 desktop frame block (amended):** CSS vars
  `--widget-margin:12px`, `--widget-radius:22px` (no titlebar/notch vars);
  `html.desktop-shell` transparent body/overflow hidden; `.desktop-stage` 12 px
  transparent padding + CSS drop-shadow filter; `.app.app--desktop` rounded
  22 px paper card with browser-rhythm padding 14/18/18 px + gap 12 px, inset
  sage ring box-shadow, overflow hidden, isolation, and inset 5 px hairline
  `::after` (no mask/notches); header drag affordance under desktop shell
  (brand grab/grabbing cursor, header user-select none); `.window-controls` is
  a bordered pill group matching `.year-nav` (inline-flex, gap 2 px, padding
  3 px, radius 999, surface bg, subtle shadow) and `.window-control` mirrors
  `.icon-button` (26 px circle, muted icon, `#edf3ee` hover, 2 px accent focus
  ring, close soft red danger hover on `#fdf1ef`); maximized state removes
  margins/radius/shadow/inset ring/hairline and handles; desktop shell flex
  overrides for `.app-main`/`.tab-panel`/`.workspace` with main overflow-y auto;
  8 `.desktop-resize-handle--*` edge/corner hit targets. **M3.7 additions:**
  `--schedule-accent:#2f6f8f`; `.heatmap-cell[data-schedule]::after` corner dot
  with state shapes/halo; `.heatmap-footer-legends`/`.heatmap-legend--schedule`/
  `.legend-schedule-mark`; `.quick-add-area`/`.quick-add-schedule`/
  `.quick-add-date-label`/`.quick-add-date`/`.quick-add-date-hint`/
  `.quick-add-notice`; `.routine-add` wraps at 470 px, `.weekday-picker`/
  `.weekday-option[aria-pressed='true']` pills; coarse-pointer sizes for date
  input (36 px/16 px text) and weekday buttons (30×32 px). `.routine-badge`
  copy now "Routine"; mobile/coarse rules otherwise M3.5; tokens/heatmap/
  tooltip/note styles intact.
- **Desktop frame modules:** `src/data/desktopWindow.ts` imports
  `@tauri-apps/api/window` and exposes minimize/toggle-maximize+isMaximized/
  close/startResizeDragging/subscribeDesktopWindowMaximized helpers that no-op
  and catch outside Tauri; `src/features/window/DesktopFrame.tsx` exports
  presentational `DesktopWindowControls` (labelled `Window controls` pill group
  with accessible Minimize/Maximize↔Restore/Close circular icon buttons) and
  `DesktopResizeHandles` (8 aria-hidden divs, only left mousedown, disabled/
  omitted when maximized).
- **Tests (176 across 19 files, v0.34.0):** `heatmap.test.ts`,
  `backend.test.ts` (demo backend incl. weekday routines/reschedule/future/year
  export + waiting-on validation), `httpBackend.test.ts` (incl. `waiting_on`
  PATCH payload), `browserLocalBackend.test.ts` (10: reload persistence, v4
  fixture upgrade/canonical v5 export/exact restore, v5 fixture waiting-on
  import + validation, saved v4 store load/upgrade, invalid backup rejection,
  write-failure rollback, concurrent creates, routine schedule/archive, corrupt
  store/note clear-revive),
  `browserMode.test.ts` (1), `ContributionHeatmap.test.tsx`,
  `layoutPreference.test.ts`, `useDayNote.test.tsx`, `rollover.test.tsx`,
  `DesktopFrame.test.tsx`, `App.test.tsx` (settings menu/accessible name,
  browser-only badge/Backup copy, exports/CSV/backup/share/shortcuts/scanned tag
  deep link/past-day completion/Move dialog, waiting-on edit/chip/filter/
  complete flow, desktop Always on top restore/toggle/refusal),
  `alwaysOnTopPreference.test.ts` (3: default/corrupt, round-trip, blocked
  storage), `modalFocus.test.tsx` (4:
  focus/trap/restore, empty dialog, removed-trigger fallback, busy Escape),
  `a11y.test.tsx` (5 axe scans incl. desktop frame + Settings menu; zero
  violations with color-contrast disabled + Backup modal focus/Escape
  integration), `Root.test.tsx` (8 token gate + browser-local choice),
  `SyncControls.test.tsx`, `TagsDialog.test.tsx`, export builder tests. App
  tests clear `LAYOUT_STORAGE_KEY` after each to isolate persistence. Config
  unchanged from M2 (`@testing-library/user-event`, `axe-core`; testTimeout
  20s; async query timeout 4s).
- **M3.8 exports (ADR 0010, implemented in v0.11):** click-download Markdown/plain-
  text task+day exports, self-contained printable HTML year overview with
  inline heatmap/stats/consistency/day logs, escaping/safe filenames, narrow
  core/backend year data method, no drag-out plugin/PDF dependency yet.

### `ularis-server` (Axum) - working (25 lib tests + 1 main test)

- **State/DB:** `AppState { db: Arc<Mutex<Database>>, auth: AuthState }`.
  Handlers call `with_db` → `tokio::task::spawn_blocking` acquires the std mutex
  and runs the core closure; poisoned lock logged/500; single serialized SQLite
  connection; no pool/WAL in M3 (ADR 0005).
- **Routes under `/api/v1`:** public `GET /health` (`status`, `service`,
  `version`, `authRequired`); protected `GET /auth/check` (`{ok:true}`);
  `GET /tasks?date=` (`list_day_tasks` materializes routines), `POST /tasks`
  (201), `PATCH /tasks/{id}` (omitted/null notes preserves), `DELETE
  /tasks/{id}` (204), `POST /tasks/{id}/toggle`, `POST /tasks/{id}/transfer`
  (`{taskDate}`: moves a one-off task; routine occurrence/invalid date 400
  validation), `POST /tasks/{id}/restore`,
  `GET /days?year=`, `GET /notes/{date}` (note or JSON null), `PUT
  /notes/{date}` `{body}` (blank clears → null), `GET /routines?year=&today=`,
  `POST /routines` `{title,startDate,weekdays?}` (201; weekdays optional ISO
  1–7 array, omitted = daily), `PATCH /routines/{id}`
  `{title}`, `POST /routines/{id}/archive` `{onDate}`. Unknown `/api` routes =
  JSON 404.
- **Auth/security (`lib.rs`, `main.rs`):** `ULARIS_AUTH_TOKEN` trimmed ≥16
  chars or startup config error; loopback without token allowed; **non-loopback
  without token refused before bind with exit code 2**; Bearer auth on every API
  route except `/api/v1/health`; constant-time compare for equal-length bytes
  (early return on length mismatch documented); failure counter 10 per 60 s →
  429 even with valid token, success resets; no token logging; no CORS;
  `reject_cross_origin` requires matching `Origin` host and `Host` header when
  Origin present, else JSON 403 `forbidden` (no-Origin CLI allowed; proxies must
  preserve Host); `ApiJson`/`ApiQuery` map malformed JSON/query/media-type/
  oversized (128 KiB DefaultBodyLimit → 413 `payloadTooLarge`) to JSON errors;
  core validation/notFound mapped via `ApiError`; storage/corruption/migration
  errors logged server-side and replaced with generic 500. `security_headers`
  sets strict CSP (`default-src 'self'; script-src 'self'; style-src 'self'
  'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self';
  manifest-src 'self'; worker-src 'self'; base-uri 'self'; form-action 'self';
  frame-ancestors 'none'`), nosniff, no-referrer, X-Frame-Options DENY,
  Permissions-Policy, and API `Cache-Control: no-store`.
- **Static hosting:** ServeDir `ULARIS_WEB_DIR` with SPA `index.html` 200
  fallback; serves manifest/SW/icons/offline page; API never falls back to HTML.
- **Env:** `ULARIS_BIND` default `127.0.0.1:4173`, `ULARIS_DB_PATH` default
  `ularis.db`, `ULARIS_WEB_DIR` default `apps/ui/dist`, `ULARIS_AUTH_TOKEN`
  optional/required non-loopback, `RUST_LOG` default info. Cargo added
  workspace `chrono` + `uuid` only (`Cargo.lock` updated 2 lines).
- **Tests (12):** health public/auth state; unknown API JSON 404; static SPA
  fallback + security headers; token length/config + constant-time compare;
  protected routes bearer + auth/check + no-store; rate-limit lockout/reset;
  cross-origin Origin/Host guard (evil, missing Host, same-origin, no-Origin);
  task CRUD/toggle/summary/update-preserves-notes/delete/restore flow; validation
  + malformed JSON/query/id/404; oversized JSON body 413; notes save/load/clear;
  routine full HTTP flow (create/materialize/toggle/board stats/rename/archive/
  no future occurrence).

### Docs, screenshots, skills

- New ADRs: `docs/decisions/0004-adaptive-heat-and-routine-consistency.md`,
  `docs/decisions/0005-m3-server-api-auth-pwa.md`,
  `docs/decisions/0006-heatmap-auto-fit-size-toggle.md`,
  `docs/decisions/0007-layout-state-persistence.md` (M3.6 layout memory), and
  `docs/decisions/0008-custom-desktop-widget-frame.md` (M3.6 custom frame,
  amended after owner follow-up with amendment history + final header-
  integrated/no-notch design + revert guidance); `docs/hosting.md` (build, env, token generation, Linux
  systemd unit/hardening, Windows Task Scheduler wrapper, Caddy/nginx HTTPS
  reverse proxy + Tailscale/VPN, phone install steps, backups/restore, upgrades,
  troubleshooting).
- Rewritten/updated for M3.7: `docs/ARCHITECTURE.md` (M3.7 weekday scheduling
  + schedule marker flow, data model 0003, API optional weekdays, desktop
  command, tests 115 / 64+5+13+3, roadmap v0.10/next M3.8/ADR 0011),
  `docs/ux.md` (Recurring tasks + weekday picker, future task `Day` date row,
  Routine badge, schedule marker states/legend/tooltip/aria, contrast row, axe
  note), `docs/development.md` (M3.7 counts/sizes/hashes/evidence, smoke steps
  for date row/weekday picker/schedule markers, migration 0003, weekday/date/
  marker guidance), `docs/roadmap.md` (v0.10 owner decisions, M3.7 Done, M3.8
  Approved next, M4 sync ADR 0011), `README.md`, this handoff, skill.
- New ADRs: `docs/decisions/0009-day-specific-scheduled-tasks-and-heatmap-markers.md`
  (implemented) and `docs/decisions/0010-task-day-export-and-year-overview.md`
  (accepted plan, M3.8 next). M4 sync ADR is now **0011**.
- Senior reviews: earlier `2026-12-18-m3-hosted-pwa-review.md`,
  `2026-12-19-heatmap-sizing-review.md`,
  `2026-12-19-layout-and-widget-frame-review.md`,
  `2026-12-19-frame-header-integration-review.md`, plus new
  `docs/reviews/2026-12-19-day-specific-scheduling-review.md` (M3.7).
- Screenshots (`docs/assets/`, refreshed 2026-12-19 with dynamic local date and
  M3.7 UI):
  - `today-panel.png` — real M3.7 desktop app, seeded throwaway local DB (then
    cleaned), `PrintWindow` capture of `Tauri Window` class (1164 × 444)
    composited over neutral gradient with rounded 22 px clip; shows rounded card,
    logo + centered single-line `Ularis`, header controls, auto-fit adaptive
    heatmap with teal-blue scheduled-routine dots + `Scheduled` legend, Today
    panel with quick-add `Day` date row (Today), 2 completed ROUTINE rows + note
    preview, no demo badge.
  - `compact-heatmap.png` — refreshed M3.7 real desktop Compact capture
    (844 × 328 window; 820 × 304 card) with same frame, 10 px grid, schedule
    dots + legend, seeded data, neutral backdrop composite.
  - `server-overview.png` — built UI served by real debug server at 1140 × 459
    after token unlock, seeded adaptive history 10/5/3 one-off days + routines
    (dynamic local date 2026-12-19); browser/PWA has no desktop window controls/
    frame; shows schedule dots/legend, date row, Routine badge, no demo badge.
  - `tasks-consistency.png` — server UI Tasks tab at 1140 × 459 showing
    "Recurring tasks", compact 7-button weekday picker, Exercise (83% 40/48,
    25/30, 11-day streak) and Read 10 pages (69% 20/29, 20/29, 3-day streaks).
  - `phone-view.png` / `tasks-phone.png` / `token-gate.png` — refreshed hosted
    PWA 360 × 780 Overview/Tasks + token gate from same m3-visual seeded run;
    360 px docs/overview overflow checks pass; no desktop frame.
- `.opencode/skills/verify-ularis/SKILL.md` updated to M3.7 counts/sizes,
  future task date row, weekday picker, schedule marker/legend/aria smoke steps,
  schema v3, WebView2 runtime tip, PrintWindow composite gotcha, clean-launch
  rule. Indexed in `docs/skills.md` (row description unchanged).
- CI workflow still defined only; **not run on GitHub**.

## 2. Verification results (v0.20.0 MIT license + completed NSIS installer + GitHub CI green + v0.19.0 Ularis rename + v0.18 release engineering + v0.17 task transfer + M4.5 phase 1 + security audit + v0.16 Settings menu, 2026-12-21)

Environment (historical v0.20.0 run; Node 22.24.0 / npm 10.9.9 verified v0.39.0): Windows 11, Node 20.20.2, npm 10.8.2, Rust 1.100.1, MSVC Build Tools
2022, WebView2 present, headless Edge via CDP. Local system date is 2026-12-21;
UI tests derive today dynamically, and seeded screenshots use dynamic local
dates. Schema version is 4; package version is 0.19.0.

| Command / check | Result |
| --- | --- |
| `npm run lint` | Pass (0 problems) |
| `npm run typecheck` | Pass (`tsc -b`) |
| `npm run test:ui` | **136 passed** / 14 files (heatmap 21, backend 13, httpBackend 11, ContributionHeatmap 13, layoutPreference 4, useDayNote 8, rollover 6, DesktopFrame 3, App 37, Root 5, axe 4, export builders 5, SyncControls 3, TagsDialog 3); includes v0.19 legacy `tabular.*` localStorage migration tests for token/layout/tag-base; 4 axe scans zero violations with `color-contrast` disabled; harmless jsdom canvas notice printed |
| `npm run build:ui` | Pass; CSS 39.64 KB raw / **7.52 KB gzip** (`index-DvCVP5RG.css`); initial JS 327.70 KB raw / **99.60 KB gzip** (`index-DPxIVI1W.js`) + lazy `MoveTaskDialog` 2.15 KB raw / **1.02 KB gzip** (`MoveTaskDialog-5Gcog_el.js`) and `TagsDialog` 8.07 KB raw / **3.16 KB gzip** (`TagsDialog-DDNJeKqT.js`); HTML 0.99 KB raw / **0.50 KB gzip**; initial 100 KB/20 KB budgets met, only ~0.40 KB initial JS headroom remains — lazy-load/trim future UI or revisit budget with owner |
| `cargo fmt --all --check` | Pass |
| `cargo clippy --workspace --all-targets -- -D warnings` | Pass |
| `cargo test --workspace` | Pass: **74 core + 13 desktop + 17 server lib + 1 server main** unit tests, **3 core doctests** (v0.19 desktop `legacy_working_name_data_is_copied_once_without_touching_source` + server main `env_prefers_new_name_then_legacy_name_then_default`; prior tag/QR/redirect/sync/task-transfer/day-tag tests retained; includes schema v4/CSP assertions) |
| `npm run check` | Passed end-to-end after v0.19.0 rename in renamed root (starts with `npm run version:check` reporting 0.19.0 matches workspaces/Cargo/Tauri/package-lock names+versions/CHANGELOG, then UI → Rust: **136 UI tests/14 files**, **74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests**, lint/typecheck/fmt/clippy clean; captured exit 0 via `cmd /c "npm run check"`). PowerShell pipelines can surface axe's stderr notice as non-zero pipeline status — verify with `cmd /c "npm run check > log 2>&1"` if in doubt |
| Tauri release portable build | `npm run package:windows` exit 0; embedded hashes `index-DvCVP5RG.css`, `index-DPxIVI1W.js` + lazy `MoveTaskDialog-5Gcog_el.js` and `TagsDialog-DDNJeKqT.js`; `release/Ularis/Ularis.exe` **16,789,504 bytes**, Windows FileVersion/ProductVersion **0.19.0**, ProductName/FileDescription `Ularis`, SHA-256 `b91f6e39b4fe6cdaf14228b219f23493993d914ac6723b2015bc6841998b2582` + `web/` PWA assets + README.txt (Version 0.19.0; Settings/Phone/Sync/day tags, Move tasks, Integrity, deferred hardware, legacy-Tabular upgrade notes) + `SHA256SUMS.txt` (14 files, all 14 recomputed/verified; excludes itself) + Create Desktop Shortcut.cmd; Desktop `Ularis.lnk` target verified and old `Tabular.lnk` removed; only `release/Ularis` remains; frameless config + five capability permissions validated, no new JS/network plugin permissions (Rust reqwest + local qrcode only) |
| v0.18 release tooling check | `npm run version:check` reports 0.18.0 matches workspace manifests/Cargo/Tauri/package-lock/CHANGELOG and member Cargo inherits `version.workspace = true`; `node --check` passes for check-version + package scripts; portable checksum verifier recomputed all 14 SHA256SUMS lines ok; `npm run package:windows:installer` exit 0 producing `target/release/bundle/nsis/Ularis_0.18.0_x64-setup.exe` **4,599,566 bytes** SHA-256 `45736a06abb07e415137c2802fc75b4e496ae6a9d4846998cb2574bd3293b479` (unsigned; install/upgrade/uninstall NOT performed); `npm audit --omit=dev --audit-level=high` reports 0 vulnerabilities; `.github/workflows/ci.yml` + `release.yml` parse with Python `yaml.safe_load`; **CI/release workflows not run on GitHub, Linux `.deb`/AppImage not built, `cargo audit` not run locally**. Portable README describes deferred hardware path + integrity commands. Clean launch from empty schema-v4 DB PID 33560 (61,440 bytes, no sync-settings/phone token/tag base). |
| M3.8 export/declarative check | Core `YearExport`/`get_year_export` tests + HTTP `/api/v1/export?year=2026` test (tasks+notes, no-store, invalid year 400); 125 UI tests incl. builders escaping/filenames/download, App task/day/year export clicks incl. note flush; real release Tauri CDP verified export buttons/footer fit Large 1164×444 (footer 754×34, year button x705..803, day export 26×26, 2 task exports, panel fits) and Compact 844×328, Tasks tab intact, zero console errors; actual Tauri task export download produced correct Markdown `ularis-task-2026-12-19-Exercise.md` (test file removed). |
| Unique HTTPS path support | Vite production output relative `./assets` + relative manifest/favicon/icons, manifest `start_url/scope` `./`, scope-relative SW `ularis-shell-v2`, `apiBaseForBaseUri` tested; real prefix-stripping proxy at `http://127.0.0.1:4180/ularis/` + headless Edge: gate/app loaded, API worked, SW scope/controller `/ularis/`, offline cached shell shown, zero console errors; root hosted m3-visual green; `deploy/` Caddy/nginx templates + hosting docs. |
| Live Tauri/WebView2 runtime via remote debugging CDP | Launched debug exe with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223` on seeded schema-v3 DB, connected to `http://tauri.localhost/`: Overview Large 1164 × 444, app 1140 × 420 at (12,12), main 1104 × 340; header 1104 × 36, brand x30..128 ("Ularis" only no `<p>`, mark/title center delta 0 px), actions x558..1134 width 576 (`headerFits=true`, `controlsInActions=true`, dragRegion deep, no titlebar/notches/mask, radius 22, 8 handles). M3.7 UI: panel 300 × 340 fits (`panelFits=true`), quick-add 61 px, `Day` date input 112 × 23 px labelled "Task date" value 2026-12-19, task region 153 px, note bottom 403 ≤ panel bottom 414; today cell `data-schedule="done"` with aria "… 2 tasks completed; 2 scheduled recurring tasks, all completed (today)"; footer schedule legend present, Routine badge, no overflow. Tasks tab: heading "Recurring tasks", 2 cards `Daily · 83%…`/`Daily · 69%…`, 7 weekday buttons all pressed, add x647..1117 width 470 + heading x47..350 fit toolbar x47..1117 (`addFits=true`), no overflow. Compact 844 × 328, card 820 × 304, main 784 × 224, docWidth 844, today marker still done; back Large + clear/close exits; zero console errors. Earlier M3.6 checks (maximize 1920×1040/restore, header-brand double-click, minimize `IsIconic`, persisted Compact relaunch) remain valid on same code paths. |
| Layout persistence runtime (Tauri) | Compact click (seeded app) → window 844 × 328, compact grid, panel hidden, layout key saved compact/panelOpen true; stopped/relaunched with remote debugging → restored compact 844 × 328 compact grid/panel-hidden from stored layout; Large click → 1164 × 444, panel visible, layout large/panelOpen true; clearing layout key + Close worked; corrupt/blocked storage covered by unit/App tests |
| Real desktop render | Seeded throwaway local DB via server HTTP API (dynamic local date 2026-12-19: Exercise 83% 40/48, Read 10 pages 69% 20/29), launched final M3.7 binary, enumerated class `Tauri Window` / title `Ularis`, `PrintWindow(hwnd, hdc, 2)` captured Large 1164 × 444 and Compact 844 × 328; composited over neutral gradient with rounded 22 px clip → refreshed `docs/assets/today-panel.png`, `docs/assets/compact-heatmap.png`; seeded DB deleted afterwards |
| Browser/PWA & server | Hosted m3-visual rerun on current built UI + real server seeded DB (m3-seed): token gate, adaptive levels 4/3/2/1, Tasks cards stats, 360 px mobile `docWidth=360` on both tabs with coarse pointer, service worker active/controls/offline unreachable shell/back online with scope-relative v2 SW; refreshed `token-gate.png`, `server-overview.png`, `tasks-consistency.png`, `phone-view.png`, `tasks-phone.png`. Full UI suite 125 tests incl. Root/HTTP/a11y/persistence/export; browser-mode App test confirms no desktop stage/window controls/drag attr/handles. Server has M3.8 year export route + optional weekdays; 14 server integration tests pass. Path-hosted proxy CDP check passed (see Unique HTTPS path row). |
| M3.9 Phone host check | Release portable rebuilt 12,646,912 bytes + `web/` assets + README 2,126 bytes + shortcut cmd; Desktop `Ularis.lnk` target verified. Real Tauri CDP: Large 1164×444 Phone pill present/aria-pressed false (75 px, header fits, brand gap 347), Compact 844×328 header fits (actions x155..814 width 659, brand gap 27, docWidth 844); click Phone → modal "Phone access" shows URLs `http://100.64.0.10:4173/` (Tailscale), `http://192.168.1.10:4173/` (LAN), `http://127.0.0.1:4173/`, token 64 chars, pressed true, zero console errors. HTTP checks: health `authRequired=true`, unauth tasks 401, bearer token tasks 200, index 200 relative assets, manifest 200, Tailscale-IP health 200. Click Stop phone access → dialog closed/pressed false/error banner null, port unreachable. `npm run host:pwa` full build + release server host printed same URLs/token, auth tasks 200, stopped clean port closed. Desktop Large/Compact screenshots refreshed with Phone pill; final clean release PID 7372 left running from empty DB (token removed for clean first use). |
| M4 Sync phase 1 check | `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`, full `npm run check` all pass — 70 core (+3 new) + 6 desktop + 15 server (+1 new) + 3 doctests, 125 UI/12 files unchanged. Core tests: merge symmetric/idempotent/LWW + equal-timestamp field tiebreak; routine occurrence same routine/day different ids collapses to newer completion and preserves weekdays; task+note tombstones propagate to active queries; blank title/active empty note rejected atomically leaving stored snapshot unchanged; schema-version mismatch rejected atomically. Server test: `POST /api/v1/sync` 401 without Bearer, empty snapshot 200 (`schemaVersion:3`), task+note snapshot merged and note visible via ordinary `GET /api/v1/notes/2026-12-20`, newer edit wins and stale edit ignored, 400-task >128 KiB snapshot accepted under sync route 4 MiB limit, invalid blank title + schemaVersion 999 return JSON 400 validation; existing oversized task route test still 413. |
| M4 Sync phase 2 check | `npm run check` exit 0: 128 UI/13 files (+3 SyncControls tests), 70 core + 9 desktop (+3: settings validation/persistence/endpoint normalization, fingerprint change, real local server roundtrip with wrong-token/offline/auto-skip/idempotence) + 15 server + 3 doctests. Real release portable (`Ularis.exe` 16,448,512 bytes + `web/`) CDP + live token-protected `ularis-server`: initial footer `Sync settings: Sync`, dialog title Sync/status region/labels Server URL+Access token+Device name/buttons Sync now+Save+Close; manual sync pushed local task, pulled server task + server day note and both refreshed into live UI without restart (`hasServerTask:true`, `hasServerNote:true`, server tasks `["Desktop task before sync","Server seeded task"]`), dialog `Synced · Last synced … — Synced with the server.`; unreachable URL `http://127.0.0.1:1/` produced `Sync settings: Offline` + "Could not reach the sync server. Local changes are saved; retry when it is back." with local task still visible; restoring URL synced again; adding local task auto-synced to server (`["Auto synced task","Desktop task before sync","Server seeded task"]`) within debounce; Compact 844×328 header fits (brand gap 27, docWidth 844), footer 746×34 with Sync 65×24 inside and no horizontal overflow; zero console errors. Large/Compact PrintWindow screenshots refreshed with Sync footer button; seeded DB/settings removed; final clean release launched from empty DB with only 49,152-byte `ularis.db` (no sync-settings/token), **PID 23564** left running. |
| M4.5 physical day tags phase 1 check | `npm run check` exit 0: 132 UI/14 files, 73 core + 12 desktop + 16 server + 3 doctests; core tests create/assign/unassign/rename/delete/validation/tombstones + tag sync assignments/tombstones + schema mismatch; server day-tag routes auth 401/create/list/resolve/PATCH preserve date/null clear/delete/validation 400 + schemaVersion 4 response + old/mismatch 400 + CSP object-src/COOP/CORP assertions; desktop tests tag URL normalization/rejection + local QR SVG + sync redirect rejected without follow; UI tests tag sheet escaping/parse, Tags dialog list/create/assign/QR download/scan/close, App `?tag=` open past day + complete open task + heatmap update, unassigned tag calm error. Real release portable (`Ularis.exe` 16,742,912 bytes + `web/`) CDP + seeded DB: footer Tags x586..629, Sync x641..693, Year x705..803 fit Large; Tags dialog opened (title Day tags/buttons Open tag/Download QR labels/Add tag/Close); created tag; assigned 2026-12-09; actual QR download `Downloads/ularis-day-tags.html` 13,674 bytes contains `<svg`, tag ID, label, NFC NDEF note; scanning `https://apps.example.com/ularis/?tag=<id>` in dialog opened "December 9, 2026" past day and completed an open Exercise task (checkbox flipped, heatmap refreshed); Compact 844×328 header fits (brand gap 27, docWidth 844), footer 746×34 with Tags 42×24 + Sync 53×24 + Year 98×24 inside, no overflow; zero console errors. Large/Compact PrintWindow screenshots refreshed with Tags+Sync footer buttons; seeded DB/tag download removed. |
| Security audit check | Server header test asserts CSP `object-src 'none'`, COOP/CORP same-origin; desktop `sync_rejects_redirects_without_following_them` passes; private-file creation perms used for Phone token + sync settings; HSTS in deploy templates; CSPRNG doc sample; audit review `docs/reviews/2026-12-20-security-audit.md` records fixed + residual findings (global rate limit, shared token, plain HTTP option, no external CVE scan yet). |
| v0.16 Settings menu check | `npm run check` exit 0 after UI refactor: 132 UI/14 files + 73 core + 12 desktop + 16 server + 3 doctests; lint/tsc/fmt/clippy clean. Real release portable (`16,742,912 bytes`, hashes `index-MUpsmxSz.css`/`index-Bsg7N9-G.js`/lazy `TagsDialog-RreKoaWS.js`): header Settings 85×34, Large headerFits true (brand gap 337), footer 754×27 with 0 buttons and text `Today… Less More Scheduled`; menu role=menu/label Settings, 232×153 rect inside viewport (x804..1036, y69..222), items Phone access (Off, focused first), Day tags QR/NFC, Sync settings: Sync status Sync, Download year overview HTML · print to PDF; keyboard ArrowDown focuses Day tags, Escape closes and focuses Settings; opened Tags dialog, Sync dialog, and Phone access dialog (start/stop) from menu; Compact 844×328 Settings 85×34, headerFits true, brand gap 17, footer 746×27 0 buttons, headerOverflow false, docWidth 844; zero console errors. Large/Compact screenshots refreshed (Settings header, clean footer); final clean release PID 34448 left running from empty schema-v4 DB (61,440 bytes, no sync-settings/phone token). |
| v0.17 task transfer check | `npm run check` exit 0 after transfer code: **133 UI/14 files + 74 core + 12 desktop + 17 server + 3 doctests**, lint/tsc/fmt/clippy clean. Core test moves a completed one-off task preserving notes/completion, same-date no-op, old date empty/new date one, heatmap summary follows new date, routine occurrence rejected validation, unknown UUID NotFound. Server integration test moves one-off via `POST /api/v1/tasks/{id}/transfer {taskDate}`, old/new day lists, routine occurrence 400 validation, bad date 400 validation. UI App test opens a past day, clicks `Move "Move me" to another day`, sees `Move task` dialog default date today, submits, dialog closes, backend lists show task on today and not past, panel removes it. Real release portable (`16,772,608 bytes`, hashes `index-DvCVP5RG.css`/`index-BklRs4hZ.js`/lazy `MoveTaskDialog-BICGPmbh.js`/`TagsDialog-xBFJYuap.js`) CDP + seeded DB: opened Dec 8 2026 past day, only one-off "Transfer check" row had Move arrow (routine Exercise row none), dialog title `Move task`/default date 2026-12-20/copy, moved to Today, past list refreshed without task, Today showed open task row with Move arrow; zero console errors. Final clean schema-v4 release PID 33400 left running from empty 61,440-byte DB with no sync-settings/phone token/tag base. |
| v0.19.0 rename/directory/migration/release final check | Content rename `9a679bb` + docs renames `6b6e292`; repo directory moved `C:\path\to\Tabular` -> `C:\path\to\Ularis` (old folder removed, session moved; old release/Tabular + old `Tabular_0.18.0_x64-setup.exe` removed); full `npm run check` exit 0 in new root (136 UI/14 files, 74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests; build 99.60 KB gzip JS / 7.52 KB CSS / 0.50 KB HTML, ~0.40 KB headroom). Rebuilt portable `Ularis.exe` 16,789,504 bytes FileVersion/ProductVersion 0.19.0, SHA256SUMS 14/14 verified, README version/integrity/legacy notes; rebuilt NSIS `Ularis_0.19.0_x64-setup.exe` **4,604,548 bytes** SHA-256 `ec5b1e8c4de855e458e43fedc8354b1e4cc40b0431f944d058015b86969f84a5` (unsigned, not installed). Release server runtime health `{"status":"ok","service":"ularis-server","version":"0.19.0","authRequired":true}`; desktop CDP seeded run title `Ularis — daily consistency tracker`, brand `Ularis`, Large 1164x444 panel open, Compact 844x328 panel hidden, seeded Exercise 83% 40/48 + Read 10 pages 69% 20/29 cards, adaptive levels 4/3/2/1/1, mobile docWidth=360. Hosted headless Edge m3-visual rerun captured all 7 screenshots with Ularis brand (today-panel 1164x444, compact-heatmap 844x328, token-gate/server-overview/tasks-consistency 1140x459, phone-view/tasks-phone 360x780; adaptive levels/cards/mobile metrics/service worker active+controls/offline unreachable screen/back online all green). Legacy migration runtime: removing `com.ularis.desktop` while legacy `com.tabular.desktop/tabular.db` (61,440 empty bytes) existed, launching rebuilt `Ularis.exe` created new `com.ularis.desktop/ularis.db` 61,440 bytes and left legacy untouched. Final clean release launched from `C:\path\to\Ularis` as **PID 23000** (window title `Ularis`, responding True, clean empty schema-v4 DB 61,440 bytes, no sync settings/phone token/tag base); Desktop `Ularis.lnk` points to new exe; old `Tabular.lnk` removed. Review `docs/reviews/2026-12-21-tabular-to-ularis-rename-review.md`. Remaining: Linux/CI runs, NSIS clean-profile install/upgrade/uninstall, cargo audit, formal Ularis trademark/domain/store clearance (none run locally). |
| Owner playtest launch | Seeded screenshot DB deleted; final **v0.19.0 Ularis** release portable `C:\path\to\Ularis\release\Ularis\Ularis.exe` launched from clean empty schema-v4 local DB at 1164 × 444 Large/panel-open (**PID 23000**; 61,440-byte empty schema v4 DB copied once from legacy empty `com.tabular.desktop/tabular.db`, legacy folder left untouched, sync-settings/phone token absent) and **left running** (no demo badge; window title `Ularis`); Desktop `Ularis.lnk` points to it (old `Tabular.lnk` removed). |
| v0.20.0 MIT license / NSIS / GitHub release final check | `0e27bd1` + v0.20 docs commit. Full `npm run check` exit 0 in renamed root: version check **0.20.0** (workspaces/Cargo/Tauri/package-lock names+versions/CHANGELOG + `license: MIT` + root `LICENSE`) + **136 UI/14 files + 74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests**; lint/typecheck/fmt/clippy clean; UI build hashes unchanged from v0.19 (`index-DvCVP5RG.css` / `index-DPxIVI1W.js`; initial 99.60 KB gzip JS, ~0.40 KB headroom; lazy `MoveTaskDialog-5Gcog_el.js` 1.02 KB / `TagsDialog-DDNJeKqT.js` 3.16 KB; CSS 7.52 KB; HTML 0.50 KB). Rebuilt portable `release/Ularis/Ularis.exe` **16,790,016 bytes** FileVersion/ProductVersion 0.20.0 ProductName/CompanyName Ularis SHA-256 `8e4c7e40c5a8ead4d33f7d0b9a2402e835b68495b86948783b787775396950da`; `SHA256SUMS.txt` 14/14 verified; README version 0.20.0 + legacy upgrade notes. Rebuilt NSIS `Ularis_0.20.0_x64-setup.exe` **6,503,681 bytes** (6.20 MiB) SHA-256 `5f5b19226e079353e1bf650ad7767f11638682ffb4c4fb9404cc6ac12deb75b4` (unsigned, explicit currentUser/English/icon/embedBootstrapper licenseFile config); old 0.19 installer removed. NSIS end-to-end on current Windows 11 profile: silent `/S` install 0.19.0 -> `%LOCALAPPDATA%\Ularis\ularis-desktop.exe` + Desktop/Start Menu `Ularis.lnk` + registry `Ularis` 0.19.0 -> launched installed app (title `Ularis`) -> CDP added task `NSIS upgrade check 2026-12-21` (DB hash `4d5c9920...6263`) -> installed 0.20.0 over it exit 0 (registry DisplayVersion 0.20.0, Publisher `Ularis`, CompanyName `Ularis`, URLInfoAbout GitHub, exe FileVersion/ProductVersion 0.20.0; DB hash unchanged) -> launched installed 0.20.0 and task preserved -> `uninstall.exe /S` removed install dir/registry/Desktop+Start Menu shortcuts while preserving app-data DB hash and legacy `com.tabular.desktop` folder -> restored clean 61,440-byte DB backup + removed seeded WebView2 profile -> relaunched final clean portable release **PID 22976** (title `Ularis`, window 1164x444 Large/panel open, responding; clean empty schema-v4 DB 61,440 bytes; no sync settings/phone token; Desktop `Ularis.lnk` -> portable exe; install dir/Start Menu shortcut/old `Tabular.lnk` absent). Review `docs/reviews/2026-12-21-nsis-license-release-review.md`. Remaining limits: unsigned, interactive wizard visual + separate clean OS VM not tested, no MSI/WiX/auto-update/signing, Linux `.deb`/AppImage + `release.yml` tag run pending. |
| v0.20.0 Linux bundles (WSL Ubuntu 24.04) | Full `npm run check` exit 0 on Linux (version 0.20.0; 136 UI/14 files; 74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests; same UI build hashes). Built `Ularis_0.20.0_amd64.deb` 7,396,918 bytes SHA-256 `483f835a9f37438d9347ff4e839e9ac976f501acf729d15f0fa1fe38015eede3` (Depends `libwebkit2gtk-4.1-0, libgtk-3-0`) and `Ularis_0.20.0_amd64.AppImage` 85,445,112 bytes SHA-256 `6a9475bfbd2a13c8e9d8cc4540f4af359c5d47854c5a633d5685c8316276d8d2`; only first AppImage attempt failed because WSL inherited Windows PATH into `linuxdeploy` (clean Linux PATH fixed; recorded in install/development docs); copies + `SHA256SUMS.txt` in git-ignored `release/linux/`. Extracted `.deb` binary under Xvfb+openbox: process alive, window id/class `ularis-desktop`/`Ularis` title `Ularis` 1164x444, WebKitNetworkProcess/WebKitWebProcess running, created 61,440-byte empty schema-v4 `~/.local/share/com.ularis.desktop/ularis.db`. AppImage with `APPIMAGE_EXTRACT_AND_RUN=1` under Xvfb+openbox: same `Ularis` 1164x444 window and 61,440-byte DB. Linux release server (`cargo build --release -p ularis-server`): health `{"status":"ok","service":"ularis-server","version":"0.20.0","authRequired":true}`, `/` 200, unauth tasks 401, bearer tasks `[]`, DB 61,440 bytes. Not verified: real Linux compositor frameless/transparency/resize, clean-VM `apt` install, visual screenshot/task-creation on Linux (window is under Xvfb/openbox only). Added `docs/install.md`. |
| v1.1.0 Desktop updater + accessibility hardening | Final `npm run check` exit 0 at 1.1.0: version/Cargo.lock + **224 UI/23 files** + **94 core + 8 backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests** + `check:bundle` PASS (96.52 KB check / 97.60 KB Vite JS, 3.48 KB check headroom; 11.35/11.48 KB CSS; HTML 0.49 KB; lazies including UpdateDialog 1.89, ProjectsBoard 10.72, projectHelpers 4.20, browserLocalBackend 7.17, demoBackend 3.48, hostedOfflineBackend 1.82 KB gzip) + hub build/check PASS; release WebView2 smoke `smoke-v110-desktop.mjs` (skip link focus/visible/main move, aria-keyshortcuts 1/2/3/N, prefers-contrast more `--muted` #586a5e -> #3f5045, Settings -> Check for updates dialog calm 404 manifest error with header/main inert + focus inside + auto-check default On/persist Off+On + close restore, dialog axe 0 21, default axe 0 28, schema v8, zero exceptions/errors); unsigned Windows artifacts portable 19,445,760 B SHA-256 `9b20fa9f...a770` (26/26, 1.1.0), NSIS 7,137,942 B SHA-256 `c04496c1...b8ad` + updater signature 436 chars; `release:verify` pass; clean release PID 35932; GitHub secrets/certificate/tag/Release/Linux local rebuild remain owner ops/CI |
| v1.1.0 Desktop updater + accessibility hardening | Final local `npm run check` exit 0 at 1.1.0: 224 UI/23 + 94 core + 8 backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests + hub PASS; bundle 97.60 KB Vite / 96.52 KB check JS (index-Ca1dkXN0.js, 3.48 KB headroom), CSS 11.48/11.35 KB, HTML 0.49 KB; UpdateDialog 1.89 KB gzip. Release WebView2 smoke post-publish: live Check for updates reports "Ularis 1.1.0 is up to date."; header/main inert, focus inside, auto-check preference persistence, close restores inert/focus; dialog axe 0 21 + default axe 0 28, zero exceptions. GitHub Actions dry-run 52022612375 and tag release run 52024140503 success; Release assets verified (manifest signatures match .sig assets, downloaded NSIS hash matches); real upgrade test temporary signed 1.0.9 installer -> live manifest prompt 1.1.0 -> Install update -> installed exe 1.0.9 to 1.1.0, restarted, DB preserved, test uninstalled; published CI NSIS install/launch/uninstall smoke passed; Windows builds unsigned by owner decision (certificate backburnered; Tauri signature + SHA-256 manifests); clean release PID 22452. |
| v1.0.0 Project scheduling upgrades | Full `npm run check` exit 0 at 1.0.0: version/Cargo.lock + **215 UI/22 files** + **94 core + 8 backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests** + `check:bundle` PASS (95.95 KB check / 97.05 KB Vite JS; 11.04/11.17 KB CSS; HTML 0.49 KB; lazy `ProjectsBoard-CrZT5CMO.js` 10.56, `projectHelpers-BRbpwNX4.js` 4.18, `browserLocalBackend-D7Jsywf5.js` 7.14, `demoBackend-CatqF0B6.js` 3.44 KB gzip) + hub build/check PASS; browser smoke (`smoke-v100-browser.mjs`: settings/calendar/metadata/baseline/FS+lag/critical/real pointer drag move+resize/parent auto-span axe 0 30, compact 844, 360 mobile axe 0 31, local v8/offline axe 0 28, gate), release WebView2 (`smoke-v100-desktop.mjs`: Tauri project settings/task/baseline/dependency/critical/schema-8 backup axe 0 31, relaunch persisted project/task), hosted `ularis-server` 1.0.0 smoke (offline/reconnect axe 0 28/28, schema 8) all zero exceptions; artifacts portable **17,991,680 B** SHA-256 `c6b713b0...6463` (25/25), NSIS `Ularis_1.0.0_x64-setup.exe` **6,787,602 B** SHA-256 `98ab94db...fd66` (unsigned; old 0.42 removed), `release:verify` pass, `clean:debug` 10.69 GB freed, clean release PID **27684** (106,496-byte schema-v8 DB; backups 12-24 89 B + 12-25 617 B + 12-26 879 B); Linux v1.0.0 not rebuilt (owner-accepted known issue; v0.24 manifest 2/2); tag `v1.0.0`; review `docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md` || v0.42.0 Projects + focused timeline | Full `npm run check` exit 0 at 0.42.0: version/Cargo.lock + **209 UI/22 files** + **87 core + 7 backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests** + `check:bundle` PASS (95.72 KB check / 96.83 KB Vite JS; 10.43/10.54 KB CSS; HTML 0.49 KB; lazy `ProjectsBoard-Cy5OV_XP.js` 7.00 KB, `ConsistencyBoard-DVhEESZH.js` 3.63 KB, `projectHelpers-CdzGuG9d.js` 2.36 KB) + hub build/check PASS; browser smoke (demo Project flow axe 0 30, 844 three tabs fit, 360 mobile axe 0 31, local v7/offline, gate), release WebView2 smoke (Tauri project commands + lazy chunk, project axe 0 29, Project badge, delete bar/default/menu axe 0 26/28/28, relaunch persisted task/project task), hosted `ularis-server` 0.42.0 smoke (offline/reconnect axe 0 28/28, schema 7) all zero exceptions; artifacts portable **17,586,688 B** SHA-256 `5a066af2…aff8` (25/25), NSIS `Ularis_0.42.0_x64-setup.exe` **6,697,868 B** SHA-256 `38a52e1f…1392` (unsigned; old 0.41 removed), `release:verify` pass, `clean:debug` 7.47 GB freed, clean release PID **27276** (106,496-byte schema-v7 DB; backups 12-24 89 B + 12-25 617 B + 12-26 768 B; legacy untouched), Linux v0.42 not rebuilt (v0.24 manifest 2/2); review `docs/reviews/2026-12-25-projects-timeline-v0.42-review.md` || v0.30.0 Performance & accessibility evidence | `npm run check` exit 0 at version 0.30.0 on Windows: version/Cargo.lock + **151 UI tests/15 files** (new desktop Settings menu accessible-name + axe test; App/SyncControls menu query updates) + `check:bundle` PASS (entry JS 96.65 KB / CSS 7.94 KB gzip level-9; Vite 97.81 KB / 8.02 KB, HTML 0.50 KB) + 77 core unit + 2 core `backup_compat` integration + 14 desktop + 23 server lib + 1 server main + 3 doctests. Measurements on Ryzen 5 2600 / 16 GB / Windows 10 22H2 / WebView2 159.0.4402.72: cold fresh-profile spawn-to-load 625.1 ms; warm 5-run median 521.9 ms / max 584.5 ms; server release idle 10.16 MB WS / 1.79 MB private; toggle 4.6 ms; **desktop idle memory 334.3 MB summed WS / 187.4 MB private commit at 20 s vs 120 MB budget not met**. Live axe-core 4.14.1 audit found serious WCAG 2.1 label-in-name on 7 Settings menu items; after fix 0 violations across Overview empty/task, Settings menu, Backup dialog, Tasks routine card, Shortcuts dialog, zero exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,977,408 bytes** SHA-256 `59f61075340a05da275d9bd39308ef1d941b7629c08b379a90a398f167d2d31a` (18/18 checksums, FileVersion/ProductVersion 0.30.0), Desktop shortcut verified; NSIS `Ularis_0.30.0_x64-setup.exe` 6,548,977 bytes SHA-256 `888607fec8f0ebe227c6389938b623397cd89b3571eb0251ecb89989e910dde0` (unsigned; old 0.29 removed); `release:verify` passed; `clean:debug` freed 6.72 GB; Linux v0.30 not rebuilt (WSL removed; v0.24 manifest 2/2 verified with expected no-v0.30 note). Clean release PID **12844** left running. Evidence `docs/performance-a11y-evidence.md`; review `docs/reviews/2026-12-23-performance-a11y-evidence-v0.30-review.md`. |
| v0.34.0 Desktop Always on top pin | `npm run check` exit 0 at version 0.34.0 on Windows: version/Cargo.lock + **176 UI tests/19 files** (new `alwaysOnTopPreference.test.ts` 3 default/roundtrip/blocked-storage + App restore/toggle and API-refusal tests 2 + updated desktop/browser shell and a11y menu assertions) + `check:bundle` PASS (entry JS 98.50 KB / CSS 8.40 KB gzip level-9; Vite 99.68/8.48 KB, HTML 0.50 KB; initial `index-CRzEsJZV.js`, CSS `index-CEFr42z3.css`; lazy `browserLocalBackend-BvkNuna5.js` 5.25 KB, `builders-DzKEUFmv.js` 4.75 KB, `ShareCardDialog-BmNrwmZj.js` 3.94 KB, `TagsDialog-DRflfduC.js` 3.26 KB, `BackupDialog-CYoSo2rk.js` 1.86 KB, `MoveTaskDialog-6b5sFxTK.js` 1.09 KB, `ShortcutsDialog-KxPrNNq6.js` 0.87 KB) + **79 core unit + 4 core `backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests**. Release WebView2 0.34.0 CDP smoke (both Roaming appdata and LocalAppData WebView2 profile backed up/restored): title `Ularis — daily consistency tracker`, no mode badge; fresh Settings menu `Always on top Off` with OS `plugin:window|is_always_on_top` false; click On -> label On, `ularis.alwaysOnTop="true"`, OS pin true, menu stays open; click Off -> `"false"`, OS pin false; On again; graceful Close window + relaunch same profile restored saved On + OS pin true; cleanup Off; axe-core 0 violations with menu open in Off and On states (26 passes each); zero exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **17,043,456 bytes** SHA-256 `6c443d83915c0262b9764aa0e5663d912c8329d2d49451c740a1ab550986d3ea` (19/19 checksums, FileVersion/ProductVersion 0.34.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.34.0_x64-setup.exe` **6,567,697 bytes** SHA-256 `e43686e5cf3d1e74e741214161096d817783d93c7bbfef3443b075cd716e9c6e` (unsigned; old 0.33 removed); `release:verify` passed; `clean:debug` freed **6.51 GB**; Linux v0.34 not rebuilt (WSL removed; v0.24 manifest 2/2 with expected note). Clean v0.34.0 release left running **PID 23456** (schema-v5 DB + 89-byte auto backups 2026-12-22/23/24; legacy folder untouched). ADR 0022 + review `docs/reviews/2026-12-24-desktop-always-on-top-v0.34-review.md`. |
| v0.33.0 Waiting-on metadata + schema v5 | `npm run check` exit 0 at version 0.33.0 on Windows: version/Cargo.lock + **171 UI tests/18 files** (browser-local v5 fixture/validation/v4-store upgrade/update tests, App waiting-on edit/chip/filter/complete, builders CSV/HTML/Markdown waiting-on, HTTP `waiting_on` payload, demo validation) + `check:bundle` PASS (entry JS 98.28 KB / CSS 8.40 KB gzip level-9; Vite 99.45/8.48 KB, HTML 0.49 KB; initial `index-B4cgoZ4u.js`, CSS `index-CEFr42z3.css`; lazy `browserLocalBackend-De2p6922.js` 5.25 KB, `builders-BSUwTNmd.js` 4.75 KB, `ShareCardDialog-Cp0b0jBq.js` 3.93 KB, `TagsDialog-B_v4E624.js` 3.26 KB, `BackupDialog-BS3o5o5Z.js` 1.86 KB, `MoveTaskDialog-DqsswZtS.js` 1.09 KB, `ShortcutsDialog-DJ8AFuY9.js` 0.87 KB) + **79 core unit + 4 core `backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests**. Release WebView2 0.33.0 CDP smoke (clean temp appdata backed up/restored): title `Ularis — daily consistency tracker`, no mode badge; added two tasks; edited waiting text to `Alex` -> chip `Waiting on Alex`, filter `Waiting on others (1)`; `export_backup` schemaVersion 5 + `waitingOn` values; filter isolated the waiting task; axe-core 0 violations active filter (28 passes) and waiting-only empty (26); forced-colors filter Highlight/black; completing removed chip/count 0 + calm empty copy; zero exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **17,038,848 bytes** SHA-256 `18b155774c210a83f9d1dbe5faa7daa560782f10dbae798125ce2360c93c0da0` (19/19 checksums, FileVersion/ProductVersion 0.33.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.33.0_x64-setup.exe` **6,565,430 bytes** SHA-256 `e6afda025046c8679a124668d9667f4727b36c88b69ceae8139217c0a5c48212` (unsigned; old 0.32 removed); `release:verify` passed; `clean:debug` freed **9.18 GB**; Linux v0.33 not rebuilt (WSL removed; v0.24 manifest 2/2 with expected note). Clean v0.33.0 release left running **PID 13784** (61,440-byte migrated schema-v5 DB + 89-byte auto backups; legacy folder untouched). ADR 0021 + review `docs/reviews/2026-12-23-waiting-on-task-metadata-v0.33-review.md`. |
| v0.32.0 Disability accessibility pass | `npm run check` exit 0 at version 0.32.0 on Windows: version/Cargo.lock + **168 UI tests/18 files** (new `modalFocus.test.tsx` 4: focus/trap/restore, empty dialog, removed-trigger fallback, busy Escape; `a11y.test.tsx` +1 Backup dialog focus/Escape/focus-return integration) + `check:bundle` PASS (entry JS 97.76 KB / CSS 8.24 KB gzip level-9; Vite 98.92/8.31 KB, HTML 0.50 KB; initial `index-DLi5b3AK.js`, CSS `index-C2FuXCM7.css`; lazy `browserLocalBackend-CXVxfSqM.js` 5.13 KB, `builders-BCJkyWcj.js` 4.64 KB, `ShareCardDialog-u0gD8IjD.js` 3.93 KB, `TagsDialog-Bl-7fOtK.js` 3.27 KB, `BackupDialog-B7srcNtX.js` 1.86 KB, `MoveTaskDialog-uSEzSW05.js` 1.09 KB, `ShortcutsDialog-VpkVcPSP.js` 0.87 KB) + 77 core unit + 2 core `backup_compat` integration + 14 desktop + 23 server lib + 1 server main + 3 doctests. Chrome static browser-local: axe-core 0 violations (29 passes; manual-review incomplete documented), AX tree 562 nodes / 384 interactive / 0 empty names, 320×640 CSS reflow no page overflow, reduced-motion transition/animation 1e-05s, forced-colors five distinct grayscale legend levels + capture `docs/assets/forced-colors-v0.32.png`. Release WebView2 0.32.0: title, no mode badge, Backup dialog opens focused inside, Tab wraps inside, Escape closes and focus returns Settings, forced-colors legend distinct, axe 0 violations on Overview empty (26)/Backup (26)/Tasks empty settled (24), zero exceptions. Rebuilt artifacts: portable `release/Ularis/Ularis.exe` **16,985,600 bytes** SHA-256 `41aa418055ce1e9eb08673b9528c614764c97a2f8b623dbf30f8e4e7c3303896` (19/19 checksums, FileVersion/ProductVersion 0.32.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.32.0_x64-setup.exe` **6,556,057 bytes** SHA-256 `43a6d4b43291d815168f0a1ec3b01b0cdfc467c8491156eae210a62983098a2c` (unsigned; old 0.31 removed); `release:verify` passed; `clean:debug` freed 6.50 GB; Linux v0.32 not rebuilt (WSL removed; v0.24 manifest 2/2 with expected note). Clean v0.32.0 release left running **PID 36048** (61,440-byte schema-v4 DB + 89-byte auto backups 2026-12-22/23). ADR 0020 + evidence doc + review `docs/reviews/2026-12-23-disability-accessibility-pass-v0.32-review.md`. |
| v0.31.0 Browser-local static PWA + v0.30 evidence | `npm run check` exit 0 at version 0.31.0 on Windows: version/Cargo.lock + **163 UI tests/17 files** (new `browserLocalBackend.test.ts` 7: reload persistence, shared v4 fixture import/canonical export/exact restore, invalid backup rejection/unchanged data, write-failure rollback, concurrent creates, routine schedule/archive, corrupt store/note clear-revive; `browserMode.test.ts` 1; Root +3 browser-local gate/preference tests; App +1 browser-only badge/Backup copy test) + `check:bundle` PASS (entry JS 97.15 KB / CSS 7.94 KB gzip level-9; Vite 98.33/8.02 KB, HTML 0.49 KB; initial `index-BUDmocR-.js`, CSS `index-B76EYM4G.css`; lazy `browserLocalBackend-H9ODTf9B.js` 5.11 KB, `builders-BbqRtbK4.js` 4.63 KB, `ShareCardDialog-CFuiT9F5.js` 3.88 KB, `TagsDialog-BwQowv8D.js` 3.18 KB, `BackupDialog-BhDVIrq7.js` 1.78 KB, `MoveTaskDialog-CXEJ66Iv.js` 1.02 KB, `ShortcutsDialog-CxoEczV9.js` 0.80 KB) + 77 core unit + 2 core `backup_compat` integration + 14 desktop + 23 server lib + 1 server main + 3 doctests. Real Chrome static smoke on production `apps/ui/dist` (vite preview): unreachable gate offered Use this browser only -> Browser only badge + stored preference -> created `Static smoke task` -> reload persisted -> Settings -> Backup downloaded `ularis-backup-2026-12-23.json` schemaVersion 4 with 1 task -> axe-core 0 violations (28 passes; aria-valid-attr-value/color-contrast/label-content-name-mismatch incomplete) -> offline reload via service worker loaded cached shell + persisted task; zero browser exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,981,504 bytes** SHA-256 `0020dda2853122552b96d0f511141689db940068abc2a47717a23e5acc59d3db` (19/19 checksums, FileVersion/ProductVersion 0.31.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.31.0_x64-setup.exe` **6,553,491 bytes** SHA-256 `573ad729051b233b849070e00aaf5c469b10e85673698a45b46eea40462a688b` (unsigned; old 0.30 removed); `release:verify` passed; Linux v0.31 not rebuilt (WSL removed; v0.24 manifest 2/2 with expected no-v0.31 note). Desktop release CDP smoke (clean temp appdata backed up/restored): title `Ularis - daily consistency tracker`, no mode badge, Overview empty + Settings menu + Backup dialog desktop copy, live axe 0 violations in three states, zero exceptions. Clean v0.31.0 release launched without CDP left running **PID 23972** (61,440-byte schema-v4 DB + 89-byte auto backups 2026-12-22/23). ADR 0019 + review `docs/reviews/2026-12-23-browser-local-static-pwa-v0.31-review.md`; owner-added Disability accessibility pass recorded in roadmap/product-research/HANDOFF. |
| v0.30.0 desktop-memory budget revision docs | Owner selected **Revise desktop memory budget** (2026-12-23); ADR 0018 updates local `deepseek.md` §5 to ≤350 MB summed process-tree working set / ≤250 MB private commit on Windows 10/11 WebView2 reference (measured 334.3 / 187.4 MB at 20 s passes; original 120 MB not met; 6 s private 213.7 MB also under 250). `npm run version:check` (0.30.0 manifests/Cargo.lock/CHANGELOG), `npm run release:verify` (portable 18/18, NSIS 0.30.0 hash, shortcut, Linux v0.24 manifest 2/2 with expected note), `git diff --check` clean. Docs/policy only: 0 runtime/test code changes; v0.30.0 artifacts unchanged, clean app PID 12844 running. Review `docs/reviews/2026-12-23-desktop-memory-budget-revision-review.md`. |
| v0.29.0 Server scheduled backups | `npm run check` exit 0 at version 0.29.0 on Windows: version/Cargo.lock + **150 UI tests/15 files** (bundle unchanged) + `check:bundle` PASS (entry JS 96.62 KB / CSS 7.94 KB gzip level-9; Vite 97.77 KB / 8.02 KB, HTML 0.50 KB) + 77 core unit + 2 core `backup_compat` integration + 14 desktop + **23 server lib** + 1 server main + 3 doctests. New server tests: `backup_config_uses_defaults_overrides_and_rejects_invalid_values`, `backup_file_name_and_parser_are_canonical`, `server_backup_writes_schema_v4_json_private_and_prunes_old_files`, `scheduler_writes_an_initial_backup_and_keeps_running`. Runtime server smoke (debug 0.29.0 temp DB/web/backups, cleaned): health version 0.29.0; startup wrote `ularis-server-2026-12-23T06-57-54-387Z.json` 89 bytes schemaVersion 4; created task then `PUT /api/v1/backup` with that file restored empty snapshot (tasks 1 -> 0); `ULARIS_BACKUP_KEEP=0` exit 2 `ULARIS_BACKUP_KEEP must be between 1 and 365 (got 0)`; corrupt DB exit 2 `could not open database ...: database error: file is not a database. Restore from a backup or see docs/hosting.md (Backups and restore).`. Desktop release CDP smoke on backed-up/restored clean appdata: title `Ularis - daily consistency tracker`, no demo badge, Today Dec 23 2026 empty, Settings menu all items, Backup dialog opened/closed, zero exceptions; final clean PID **32020** left running with 61,440-byte schema-v4 DB + 89-byte auto backups 2026-12-22 and 2026-12-23. Rebuilt artifacts: portable `release/Ularis/Ularis.exe` **16,977,408 bytes** SHA-256 `519c7a1317e2df0af24ca4de338a9960295082720886790bf1de39daaddf1931` (18/18 checksums, FileVersion/ProductVersion 0.29.0), Desktop shortcut verified; NSIS `Ularis_0.29.0_x64-setup.exe` 6,549,207 bytes SHA-256 `838b749738afd6cc3709b891f74b83a851c8d302bfd70a93a460cf5f3222c076` (unsigned; old 0.28 removed); `release:verify` passed; `clean:debug` freed 7.69 GB; Linux v0.29 not rebuilt (WSL removed; v0.24 manifest 2/2 verified with expected no-v0.29 note). Review `docs/reviews/2026-12-23-server-backups-v0.29-review.md`; ADR 0017; hosting guide env/systemd/Task Scheduler/backups/recovery/troubleshooting updated. |
| v0.28.0 Routine schedule editing | `npm run check` exit 0 at version 0.28.0 on Windows: version/Cargo.lock + **150 UI tests/15 files** (new demo adapter reschedule test + App inline schedule edit/Escape/Today-sync test; HTTP updateRoutineSchedule mapping test) + `check:bundle` PASS (entry JS 96.62 KB / CSS 7.94 KB gzip level-9; Vite 97.77 KB / 8.02 KB, HTML 0.50 KB) + 77 core unit + 2 core `backup_compat` integration + 14 desktop + 19 server lib + 1 server main + 3 doctests. Build: initial JS **97.77 KB gzip** (`index-C6-J8F_6.js`, raw 324.64 KB, ~2.23 KB headroom), lazy `builders-aCO-NjSj.js` 4.63 KB, `ShareCardDialog-CxrMRQyi.js` 3.87 KB, `TagsDialog-ENbqkEy_.js` 3.18 KB, `BackupDialog-Cq_sSIxB.js` 1.70 KB, `MoveTaskDialog-DURY2O8A.js` 1.02 KB, `ShortcutsDialog-DuDv6PaG.js` 0.80 KB, CSS `index-B76EYM4G.css` 8.02 KB gzip, HTML 0.50 KB. Runtime CDP on rebuilt release portable: backed up clean appdata; added daily routine `Gym` (card `Daily . 0% all-time (0/1 days)`), Edit schedule -> Monday only saved -> card `Mon . no scheduled days yet`, Today panel `Nothing here yet.`, today cell `data-schedule` null; reopened -> added Tuesday saved -> card `Mon, Tue . 0% all-time (0/1 days)`, Today shows `Gym` with Routine badge, today cell `data-schedule="open"`; zero exceptions; test routine removed by restoring clean appdata, clean v0.28 release left running **PID 24376** (61,440-byte schema-v4 DB + 89-byte auto backup). Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,967,680 bytes** SHA-256 `76089b35d5ecd70340c4ad932f566997f11d282fb13a3368e93af6d350cee3e9` (SHA256SUMS 18/18 verified, FileVersion/ProductVersion 0.28.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.28.0_x64-setup.exe` 6,550,811 bytes SHA-256 `116c40b2479c084faae726565ca22613d9cbcb2d3d4971d16d6462bb8df7e593` (unsigned; old 0.27 removed); `release:verify` passed; `clean:debug` freed 7.25 GB; Linux v0.28 not rebuilt (WSL removed; v0.24 manifest 2/2 verified with expected no-v0.28 note). Review `docs/reviews/2026-12-22-routine-schedule-editing-v0.28-review.md`; ADR 0016 added + ADR 0009 amended. |
| v0.27.0 Tasks CSV export | `npm run check` exit 0 at version 0.27.0 on Windows: version/Cargo.lock + **148 UI tests/15 files** (new builder CSV escaping/sorting/formula-guard test + App Settings CSV download test) + `check:bundle` PASS (entry JS 96.06 KB / CSS 7.88 KB gzip level-9; Vite 97.19 KB / 7.96 KB, HTML 0.49 KB) + 75 core unit + 2 core `backup_compat` integration + 14 desktop + 18 server lib + 1 server main + 3 doctests. Runtime CDP on release portable seeded `CSV smoke, "task"` via quick-add -> Settings menu listed Tasks CSV -> click downloaded `ularis-2026-tasks.csv` with quoted title/expected columns, zero exceptions; test download removed, clean appdata restored, final clean PID **34812** left running (61,440-byte DB + 89-byte auto backup). Rebuilt portable `release/Ularis/Ularis.exe` **16,916,992 bytes** SHA-256 `1939051e...b757` (SHA256SUMS 18/18 verified, FileVersion/ProductVersion 0.27.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.27.0_x64-setup.exe` 6,538,769 bytes SHA-256 `4c9997d1...6998` (unsigned; old 0.26 removed); `release:verify` passed; Linux v0.27 not rebuilt (WSL removed; v0.24 manifest verified). Review `docs/reviews/2026-12-22-tasks-csv-v0.27-review.md`. |
| v0.26.0 maintenance hardening | `npm run check` exit 0 at version 0.26.0 on Windows: version check incl. Cargo.lock + 146 UI/15 + `check:bundle` PASS (entry JS 321.29 KB raw / 95.94 KB gzip level-9, 4.06 KB headroom; CSS 7.88 KB; Vite report 97.07/7.96 KB, HTML 0.50 KB) + 75 core unit + **2 `backup_compat` integration** + 14 desktop + 18 server lib + 1 server main + 3 doctests. Fixture test parses `backup-v4.json`, restores exactly (active + tombstones for all four tables), checks active/deleted repository behavior, and asserts `SYNC_SCHEMA_VERSION == 4`. `version:bump` dry-run/live 0.25->0.26 updated 8 files + CHANGELOG; same-version refused. `audit:deps`: npm 0 vulns; RustSec `cargo audit` 1 allowed warning (`chrono` unmaintained RUSTSEC-2026-0543). `release:verify` failed pre-rebuild (stale 0.25 exe/README + missing 0.26 NSIS) then passed post-rebuild (portable 18/18, exe 0.26.0, shortcut target, NSIS SHA-256, Linux manifest 2/2 + no-v0.26 note). Release portable CDP verified title + Backup auto status, zero exceptions; clean PID **20376** left running with 61,440-byte DB + 89-byte auto backup. Portable exe **16,917,504 bytes** SHA-256 `05152eee...907e`; NSIS `Ularis_0.26.0_x64-setup.exe` 6,539,556 bytes SHA-256 `e02b88ab...4855` (unsigned; old 0.25 removed); Desktop `Ularis.lnk` verified. Review `docs/reviews/2026-12-22-maintenance-hardening-v0.26-review.md`. |
| v0.25.0 automatic rolling backups + debug cleanup | `npm run check` exit 0 at version 0.25.0 on Windows (Linux WSL no longer installed): **146 UI tests/15 files** (new backup status App test) + **75 core + 14 desktop + 18 server lib + 1 server main + 3 doctests**; lint/typecheck/fmt/clippy clean. New desktop test seeds 9 old auto backups + manual/malformed/unrelated files, creates task, verifies `ularis-auto-2026-12-22.json` schemaVersion 4/title/notes/0600 Unix perms, keeps newest 7 auto files (13-18 + 22), preserves other files, same-day refresh has 2 tasks, status count 7/latest/folder, rejects bad dates. Build: initial JS **97.07 KB gzip** (`index-Dpi9QTpF.js`, raw 321.29 KB, ~2.93 KB headroom), lazy `BackupDialog-Dsi9XoPm.js` 1.70 KB, `ShortcutsDialog-H_z5DmA2.js` 0.80 KB, `MoveTaskDialog-C5fKDNZb.js` 1.02 KB, `TagsDialog-rWw-BAhV.js` 3.18 KB, `ShareCardDialog-YK3PxmjR.js` 3.87 KB, `builders-Dp73U1xx.js` 4.40 KB; CSS `index-rECaZ3_K.css` 7.96 KB gzip, HTML 0.50 KB. Runtime CDP on release portable: clean appdata backed up; PID 4844 seeded `Auto backup test task` (zero exceptions); relaunch PID 10384 refreshed 417-byte `backups\ularis-auto-2026-12-22.json` containing task/schemaVersion 4; Settings -> Backup showed `Automatic backups: 1 of 7 daily copies saved (latest 2026-12-22)` + folder, zero exceptions; clean appdata restored; final clean PID **26612** left running (Ularis, responding, 61,440-byte schema-v4 DB + 89-byte empty auto backup). Rebuilt portable `release/Ularis/Ularis.exe` **16,916,480 bytes** SHA-256 `db9eb26ab4a42e3e76cc95f1bf4e64a0429d262c1c44855030c0adb158761eec` (SHA256SUMS 18/18 verified, FileVersion/ProductVersion 0.25.0), Desktop `Ularis.lnk` -> `...\release\Ularis\Ularis.exe` verified; NSIS `Ularis_0.25.0_x64-setup.exe` 6,536,349 bytes SHA-256 `8ca469ee440c26309aab264f19d506ce27c4b42a81026e538a89827d613c7800` (unsigned; old 0.24 removed). Linux v0.25.0 artifacts not rebuilt (WSL Ubuntu removed); `release/linux/` keeps v0.24.0 `.deb`/AppImage/SHA256SUMS. `npm run clean:debug` added; earlier owner cleanup cut repo ~42.4 GB -> ~323 MB. Review `docs/reviews/2026-12-22-rolling-backups-v0.25-review.md`. |
| v0.24.0 keyboard shortcuts + maintenance audit | `npm run check` exit 0 at version 0.24.0 on Windows and Linux WSL: **145 UI tests/15 files** (new shortcut test: hide panel -> `2` Tasks -> `N` opens Today/focuses quick-add -> `?` sheet -> Escape -> input ignores keys -> Settings item/Close) + 75 core + 13 desktop + 18 server lib + 1 server main + 3 doctests. Build: initial JS **97.03 KB gzip** (`index-D8-KQiUh.js`, raw 321.17 KB, ~2.97 KB headroom), lazy `ShortcutsDialog-CWADrD6K.js` 0.80 KB, `BackupDialog-DEWEe_E7.js` 1.47 KB, `MoveTaskDialog-TPUAtDJN.js` 1.02 KB, `TagsDialog-DiucF0ho.js` 3.18 KB, `ShareCardDialog-B3ZD4XJz.js` 3.87 KB, `builders-BORzhhUa.js` 4.40 KB, CSS `index-DfAAH2rj.css` 7.90 KB gzip, HTML 0.49 KB. Release portable CDP runtime (PID **30564**, left running clean 61,440-byte schema-v4 DB, title `Ularis`, responding): panel hidden -> key `2` Tasks -> `N` opened panel/overview and focused `.quick-add-input`; `?` opened `Keyboard shortcuts` dialog with N description; Escape closed; Settings -> Shortcuts opened and Close closed; zero exceptions. Rebuilt artifacts: portable exe **16,849,920 bytes** SHA-256 `af54c00b...40a7` (SHA256SUMS 18/18 verified, FileVersion 0.24.0), Desktop `Ularis.lnk` -> `...\release\Ularis\Ularis.exe` verified; NSIS `Ularis_0.24.0_x64-setup.exe` 6,524,190 bytes SHA-256 `b8f243f9...2297` (unsigned; old 0.23 removed); Linux `Ularis_0.24.0_amd64.deb` 7,449,200 bytes SHA-256 `468a016c...f9a8` + AppImage 85,502,456 bytes SHA-256 `1379f927...5491` in `release/linux/` with SHA256SUMS, `.deb` Xvfb+openbox launch smoke `Ularis` 1164x444 + 61,440-byte DB. Review `docs/reviews/2026-12-22-keyboard-shortcuts-v0.24-review.md`; maintenance audit `docs/maintenance-audit.md` + public `CONTRIBUTING.md`. |
| v0.23.0 JSON backup & restore | `npm run check` exit 0 at version 0.23.0 on Windows and Linux WSL: **144 UI tests/15 files** (HTTP backup mapping + App backup dialog export/confirm/restore/invalid JSON) + **75 core** (restore exact/atomic/invalid/schema/empty wipe) + 13 desktop + **18 server lib** (backup route auth/export/restore/validation/atomicity) + 1 server main + 3 doctests. Build: initial JS **96.71 KB gzip** (`index-hbENe9ki.js`, raw 319.90 KB, ~3.29 KB headroom), lazy `BackupDialog-DOf3Xg-m.js` 1.46 KB, `builders-Df6tU1G_.js` 4.40 KB, `ShareCardDialog-DN9-JTux.js` 3.87 KB, `TagsDialog-CloVfSqO.js` 3.18 KB, `MoveTaskDialog-BYe2bfrE.js` 1.02 KB, CSS `index-BuHvllx3.css` 7.80 KB gzip, HTML 0.49 KB. Release portable CDP end-to-end: add `Backup smoke task` -> Settings -> Backup -> Download backup JSON (413 bytes, task + schemaVersion 4) -> add `Should vanish task` -> select backup file via CDP file input -> confirm `Restore backup` -> status `Backup restored.` -> restored task present/extra gone, zero exceptions (PID 30740 stopped; app-data DB backed up/restored 61,440 bytes; test download removed). Rebuilt artifacts: portable exe 16,850,432 bytes SHA-256 `7e42f76f...56f3` (SHA256SUMS 17/17 verified, FileVersion 0.23.0), Desktop `Ularis.lnk` -> `...\release\Ularis\Ularis.exe`; NSIS `Ularis_0.23.0_x64-setup.exe` 6,519,256 bytes SHA-256 `4557c7cd...6563` (unsigned; old 0.22 removed); Linux `Ularis_0.23.0_amd64.deb` 7,447,378 bytes SHA-256 `b14b8e70...d802` + AppImage 85,506,552 bytes SHA-256 `634245f8...7c4fb3` in `release/linux/` with SHA256SUMS, `.deb` Xvfb+openbox launch smoke `Ularis` 1164x444 + 61,440-byte DB. Review `docs/reviews/2026-12-22-backup-restore-v0.23-review.md`. |
| v0.22.0 Task notes editor + lazy export builders | `npm run check` exit 0 at version 0.22.0 on Windows and Linux WSL: **142 UI tests/15 files** (new notes save/reopen/clear test) + 74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests. Build: initial JS **96.46 KB gzip** (`index-BS3tkrqh.js`, raw 318.88 KB, ~3.54 KB headroom), lazy `builders-DrDLT4OI.js` 4.40 KB, `MoveTaskDialog-DAc9NDQQ.js` 1.02 KB, `TagsDialog-3plKis_W.js` 3.18 KB, `ShareCardDialog-DtiMEEKb.js` 3.88 KB, CSS `index-CY9_baj3.css` 7.72 KB gzip, HTML 0.49 KB. Release portable CDP runtime verified add task -> inline edit -> `Task notes` textarea -> save -> reopen prefilled -> Escape cancel, zero exceptions (app-data DB backed up/restored 61,440 bytes). Rebuilt Windows portable exe 16,794,112 bytes SHA-256 `22b7c331...c610a` (SHA256SUMS 16/16), NSIS `Ularis_0.22.0_x64-setup.exe` 6,510,376 bytes SHA-256 `bc21f2b1...5315` (unsigned; old 0.21 removed); Linux `Ularis_0.22.0_amd64.deb` 7,405,466 bytes SHA-256 `fd4b5d1a...27e0` + AppImage 85,469,688 bytes SHA-256 `d6306b04...6257` in `release/linux/` with SHA256SUMS, `.deb` Xvfb+openbox launch smoke `Ularis` 1164x444 + 61,440-byte DB. Review `docs/reviews/2026-12-22-task-notes-lazy-exports-v0.22-review.md`. |
| v0.21.0 Share progress card | `npm run check` exit 0 at version 0.21.0: version check + **141 UI tests/15 files** (5 new `shareCard` builder tests + App share dialog SVG/HTML download/close test) + 74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests. Build: initial JS **99.73 KB gzip** (`index-BO6C75hN.js`, raw 328.26 KB, ~0.27 KB headroom), lazy `MoveTaskDialog-D7t00QNT.js` 1.02 KB, `TagsDialog-C14Ecjhe.js` 3.16 KB, `ShareCardDialog-DCZuFsJx.js` 3.86 KB, CSS `index-CWXdQu1I.css` 7.64 KB gzip, HTML 0.50 KB. Share card privacy tests assert task titles/notes/routine names absent and `javascript:` links rejected; JSON/HTML escaping tests pass. Review `docs/reviews/2026-12-21-share-card-v0.21-review.md`. Release portable CDP runtime verified Settings -> Share card dialog/preview/name update/Close, zero exceptions, screenshot reviewed (actions moved above preview for compact windows). Rebuilt artifacts: portable exe 16,794,112 bytes SHA-256 `ffcecbc7...5f82` (SHA256SUMS 15/15), NSIS `Ularis_0.21.0_x64-setup.exe` 6,507,810 bytes SHA-256 `e184761f...c218` (unsigned, old 0.20 removed); Linux `Ularis_0.21.0_amd64.deb` 7,403,138 bytes SHA-256 `dcd61149...c4b3` + AppImage 85,461,496 bytes SHA-256 `d7c1b550...9d36` in `release/linux/` with SHA256SUMS, `.deb` Xvfb+openbox launch smoke `Ularis` 1164x444 + 61,440-byte DB. |
| CI on GitHub | `origin` = `https://github.com/OopsieLazy/ularis.git`, `main` pushed public. First run `https://github.com/OopsieLazy/ularis/actions/runs/50737516433` on `ff98f26` completed **success** (UI checks, Rust checks, Dependency audits incl. `npm audit --omit=dev` 0 vulns + RustSec `cargo audit`). Run `50739122430` on code-only v0.20 commit `0e27bd1` failed `Verify version metadata` because `CHANGELOG.md` 0.20.0 heading was in the following docs commit; corrected v0.20 release docs commit `d0a7ffc` includes `CHANGELOG.md` and its CI run `https://github.com/OopsieLazy/ularis/actions/runs/50739888344` completed **success** (UI checks, Rust checks, Dependency audits). Later docs-only commit `2bb701d` CI run `50740175465` failed UI checks (`App.test.tsx` Move-task race: panel still showed `Move me` before `refreshPastDay()` settled); fixed in test-only commit `8dbe5f0` (await past-day list + panel absence with `waitFor`, local full `npm run check` exit 0). Runs `50740650843` (`8dbe5f0`) and `50741550703` (`d4ef367`) then failed Rust checks on test `storage::sync_repo::tests::merge_syncs_day_tags_assignments_and_tombstones` (`sync_repo.rs:540: left Some(2026-12-20) vs right Some(2026-12-21)`): device A tag create and device B reassign in the test could land in the same millisecond, so the deterministic equal-`updated_at` tiebreak kept the older `Week tag` row (`"Week tag" > "Next day"`). Fixed in test-only commit `40e7459` by sleeping 3 ms before the reassignment so strictly newer `updated_at` wins; local `npm run check:rust` exit 0. CI run `https://github.com/OopsieLazy/ularis/actions/runs/50742027430` on `40e7459` completed **success** (UI checks, Rust checks, Dependency audits all green). `release.yml` tag/manual workflow remains **unrun** (no tag pushed). |
| Owner playtest launch | Seeded screenshot DB deleted; final **v0.20.0 Ularis** release portable `C:\path\to\Ularis\release\Ularis\Ularis.exe` launched from clean empty schema-v4 local DB (**PID 22976**; restored clean empty migrated DB 61,440 bytes, sync-settings/phone token/tag base absent, clean WebView2 profile -> Large/panel-open 1164 × 444, no demo badge, window title `Ularis`) and **left running**; Desktop `Ularis.lnk` points to it. |

**Not verified / known gaps**

- **Custom desktop frame — native pointer interactions:** moving the window by
  dragging the brand/empty header area and resizing from edge/corner handles
  were not automated with physical mouse input. Component tests cover callbacks,
  capabilities grant seven core window actions (five frame controls + set/
  is-always-on-top for the pin), the built-in drag region +
  `data-tauri-drag-region="deep"` is attached to the header, and header-brand
  double-click maximize was verified via trusted CDP mouse events; maximize/
  restore/minimize/close and all geometry/persistence were verified on the real
  Tauri app. Owner playtest covers drag/resize.
- **Desktop transparency evidence:** `PrintWindow` cannot capture alpha, so
  transparent margins appear black in raw captures; docs screenshots were
  composited over a neutral backdrop with the matching rounded 22 px clip (no
  notches). Tauri `transparent:true`, `shadow:false`, computed transparent
  body/root, and drop-shadow CSS are in place; live desktop show-through was not
  pixel-captured due foreground constraints and is left for owner visual check.
- **Linux frameless/transparent compositing** and Linux resize handles are
  unverified (M5/M6); transparent windows depend on compositor support. If
  undesired or problematic, revert frame commits `4b356d7` + `b35e7b6` while
  keeping layout persistence `9495760`.
- **Layout persistence trade-offs:** stored per browser/WebView2 profile in
  localStorage (not synced across devices; clearing site data resets to Large +
  panel open); blocked/corrupt storage falls back to defaults; Compact or
  panel-hidden relaunch opens at Tauri's default size then shrinks to 844 × 328
  just after mount; selected year/day, note editor expansion, and active tab
  remain session-only.
- **M3.7/M3.8 schedule trade-offs:** routine weekday schedules are editable on
  active routine cards since v0.28.0 (one mask applies to the whole span, so
  past consistency stats recalculate; completed history rows stay); routine
  occurrences still cannot be moved individually to another date, and future
  one-off tasks are read-only in day detail until their date becomes Today
  (cannot rename/delete ahead); heatmap schedule markers
  cover recurring-routine schedules, not future one-off pre-indication; overview
  now loads routine heatmaps on launch and after routine toggles (small local
  query; bundle still under budget); weekday labels English short names.
- **M3.8/v0.11 trade-offs:** export files are Markdown + printable HTML (use
  Print → Save as PDF for PDF; no bundled PDF generator/dependency or native
  drag-out per ADR 0010); right-click custom menu not added; year overview can
  be large if many days have long notes; Linux `.deb`/AppImage/CI artifact
  publishing and code signing remain M5 open; actual owner Linux DNS/TLS deploy
  is remote ops (templates + path-proxy verification only). Task-note editing UI
  was added in v0.22.0 (inline title + optional multi-line notes on Today
  one-off tasks; routine/past/future rows remain read-only in the panel).
- **Bundle headroom:** initial JS is now **99.60 KB gzip** (+0.10 KB from
  v0.19 Ularis/legacy localStorage helpers; only ~0.40 KB left under 100 KB —
  split/lazy-load or revisit budget with owner before any more UI); lazy
  `MoveTaskDialog` **1.02 KB gzip** and `TagsDialog` **3.16 KB gzip**; CSS
  **7.52 KB** gzip (≤ 20 KB); HTML 0.50 KB. M3.7 was 90.40/6.77. Any new
  dependency needs owner approval per ADR 0010 (desktop reqwest ADR 0014 and
  qrcode svg-only ADR 0015 were owner-approved feature dependencies).
- **M4.5 physical day tags phase 1 limits/follow-ups:** tags are opaque
  `?tag=<uuid>` pointers in `day_tags` (schema v4/sync), never task/date/token;
  7 weekly–31 monthly tags reusable; QR labels/NFC NDEF use same URL; NFC
  writing not in-app yet (use NFC Tools/Web NFC); no physical QR/NFC/phone
  hardware test or remote tag tap (release CDP verified dialog create/assign,
  actual QR download, scan URL opens past day, completion + heatmap);
  **remaining physical hardware work deferred until owner funds are available
  (owner decision 2026-12-20, recommended path approved):** always-open PC
  station helper/OS deep-link/auto-start + keyboard-wedge reader validation
  (current scan field in Tags dialog works with keyboard-wedge reader), optional
  in-app NFC writer (Web NFC/NFC Tools), physical QR/NFC/phone hardware tests;
  **one-off task transfer done v0.17** (Move arrow + lazy Move dialog,
  destination today/future in UI; core/server accept any valid date; routine
  occurrences rejected/hidden; routine weekday schedule editing is done v0.28.0
  (per-occurrence moving remains out of scope); moving completed task keeps
  completion timestamp while changing
  heatmap day); past-day completion updates that date's history with current UTC
  completion time; future dates stay read-only; multiple tags may map same date;
  deleting tag is soft; printed label day text is print-time; initial JS headroom
  ~0.5 KB.
- **M4 Sync limits (accepted/documented):** full-snapshot LWW merge uses device
  timestamps (significant clock skew can let an older edit win; deterministic
  tiebreak only on equal timestamps, no manual conflict merge UI); tombstones
  are kept forever (no purge policy); sync `POST /api/v1/sync` has a 4 MiB body
  cap (desktop error / server 413 above it) and full snapshots rewrite all rows
  in one transaction (fine for personal scale, not cursors/incremental); token
  reuse has no per-device revocation/audit + local `sync-settings.json` relies
  on OS user-profile ACLs on Windows (Unix mode 600); plain HTTP only safe over
  loopback/Tailscale/trusted LAN (HTTPS via rustls/reverse proxy recommended);
  phone PWA remains online-only (no offline phone write queue); physical
  second-desktop/real-phone remote sync run not performed (real release desktop
  + local token-protected server verified; core/server tests simulate devices);
  no certificate pinning. Desktop sync refresh does not clobber dirty note
  drafts; day-detail note shows read-only view and refreshes when clean.
- **v0.20.0 release gaps (explicit, supersedes v0.19.0 gaps below):** NSIS
  `Ularis_0.20.0_x64-setup.exe` (6,503,681 bytes, SHA-256 `5f5b1922...75b4`)
  is **unsigned** (SmartScreen warning possible; code signing out of scope);
  NSIS install 0.19 -> launch/create-task -> upgrade 0.20 -> uninstall was
  verified silently on the **current Windows 11 profile** but **not** in a
  separate clean OS VM/new Windows user profile, and interactive wizard pages
  (license page visual/etc.) were not clicked in silent mode; MSI/WiX,
  auto-update, GitHub Release publishing, and signing are not implemented.
  Linux `.deb`/AppImage was **not built locally** (scaffold + workflow
  configured; runtime/dependency validation pending), and
  `.github/workflows/release.yml` is **unrun** (no `v0.20.0` tag pushed —
  workflow uploads workflow artifacts + checksums only, no GitHub Release
  publish/signing). Local `cargo audit` was not run (CI RustSec `cargo audit`
  passed in Dependency audits on first run; npm prod audit 0 vulnerabilities).
  Owner decided **not to pursue trademark registration** and may host project
  pages under **nottco**/Cloudflare; formal Ularis name clearance was not
  performed (not needed per owner; respect third-party rights). License is MIT.
  - **v0.19.0 release gaps (historical, now mostly superseded by v0.20.0):** NSIS
  `Ularis_0.19.0_x64-setup.exe` (4,604,548 bytes, SHA-256 `ec5b1e8c...84a5`)
  was built locally but **clean-profile install/upgrade/uninstall was not
  executed** (unsigned; code signing out of scope); Linux `.deb`/AppImage was
  not built locally (script + workflow configured; runtime/dependency
  validation pending); `.github/workflows/ci.yml` + release.yml parse as YAML
  but **have not run on GitHub**; `cargo audit` was not run locally (npm
  production audit: 0 vulnerabilities); release workflow uploads workflow
  artifacts + checksums only (no GitHub Release publish or signing). Formal
  trademark/domain/store/social clearance for **Ularis** not performed
  (`ularis.com` and GitHub handle are taken; preliminary `ularis.app`/
  `ularis.io` or `getularis.com`/`ularisapp.com`; derived alternatives
  Tularion/Ularisio/Ularion/Ularity documented); SPDX license/LICENSE still
  pending. Legacy desktop migration copies DB/settings/token rather than
  moving (old `%APPDATA%\com.tabular.desktop` folder remains available for
  manual cleanup); server `TABULAR_*`/existing `tabular.db` fallbacks are
  transitional and should be removed in a later release once deployments are
  updated.
- **Previous gaps still open:** physical phone install-to-home-screen/real-device
  touch/PWA test; HTTPS reverse-proxy deployment on a real Linux host; Linux
  desktop/server runtime; CI on GitHub; native screen-reader session;
  `npm run dev:desktop` hot-reload flow; cold/warm startup + idle desktop memory
  + server RSS budgets (M6); password-manager/autofill behavior of token input;
  remaining M4.5 physical hardware items deferred until owner funds (always-open
  station helper, in-app NFC write flow, physical QR/NFC/phone hardware tests;
  one-off task transfer done v0.17), remaining M5 Linux/CI runs + installer
  clean-profile verification + install guides, M6 hardening/v1, and auditing
  CI dependency-scan results once workflows run (security audit done manually;
  residual risks listed in `docs/reviews/2026-12-20-security-audit.md`).
- **Accepted M3.5 trade-offs remain:** Large square-cell auto-fit fills card
  width only (vertical whitespace remains at 420 px content height); phones
  below fitted minimum keep 10 px cells + internal horizontal scroll so
  Large/Compact grids look identical there; browser tabs cannot physically resize
  window on Compact/Today changes (desktop shrinks to 844 × 328 widget window).

## 3. How to pick up

```bash
npm install
npm run check                          # version check + UI + Rust checks
npm run version:check                  # single-source version consistency
npm run package:windows                # release/Ularis + SHA256SUMS.txt
npm run package:windows:installer      # NSIS installer artifact (unsigned)
npm run dev:desktop                    # Tauri dev window (not yet smoke-tested)
npm run dev:ui                         # Vite dev: badged in-memory demo (?demo=1 explicit)
npm run tauri --workspace @ularis/desktop -- build --debug --no-bundle
npm run build:ui && npm run server     # http://127.0.0.1:4173 (health + UI + /api/v1)
# token/LAN/phone hosting: read docs/hosting.md first
# release process/checklist: read docs/release.md + CHANGELOG.md
```

Read in order: `docs/roadmap.md` → `docs/ARCHITECTURE.md` → this file →
relevant ADR/review (`0004`–`0015` and M3–M4.5 reviews) → `docs/hosting.md` if
touching server/PWA, `docs/release.md` for packaging/versioning/releases,
`docs/name-research.md` before any public naming/domain work. Run
`npm run check` before finishing code changes.

## 4. Owner decisions (status)

1. **Roadmap M1–M6: APPROVED**; sync at M4. M0–M3 + owner-directed
   M2.5/M3.5/M3.6/M3.7/M3.8/M3.9 Done; **M4 Sync Done 2026-12-20** (ADR 0014):
   phase 1 core merge engine + authenticated `POST /api/v1/sync` + schema
   version guard; phase 2 owner-approved direct Rust `reqwest` in desktop crate
   + reuse of server access token, local `sync-settings.json`, manual/auto sync,
   offline/error status, Settings menu Sync item/dialog, live UI refresh, verified. Limits:
   LWW clock skew, token reuse/no per-device revocation, 4 MiB cap, unbounded
   tombstones, phone PWA online-only (no offline phone write queue), no physical
   second-device/remote test.
   **Owner-directed M4.5 (2026-12-20 physical wall-calendar ask + "Continue/Go"):**
   reusable QR/NFC unique-ID day tags (7–31), linked mapping (not task data on
   tags), phone + always-open PC scanning opens linked day, complete undone
   tasks, saves/syncs; kept in Ularis (not separate calendar app); **phase 1
   Done 2026-12-20** (ADR 0015): schema v4 `day_tags`, auth routes/commands,
   deep links, past-day completion, lazy Tags dialog/printable QR labels,
   hardware recommendation; **phase 2 one-off task transfer done 2026-12-20
   (v0.17):** Move arrow on one-off Today/past rows + lazy Move task dialog
   (today/future destination, title/notes/completion preserved, lists + heatmap
   refresh), core/server/desktop/HTTP/demo `transferTask`, routine occurrences
   rejected/hidden; always-open station helper, in-app NFC write, and physical
   hardware tests remain pending.
   **Security audit 2026-12-20** requested/recorded with fixes + residual risks.
   **Owner-directed v0.16 UI refinement (2026-12-20):** footer action pills and
   header Phone pill consolidated into header **Settings** dropdown (recommended
   including Phone; desktop Phone access/Day tags/Sync/Year overview; browser/
   PWA Year overview only) with keyboard/outside-click/focus handling; footer
   restored to Today stat + plain legends; compact fits (Settings 85×34, brand
   gap 17, footer 746×27).
   **Owner-directed v0.18 (2026-12-20 prompt):** deferred remaining M4.5
   physical hardware work in the roadmap until funds are available and
   confirmed the recommended physical scanner/NFC path (NTAG213/215 NFC NDEF
   tags + printed QR labels, phone camera/NFC into HTTPS Tailscale PWA, USB 2D
   QR/NFC keyboard-wedge reader/always-open PC station helper, optional in-app
   NFC write, physical hardware tests) will be implemented then. Asked to verify
   the "Ularis" name and recommend fitting alternatives: `docs/name-research.md`
   records public evidence that "Ularis" is used by active products/stores/
   registries and preliminary-checked candidates **Fernwins / Plotfern /
   Yeargrove / Tallyear** (plus Heatfern caveat), pending owner decision; no
   rename performed. Agent continued M5 release engineering: version 0.18.0
   single-source check, CHANGELOG, release checklist, portable SHA-256 manifest,
   NSIS installer build, Linux bundle script, CI dependency-audit job + tag
   release workflow config. Remaining: M5 Linux/CI runs + installer clean-profile
   verification, M6 hardening/v1, owner license/remote decisions.
   **Owner-directed rename decision (2026-12-21):** owner selected **Ularis**
   (derived from Tabularis), asked for a few more names based on that
   derivation, and chose **safe migration** + **root-folder rename after content
   commits**. `docs/name-research.md` checks Tabularis itself (taken by active
   Tauri + React SQL client `tabularis.dev`), Ularis (npm/crates free,
   `.app`/`.io` free at check, `.com`/GitHub handle taken, minor music/dev-alias
   mentions) and derived candidates **Tularion** (cleanest), **Ularisio**,
   **Ularion** (caveat), **Ularity** (caveat). Content rename executed in
   **v0.19.0** (`9a679bb`): packages/crates/binary/UI/PWA/Tauri identifier
   `com.ularis.desktop`/docs/CI/deploy + safe legacy desktop DB/settings/token
   copy, `ULARIS_*`/`tabular.db` env/DB fallbacks, and `ularis.*` localStorage
   migrations (tests added). `docs/rename-plan.md` records the resolved
   decisions, inventory, staged commits, verification, and rollback; final
   root-folder refactor + rebuilt release/runtime evidence are recorded below
   after content commits.
2. **Owner-directed M2.5 (2026-12-18 prompt):** adaptive GitHub-like heat
   colour scaling + Tasks tab with per-task consistency heatmaps — requested
   directly ("Go"), implemented and verified (ADR 0004; roadmap v0.5 approval
   log).
3. **Owner-directed M3.5 (2026-12-19 prompt):** owner approved current build
   and requested scaling the GitHub-style heatmap large within the white card
   plus a toggle for smaller heatmap/window. Focused answers selected **auto-fit
   square cells** filling card width (vertical whitespace accepted) and a
   separate **Large / Compact** toggle where Compact hides panel + shrinks
   desktop window to the compact footprint while Large restores prior
   window/panel state; Today toggle stays as is. Implemented and verified
   (ADR 0006; roadmap v0.6 approval log).
4. **Owner-directed M3.6 (2026-12-19 prompt):** owner asked to keep
   Large/Compact and Today-panel states across launches and to add stylized
   rounded-widget desktop window chrome with a punch-out-card border, explicitly
   asking for a commit checkpoint before the frame experiment. Focused answers
   selected **layout-state persistence** (Large/Compact + Today panel open/
   closed; matching launch window footprint; year/today, selected day/note/tab
   reset) and a **custom frameless rounded desktop window** with a **notched
   outer frame** (transparent shadow margin, 28 px title rail, integrated
   minimize/maximize-restore/close controls, 8 pointer resize handles, rounded
   paper card, inset hairline, side cutouts). Layout persistence committed at
   `9495760` (ADR 0007); visual frame experiment committed separately at
   `4b356d7` (ADR 0008) so it can be reverted independently. Implemented and
   verified.
   **Owner follow-up same day (v0.8):** asked to remove the separate titlebar
   and hole punches, shift the top button set and add Minimize/Maximize/Close
   onto the same header line with matching spacing/styling (logo left/buttons
   right), and keep rounded-card styling. Refinement committed at `b35e7b6`:
   existing header is the drag/title row with integrated `Window controls` pill
   matching year-nav/icon-button styling; no title rail/notch mask; card keeps
   rounded 22 px paper/inset ring/hairline/drop shadow; logical windows shrink
   to **1164×444** / **844×328** (min **384×324**) preserving 1140×420 /
   820×304 card geometry. ADR 0008 amended with amendment history; verified on
   real WebView2 (header same-row fit at both sizes, controls, maximize/restore,
   header-brand double-click, persisted Compact relaunch, close, zero console
   errors); screenshots refreshed with rounded clip. Owner visual sign-off on
   the amended frame requested; frame spans `4b356d7` + `b35e7b6` as separately
   revertible commits.
   **Owner-directed v0.10 (2026-12-19 prompt):** requested day-specific
   scheduling (weekday routines + future one-off tasks, optional heatmap
   colour/gradient), click/right-click task/day note export as text/PDF (no OS
   drag-out needed), and a full-year downloadable overview (heatmap/data/notes/
   tasks). Owner approved the agent plan/roadmap recommendation, chose **both**
   schedule types, delegated export overview + format priority to recommendation
   (task+day notes), and accepted click download. Recorded M3.7 (ADR 0009:
   weekday mask migration 0003, Today quick-add Day date field, accessible
   teal-blue schedule dots/legend/tooltip/aria, both schedule models) —
   implemented and verified; M3.8 (ADR 0010: click downloads, Markdown/text
   task/day + self-contained printable HTML year overview, no PDF dependency or
   drag-out plugin) approved next; M4 sync ADR now **0011**.
5. **M1/M2 layout (ADR 0002/0003/0008):** right-hand Day panel with Today
   toggle; M2 extended into Today + read-only day detail + collapsible daily
   note and raised open height to 420 content area. M2.5 adds Overview/Tasks
   tabs (Tasks full-width); M3.5 adds Large/Compact size toggle; M3.6 persists
   that layout and wraps the desktop shell in a frameless transparent widget
   window (logical 1164 × 444 open / 844 × 328 compact / min 384 × 324,
   preserving 1140 × 420 / 820 × 304 content geometry).
6. **Phone approach: CONFIRMED + implemented (2026-12-18, "yeah #3 good")** —
   v1 phone experience is the installable PWA served by self-hosted backend, no
   native wrapper planned for v1 (ADR 0005).
7. **Open source: YES — MIT adopted v0.20.0 (2026-12-21)** — root `LICENSE`
   (Copyright (c) 2026 Ularis contributors), `license: MIT` + `LICENSE` check in
   `npm run version:check`; metadata aligned in package/Cargo/Tauri manifests.
   Owner will not pursue trademark registration; project pages may live under
   **nottco** (Cloudflare website). Anyone may use/modify/redistribute under MIT
   with copyright + license notice and no warranty.
8. **Repo hygiene (2026-12-21):** agent skills/instructions and GitHub
   workflow files are **local-only and git-ignored** (`.opencode/`,
   `.github/workflows/`, `AGENTS.md`, `deepseek.md`, `docs/skills.md`); the
   public repo keeps product source and docs only.
9. **Commits:** owner wants a readable commit timeline on `main`; granular
   conventional commits used; checkpoint requested before the frame experiment
   honored (`9495760` then `4b356d7`, baseline `4a4ed76`).
10. **Git remote:** configured `origin` =
    `https://github.com/OopsieLazy/ularis.git` (public); `main` pushed; GitHub
    Actions CI runs on `main` — first run `50737516433` on `ff98f26`
    **success** (UI/Rust/Dependency audits); release workflow tag run pending.

## 5. Next step — M4.5 hardware on hold (owner funds) + remaining M5/M6

**Current state:** **v1.1.0 desktop updater + release workflow + accessibility hardening (2026-12-26) is complete, tagged and published** on `main` (ADR 0029; separate sync fix commit `eaffd7d`). Released updater via `tauri-plugin-updater 2.14.1` Rust commands + pinned key/GitHub Releases `latest.json`, lazy prompt/progress dialog + optional launch check, public tag release workflow with dry-run, updater secret configured, annotated tag `v1.1.0` on `5d7e9a0` and GitHub Release https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0 published by run `52024140503` (Windows portable/NSIS + updater sig, Linux .deb/AppImage + updater sig, checksums, latest.json); post-publish live portable check reports "Ularis 1.1.0 is up to date."; accessibility hardening (skip link, shortcut metadata, modal inert, prefers-contrast more, focus/status/error descriptions). Final local `npm run check` exit 0: 224 UI/23 + 94 core + 8 backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests + hub; bundle 97.60 KB Vite / 96.52 KB check JS, CSS 11.48/11.35 KB, HTML 0.49 KB. Published Windows builds remain unsigned (owner backburnered certificate; Tauri signature + published SHA-256 manifests; SHA-256 not SmartScreen trust); real installed 1.0.9 -> 1.1.0 upgrade via live manifest passed; clean-VM/real Linux checks remain open. Review `docs/reviews/2026-12-26-v1.1.0-assistive-and-updater-review.md`; ADR 0029; `docs/signing.md`.

**Remaining work (owner-accepted known issues / post-v1 ops):** M5 remaining: real Linux desktop compositor check
(frameless/transparency/resize), clean Linux VM package-manager install test,
optional separate clean Windows OS VM/interactive installer wizard visual
check, install-guide owner sign-off (`docs/install.md`); Windows Authenticode
certificate/cloud signer is backburnered by owner (published builds unsigned;
Tauri signature + SHA-256 manifests); real installed older-version -> newer
version upgrade test done (1.0.9 -> 1.1.0); M6 hardening/v1 (v1.1.0 tag and
GitHub Release are done): desktop
idle-memory budget revised by owner per ADR 0018 (≤350 MB working set / ≤250 MB
private commit; measured 334.3/187.4 MB passes; original 120 MB not met),
**assisted/automated Disability accessibility pass done v0.32.0** (ADR 0020),
**"waiting on / delegated to" task metadata + schema v5 done v0.33.0** (ADR
0021), **desktop Always on top pin done v0.34.0** (ADR 0022; 176 UI/19 tests +
release WebView2 OS-pin/relaunch/axe smoke), **Node 22 LTS toolchain verified/
pinned done v0.39.0** (Node 22.24.0 / npm 10.9.9; engines >=22.12.0;
.nvmrc/.node-version; clean npm ci + full check + smokes/artifacts under Node
22; no app change; review
`docs/reviews/2026-12-25-node-22-lts-toolchain-v0.39-review.md`), **code-growth simplification pass
done v0.35.0** (shared `backendHelpers.ts`, lazy demo backend, dead/internal
cleanup; 178 UI/19 tests + Chrome static/WebView2 smokes; no feature/schema/
dependency change), **Undo restore feedback + clearer empty hints done v0.36.0**
(4 s restored notice, retry on failure, clearer empty copy; 180 UI/19 tests +
Chrome static/WebView2 smokes; no schema/dependency change), **hosted offline
cache + offline PWA writes done v0.37.0** (ADR 0023: separate IndexedDB cache,
local-first writes, `/api/v1/sync` merge/offline reopen/status badge; 188
UI/20 tests + real server offline/reconnect smoke; no server/schema/dependency
change; QR pairing moved last by owner), **human Disability accessibility pass
remaining** (disabled participants/native NVDA/JAWS/Narrator/VoiceOver/
TalkBack, switch/voice control, real phones) + heatmap 10–24 px 2.5.8
target-size owner decision, manual native screen-reader/contrast pass, tray
icon/daily reminder notifications/global quick-add hotkey (new Tauri plugins
and owner platform/UX decisions), real Linux desktop memory/compositor/clean-VM
checks, browser-local off-device/encrypted backup + optional static
browser-to-server sync follow-ups, QR pairing (moved last), native mobile vs
PWA decision, owner-accepted known issues in `docs/known-issues.md`, v1.0.0 tagged; M4.5 physical hardware remainder deferred until owner funds; owner
playtest sign-off (v0.38 accessibility quick pass, v0.37 hosted offline cache/offline phone writes, v0.36
delete/Undo restore feedback + empty hints, v0.35 lazy demo/simplification,
v0.34 Always on top pin, v0.33 waiting-on flow,
assisted accessibility fixes/modal focus,
browser-local Browser only mode/backup, Settings menu/a11y, schedule edit, NSIS
wizard visual, phone/hardware, portable folder, Tags/Sync/Move flows); remote
Linux DNS/TLS deploy is remote ops using `deploy/` + `docs/hosting.md`.
Initial JS headroom is ~1.24 KB gzip Vite (98.76/100 KB; check:bundle 2.38 KB;
lazy hosted offline backend 1.67 KB + shared backendHelpers 1.10 KB +
demoBackend 1.93 KB + browserLocalBackend 4.58 KB + builders 4.74 KB +
ShareCardDialog 3.95 KB + TagsDialog 3.28 KB + BackupDialog 1.86 KB +
MoveTaskDialog 1.09 KB + ShortcutsDialog 0.87 KB; CSS 8.54 KB / 20 KB) - keep
UI split/lean. Evidence and budget status are in
`docs/performance-a11y-evidence.md` (v0.30),
`docs/disability-accessibility-pass.md` (v0.32), ADR 0021/review (v0.33),
ADR 0022/review (v0.34), simplification review (v0.35), Undo/empty review
(v0.36), hosted offline cache ADR 0023/review (v0.37), accessibility quick
pass ADR 0024/review (v0.38), Node 22 LTS toolchain review (v0.39), static app
hub ADR 0025/review (v0.40) and reviews; maintenance
audit risks/calendar/
streamlining in `docs/maintenance-audit.md`; public contributor guide
`CONTRIBUTING.md`. Automatic desktop backups live in `<app data>/backups/`;
browser-local data lives in IndexedDB `ularis-browser` (JSON backup
recommended before clearing site data); server scheduled JSON backups/recovery
in `docs/hosting.md` section 7; run `npm run clean:debug` when `target/`
grows. Maintenance gates: `npm run check:bundle` (in `check:ui`),
`npm run audit:deps`, `npm run version:bump -- <ver>`,
`npm run release:verify`; schema changes must follow
`docs/backup-compatibility.md` + v4/v5/v6 fixtures and conversion tests.
Owner-approved simple improvements backlog + OpenCode agent integration future
plan are in the roadmap future section (`docs/product-research.md` has GTM
playbook); task notes editor v0.22.0; routine schedule editing v0.28.0; server
backups + corrupt-DB guidance v0.29.0; performance/a11y evidence + menu label
fix v0.30.0; desktop idle-memory budget revision ADR 0018; browser-local
IndexedDB static PWA v0.31.0; assisted/automated Disability accessibility pass
v0.32.0; waiting-on metadata + schema v5 v0.33.0; desktop Always on top pin
v0.34.0; code-growth simplification pass v0.35.0; Undo restore feedback +
clearer empty hints v0.36.0; hosted offline cache + offline PWA writes v0.37.0;
QR pairing moved last by owner; human Disability accessibility
pass remains unchecked on roadmap
(owner-added 2026-12-23).

**Next step options (owner direction):**
0. **Rename Tabular -> Ularis — DONE (v0.19.0, 2026-12-21):** content, docs,
skill, repo directory, release artifacts, screenshots, and runtime/legacy
migration verification complete; review in
`docs/reviews/2026-12-21-tabular-to-ularis-rename-review.md`, plan/decisions in
`docs/rename-plan.md`. Keep legacy `com.tabular.desktop` copy and transitional
`TABULAR_*`/`tabular.db` fallbacks until an owner-approved future cleanup.
1. **M4.5 hardware remainder — on hold until owner funds are available:** the
   recommended path is approved (NTAG213/215 NFC NDEF + printed QR labels, USB
   2D QR/NFC keyboard-wedge reader + always-open PC station helper, optional
   in-app NFC write, physical QR/NFC/phone playtest); resume implementation and
   purchases then. One-off task transfer is done (v0.17); phase 1 works now with
   phone camera QR/NFC NDEF URL and PC keyboard-wedge reader typed into Tags
   dialog scan field.
2. **M5 remaining (next):** Linux `.deb`/AppImage build + launch smoke is
   **done** (v0.20.0, WSL Ubuntu 24.04 Xvfb+openbox; artifacts in git-ignored
   `release/linux/`; `docs/install.md` added). Remaining: test on a real Linux
   desktop compositor for frameless/transparency/resize (revert frame
   `4b356d7`+`b35e7b6` if needed keeping layout `9495760`), clean Linux VM
   `apt install ./*.deb`/AppImage check, optional separate clean Windows OS
   VM/interactive installer-wizard/license-page visual check (silent
   current-profile install 0.19 -> create task -> upgrade 0.20 -> data preserved
   -> uninstall preserving app data already passed v0.20.0), install-guide owner
   sign-off, and release tag/publish decision; then mark M5 Done. GitHub
   workflows are local-only/git-ignored (no automatic Actions runs).
3. **M6 hardening/v1:** measured performance/a11y evidence + Settings menu
   label-in-name fix **done v0.30.0**; **finite recurring routines done v0.41.0**
   (ADR 0026: optional inclusive `routines.end_date` + Repeat presets, Ended
   read-only history, sync/backup v6 with lossless v5/v4 upgrades + backup-v6
   fixture, 200 UI/21 + 82 core + 5 backup-compat + 24 server tests, smokes axe
   0, artifacts/PID 18172; review
   `docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md`);
   **Projects + focused accessible timeline done v0.42.0** (ADR 0027: migration
   0007, lazy Projects tab + Tasks board, one-level subtasks/milestones/parent
   roll-up, finish-to-start cycle rejection + forward push, accessible table +
   original SVG timeline, sync/backup v7 with lossless v6/v5/v4 upgrades +
   backup-v7 fixture, 209 UI/22 + 87 core + 7 backup-compat + 25 server tests,
   smokes axe 0, artifacts/PID 27276; review
   `docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`); **static app hub source/build/check done
   v0.40.0** (ADR 0025: plain HTML/CSS `hub/` + `site.json`, `build:hub` ->
   `hub/dist/` hub at `/` + Ularis at `/ularis/`, `check:hub` in
   `npm run check`, live Chrome axe 0 desktop/mobile; Cloudflare Pages
   deployment/DNS + GitHub Release upload stay owner ops; review
   `docs/reviews/2026-12-25-static-app-hub-v0.40-review.md`); **Node 22 LTS toolchain verified/pinned
   done v0.39.0** (Node 22.24.0 / npm 10.9.9, `engines.node >=22.12.0`,
   `.nvmrc`/`.node-version`, clean `npm ci` + full check + Windows/hosted
   smokes/artifacts under Node 22; review
   `docs/reviews/2026-12-25-node-22-lts-toolchain-v0.39-review.md`); browser-local IndexedDB static PWA
   backend + validated backup/restore + offline shell **done v0.31.0** (ADR
   0019; 163 UI/17 at that step); assisted/automated **Disability accessibility
   pass done v0.32.0** (ADR 0020: modal focus/Escape/trap/restore, forced
   colors, 24 px non-heatmap targets, conditional aria-controls, Tags labels;
   168 UI/18 tests; initial JS 98.92 KB Vite / 97.76 KB check, CSS 8.31/8.24 KB;
   Chrome/WebView2 axe 0; `docs/disability-accessibility-pass.md`); **"waiting on / delegated to"
   metadata + schema v5 done v0.33.0** (ADR 0021: optional 120-char `waitingOn`,
   inline editor, chip/filter, Markdown/HTML/CSV exports, migration 0005,
   lossless v4 backup/sync/browser-local upgrade, v4/v5 fixtures; 171 UI/18 +
   79 core + 4 backup-compat; release WebView2 axe 0);
   **desktop Always on top pin slice done v0.34.0** (ADR 0022: Settings Off/On
   menu item, two core window permissions, `ularis.alwaysOnTop` localStorage
   restored on launch; 176 UI/19 + release WebView2 OS pin/relaunch/axe smoke);
   **code-growth simplification pass done v0.35.0** (shared offline helpers,
   lazy demo backend out of the initial bundle, dead/internal cleanup; 178
   UI/19, 97.47 KB Vite / 96.36 KB check, CSS 8.48/8.40 KB; Chrome static +
   release WebView2 smokes axe 0);
   **Undo restore feedback + clearer empty hints done v0.36.0** (4 s "Task
   restored." status, failure retry keeps Undo bar, clearer Today/day-detail
   empty copy; 180 UI/19, 97.67 KB Vite / 96.58 KB check, CSS 8.52/8.44 KB;
   Chrome static + release WebView2 smokes axe 0);
   **hosted offline cache + offline PWA writes done v0.37.0** (ADR 0023:
   separate `ularis-hosted-cache` IndexedDB, local-first mutations,
   `/api/v1/sync` merge/offline reopen/status badge, online-only restore; 188
   UI/20, 98.18 KB Vite / 97.04 KB check, CSS 8.53/8.46 KB; real server
   offline/reconnect + static + WebView2 smokes axe 0; QR pairing moved last);
   **accessibility quick pass + owner heatmap decision done v0.38.0** (ADR 0024:
   documented exception + alternatives for heatmap 10–24 px; 24 px weekday/Undo/
   routine-confirm targets, completed-title contrast, inline/routine/delete/
   Undo/modal focus return, gate status/focus, Always on top menuitemcheckbox,
   Share preview role=img, quick-add live announcement; 195 UI/21, 98.76 KB Vite
   / 97.62 KB check, CSS 8.54/8.47 KB; live Chrome audit 0 target failures/0
   axe + static/WebView2/hosted smokes; owner live Narrator/keyboard session
   deferred to daytime);
   tray icon, daily reminder notifications, global quick-add hotkey remain
   future (new plugins/owner decisions); backup/
   export/import portable JSON **done v0.23.0**, automatic rolling desktop
   backups **done v0.25.0**, server scheduled JSON backups + corrupt-DB
   recovery guidance **done v0.29.0**, Tasks CSV export **done v0.27.0**,
   maintenance fixture/scripts **done v0.26.0**; remaining: **human Disability
   accessibility pass** (owner live Narrator/keyboard session deferred to
   daytime + external disabled participants/native screen readers/switch/voice/
   phones; heatmap decision resolved ADR 0024), manual native
   screen-reader/contrast pass, export/wipe/import verification, security
   follow-ups (per-IP rate limit, per-device tokens, log redaction, backup
   encryption), real Linux desktop memory/compositor/clean-VM checks,
   browser-to-server sync/off-device encrypted backup follow-ups, native mobile
   wrapper vs PWA decision, refresh README/screenshots, tag v1.0.0.
4. **M4/M4.5 follow-ups (optional):** static browser-local browser-to-server
   sync (hosted phone offline writes done v0.37.0 via snapshot cache), cursor/
   incremental sync, tombstone purge, dev:desktop smoke, physical remote tests.
5. **Owner-approved future backlog (2026-12-21, updated 2026-12-23):** Share
   progress card done v0.21.0; task notes editor + lazy export builders done
   v0.22.0; portable JSON backup/restore done v0.23.0; keyboard shortcuts +
   shortcut sheet and maintenance audit/CONTRIBUTING done v0.24.0; automatic
   rolling desktop backups + status and `npm run clean:debug`/debug-cleanup note
   done v0.25.0; backup/sync v4 fixture + policy, `check:bundle`, `audit:deps`,
   `version:bump`, `release:verify` and Cargo.lock version check done v0.26.0;
   routine weekday schedule editing/moving done v0.28.0; server scheduled JSON
   backups + corrupt-DB recovery guidance done v0.29.0; performance/a11y
   evidence + menu label fix done v0.30.0; browser-local IndexedDB static PWA
   backend + JSON backup/offline shell done v0.31.0 (ADR 0019); assisted/
   automated Disability accessibility pass done v0.32.0 (ADR 0020); waiting-on/
   delegated-to field + chip/filter + schema v5 done v0.33.0 (ADR 0021);
   desktop Always on top pin done v0.34.0 (ADR 0022); finite recurring routines
   done v0.41.0 (ADR 0026); next approved direction is Projects + focused
   accessible timeline v0.42.0 (ADR 0027) plus
   static app hub Cloudflare deployment/DNS + GitHub Release upload (hub
   source/build done v0.40.0), maintenance-audit follow-ups (Node 22 LTS done
   v0.39.0; remaining clean-VM/real-Linux checks, signing decisions,
   off-machine/encrypted backups + restore drills), daily reminders/tray/global
   quick-add hotkey (new Tauri
   plugins/owner decisions), static browser-local browser-to-server sync, CSV
   daily notes/import; **QR pairing moved to last by owner** (offline phone
   writes done v0.37.0); real Linux desktop memory checks + manual
   screen-reader pass + **Disability accessibility pass** (human portion). OpenCode agent
   integration is a future item with Phase 0 recipe / Phase 1 tiny local MCP
   adapter / Phase 2 optional task flags + review/audit (see roadmap future
   section). M4.5 hardware remains deferred until owner funds.
6. **Disability accessibility pass — owner-added 2026-12-23 (assisted/
   automated portion done v0.32.0; human portion not started):** done
   v0.32.0 — shared modal focus/Escape/trap/restore across all dialogs,
   forced-colors heat/routine/focus support, 24 px non-heatmap targets,
   conditional aria-controls, TagsDialog row labels; live Chrome/WebView2 axe 0,
   AX tree 384 interactive/0 empty names, 320 px reflow, reduced motion,
   forced-colors capture `docs/assets/forced-colors-v0.32.png`; evidence
   `docs/disability-accessibility-pass.md` + review. Remaining human pass:
   disabled participants, real NVDA/JAWS/Narrator/VoiceOver/TalkBack, switch/
   voice control, low-vision/motor/cognitive/ADHD load, real phones, Firefox/
   Safari/mobile screen readers; heatmap 10–24 px WCAG 2.2 2.5.8 target-size
   owner decision; record findings/fixes/limits in docs/review before v1.0.
Do not purchase/implement M4.5 hardware before owner funds/hardware are
available; keep public naming on hold until owner decides. GitHub `origin` is
configured and `main` is pushed; workflow files remain local-only/git-ignored,
so no automatic GitHub Actions run for new commits (historical CI runs are
recorded above).

## 6. Gotchas and conventions

- **Never create files differing only in casing in one folder** (Windows/macOS).
  Grid component is `ContributionHeatmap.tsx`, helpers `heatmap.ts`.
- **Window sizes in two places (M3.6 widget frame, amended):**
  `WINDOW_COMPACT = (844.0, 328.0)`, `WINDOW_WITH_PANEL = (1164.0, 444.0)` in
  `apps/desktop/src-tauri/src/lib.rs` and `tauri.conf.json` (`1164×444`,
  min `384×324`, `decorations:false`, `transparent:true`, `shadow:false`).
  CSS `--widget-margin:12px` is the only chrome offset: card = window − 24 px
  margin (1140×420 open / 820×304 compact), using the same padding/gap rhythm
  as the browser app (14/18/18 px + 12 px) so card size equals the approved
  content geometry (header 36, main 1104×340 / 784×224). No titlebar height or
  notch mask. Update all together if changing chrome/size. Opening Tasks asks
  shell for with-panel size; returning to Overview restores `compact ? false :
  panelOpen`.
  **Sizing + persistence state:** `heatmapSize`/`panelOpen` initialize from
  localStorage `ularis.layout` (validated per field; defaults Large + panel
  open; corrupt/blocked storage → defaults) and save via effect. `panelVisible =
  panelOpen && heatmapSize === 'large'`; Compact hides panel/flushes note/resets
  picked date/requests false but keeps `panelOpen` memory; Large restores
  `panelOpen` (true/false); Today toggle shows `aria-pressed={panelVisible}` and
  from Compact calls `openPanel()` (Large + panel true + window true); selecting
  a day from Compact also opens in Large; size/Today toggles render only on
  Overview; size switch sets `autoFocusQuickAdd(false)` so focus stays on header
  toggle. On launch, if stored layout is Compact or panel hidden, App calls
  `setTaskPanelOpen(false)` once after mount; Large + panel-open uses the launch
  default (no extra IPC). Selected year/day, note expansion, and active tab are
  session-only. App tests clear `LAYOUT_STORAGE_KEY` in `afterEach`.
- **Desktop custom frame (M3.6, ADR 0008 amended):** rendered only when
  `backend.mode === 'local'` (Tauri) + `html.desktop-shell` (added
  synchronously in `main.tsx` in Tauri and toggled by App effect). Markup is
  `.desktop-stage` > `.app.app--desktop` containing `DesktopResizeHandles`, then
  the normal `.app-header` + main; `DesktopWindowControls` is appended inside
  `.header-actions` when `isDesktopShell`. There is no titlebar/drag-zone/mask/
  notch markup or CSS: the header itself carries `data-tauri-drag-region="deep"`
  only in desktop shell, so Tauri's built-in drag script handles drag +
  double-click maximize on brand/empty header space (requires
  `core:window:allow-start-dragging`) while ignoring clickable buttons/tabs;
  brand has grab/grabbing cursor and header user-select none. The controls pill
  matches year-nav (padding 3 px, 1 px border, 999 px radius, pale surface,
  subtle shadow) with three 26 px circular buttons matching `.icon-button` and
  a labelled `Window controls` group (Minimize/Maximize↔Restore/Close, close
  soft red danger hover). Maximize state comes from
  `subscribeDesktopWindowMaximized` (onResized/isMaximized) and drives
  `data-maximized="true"` (removes margins/radius/shadow/inset ring/hairline/
  handles). Resize handles are 4 px edges/8 px corners, `aria-hidden`,
  pointer-only mousedown → `startResizeDragging` with
  `allow-start-resize-dragging`, offset clear of the header controls by the
  18 px card padding. Seven narrow core window permissions are granted in
  `capabilities/default.json` (`start-dragging`, `start-resize-dragging`,
  `minimize`, `toggle-maximize`, `close`, plus v0.34.0 `set-always-on-top`/
  `is-always-on-top` for the Settings pin); no new Rust commands/plugins/
  network/CSP. `desktopWindow.ts` no-ops/catches outside Tauri. CSS creates
  transparent html/body/root, 12 px `.desktop-stage` padding + `filter:
  drop-shadow(...)`, `.app.app--desktop` rounded 22 px paper card with inset
  ring box-shadow, inset hairline `::after` (radius 17 px, inset 5 px),
  browser-rhythm padding/gap, maximized edge-to-edge, and desktop-shell flex
  overrides keeping app-main/tab-panel/workspace filling under the ≤920 px
  media rule (otherwise Compact main was 170 px instead of 224 px). Browser/
  PWA/demo never render frame wrappers/classes/controls/drag attr. PrintWindow
  renders transparent margins black → docs screenshots composited over neutral
  backdrop with rounded 22 px clip (no notches); real Tauri runtime verified via
  WebView2 remote debugging (`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=
  --remote-debugging-port=9223`) + WinAPI, see §2.
- **M3.6 rollback:** baseline approved M3.5 is `4a4ed76`; layout persistence
  checkpoint is `9495760`; visual frame spans initial commit `4b356d7` (title
  rail + notches) and refinement `b35e7b6` (integrated header controls, no
  notches, sizes 1164×444/844×328). Revert both frame commits to return to the
  native title bar while keeping remembered layout; revert `9495760` too for
  prior session-only behavior. (Reverting only `b35e7b6` returns to the initial
  title-rail/notch experiment at old sizes.)
- **Auto-fit geometry (M3.5):** `fitHeatmapMetrics(availableWidth,
  weekCount)` in `heatmap.ts` reserves 32 px weekday column+gap, tries gaps
  2–6 targeting 22% gap/cell, caps cell 10–24 px, floors to 0.01 px, falls
  back to 10 px/3 px + existing scroll below fitted minimum. `ContributionHeatmap`
  accepts `size='large'|'compact'`, measures `.heatmap-stage` in layout effect +
  guarded ResizeObserver, applies inline `--cell`/`--gap` on `<figure>` ONLY in
  Large; `data-size` attr; compact relies on CSS-root 10/3. Keep helper
  constants synced with `--weekday-width`/gap CSS. At 1140×420 panel open cells
  are ~11.66 px/2 px (not ~13 due weekday reserve + gaps); vertical whitespace
  remains by owner decision. Phones below ~666 px fitted width use 10/3 scroll
  fallback, so Large/Compact grids look identical there (Compact hides panel).
- **Local dates for ownership:** `toLocalIsoDate`, `isoDate`/`addDaysIso`
  (UTC date math), `NaiveDate` in Rust. Never slice `toISOString()` for "today".
  Routine queries receive caller `today` so server timezone cannot shift streaks.
- **Timestamps:** core `now_utc()` truncates to milliseconds; SQLite text
  `YYYY-MM-DDTHH:mm:ss.sssZ`. Keep shared `storage/codec.rs` for repos.
- **Adaptive heat:** authoritative `crates/core/src/heatmap.rs`; TS mirror only
  for optimistic today recolour + demo/tests. **Always pass `yearPeak` to
  `buildHeatmapWeeks(year, days, yearPeak)`** — omitting it uses fixed default 0
  and silently discards adaptive levels (regression already caught once; App
  passes peak incl. live today). `heat_level_for`/`levelForCompleted` ratios use
  integer cross-multiplication. Floor is 8; bands 25/50/75%; 0 is always 0.
- **Routines:** occurrences are ordinary `tasks` with `routine_id`; lazy
  materialize via `list_day_tasks` (shell-facing command/API GET) while raw
  `list_tasks` stays pure. Partial unique index `(routine_id, task_date)` active
  rows. Archive is permanent, exclusive `archived_on` (archiving today makes
  today unscheduled); open occurrences from archive date soft-deleted, completed
  history kept. Rename updates non-deleted occurrences too. Today UI hides
  per-copy edit/delete for routine rows and shows `Routine` badge. Stats/grid
  computed in core (`get_routine_heatmap`). **Weekdays (ADR 0009):** schema v3
  `routines.weekdays_mask` (bit0=Mon..bit6=Sun, default 127 daily, CHECK 1..127);
  `Routine.weekdays` JSON list 1–7; validate non-empty; materialize/stats/grid/
  demo schedule use `is_scheduled_on`/mask; scheduled-occurrence streaks skip
  off days, today grace only when today scheduled & open; best streak compares
  immediate previous scheduled date; existing create requests without weekdays
  remain daily. **Weekday schedule editing (v0.28.0, ADR 0016):**
  `Database::set_routine_weekdays(id, weekdays, today)` validates non-empty
  1-7, rejects archived routines, updates the existing mask for the whole span
  (past stats recalc), soft-deletes open occurrences not matching the new mask,
  keeps completed rows, and materializes today when newly due; Tauri
  `update_routine_schedule`, HTTP `PATCH /api/v1/routines/{id}/schedule`
  `{weekdays,today}`, demo mirror; UI card `Edit schedule` inline picker +
  `useRoutineData.updateSchedule` then App refreshes Today. Future one-off task
  row actions remain read-only.
- **Future one-off tasks & schedule markers (ADR 0009):** Today quick-add `Day`
  date input uses `scheduleDate: null` to follow today, `min=today`, rejects past,
  confirms future via polite status and resets date; `useTaskData.addTask(title,
  taskDate=today)` only optimistically inserts when `taskDate===todayIso`
  (future task visible read-only in day detail until its date becomes Today).
  Overview runs `useRoutineData` enabled on both tabs, builds
  `Map<date,{scheduled,completed}>` from routine heatmap day flags (today live
  from tasks), passes `scheduleDays`; ContributionHeatmap adds `data-schedule`
  teal-blue corner dot (done/partial/missed/open/upcoming shapes) + tooltip line
  + aria + footer legend. Toggling a routine occurrence calls
  `useRoutineData.refresh` so markers/stats update; never rely on colour alone.
- **Settings menu accessible names (v0.30.0):** menu item visible spans must
  stay separated by explicit whitespace text nodes (`{' '}`) and each
  `aria-label` must contain the visible label plus metadata tokens
  (`Phone access Off`, `Day tags QR / NFC`, `Sync Off`, `Year overview HTML
  ? print to PDF`, `Tasks CSV Spreadsheet`, `Share card SVG / HTML`,
  `Backup JSON`; `Keyboard shortcuts` contains visible `Shortcuts`). Axe's
  label-content-name-mismatch compares tokens against visibleVirtual text
  without inserting spaces between adjacent spans; keep the automated
  `a11y.test.tsx` menu test + live axe audit passing.
- **Browser-local static PWA backend (v0.31.0, ADR 0019):** lazy-loaded
  `browserLocalBackend.ts` implements `TaskBackend` mode `browser` and
  stores one canonical schema-v4 JSON snapshot in IndexedDB database
  `ularis-browser` (store `kv`, key `snapshot`). Mutations serialize through
  a queue, validate on a draft, persist via one `readwrite` transaction, and
  only replace in-memory state after success; failed writes leave prior state.
  `importBackup` validates schemaVersion 4, UUID/date/timestamp/weekday/
  duplicate rules and title/notes/body/day-tag limits before replacing data.
  `Root.tsx` selects it only via `?local=1`/remembered
  `ularis.storageMode=browser` or explicit **Use this browser only** on the
  unreachable gate; `?local=0` clears; Tauri ignores pref; `?demo=1` stays
  in-memory. Keep the backend lazy-loaded (initial budget 100 KB JS) and test
  engine changes via `createBrowserLocalBackendWithPersistence` memory adapter
  + real Chrome static/offline smoke for IndexedDB/service worker. Browser data
  is per browser profile/origin; clearing site data erases it unless backed up;
  no browser-to-server sync or automatic backup status yet; tag provisioning
  remains desktop-only, imported tags resolve `?tag=`.
- **Desktop Always on top (v0.34.0, ADR 0022):** `Settings -> Always on top`
  is desktop-only; `setDesktopAlwaysOnTop` returns the applied boolean or
  `null` (keep prior state and do not save on `null`); preference key is
  `ularis.alwaysOnTop` (`"true"`/`"false"`, default Off) and restores on launch
  only when saved true. Only two extra core window permissions are allowed:
  `core:window:allow-set-always-on-top` and
  `core:window:allow-is-always-on-top`; do not add plugins/filesystem/shell/
  network permissions for cosmetic window features. Tray/reminder/global
  hotkey still need an explicit dependency/platform decision.
- **Finite recurring routines & schema v6 (v0.41.0, ADR 0026):** optional
  inclusive `routines.end_date` (migration 0006; JSON `endDate`; NULL =
  ongoing). `create_routine_with_schedule(title, start_date, weekdays, end_date)`
  validates end >= start and at least one selected weekday in the window;
  materialization/stats use the inclusive cutoff; current streak is 0 after the
  end date; ended routines reject rescheduling and hide actions in UI. Repeat
  presets: 1 week = start + 6 days, 2 weeks = +13, 1 month = clamped next month
  minus 1 day, Custom >= today. `SYNC_SCHEMA_VERSION = 6`; restore/merge/import
  accept v6 and upgrade v5 (`endDate = null`) or v4 (also `waitingOn = ""`);
  older/future versions reject atomically; keep `backup-v4/v5/v6.json`
  fixtures. Browser-local parses schemas 4/5/6 and writes canonical v6; old
  v0.40 sync peers reject v6 responses clearly and must update both sides.
- **Project scheduling, resources, baselines & schema v8 (v1.0.0, ADR 0028):**
  projects add working weekdays mask (default 127), non-working dates JSON
  (<=500), currency (<=12), baseline_saved_at; tasks add assignee (<=80),
  cost_cents (0..1e12), baseline_start_date/baseline_end_date; dependencies
  add dependency_type (FS/SS/FF/SF) and lag_days (0..3650). WorkCalendar drives
  FS/SS/FF/SF shifts and working-day durations/CPM; dates push forward
  minimally and never earlier; parent dates auto-span children and parents
  cannot be new dependency endpoints; baselines snapshot active dates; derived
  critical IDs live on ProjectDetail; drag move/resize uses normal task edit
  API with table keyboard alternative. `SYNC_SCHEMA_VERSION = 8`; restore/
  merge/import accept v8 and upgrade v7 (v8 scheduling defaults), v6, v5, v4;
  reject v3/v9+ atomically; duplicate active edges collapse; keep
  `backup-v4/v5/v6/v7/v8.json`. Browser-local parses 4-8 and writes canonical
  v8; old v0.42 peers reject v8 clearly; update both sides.
- **Projects, subtasks, dependencies & schema v7 (v0.42.0, ADR 0027):**
  migration 0007 adds `projects`, `project_dependencies` (unique active
  `(project, predecessor, successor)`), and task `project_id`,
  `parent_task_id`, `end_date` (inclusive), `is_milestone`. One subtask level
  (same-project non-milestone parent; no routine occurrences), milestones are
  single-day without end date/subtasks, parent completion rolls up from direct
  children (parent toggle toggles direct children). Finish-to-start dependencies
  reject self/cross-project/missing/duplicate/cycles; adding/editing pushes
  successors forward minimally in topological order (pred end + 1 day, preserve
  duration, never pull earlier). Deleting a project detaches active tasks as
  ordinary tasks; deleting a parent detaches active subtasks and removes
  touching dependencies; `transfer_task` rejects project tasks. `SYNC_SCHEMA_VERSION = 7`;
  restore/merge/import accept v7 and upgrade v6 (empty project arrays + null/
  false task fields), v5 (also routine `endDate = null`), and v4 (also
  `waitingOn = ""`); older/future reject atomically; active duplicate dependency
  edges collapse on merge; keep `backup-v4/v5/v6/v7.json` fixtures. Browser-local
  parses 4/5/6/7 and writes canonical v7; old v0.41 sync peers reject v7
  responses clearly and must update both sides. Project tasks are normal task
  rows in Today/day detail/heatmap with a Project badge and hidden Move arrow.
- **Waiting-on metadata & schema v5 (v0.33.0, ADR 0021):** optional task field
  `waitingOn` (JSON) / `waiting_on` (SQLite) is trimmed and capped at 120
  chars in core and mirrored TS validators; omitted update leaves it unchanged,
  `""` clears. `SYNC_SCHEMA_VERSION = 5`; `restore_sync_snapshot`,
  `merge_sync_snapshot`, backup routes/desktop import, and browser-local load/
  import accept v4 and default `waitingOn` empty before validation; other
  versions reject atomically. Keep `backup-v4.json` untouched and add future
  fixtures/conversions per `docs/backup-compatibility.md`; old v0.32 sync peers
  reject v5 responses clearly and must update both sides. UI chips/filter show
  open waiting tasks only (completed hide chip but keep data); filter resets on
  day switch via date state (no state-setting effect). Extend task/day/year/CSV
  export tests when changing exports; CSV appends new columns at the end.
- **Modal focus & accessibility (v0.32.0, ADR 0020):** all dialogs must call
  `useModalFocus(dialogRef, onClose, options)` and attach `ref` + `tabIndex={-1}`
  to their dialog section; it moves focus inside, traps Tab/Shift+Tab, closes
  on Escape unless busy, and restores focus to trigger or fallback selector.
  Forced-colors CSS maps heat levels through `Canvas`/`CanvasText` 0/24/46/70/
  100% and `Highlight` focus/schedule markers; keep new colors/icons readable
  in forced-colors and do not rely on color alone. Non-heatmap interactive
  targets must be at least 24 px (task checkbox visual 16 px inside 24x24
  label; quick-add date 24 px; task title min-height 24 px). Heatmap cells are
  intentionally dense 10–24 px (known WCAG 2.2 2.5.8 limit/owner decision);
  do not claim full 2.5.8 conformance. Evidence:
  `docs/disability-accessibility-pass.md`; human disabled-user/native screen-
  reader session still open.
- **Desktop idle-memory budget (ADR 0018, owner-revised 2026-12-23):** the
  budget is **≤ 350 MB summed process-tree working set and ≤ 250 MB private
  commit** on the Windows 10/11 WebView2 reference (Tauri `Ularis.exe` + all
  WebView2 child processes, clean release at 20 s idle), measured 334.3 MB /
  187.4 MB (7-process tree; working set double-counts shared WebView2 pages,
  private commit is the stricter guardrail). The original pre-measurement
  120 MB budget was not met; do not silently change thresholds - record
  measurements/environment in `docs/performance-a11y-evidence.md`. Linux
  WebKitGTK desktop memory is still unmeasured (part of M5 real-Linux check).
- **Server scheduled backups (v0.29.0, ADR 0017):** `crates/server/src/backup.rs`;
  env `ULARIS_BACKUP_DIR` enables (`ULARIS_BACKUP_INTERVAL_HOURS` default 24,
  1-168; `ULARIS_BACKUP_KEEP` default 7, 1-365; invalid values exit 2). Files
  `ularis-server-YYYY-MM-DDTHH-MM-SS-mmmZ.json` (UTC) are pretty schema-v4
  `SyncSnapshot` JSON written via private temp+rename (0600 files/new folder
  0700 Unix); pruning only touches canonical names; failures log and retry;
  DB export runs on `spawn_blocking` using existing tokio `time` feature.
  `PUT /api/v1/backup` stays capped at 4 MiB (raw SQLite file fallback);
  corrupt-DB recovery guide lives in `docs/hosting.md` ?7.
- **Server/auth/security:** `ULARIS_AUTH_TOKEN` trimmed ≥16 chars; non-loopback
  without token refuses to start (exit 2); public `GET /api/v1/health` only.
  Keep constant-time compare, rate-limit 10/60 s (success resets), no token
  logging/URLs, no CORS, Origin/Host guard for cross-site CSRF, 128 KiB body
  limit, JSON `{code,message}` errors, strict headers/API no-store. Reverse
  proxies must preserve original `Host` (nginx `$http_host`, Caddy default).
  Test with `cargo test -p ularis-server`; live smoke per verify skill.
- **HTTP adapter/UI auth:** `httpBackend.ts` routes/bodies must stay in sync with
  server; token stored only in `localStorage['ularis.authToken']`; 401 clears it
  with reload/re-enter instruction; `Root` validates saved token on load and
  clears stale ones; wrong token stays on gate with alert; unreachable shows
  retry. Production browser always uses HTTP; demo only Vite dev/`?demo=1`
  (badged). Tauri uses IPC and no SW.
- **PWA/service worker:** registered only production non-Tauri; never cache
  `/api/*`, non-GET, cross-origin; navigations network-first with cached shell
  fallback then `offline.html`; static same-origin GET cache-first; bump
  `SHELL_CACHE` when shell strategy changes; SW/install require HTTPS or
  localhost (plain LAN HTTP online-only). Index.html links manifest/icons.
- **UI tabs/focus:** Overview/Tasks ARIA tablist with roving tabindex; Today
  toggle only on Overview; `useRoutineData` keyed by `{backend,year,today}` and
  enabled on both tabs (Overview needs schedule flags; Tasks board cached);
  returning via tab sets `autoFocusQuickAdd=false` so focus stays on tab; `Tasks`
  mutation reloads board then calls `refreshTasks()` so Today isn't stale;
  routine occurrence toggle refreshes routine data. Header actions wrap
  (`max-width:100%`) at 360 px; routine grids 4 px/1 px ≤640 px, stat labels
  wrap; weekday picker wraps inside 470 px form; quick-add date row fits 300 px
  panel.
- **Memo/ref trap:** do not give `ContributionHeatmap` a custom comparator that
  ignores `onSelectDay`; delegated click reads it through a ref updated by an
  effect. Unchanged DayCells bail out via `memo`.
- **Never disable quick-add input** (or note textarea for loading reasons other
  than failed load): disabling a focused input blurs it. Add button disables
  during writes; `useTaskData` merges delayed lists with pending mutations.
- **Selected halo vs today ring:** `isSelected` only applied when selected date
  is not `highlightDate`; selecting today adds no second halo.
- **Tooltip:** single element, `aria-hidden`; hidden on blur/pointerout/scroll/
  click. Every day button's `aria-label` must stay complete (weekday, date,
  count, today marker).
- **Note semantics:** `DAY_NOTE_MAX_CHARS = 10_000`; non-empty preserved
  exactly; blank = clear (wipe body, tombstone, return None); re-save revives
  same row/created_at; mirror in `demoBackend.ts` and server uses core. UI 500 ms
  debounce, single promise chain, keyed `{backend,date}`, flush on blur/collapse/
  date switch/panel hide/year change/switch Tasks; load error disables editing.
- **Rollover state:** `pickedDate === null` follows Today; `viewedYear === null`
  follows current year. Task/summary effects depend on `todayIso`; summaries
  refetch so yesterday isn't stale. Note cleanup flush persists pending old-day
  draft. `useToday` timeout midnight + 250 ms; focus/visibility resync.
- **Tests & jsdom cost:** 365 role=button cells make unscoped `getByRole`
  expensive; scope with `within(panelQueries())`/`headerQueries()` in App tests.
  Axe scans need `testTimeout: 20_000`; color-contrast disabled there (+ harmless
  canvas notice). `useToday` tests fake timers; `useDayNote` tests short
  `autosaveMs`. `Root.test.tsx` mocks `./App` and `./data/backend` mode.
  `ContributionHeatmap.test.tsx` mocks `HTMLElement.prototype.getBoundingClientRect`
  (754 px for `.heatmap-stage`) to assert inline fit vars; jsdom has no
  `ResizeObserver` so component guards it and defaults to CSS 10/3. App tests
  clear localStorage `ularis.layout` after each; desktop frame tests use
  `backend.mode==='local'` but helper calls no-op in jsdom (no Tauri internals);
  `a11y.test.tsx` has 4 scans including desktop frame; integrated window controls
  sit in the existing header landmark as a labelled group (no titlebar region
  needed). Test suite
  is **136 UI tests across 14 files** (heatmap 21, backend 13, httpBackend 11,
  heatmap component 13, layoutPreference 4, note hook 8, rollover 6,
  DesktopFrame 3, App 37, Root 5, axe 4, export builders 5, SyncControls 3,
  TagsDialog 3); Rust tests **74 core + 13 desktop + 17 server lib + 1 server
  main + 3 doctests**; build initial **99.60 KB gzip JS** (`index-DPxIVI1W.js`)
  + lazy **1.02 KB** `MoveTaskDialog-5Gcog_el.js` + **3.16 KB**
  `TagsDialog-DDNJeKqT.js` / **7.52 KB** CSS (`index-DvCVP5RG.css`) / **0.50 KB**
  HTML; schema version 4 (`day_tags`); desktop sync settings file in app data
  `sync-settings.json` (local only, mode 600 Unix, created private);
  `SYNC_SCHEMA_VERSION=4`; tag URL base in localStorage `ularis.tagBaseUrl`.
- **CSS/contrast:** `--faint` ≥ `#687a6e`; quick-add/note/gate inputs white for
  placeholder AA; coarse pointer targets 36–44 px / 16 px inputs; at 360 px
  `document.scrollWidth === innerWidth === 360` on Overview and Tasks in both
  Large/Compact (header actions wrap two rows: tabs+year, then Large/Compact +
  Today; fixed 377 px overflow regression; routine grid responsive fit fixed
  blank Jan scroller). Active size-toggle button uses existing accent-strong on
  `#e7f2e9` mint pair (7.20:1); `.size-toggle-button` is 36 px high under
  coarse pointer. Heatmap month/weekday label fonts + month-row height clamp
  from 10 px defaults up to 11.5/11/16 px based on `--cell`. Desktop header
  window-control pill matches year-nav (padding 3 px, 1 px border, 999 px radius,
  pale surface, subtle shadow); `.window-control` mirrors `.icon-button` (26 px
  circle, muted green on paper/white ≥5.4:1, close hover `--danger` on
  `#fdf1ef`, 2 px accent focus ring); 22 px card radius / 12 px shadow margin;
  no title rail/notch mask. M3.7: `--schedule-accent:#2f6f8f` corner dot with
  white halo/shapes (`data-schedule` done/partial/missed/open/upcoming), schedule
  legend mark, weekday picker pills (`aria-pressed` mint pair), quick-add date
  row (36 px/16 px input under coarse pointer), Routine badge.
- **Server DB/log:** one serialized `Mutex<Database>` via `spawn_blocking`; no
  pool/WAL yet; never run two server processes on same DB file. Storage errors
  logged server-side, never leaked. Tokens never logged.
- **Screenshots/native automation:** `PrintWindow(hwnd, hdc, 2)` captures
  occluded Tauri windows; **debug exe also has visible console window;
  `MainWindowHandle` may return `ConsoleWindowClass` — enumerate visible windows
  of pid and pick class `Tauri Window` / title `Ularis`.** Custom-frame window
  rects are now **1164 × 444** (Large/panel open) or **844 × 328** (Compact/
  panel hidden); PrintWindow renders the transparent 12 px margins as opaque
  black, so docs screenshots are composited over a neutral gradient with a
  rounded-rect clip (card at 12,12 size 1140×420 or 820×304, radius 22, no
  notch cutouts). Never send synthetic keys
  unless Ularis is confirmed foreground. Tauri debug runtime can be inspected
  without foreground focus via `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=
  --remote-debugging-port=9223` + CDP on `http://127.0.0.1:9223` (used to verify
  frame geometry/header same-row fit, maximize/restore/minimize/close,
  header-brand double-click, and persisted Compact relaunch; check WinAPI
  `IsIconic` for minimize because `document.visibilityState` may stay visible).
  Browser-demo/dev screenshots
  honestly show "DEMO · NOT SAVED"; production server screenshots show real
  seeded data with no demo badge. Temp CDP seed/check scripts use dynamic local
  date for today/relative routine patterns while keeping Dec 1/5/10 one-off peak
  days; `m3-seed.cjs` yields stable Exercise 83% 40/48, 25/30 last30, 11-day
  streak and Read 10 pages 69% 20/29, 20/29, 3-day streak screenshots.
- **Generated/ignored:** `target/`, `node_modules/`, `apps/ui/dist/`,
  `apps/desktop/src-tauri/gen/`, `*.db*`, temp CDP scripts/screenshots outside
  repo. Service worker cache name `SHELL_CACHE = 'ularis-shell-v1'`. Repeated
  Rust/Tauri builds can grow `target/` to many GB; `npm run clean:debug`
  (`-- --dry-run` first) trims debug/release build caches, PDBs, and old
  `tabular-*` files while preserving `release/`, release executables, and
  `target/release/bundle` NSIS installer.
- **Local data:** desktop `%APPDATA%\com.ularis.desktop\ularis.db`; deleted
  after seeded screenshots, recreated empty for final playtest launch.
  Automatic rolling backups (v0.25.0) live in
  `%APPDATA%\com.ularis.desktop\backups\ularis-auto-YYYY-MM-DD.json` (newest 7
  daily copies; plain JSON personal data, not encrypted, no tokens/settings;
  private Unix perms; launch refresh; manual/unrelated files untouched). Desktop
  layout preference lives in WebView2 localStorage under the same app-data
  folder (`ularis.layout`, not in the DB); clearing the app-data folder resets
  layout too. Server data at `ULARIS_DB_PATH`; smoke always uses temp DB
  outside repo.
- **License:** MIT `LICENSE` (`Copyright (c) 2026 Ularis contributors`);
  metadata verified by `npm run version:check`.
- **Local-only tooling:** `.opencode/skills/`, `.github/workflows/`,
  `AGENTS.md`, `deepseek.md`, and `docs/skills.md` are kept locally and
  git-ignored (not published); use `npm run check` before committing.

## 7. Handoff update log

| Date | Work chunk | State after |
| --- | --- | --- |
| 2026-12-18 | Bootstrap: rules, ADR/architecture, workspaces, core + server + Tauri shell + heatmap preview, docs, review | M0 Done; M1–M6 awaiting owner approval |
| 2026-12-18 | Owner decisions recorded: roadmap approved v0.2, sync elevated to M4, right-hand Today panel ADR 0002, agent-skills rule + registry | M1 In progress |
| 2026-12-18 | M1 implementation: core task repository, desktop commands/state/window resize, UI adapters + Today panel + optimistic loop, preview removed, smoke passed, M1 review/handoff/screenshots, `verify-ularis` skill | **M1 Done**; M2 approved/not started |
| 2026-12-18 | PWA phone approach confirmed ("yeah #3 good"); M2 started | M2 In progress |
| 2026-12-18 | M2 implementation: core daily notes (clear/revive, codec, 46 tests), desktop note commands + 1140 × 420 window, UI Day panel/day detail/collapsible autosaving notes/keyboard heatmap + tooltip/rollover/touch+360 px pass/axe scans (66 UI tests), visual CDP + PrintWindow evidence, fresh screenshots, ADR 0003, M2 review, verify-ularis update; clean final binary launched and left running for owner playtest | **M2 Done**; M3 approved/not started |
| 2026-12-18 | Owner-directed adaptive heat + Tasks/routine consistency (M2.5) and M3 hosted server/PWA: migration 0002/core routines/adaptive scale, desktop commands, Tasks UI/tabs/adaptive rendering, HTTP transport + Root token gate + stale-token handling, PWA manifest/SW/offline/icons, Axum API/auth/Origin guard/rate limit/headers, 360 px header and mini-grid fixes, 89 UI / 62 core / 12 server + 3 doctests, real seeded server + CDP + desktop screenshots, ADR 0004–0005, hosting guide, review, roadmap v0.5, README/architecture/UX/development, skill update, fresh screenshots, clean final binary launched and left running for owner playtest | **M2.5 + M3 Done**; M4 Sync approved/not started |
| 2026-12-19 | Owner-directed M3.5 auto-fit Large heatmap + Large/Compact toggle (ADR 0006): pure `fitHeatmapMetrics` helper + layout-effect/ResizeObserver sizing, App `heatmapSize` state remembering `panelOpen`, header segmented control, CSS clamp/toggle/coarse/phone rules, 9 new UI tests (98 total), headless Edge sizing checks at 1140/1400/800/360, hosted seeded server/CDP rerun + refreshed screenshots, real Tauri rebuild + `PrintWindow` seeded screenshot, ADR 0006 + roadmap v0.6 + sizing review + architecture/UX/development/README/skill/handoff updates, clean final binary launched and left running for owner playtest | **M3.5 Done**; M4 Sync next (ADR 0007) |
| 2026-12-19 | Owner-directed M3.6 layout persistence (`9495760`, ADR 0007) + custom desktop widget frame (`4b356d7`, ADR 0008) after requested checkpoint: localStorage `ularis.layout` persist/restore Large/Compact+panel with safe fallback and one-time compact launch resize; frameless transparent Tauri window 1164×464/844×348 preserving content geometry, five window permissions, `desktopWindow.ts` wrappers, `DesktopTitlebar` (drag region, accessible min/max/restore/close), 8 pointer resize handles, CSS transparent stage/drop shadow/rounded 22px paper card/inset ring/punch-out side notches/maximized edge-to-edge/compact flex fixes; 109 UI tests/11 files incl. 4 axe scans, runtime WebView2 CDP verification (geometry, maximize/restore, drag double-click, minimize, compact persistence relaunch, Large restore, close, zero console errors), real seeded Large+Compact `PrintWindow` screenshots composited over neutral backdrop, ADR 0007+0008, roadmap v0.7/M3.6, README/ARCHITECTURE/UX/development/skill/handoff updates, 2026-12-19 review, final clean binary launched (PID 24740) and left running for owner playtest | **M3.6 Done**; M4 Sync next (ADR 0009); frame visually revertible |
| 2026-12-19 | Owner follow-up on frame (`b35e7b6`, roadmap v0.8): removed separate 28px title rail and punch-out notch mask; existing `.app-header` is now the title/drag row (`data-tauri-drag-region="deep"` only in desktop shell, brand grab cursor), `DesktopWindowControls` appended to `.header-actions` as a year-nav-style pill with 26px circular Minimize/Maximize↔Restore/Close buttons matching `.icon-button`; card keeps rounded 22px paper/inset ring/inset hairline/drop shadow, padding/gap back to browser rhythm, logical windows shrink to 1164×444 Large+panel / 844×328 Compact (min 384×324) preserving 1140×420/820×304 card geometry; constants `lib.rs` + `tauri.conf.json` synced; DesktopFrame/App/a11y tests updated (109/11 files pass), full `npm run check` + Tauri debug build pass (CSS 31.95 KB/6.40 gzip, JS 292.53 KB/88.85 gzip, HTML 0.99 KB/0.49 gzip; hashes `index-BFh1DcJm.css`/`index-X6hhmbak.js`); real WebView2 runtime verified header same-row fit at Large/Compact, controls in header, no titlebar/mask, maximize/restore, header-brand double-click maximize, Compact 844×328 + persisted relaunch, Large 1164×444, close exits, zero console errors; seeded `PrintWindow` Large/Compact captures refreshed docs screenshots composited with rounded 22px clip (no notches); ADR 0008 amended, ADR 0007 sizes, roadmap v0.8, README/ARCHITECTURE/UX/development/skill/handoff, follow-up review `2026-12-19-frame-header-integration-review.md`; clean final binary launched from empty DB at 1164×444 (PID 24740) left running for owner playtest | **M3.6 Done (amended)**; M4 Sync next (ADR 0009); frame spans `4b356d7`+`b35e7b6`, revertible |
| 2026-12-19 | Owner UI cleanup (roadmap v0.9): removed header tagline "Small wins, one square at a time." and `.brand-copy` wrapper/CSS; `<h1>Ularis</h1>` now sits directly in the `.brand` flex row vertically centered beside the logo mark; regression assertion in App shell test; docs/UX copy changed; `npm run check` passed (109 UI/11 files, 62 core + 5 desktop + 12 server + 3 doctests; build CSS 31.81 KB/6.38 gzip, JS 292.42 KB/88.82 gzip, HTML 0.99 KB/0.49 gzip; hashes `index-DGGfhQ54.css`/`index-BJtqnsGI.js`); Tauri debug build + real WebView2 CDP verified brand text "Ularis", no `<p>`, mark/title vertical center delta 0 px, header fits at Large 1164×444 (brand x30..128, actions x558..1134, gap 430) and Compact 844×328 (actions x238..814, gap 110), dragRegion deep, zero console errors; seeded PrintWindow desktop captures + hosted-server m3-visual refreshed all docs screenshots; seeded DB deleted; clean final binary launched from empty DB at 1164×444 (PID 27652) left running for owner playtest | **M3.6 Done + v0.9 brand cleanup**; M4 Sync next (ADR 0009); frame spans `4b356d7`+`b35e7b6`, revertible |
| 2026-12-19 | Owner-directed M3.7 day-specific scheduling + heatmap markers (ADR 0009) and M3.8 export plan (ADR 0010): migration 0003 `routines.weekdays_mask` default 127 daily; `Routine.weekdays` ISO 1–7 + mask helpers/validation; `create_routine_with_weekdays`, weekday-aware materialization/archive/stats/streaks (scheduled occurrences, today grace when scheduled/open, previous scheduled date), existing daily create/API calls backward-compatible; desktop/server optional `weekdays` (no new commands/permissions/routes); demo/http parity; Tasks tab "Recurring tasks" + compact 7-button weekday picker + schedule labels + Routine badge; Today quick-add `Day` date row for future one-off tasks using existing `task_date` with polite status/min-today/only-today-list-insertion + future read-only detail; Overview schedule markers from routine day flags + live Today tasks (today counts), teal-blue corner dots with solid/half/hollow/faint shapes + tooltip/aria/legend/caption, `useRoutineData.refresh` on routine toggles; 115 UI tests/11 files (6 new), 64 core + 5 desktop + 13 server + 3 doctests; full `npm run check` + Tauri debug build pass (CSS 34.40 KB/6.77 gzip, JS 297.21 KB/90.40 gzip, HTML 0.99 KB/0.49 gzip; hashes `index-BWJUteHp.css`/`index-DrTvU3DY.js`); real WebView2 CDP verified Overview date row/panel fit/schedule marker aria/legend/Routine badge, Tasks heading/weekday picker fit, Compact 844×328 exact geometry, zero console errors; refreshed desktop PrintWindow + hosted m3-visual screenshots; ADR 0009 (implemented) + ADR 0010 (approved M3.8 next, sync ADR now 0011), roadmap v0.10/M3.7/M3.8, README/ARCHITECTURE/UX/development/skill/handoff, M3.7 review; seeded DB deleted; clean final binary launched from empty DB at 1164×444 (PID 29192) left running for owner playtest | **M3.7 Done; M3.8 exports approved next; M4 Sync ADR 0011 after**; owner playtest pending |
| 2026-12-19 | v0.11 owner-directed "build the rest" chunk: M3.8 click exports (task/day Markdown + self-contained printable HTML year overview via pure `features/export` builders/download helper; core `YearExport`/`get_year_export` + desktop command + HTTP `/api/v1/export?year=` + demo parity; App task-row/day-header/footer buttons with note flush; real Tauri download verified); relative-base UI + scope-relative PWA/API support for unique HTTPS `/ularis/` path/subdomain (Vite base `./`, relative manifest/index/SW scope, `apiBaseForBaseUri`, `deploy/` Caddy/nginx templates + hosting guide; prefix-stripping proxy runtime verified); `npm run package:windows` portable release `release/Ularis/Ularis.exe` + README.txt + `Create Desktop Shortcut.cmd` + Desktop `Ularis.lnk` (release build + clean-DB launch + runtime CDP verified); 125 UI tests/12 files, 67 core + 6 desktop + 14 server + 3 doctests, full `npm run check` pass, JS 95.97 KB gzip / CSS 7.21 KB gzip / HTML 0.49 KB gzip (~4.0 KB JS headroom); ADR 0010 implemented + ADR 0011/0012 + review + roadmap v0.11/M3.8 Done/M5 In progress + README/ARCHITECTURE/UX/development/hosting/skill/handoff + refreshed screenshots; seeded DB removed; final clean release portable binary PID 7372 left running. **M4 Sync (ADR 0014), remaining M5 Linux/CI, M6 hardening/v1 still pending — "build the rest" not fully complete.** | **M3.8 Done; M5 In progress; M4 Sync + M6 remaining** |
| 2026-12-20 | v0.12 owner-directed Phone/Tailscale chunk: M3.9 built-in desktop Phone host + standalone `npm run host:pwa` script (ADR 0013): embedded `ularis-server` router in Tauri, token file, ports 4173–4182 all interfaces, Tailscale/LAN URL detection, desktop-only Phone pill/dialog, `release/Ularis/web/` packaging, real Tailscale IP HTTP/CDP/standalone verification, 125 UI/12 files + 67 core + 6 desktop + 14 server + 3 doctests, refreshed screenshots, clean release PID 7372 left running. Commits `12ccdd6` (code) + `22e8aa4` (docs). | **M3.9 Done; M4 Sync ADR 0014 + remaining M5/M6 pending** |
| 2026-12-20 | v0.13 owner "continue build" chunk - M4 Sync phase 1 (ADR 0014): core sync wire types + deterministic symmetric LWW snapshot export/merge engine (tombstones, validation/atomic replace, routine-occurrence collision collapse) committed `727fd5b`; authenticated `POST /api/v1/sync` with 4 MiB route cap + integration test committed `5511d67`; full `npm run check` passes (125 UI/12 files + 70 core + 6 desktop + 15 server + 3 doctests); docs ADR 0014/review/roadmap v0.13/README/ARCHITECTURE/development/skill/HANDOFF updated. No UI/desktop changes; PID 7372 release remains running unchanged. | **M4 Sync In progress (phase 1 done); phase 2 desktop client/settings needs owner transport/dependency decision; remaining M5 Linux/CI + M6 pending** |
| 2026-12-20 | v0.14 owner "continue build" chunk - M4 Sync complete (ADR 0014): owner chose Rust `reqwest` desktop crate + server token reuse; schemaVersion 3 mismatch guard commit `1e239fb`; desktop reqwest client/settings/FNV-1a fingerprint/offline outcomes/Tauri commands real-server tests commit `b2ba41e`; UI footer Sync/dialog/auto-sync/live refresh/SyncControls tests commit `78f2f2e`; full `npm run check` exit 0 (128 UI/13 files + 70 core + 9 desktop + 15 server + 3 doctests; build 97.38 KB gzip JS/7.36 KB CSS/0.50 KB HTML, hashes `index-BlrXCzFo.css`/`index-BFIMXPuJ.js`); release portable rebuilt 16,448,512 bytes + `web/`, real CDP + token-protected server push/pull/note refresh/offline/restore/auto-sync/compact fit/zero console errors, refreshed Large/Compact screenshots, docs ADR 0014/second review/roadmap v0.14/M4 Done/README/ARCHITECTURE/UX/development/hosting/skill/HANDOFF, final clean release PID 23564 left running from empty DB. | **M4 Sync Done; remaining M5 Linux/CI/versioning + M6 hardening/v1** |
| 2026-12-20 | v0.16 owner UI refinement: consolidated footer Tags/Sync/Year overview + header Phone pill into accessible header Settings dropdown (desktop Phone access/Day tags/Sync/Year overview; browser/PWA Year overview only) with keyboard Arrow/Home/End/Escape/outside-click/first-item focus; footer restored to Today stat + plain legends. Commit `e45f014` code + docs; 132 UI/14 files tests updated; build initial 99.18 KB gzip JS (`index-Bsg7N9-G.js`) + lazy 3.11 KB TagsDialog (`TagsDialog-RreKoaWS.js`) / 7.48 KB CSS (`index-MUpsmxSz.css`) / 0.50 KB HTML (~0.8 KB headroom); release portable 16,742,912 bytes + updated README Settings instructions; runtime CDP verified menu 232×153 inside viewport/items/keyboard focus/ArrowDown/Escape/Tags+Sync+Phone dialogs open+stop/compact Settings 85×34 brand gap 17 footer 746×27 0 buttons/headerFits true/zero console errors; screenshots refreshed; final clean schema-v4 release PID 34448 left running. | **v0.16 Settings menu done; plan continues M4.5 phase 2 hardware/station/NFC write/transfer + M5 Linux/CI + M6** |
| 2026-12-20 | v0.17 M4.5 phase 2 one-off task transfer: core `Database::transfer_task` (preserves title/notes/completion/created, bumps updated_at, same-date no-op, routine occurrences rejected validation, NotFound unknown, summaries follow new date; core 74 tests); authenticated `POST /api/v1/tasks/{id}/transfer {taskDate}` + integration test (old/new lists, routine 400, bad date 400; server 17); desktop `transfer_task` + shared backend `transferTask` (Tauri/HTTP/demo); compact Move arrow on one-off Today/past rows (hidden for routine/future) + lazy `MoveTaskDialog` (date min today, defaults past→today/today→tomorrow/future→today, inline errors, busy guard, Move task/Close) + App refresh of Today/past lists/heatmap + App test past task→today (133 UI/14 files); review `docs/reviews/2026-12-20-task-transfer-review.md`; commits `9a405c0` (core/server) + `8069eee` (desktop/UI/package); docs ADR 0015/roadmap v0.17/README/ARCHITECTURE/UX/development/HANDOFF/skill. Build initial 99.50 KB gzip JS (`index-BklRs4hZ.js`) + lazy MoveTaskDialog 1.02 KB (`MoveTaskDialog-BICGPmbh.js`) + TagsDialog 3.10 KB (`TagsDialog-xBFJYuap.js`) / 7.52 KB CSS (`index-DvCVP5RG.css`) / 0.50 KB HTML (~0.5 KB headroom); release portable 16,772,608 bytes; real release CDP + seeded DB verified Dec 8 2026 past one-off task moved to Today via dialog (routine row no Move arrow), past day/today refresh, dialog title/default date/copy, zero console errors; final clean schema-v4 release PID 33400 left running from empty 61,440-byte DB. | **M4.5 phase 1 + one-off transfer done; remaining hardware station helper/in-app NFC write/physical hardware tests + M5 Linux/CI + M6** |
| 2026-12-20 | v0.18 owner-directed deferral + name check + "Continue": documented M4.5 remaining physical hardware deferral until owner funds (recommended NTAG213/215 NFC + printed QR labels, USB 2D QR/NFC keyboard-wedge/always-open station helper, optional in-app NFC write, physical tests will be implemented then) in roadmap/ADR 0015/README/HANDOFF/portable README/skill; researched "Tabular" (working name) public availability (`docs/name-research.md` — Databricks Tabular, tabular.email, Tabular Editor, tablature app, App Store CSV scanner, npm/crates `tabular`, registered `.com`/GitHub handle) and preliminary-checked candidates Fernwins/Plotfern/Yeargrove/Tallyear + Heatfern caveat (not legal clearance; no rename). Continued M5 release engineering: version 0.18.0 single-source alignment + `scripts/check-version.mjs` (`npm run version:check` in `npm run check`), `CHANGELOG.md`, `docs/release.md`, portable README/version + `SHA256SUMS.txt` (14 files verified, exe SHA-256 `914b4ca4...de8f`), `package:windows:installer` (NSIS `Ularis_0.18.0_x64-setup.exe` 4,599,566 bytes SHA-256 `45736a06...b479`, not installed) + `package:linux` scripts, CI version check + `security` job (npm prod audit 0 vulns locally + RustSec cargo audit), tag `release.yml` Windows portable/NSIS + Linux `.deb`/AppImage workflow artifacts/checksums (YAML parsed, not run on GitHub), review `docs/reviews/2026-12-20-release-versioning-review.md`; commits `0553784` (release tooling) + `c9916da` (CI/release workflow) + docs commit; full `npm run check` exit 0 (version check + 133 UI/14 files + 74 core + 12 desktop + 17 server + 3 doctests; UI build hashes unchanged), exe FileVersion/ProductVersion 0.18.0, clean final release PID **33560** from empty 61,440-byte schema-v4 DB. | **v0.18 release engineering done; M4.5 hardware deferred pending owner funds; M5 Linux/CI runs + installer clean-profile verification + public name/license decisions + M6 pending** |
| 2026-12-21 | Owner selected new name **Ularis** (derived from Tabularis), asked for additional Ularis/Tabularis-based names, and noted rename including directory refactor next. Public checks recorded in `docs/name-research.md`: Tabularis itself taken by active Tauri+React desktop SQL client `tabularis.dev`; Ularis npm/crates free, `.app`/`.io` free at check, `.com` registered/active (Ualaris LLC email-domain mention), GitHub handle taken, music track/dev alias "Ularis Badler" mentions, no active task-tracker product found. Derived candidates: **Tularion** (cleanest — npm/crates/GitHub/domains free, only WoW character noise), **Ularisio** (all checked free/no exact web hits), **Ularion** (active agency + `.com` registered), **Ularity** (Ularity Publishing + `.com`/handle taken), Ularisly/Ularisian caveat. Wrote `docs/rename-plan.md` (compatibility decisions, inventory, staged commits, verification, rollback) + README/release/CHANGELOG Unreleased/roadmap/HANDOFF updates (commit `6e30050`). Owner then chose **safe migration** + **root-folder rename after content commits**; content rename committed `9a679bb` (v0.19.0). | **v0.19.0 Ularis content rename done; root-folder refactor + release rebuild/runtime evidence recorded in the final v0.19 row below; hardware deferred; M5/M6 pending** |
| 2026-12-21 | **v0.20.0 MIT license + completed NSIS installer + GitHub remote/CI green:** Owner provided `https://github.com/OopsieLazy/ularis.git`, asked how complete NSIS was, and decided not to pursue trademark registration (project site may live under **nottco** on Cloudflare with an open-source license). Added root MIT `LICENSE` (`Copyright (c) 2026 Ularis contributors`) + `license`/`repository`/`homepage`/`bugs` metadata in root/workspace `package.json`, Cargo workspace/member crates, Tauri bundle (`publisher: Ularis`, GitHub homepage, `licenseFile`); `version:check` verifies MIT/LICENSE; version 0.20.0. Completed explicit NSIS/Windows config (`installMode: currentUser`, English/no selector, `installerIcon: icons/icon.ico`, silent `embedBootstrapper` WebView2, license page) — commit `0e27bd1`. NSIS verified silently on current Windows 11 profile: install 0.19.0 -> launch -> add task via CDP (DB hash `4d5c9920...6263`) -> upgrade 0.20.0 exit 0 (registry DisplayVersion 0.20.0, Publisher `Ularis`, CompanyName `Ularis`, URLInfoAbout GitHub, exe FileVersion/ProductVersion 0.20.0, DB hash unchanged) -> launch installed 0.20.0 task preserved -> uninstall removed install dir/registry/Desktop+Start Menu shortcuts while preserving app-data DB hash + legacy `com.tabular.desktop` folder -> restored clean DB/WebView2 profile. Rebuilt portable `release/Ularis/Ularis.exe` **16,790,016 bytes** 0.20.0 SHA-256 `8e4c7e40...50da`, SHA256SUMS 14/14 verified; NSIS `Ularis_0.20.0_x64-setup.exe` **6,503,681 bytes** SHA-256 `5f5b1922...75b4` (unsigned; old 0.19 installer removed); final clean portable release **PID 22976** title Ularis window 1164x444 Large/panel open from clean empty 61,440-byte schema-v4 DB, Desktop `Ularis.lnk` -> portable exe, old `Tabular.lnk`/install dir/Start Menu shortcut absent. Full `npm run check` exit 0 (version check 0.20.0 + 136 UI/14 files + 74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests; UI hashes unchanged; build initial 99.60 KB gzip JS ~0.40 KB headroom). GitHub repo public `main` pushed; first CI run `50737516433` (`ff98f26`) success for UI checks, Rust checks, Dependency audits (`npm audit --omit=dev` + RustSec `cargo audit`); code-only v0.20 commit `0e27bd1` CI failed `Verify version metadata` because CHANGELOG 0.20.0 heading was in following docs commit — v0.20 release docs commit includes CHANGELOG and corrects it. Review `docs/reviews/2026-12-21-nsis-license-release-review.md`. | **v0.20.0 MIT license + NSIS verification + GitHub CI green done; M5 Linux `.deb`/AppImage + release.yml tag run + optional clean OS VM/interactive wizard remain; M6 next; M4.5 hardware deferred pending owner funds** |
| 2026-12-21 | **v0.20.0 M5 Linux bundles + repo hygiene:** untracked/git-ignored `.github/workflows/`, `.opencode/`, `AGENTS.md`, `deepseek.md`, `docs/skills.md` and sanitized owner local paths/private Tailscale+LAN IPs in tracked files (commit `43915e5`; history not rewritten per owner choice; secret scan clean). WSL Ubuntu 24.04 setup + full Linux `npm run check` exit 0; built `Ularis_0.20.0_amd64.deb` 7,396,918 bytes SHA-256 `483f835a...5eede3` and `Ularis_0.20.0_amd64.AppImage` 85,445,112 bytes SHA-256 `6a9475bf...76d8d2` (copied with `SHA256SUMS.txt` to git-ignored `release/linux/`); clean Linux PATH required for WSL linuxdeploy. `.deb` binary and AppImage launched under Xvfb+openbox (`Ularis` window 1164x444, empty 61,440-byte schema-v4 DB in `~/.local/share/com.ularis.desktop/`); Linux release server health 0.20.0 authRequired true, `/` 200, unauth 401, bearer `[]`. Added `docs/install.md`; updated README/release/development/roadmap/review/CHANGELOG. Remaining M5: real Linux compositor/frameless/resize + clean-VM package install, optional clean Windows VM/interactive wizard, install-guide sign-off, release tag/publish. | **M5 Linux bundles built/launch-smoke verified; M5 remaining real-display/clean-VM/owner sign-off; M6 hardening/v1 next; M4.5 hardware deferred pending owner funds** |
| 2026-12-21 | **v0.19.0 Ularis rename + directory refactor + final release complete:** moved repo directory `C:\path\to\Tabular` -> `C:\path\to\Ularis` (old folder removed; session moved; old release/Tabular + old NSIS artifact removed); docs/skill rename commit `6b6e292` + review `docs/reviews/2026-12-21-tabular-to-ularis-rename-review.md`; final full `npm run check` exit 0 in renamed root (version 0.19.0; 136 UI/14 files; 74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests; build initial 99.60 KB gzip JS `index-DPxIVI1W.js` + lazy MoveTaskDialog 1.02 KB `MoveTaskDialog-5Gcog_el.js` + TagsDialog 3.16 KB `TagsDialog-DDNJeKqT.js` / 7.52 KB CSS `index-DvCVP5RG.css` / 0.50 KB HTML, ~0.40 KB headroom). Rebuilt portable `release/Ularis/Ularis.exe` 16,789,504 bytes FileVersion/ProductVersion 0.19.0 SHA-256 `b91f6e39...2582`, SHA256SUMS 14/14 verified, README legacy-upgrade notes; desktop Ularis.lnk verified / old Tabular.lnk removed; NSIS `Ularis_0.19.0_x64-setup.exe` 4,604,548 bytes SHA-256 `ec5b1e8c...84a5` (unsigned, not installed). Release server health runtime `ularis-server` version 0.19.0 authRequired true; seeded Tauri CDP Large 1164x444 panel open + Compact 844x328 panel hidden, title `Ularis — daily consistency tracker`, brand Ularis; hosted m3-visual captured all 7 Ularis-branded screenshots (adaptive levels/cards/mobile/service worker active+controls/offline unreachable/back online green) and refreshed docs/assets. Legacy migration runtime verified (new 61,440-byte `ularis.db` copied from legacy empty `com.tabular.desktop/tabular.db`, legacy untouched). Final clean release launched from renamed folder PID **23000** title Ularis responding True with clean empty schema-v4 DB 61,440 bytes. | **v0.19.0 Ularis rename + folder refactor complete; M4.5 hardware deferred pending owner funds; M5 Linux/CI runs + clean-profile installer verification + formal Ularis name clearance/license + M6 pending** |
| 2026-12-20 | v0.15 owner-directed physical wall-calendar day-tag request + "Continue/Go": added M4.5 physical day tags & scan station (ADR 0015) phase 1 — schema v4 `day_tags` + sync SyncDayTag LWW/tombstones, server authenticated day-tag routes, desktop tag/QR commands/local qrcode SVG, `?tag=` deep-link resolution after auth, past-day completion checkboxes + heatmap/routine refresh, lazy desktop footer Tags dialog/printable QR label sheet, recommended NTAG213/215 QR/NFC + keyboard-wedge workflow; security audit review with fixes (sync no-redirect rejection test, CSP object-src 'none' + COOP/CORP, Tauri CSP hardening, HSTS deploy templates, private-file creation perms, CSPRNG token doc). Commits `2babd15` (core/server), `1eb438f` (desktop/UI/security/package), docs/review/roadmap v0.15. Verified `npm run check` exit 0 (132 UI/14 files + 73 core + 12 desktop + 16 server + 3 doctests; initial 98.80 KB gzip JS + lazy 3.10 KB TagsDialog / 7.45 KB CSS / 0.50 KB HTML, hashes `index-CpBAqKV_.js`/`index-CkdBWi70.css`/`TagsDialog-1kPMHfYF.js`); release portable 16,742,912 bytes + `web/`, CDP+seeded DB verified Tags dialog/assign, actual QR label download 13,674 bytes, scan opens Dec 9 2026 past day + completes open Exercise task, Compact footer fit, zero console errors; screenshots refreshed; final clean schema-v4 release PID 32424 left running. | **M4 Sync Done; M4.5 phase 1 Done, phase 2 hardware/station/NFC write/transfer + M5 Linux/CI + M6 pending** |
| 2026-12-21 | **v0.21.0 Share progress card + future backlog:** Owner approved all simple improvements (#11 shareable progress card/business card prioritized), requested OpenCode agent integration plan as future roadmap item, and asked for Todoist competition/drawbacks, recommended model, and getting-the-word-out procedure. Implemented lazy `ShareCardDialog` + pure `shareCard.ts` (original widget-layout SVG + standalone HTML page, optional name/tagline/http(s) link, privacy-safe stats/heatmap only, escaped output, no scripts; Settings -> Share card desktop + browser/PWA); added 5 builder tests + App dialog/download test (**141 UI/15 files**); version bumped to **0.21.0** (manifests/Cargo/Tauri/locks/CHANGELOG). Build initial JS **99.73 KB gzip** (~0.27 KB headroom), lazy MoveTaskDialog 1.02 KB + TagsDialog 3.16 KB + ShareCardDialog 3.86 KB, CSS 7.64 KB, HTML 0.50 KB; full `npm run check` exit 0 (74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests). Roadmap future section adds OpenCode agent integration small plan (Phase 0 local API recipe, Phase 1 tiny local MCP adapter, Phase 2 optional flags/review/audit; no hosted LLM/keys or arbitrary execution), approved simple-improvements backlog, static app hub/browser-local PWA plan; `docs/product-research.md` adds Todoist competitiveness/drawbacks/threats + free MIT/donations recommendation + launch/get-the-word-out playbook; README/ARCHITECTURE/development/review/HANDOFF updated. Artifacts rebuilt for 0.21.0: portable exe 16,794,112 bytes SHA-256 `ffcecbc7...5f82` (SHA256SUMS 15/15 verified), NSIS `Ularis_0.21.0_x64-setup.exe` 6,507,810 bytes SHA-256 `e184761f...c218` (unsigned; old 0.20 removed), Linux `Ularis_0.21.0_amd64.deb` 7,403,138 bytes SHA-256 `dcd61149...c4b3` + AppImage 85,461,496 bytes SHA-256 `d7c1b550...9d36` in `release/linux/`, `.deb` Xvfb+openbox launch smoke passed + full Linux check 141/15; release portable CDP runtime verified Settings -> Share card/preview/name update/Close zero exceptions + screenshot reviewed; actions moved above preview for compact windows (commit `6ff20dc`). | Owner (2026-12-21 "GO/continue", simple improvements approved, OpenCode agent plan future); share card + docs implemented/verified by agent; remaining simple improvements/static hub/OpenCode integration future; M5 real-display/clean-VM + M6 next |
| 2026-12-22 | **v0.22.0 Task notes editor + lazy export builders:** Owner said "continue with improvements". Implemented inline `Task notes` textarea in Today one-off task edit form (title + notes saved/cleared together via `useTaskData.updateTaskDetails`, 4,000-char limit, Escape cancels, notes reopen prefilled/export/sync) and moved export builders to dynamic import (`builders-DrDLT4OI.js` 4.40 KB gzip; initial JS 99.73 -> **96.46 KB gzip**, ~3.54 KB headroom; MoveTaskDialog 1.02 + TagsDialog 3.18 + ShareCardDialog 3.88; CSS 7.72 KB; HTML 0.49 KB). New App notes test => **142 UI/15 files**; full `npm run check` exit 0 on Windows + Linux WSL (74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests). Rebuilt artifacts: portable exe 16,794,112 bytes SHA-256 `22b7c331...c610a` (SHA256SUMS 16/16 verified), NSIS `Ularis_0.22.0_x64-setup.exe` 6,510,376 bytes SHA-256 `bc21f2b1...5315` (unsigned; old 0.21 removed), Linux `Ularis_0.22.0_amd64.deb` 7,405,466 bytes SHA-256 `fd4b5d1a...27e0` + AppImage 85,469,688 bytes SHA-256 `d6306b04...6257` in `release/linux/`; `.deb` Xvfb+openbox launch smoke `Ularis` 1164x444 + 61,440-byte DB; release portable CDP runtime verified notes save/reopen/Escape-cancel zero exceptions (DB backup/restored). Review `docs/reviews/2026-12-22-task-notes-lazy-exports-v0.22-review.md`; README/ARCHITECTURE/development/roadmap/product-research/install/release/CHANGELOG updated (task notes item checked off in backlog). | Owner (2026-12-22 "continue with improvements"); task notes + lazy exports implemented/verified by agent; remaining approved improvements/static hub/OpenCode integration future; M5 real-display/clean-VM + M6 next |
| 2026-12-22 | **v0.23.0 Portable JSON backup & restore:** Owner said "Alright continue, after rebuild portable and update desktop shortcut." Implemented core `Database::restore_sync_snapshot` (schema/row validation + atomic replace) + test; server `GET`/`PUT /api/v1/backup` (Bearer auth, 4 MiB limit) + test; desktop `export_backup`/`import_backup` Tauri commands; `TaskBackend.exportBackup`/`importBackup` in Tauri/HTTP/demo; lazy `BackupDialog` (`Settings -> Backup`; hidden in demo) downloads `ularis-backup-YYYY-MM-DD.json`, reads selected `.json`, explicit replace confirmation, status/error; App refreshes tasks/heatmap/routines/past day/note after restore. Tests: **144 UI/15 files** + **75 core + 13 desktop + 18 server lib + 1 server main + 3 doctests**; `npm run check` exit 0 Windows + Linux WSL. Build initial JS 96.71 KB gzip (`index-hbENe9ki.js`, ~3.29 KB headroom), lazy BackupDialog 1.46 KB, builders 4.40, ShareCard 3.87, Tags 3.18, MoveTask 1.02; CSS 7.80 KB (`index-BuHvllx3.css`), HTML 0.49 KB. Rebuilt portable `release/Ularis/Ularis.exe` **16,850,432 bytes** SHA-256 `7e42f76f...56f3` (SHA256SUMS 17/17 verified, FileVersion 0.23.0) + Desktop `Ularis.lnk` verified -> `releaseUlarisUlaris.exe`; NSIS `Ularis_0.23.0_x64-setup.exe` 6,519,256 bytes SHA-256 `4557c7cd...6563` (unsigned; old 0.22 removed); Linux `Ularis_0.23.0_amd64.deb` 7,447,378 bytes SHA-256 `b14b8e70...d802` + AppImage 85,506,552 bytes SHA-256 `634245f8...7c4fb3` in `release/linux/` with SHA256SUMS, `.deb` Xvfb+openbox launch smoke `Ularis` 1164x444 + 61,440-byte DB. Release portable CDP end-to-end verified backup download -> add extra task -> restore from file -> restored task present/extra gone, zero exceptions (DB backup/restored; test download removed). Review `docs/reviews/2026-12-22-backup-restore-v0.23-review.md`; README/ARCHITECTURE/development/roadmap/product-research/install/release/CHANGELOG updated (backup backlog checked; M6 backup note). | Owner (2026-12-22 "Alright continue, after rebuild portable and update desktop shortcut"); backup/restore + artifacts/desktop shortcut implemented/verified by agent; remaining approved improvements/static hub/OpenCode integration future; M5 real-display/clean-VM + M6 next |
| 2026-12-23 | **v0.32.0 Assisted/automated Disability accessibility pass:** Owner said "continue with next" after confirming commits are tracked on `main` (`main` == `origin/main` at `680b62a`; clean tree). Ran assisted/automated Disability pass on Chrome static PWA + release WebView2: CDP accessibility tree/keyboard/forced-colors/reduced-motion/320 px reflow/target sizes/axe. Found/fixed: all modal dialogs lacked shared focus contract (Backup opened focus on BODY, Escape didn't close, Tab escaped behind) -> new `features/a11y/modalFocus.ts` hook wired to Backup/Move/Share/Shortcuts/Tags/Phone host/Sync dialogs (focus-in, Tab trap, Escape unless busy, trigger/fallback focus restore); forced-colors collapsed heat/routine/focus -> system Canvas/CanvasText 0/24/46/70/100% heat levels, Highlight focus/schedule markers, routine border/fill states; quick-add date 23 px/task title 20.9 px/checkbox 16 px targets -> 24 px/24 px min-height/16 px checkbox in 24x24 label hit target; dangling Settings/tab `aria-controls` -> conditional; TagsDialog row names include tag label + group. Tests: `modalFocus.test.tsx` 4 + `a11y.test.tsx` Backup focus/Escape integration 1 => **168 UI/18 files**; full `npm run check` exit 0 at 0.32.0: 168 UI/18 + 77 core unit + 2 `backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS (entry JS 97.76 KB / CSS 8.24 KB gzip level-9; Vite 98.92/8.31 KB, HTML 0.50 KB; initial `index-DLi5b3AK.js`, CSS `index-C2FuXCM7.css`; lazy `browserLocalBackend-CXVxfSqM.js` 5.13 KB, `builders-BCJkyWcj.js` 4.64 KB, `ShareCardDialog-u0gD8IjD.js` 3.93 KB, `TagsDialog-Bl-7fOtK.js` 3.27 KB, `BackupDialog-B7srcNtX.js` 1.86 KB, `MoveTaskDialog-uSEzSW05.js` 1.09 KB, `ShortcutsDialog-VpkVcPSP.js` 0.87 KB). Chrome static browser-local: axe 0 violations (29 passes; incomplete manual-review documented), AX 562 nodes / 384 interactive / 0 empty names, 320 px reflow no page overflow, reduced-motion 1e-05s, forced-colors five distinct grayscale legend levels + capture `docs/assets/forced-colors-v0.32.png`. Release WebView2 0.32.0: modal focus/Escape/focus return Settings + forced colors verified, axe 0 on Overview/Backup/Tasks settled, zero exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,985,600 bytes** SHA-256 `41aa418055ce1e9eb08673b9528c614764c97a2f8b623dbf30f8e4e7c3303896` (19/19 checksums, FileVersion/ProductVersion 0.32.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.32.0_x64-setup.exe` **6,556,057 bytes** SHA-256 `43a6d4b43291d815168f0a1ec3b01b0cdfc467c8491156eae210a62983098a2c` (unsigned; old 0.31 removed); `release:verify` passed; `clean:debug` freed 6.50 GB; Linux v0.32 not rebuilt (WSL removed; v0.24 manifest 2/2 with expected note); clean release PID **36048** left running. ADR 0020 + evidence `docs/disability-accessibility-pass.md` + review `docs/reviews/2026-12-23-disability-accessibility-pass-v0.32-review.md`; README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/roadmap/HANDOFF updated; human disabled-user/native screen-reader pass + heatmap 10–24 px target-size owner decision remain open. | Owner (2026-12-23 "continue with next" + commits-on-main question); assisted/automated disability pass + tests + Chrome/WebView2 smokes + Windows artifacts verified by agent; human pass/heatmap decision/real Linux/clean-VM/native mobile/v1 tag remain |
| 2026-12-23 | **v0.31.0 Browser-local IndexedDB static PWA + Disability accessibility pass added to list:** Owner said "continue to next, also adding to the list disability accessibility pass" after the ADR 0018 budget revision. Implemented approved browser-local static PWA item (ADR 0019): lazy `apps/ui/src/data/browserLocalBackend.ts` (`browser` mode, 5.11 KB gzip chunk) storing canonical schema-v4 JSON in IndexedDB `ularis-browser` -> `kv` -> `snapshot`, serialized mutation queue/draft validation/rollback on failed writes, validated backup import/export (shared v4 fixture/tombstones/day tags), task/note/routine schedule/archive/summary/year-export/day-tag resolve; no new dependency/schema/sync/Rust change. `browserMode.ts` preference helpers; `Root.tsx` `?local=1`/`?local=0` + remembered `ularis.storageMode=browser` + unreachable-gate **Use this browser only** (separate-store warning) + lazy import; `BackendMode` adds `browser`; `App.tsx` **Browser only** badge; `BackupDialog` browser-local copy warning site-data clearing. Tests: new `browserLocalBackend.test.ts` 7 + `browserMode.test.ts` 1 + Root +3 + App +1 => **163 UI/17 files**; full `npm run check` exit 0 at 0.31.0: version/Cargo.lock + 163 UI/17 + `check:bundle` PASS (entry JS 97.15 KB / CSS 7.94 KB gzip level-9; Vite 98.33/8.02 KB, HTML 0.49 KB; initial `index-BUDmocR-.js`, CSS `index-B76EYM4G.css`; lazy `browserLocalBackend-H9ODTf9B.js` 5.11 KB, `builders-BbqRtbK4.js` 4.63 KB, `ShareCardDialog-CFuiT9F5.js` 3.88 KB, `TagsDialog-BwQowv8D.js` 3.18 KB, `BackupDialog-BhDVIrq7.js` 1.78 KB, `MoveTaskDialog-CXEJ66Iv.js` 1.02 KB, `ShortcutsDialog-CxoEczV9.js` 0.80 KB) + 77 core unit + 2 core `backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests. Real Chrome static smoke on production `apps/ui/dist` (vite preview): unreachable gate offered Use this browser only -> Browser only badge + stored preference -> created `Static smoke task` -> reload persisted -> Settings -> Backup downloaded `ularis-backup-2026-12-23.json` v4 with 1 task -> axe-core 0 violations (28 passes; synthetic incomplete contrast/label checks) -> offline reload served service-worker cached shell + persisted task; zero exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,981,504 bytes** SHA-256 `0020dda2853122552b96d0f511141689db940068abc2a47717a23e5acc59d3db` (19/19 checksums, FileVersion/ProductVersion 0.31.0; new `web/assets/browserLocalBackend-H9ODTf9B.js`), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.31.0_x64-setup.exe` **6,553,491 bytes** SHA-256 `573ad729051b233b849070e00aaf5c469b10e85673698a45b46eea40462a688b` (unsigned; old 0.30 removed); `release:verify` passed; Linux v0.31 not rebuilt (WSL removed; v0.24 manifest 2/2 with expected no-v0.31 note). Desktop release CDP smoke (clean temp appdata backed up/restored): title `Ularis - daily consistency tracker`, no mode badge, Overview empty + Settings menu + Backup dialog desktop copy, live axe 0 violations in three states, zero exceptions. Clean v0.31.0 release launched without CDP left running PID **23972** (61,440-byte DB + 89-byte auto backups 2026-12-22/23). ADR 0019 + review `docs/reviews/2026-12-23-browser-local-static-pwa-v0.31-review.md`; README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/roadmap/HANDOFF updated; **Disability accessibility pass** added to roadmap M6 + simple-improvements backlog + product-research/HANDOFF list (owner-requested; not started). | Owner (2026-12-23 "continue to next, also adding to the list disability accessibility pass"); browser-local backend + tests + Chrome static/offline/axe smoke + Windows artifacts + desktop smoke verified by agent; next list includes Disability accessibility pass/static app hub/backlog |
| 2026-12-23 | **Desktop idle-memory budget revision (ADR 0018):** After v0.30.0 owner selected **Revise desktop memory budget** from the next-step options. Updated local `deepseek.md` §5 budget row to **≤350 MB summed process-tree working set and ≤250 MB private commit on the Windows 10/11 WebView2 reference** (Tauri host + all WebView2 child processes; clean release at 20 s idle). Measured v0.30.0 clean release: 334.3 MB summed working set / 187.4 MB private commit at 20 s (333.9 / 213.7 MB at 6 s; 7-process tree) passes revised budget (~15.7 MB working-set / ~62.6 MB private headroom); original pre-measurement 120 MB budget was not met. Added ADR 0018 + senior review `docs/reviews/2026-12-23-desktop-memory-budget-revision-review.md`; updated performance evidence, README, CHANGELOG follow-up, UX, development, release, maintenance-audit, product-research, roadmap, HANDOFF. Docs/policy only: no runtime code/dependency/schema/version/artifact changes; `npm run version:check` + `release:verify` + `git diff --check` passed; v0.30.0 release remains current (portable 16,977,408 bytes / NSIS 6,548,977 bytes), clean app PID **12844** still running. | Owner (2026-12-23 selection "Revise desktop memory budget"); budget revision + docs verified by agent; no code/artifact changes; remaining v1: manual screen-reader/contrast pass, real Linux desktop memory/compositor/clean-VM checks, native-mobile vs PWA decision, final known-issues list + v1.0.0 tag |
| 2026-12-23 | **v0.30.0 Performance/accessibility evidence + Settings menu label-in-name fix:** Owner said "continue" on 2026-12-23 after v0.29.0. Measured release portable on Ryzen 5 2600 / 16 GB / Windows 10 Home 22H2 build 19045 / WebView2 159.0.4402.72: cold fresh-profile spawn-to-load 625.1 ms (<=1.5 s); warm 5-run median 521.9 ms / max 584.5 ms (<=800 ms); JS 97.81 KB Vite / 96.65 KB check (<=100 KB), CSS 8.02/7.94 KB (<=20 KB); release server idle 10.16 MB working set / 1.79 MB private (<=30 MB); toggle 4.6 ms pass; **desktop idle memory 334.3 MB summed working set / 187.4 MB private commit at 20 s (Ularis + 6 WebView2) vs 120 MB budget not met** (owner budget revision/optimization decision needed; budget not changed). Live axe-core 4.14.1 audit of release WebView2 found serious WCAG 2.1 2.5.3 label-in-name mismatch on 7 desktop Settings menu items; fixed accessible names to include visible label + metadata with explicit whitespace text nodes (`Phone access Off`, `Day tags QR / NFC`, `Sync Off`, `Year overview HTML ? print to PDF`, `Tasks CSV Spreadsheet`, `Share card SVG / HTML`, `Backup JSON`; unconfigured Sync menu meta Off; `Keyboard shortcuts` unchanged), plus helper functions and new desktop menu accessible-name/axe test + App/SyncControls query updates. Full `npm run check` exit 0 at 0.30.0: 151 UI/15 + 77 core unit + 2 core integration + 14 desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS (96.65 KB JS / 7.94 KB CSS level-9; Vite 97.81/8.02 KB, HTML 0.50 KB; initial `index-Bs_B4At_.js`, CSS `index-B76EYM4G.css`). Live axe rerun on rebuilt release: 0 violations across Overview empty/task, Settings menu, Backup dialog, Tasks routine card, Shortcuts dialog; zero exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,977,408 bytes** SHA-256 `59f61075340a05da275d9bd39308ef1d941b7629c08b379a90a398f167d2d31a` (SHA256SUMS 18/18 verified, FileVersion/ProductVersion 0.30.0), Desktop shortcut verified; NSIS `Ularis_0.30.0_x64-setup.exe` 6,548,977 bytes SHA-256 `888607fec8f0ebe227c6389938b623397cd89b3571eb0251ecb89989e910dde0` (unsigned; old 0.29 removed); `release:verify` passed; `clean:debug` freed 6.72 GB; clean release PID **12844** left running (61,440-byte DB + 89-byte auto backups 2026-12-22/23). Linux v0.30 not rebuilt (WSL removed; v0.24 manifest 2/2 verified). New `docs/performance-a11y-evidence.md` + review `docs/reviews/2026-12-23-performance-a11y-evidence-v0.30-review.md`; README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/product-research/roadmap/CONTRIBUTING/HANDOFF updated. | Owner (2026-12-23 "continue"); M6 evidence + live a11y fix + tests/smokes/Windows artifacts verified by agent; remaining owner desktop-memory budget decision, manual screen-reader pass, native mobile decision, v1 tag |
| 2026-12-23 | **v0.29.0 Server scheduled JSON backups + corrupt-DB recovery guidance:** Owner said "continue" on 2026-12-23. Added `crates/server/src/backup.rs` + lib re-exports: opt-in `ULARIS_BACKUP_DIR` (unset disables), `ULARIS_BACKUP_INTERVAL_HOURS` default 24 (1-168), `ULARIS_BACKUP_KEEP` default 7 (1-365), invalid values fail startup exit 2; immediate startup + interval scheduler via existing tokio `time` feature (no new crates), pretty schema-v4 `Database::export_sync_snapshot` JSON named `ularis-server-YYYY-MM-DDTHH-MM-SS-mmmZ.json` (UTC), private temp+rename (0600 files/new folder 0700 Unix), canonical-only pruning, logged retry failures, `spawn_blocking` export. Server `Database::open` failure prints DB path/error/`docs/hosting.md (Backups and restore)` + exit 2. 4 new server tests (config validation, filename parser, schema-v4/private/prune/refresh/zero-retention, scheduler initial+periodic) -> **23 server lib tests**. Full `npm run check` exit 0 Windows at 0.29.0: 150 UI/15 (UI bundle unchanged: JS 97.77 KB gzip/index-C6-J8F_6.js, check 96.62; CSS 8.02 KB/index-B76EYM4G.css, check 7.94; HTML 0.50) + 77 core unit + 2 core integration + 14 desktop + 23 server lib + 1 server main + 3 doctests. Runtime server smoke: health 0.29.0; startup wrote `ularis-server-2026-12-23T06-57-54-387Z.json` 89 bytes schemaVersion 4; create task then PUT /api/v1/backup restores empty snapshot (1 -> 0 tasks); `ULARIS_BACKUP_KEEP=0` exit 2 config error; corrupt DB exit 2 with recovery message. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,977,408 bytes** SHA-256 `519c7a1317e2df0af24ca4de338a9960295082720886790bf1de39daaddf1931` (SHA256SUMS 18/18 verified, FileVersion/ProductVersion 0.29.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.29.0_x64-setup.exe` 6,549,207 bytes SHA-256 `838b749738afd6cc3709b891f74b83a851c8d302bfd70a93a460cf5f3222c076` (unsigned; old 0.28 removed); `release:verify` passed; `clean:debug` freed 7.69 GB; Linux v0.29 not rebuilt (WSL removed; release/linux v0.24 manifest 2/2 verified). Desktop release CDP smoke: title, no demo badge, Today Dec 23 2026 empty, Settings menu + Backup dialog open/close, zero exceptions; clean appdata restored, final clean PID **32020** left running (61,440-byte DB + 89-byte auto backups 2026-12-22 + 2026-12-23). ADR 0017 + review `docs/reviews/2026-12-23-server-backups-v0.29-review.md`; docs hosting env/systemd/Task Scheduler/backups/recovery/troubleshooting, README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/product-research/CONTRIBUTING/HANDOFF updated. | Owner (2026-12-23 "continue"); server scheduled backups + corrupt-DB recovery guidance + tests/smokes/Windows artifacts verified by agent; remaining M6/backlog next |
| 2026-12-22 | **v0.28.0 Routine schedule editing:** Owner said "continue" after v0.27.0. Implemented approved backlog item recurring routine weekday schedule editing: core `Database::set_routine_weekdays(id, weekdays, today)` (validates weekdays, rejects archived routines, updates existing v4 `weekdays_mask` with no migration/sync schema bump, soft-deletes open occurrences no longer included, preserves completed history, materializes today's occurrence if newly scheduled) + 2 core tests; desktop Tauri `update_routine_schedule`; server Bearer-protected `PATCH /api/v1/routines/{id}/schedule` `{weekdays, today}` + HTTP test; demo/HTTP adapters + tests; `useRoutineData.updateSchedule`; active routine cards get **Edit schedule** calendar action with inline shared Mon-Sun picker, Save/Cancel, Escape cancel, zero-day guard, App Today refresh + test => **150 UI/15 files**. Full `npm run check` exit 0 Windows at 0.28.0: version/Cargo.lock + 150 UI/15 + `check:bundle` PASS (96.62 KB JS / 7.94 KB CSS level-9; Vite 97.77 KB / 8.02 KB, HTML 0.50 KB; lazy builders 4.63, ShareCard 3.87, Tags 3.18, Backup 1.70, MoveTask 1.02, Shortcuts 0.80) + 77 core unit + 2 core integration + 14 desktop + 19 server lib + 1 server main + 3 doctests. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,967,680 bytes** SHA-256 `76089b35d5ecd70340c4ad932f566997f11d282fb13a3368e93af6d350cee3e9` (SHA256SUMS 18/18 verified, FileVersion/ProductVersion 0.28.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.28.0_x64-setup.exe` 6,550,811 bytes SHA-256 `116c40b2479c084faae726565ca22613d9cbcb2d3d4971d16d6462bb8df7e593` (unsigned; old 0.27 removed); portable README Settings/Recurring tasks refreshed; `release:verify` passed; `clean:debug` freed 7.25 GB. Runtime CDP on release portable: added daily `Gym`, edited schedule to Monday only -> card `Mon . no scheduled days yet` / Today empty / today marker null; added Tuesday back -> card `Mon, Tue . 0% all-time (0/1 days)` / Today `Gym` Routine open / today marker open, zero exceptions; clean appdata restored, final clean PID **24376** left running. Linux v0.28 not rebuilt (WSL removed; release/linux v0.24 manifest verified). Review `docs/reviews/2026-12-22-routine-schedule-editing-v0.28-review.md`; ADR 0016 + ADR 0009 amendment; README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/roadmap/product-research/release updated. | Owner (2026-12-22 "continue"); routine schedule editing + tests + Windows artifacts/runtime verified by agent; remaining M6/backlog next |
| 2026-12-22 | **v0.27.0 Tasks CSV export:** Owner said "Continue, reverify the documents so that you are on track." Docs re-verified first in commit `4c6227f` (roadmap M5/M6 status + M6 progress, HANDOFF milestone/PID/README accuracy/remote note, maintenance audit counts/checklist/commands, architecture/development/product-research); clean app relaunched PID 3420. Implemented Settings -> Tasks CSV export of viewed year active tasks via `getYearExport(year)` + lazy builders: `ularis-YYYY-tasks.csv`, columns date/title/notes/completed/completed_at/routine/created_at/updated_at/id, deterministic ordering, RFC 4180 quoting, formula guards; Settings menu scrolls within viewport. Builder + App CSV tests -> **148 UI/15 files**. Full `npm run check` exit 0 Windows: version/Cargo.lock + 148 UI/15 + `check:bundle` PASS (96.06 KB JS / 7.88 KB CSS check metric; Vite 97.19/7.96 KB, HTML 0.49 KB) + 75 core unit + 2 core integration + 14 desktop + 18 server lib + 1 server main + 3 doctests. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,916,992 bytes** SHA-256 `1939051e4bf98620f3be12e42c26c7d02ba33681f5bda6d6fb41a06b632bb757` (18/18 checksums, FileVersion 0.27.0), Desktop shortcut verified; NSIS `Ularis_0.27.0_x64-setup.exe` 6,538,769 bytes SHA-256 `4c9997d1abfa1db002590503cc44f992c86b2da234dd0161dc62b8b346c46998` (unsigned; old 0.26 removed); Linux v0.27 not rebuilt (WSL removed; release/linux v0.24 manifest verified). `release:verify` passed. Runtime CDP seeded `CSV smoke, "task"` -> Settings -> Tasks CSV -> downloaded `ularis-2026-tasks.csv` with quoted title/expected columns, zero exceptions; clean appdata restored, final clean PID **34812** left running. Review `docs/reviews/2026-12-22-tasks-csv-v0.27-review.md`; README/CHANGELOG/ARCHITECTURE/development/install/release/maintenance-audit/HANDOFF updated. | Owner (2026-12-22 "Continue, reverify the documents so that you are on track"); docs re-verification + CSV export + Windows artifacts/runtime verified by agent; remaining M6/backlog next |
| 2026-12-22 | **Documentation re-verification:** Audited current-state docs after v0.26.0: refreshed maintenance audit (146 UI + 110 Rust test functions + 3 doctests, server-backup/toolchain risks, done recommendation statuses, monthly commands, Linux/WSL removal), roadmap M5/M6 status + M6 progress/license note, HANDOFF current milestone/app PID 3420/portable README accuracy and removed stale "git remote shortly" note, architecture current bundle/table row, development current artifact evidence/README note, product-research current headroom/backup status. No runtime code changes; clean app relaunched PID 3420 (Ularis, responding, clean 61,440-byte DB + 89-byte auto backup) left running. | Docs now match v0.26.0 state; next work remains M6/feature backlog |
| 2026-12-22 | **v0.26.0 Maintenance hardening:** Owner said "Continue with next" after roadmap/current-position review. Added checked-in v4 backup/sync fixture `crates/core/tests/fixtures/backup-v4.json` + integration tests `crates/core/tests/backup_compat.rs` (2 tests; exact restore + active/tombstone coverage + explicit `SYNC_SCHEMA_VERSION = 4` guard) + policy `docs/backup-compatibility.md`. Added dependency-free scripts: `check-bundle-budget.mjs` (`check:bundle`, wired into `check:ui`; PASS entry JS 95.94 KB/CSS 7.88 KB gzip by zlib level-9; Vite 97.07/7.96 KB), `audit-deps.mjs` (`audit:deps`: npm 0 vulns; RustSec 1 allowed warning chrono unmaintained RUSTSEC-2026-0543), `bump-version.mjs` (`version:bump`, used for 0.25->0.26 across 8 files + CHANGELOG; dry-run + same-version refusal tested), `verify-release-artifacts.mjs` (`release:verify`, pre-rebuild failure + post-rebuild pass). `check-version.mjs` now checks Cargo.lock workspace versions. Full `npm run check` exit 0 Windows: 146 UI/15 + 75 core unit + 2 core integration + 14 desktop + 18 server lib + 1 server main + 3 doctests. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **16,917,504 bytes** SHA-256 `05152eeec3c5d16639fc32d0369875cde2f95dcc9319ae983ceed605eaae907e` (SHA256SUMS 18/18 verified, FileVersion/ProductVersion 0.26.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.26.0_x64-setup.exe` 6,539,556 bytes SHA-256 `e02b88ab6df1c0db6741d5912e82a338c1ee7dda0463e7a52d94a57f0ade4855` (unsigned; old 0.25 removed); Linux v0.26 not rebuilt (WSL removed; release/linux v0.24 manifest verified). Release portable CDP verified title + Settings -> Backup auto status, zero exceptions; clean PID **20376** left running (61,440-byte DB + 89-byte auto backup). Review `docs/reviews/2026-12-22-maintenance-hardening-v0.26-review.md`; README/CONTRIBUTING/development/release/install/architecture/maintenance-audit/roadmap updated. | Owner (2026-12-22 "Continue with next"); maintenance scripts + fixture/policy + Windows artifacts/runtime verified by agent; Node 22/clean-VM/server backups/remaining backlog + M6/v1 next |
| 2026-12-22 | **v0.25.0 Automatic rolling backups + debug cleanup:** Owner said "continue, making note to remove debugs as they pile up." Implemented desktop automatic rolling backups (`create_rolling_backup`/`backup_status`, launch refresh of `backups/ularis-auto-YYYY-MM-DD.json`, newest 7 canonical files, same-day overwrite, private 0600 Unix perms, failures logged non-blocking; manual/unrelated/malformed files preserved), Tauri `get_backup_status` + `TaskBackend.getBackupStatus` (HTTP/demo null), Settings -> Backup status/folder + restore hint, lazy `BackupDialog` 1.70 KB; desktop helper test + App status test (**146 UI/15 files**, **14 desktop tests**). Full `npm run check` exit 0 Windows (75 core + 18 server lib + 1 server main + 3 doctests); initial JS **97.07 KB gzip** (`index-Dpi9QTpF.js`, ~2.93 KB headroom), CSS 7.96 KB (`index-rECaZ3_K.css`). Runtime CDP verified seed task PID 4844 -> relaunch PID 10384 417-byte backup with task -> Settings -> Backup status `Automatic backups: 1 of 7 daily copies saved (latest 2026-12-22)` + folder, zero exceptions; clean appdata restored; final clean PID **26612** left running (61,440-byte DB + 89-byte empty auto backup). Rebuilt portable `release/Ularis/Ularis.exe` **16,916,480 bytes** SHA-256 `db9eb26a...1eec` (SHA256SUMS 18/18 verified, FileVersion 0.25.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.25.0_x64-setup.exe` 6,536,349 bytes SHA-256 `8ca469ee...7800` (unsigned; old 0.24 removed); Linux v0.25 artifacts not rebuilt (WSL removed; `release/linux/` remains v0.24.0). Added `npm run clean:debug` (`scripts/clean-debug.mjs`, removes target debug/release build caches/PDBs/stale tabular files, preserves deliverables) + cleanup notes in README/CONTRIBUTING/development/maintenance-audit/release/roadmap; owner cleanup earlier removed 42.4 GB build artifacts + 21.68 GB WSL Ubuntu distro (confirmed Ularis-only). Review `docs/reviews/2026-12-22-rolling-backups-v0.25-review.md`. | Owner (2026-12-22 "continue, making note to remove debugs as they pile up"); rolling backups + cleanup script/docs + Windows artifacts/runtime verified by agent; server scheduled backups/corrupt-DB recovery + remaining backlog/M5 real-display/clean-VM + M6 next |
| 2026-12-22 | **v0.24.0 Keyboard shortcuts + maintenance audit:** Owner said "continue, run program for test when done. We will also do a maintenance audit, trying to streamline and improve human intervention maintenance on the software, what problems may arise? etc." Implemented App global shortcuts (`N` Today/focus quick-add, `T` Today, `1`/`2` tabs, `?` lazy shortcut sheet, `Esc` closes; guards inputs/textareas/select/contentEditable, dialogs, Settings menu, modifiers/repeat), lazy `ShortcutsDialog` (0.80 KB gzip), Settings -> Shortcuts item, CSS, App shortcut test (**145 UI/15 files**). Added `docs/maintenance-audit.md` (maintenance surfaces, risk/problem matrix, recurring calendar, streamlining recommendations) and public `CONTRIBUTING.md`; README/docs/roadmap/product-research/architecture/development updated. Full `npm run check` exit 0 Windows + Linux WSL (75 core + 13 desktop + 18 server lib + 1 server main + 3 doctests); build initial JS 97.03 KB gzip (`index-D8-KQiUh.js`, ~2.97 KB headroom), CSS 7.90 KB (`index-DfAAH2rj.css`). Rebuilt artifacts: portable exe **16,849,920 bytes** SHA-256 `af54c00b...40a7` (SHA256SUMS 18/18 verified, FileVersion 0.24.0), Desktop `Ularis.lnk` -> `releaseUlarisUlaris.exe` verified; NSIS `Ularis_0.24.0_x64-setup.exe` 6,524,190 bytes SHA-256 `b8f243f9...2297` (unsigned; old 0.23 removed); Linux `Ularis_0.24.0_amd64.deb` 7,449,200 bytes SHA-256 `468a016c...f9a8` + AppImage 85,502,456 bytes SHA-256 `1379f927...5491` in `release/linux/` with SHA256SUMS; `.deb` Xvfb+openbox launch smoke passed. Release portable CDP verified shortcuts and left clean app running **PID 30564** (`Ularis`, responding, 61,440-byte schema-v4 DB); zero exceptions. Review `docs/reviews/2026-12-22-keyboard-shortcuts-v0.24-review.md`. | Owner (2026-12-22 "continue, run program for test when done... maintenance audit..."); shortcuts + audit/CONTRIBUTING + artifacts/runtime verified by agent; audit follow-ups/remaining improvements/static hub/OpenCode integration future; M5 real-display/clean-VM + M6 next |
| 2026-12-23 | **v0.33.0 Waiting-on / delegated-to metadata + schema v5 (ADR 0021):** Owner said "next?" after the v0.32.0 Disability pass. Implemented the approved backlog item end to end: optional trimmed 120-char `waitingOn` task field (migration 0005 `tasks.waiting_on`, CHECK <=120), inline **Waiting on** edit input, open-row **Waiting on ...** chip, **Waiting on others (N)** filter (open waiting tasks only, resets on day switch, completed hides chip/count while keeping saved text), Markdown/day/printable Year overview/CSV (trailing `waiting_on` column) exports, HTTP/Tauri/demo/browser-local adapters and forced-colors styles. Schema bumped to **v5** (`SYNC_SCHEMA_VERSION = 5`) with explicit lossless v4 -> v5 upgrade (defaults `waitingOn` empty) in core restore/merge, backup routes/desktop import and browser-local load/import; v3/v6+ reject atomically; kept `backup-v4.json`, added `backup-v5.json`; old v0.32 sync peers reject v5 responses clearly and must update both sides. Tests: **171 UI/18 files** + **79 core unit + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests**; full `npm run check` exit 0 at 0.33.0; `check:bundle` PASS (98.28 KB JS / 8.40 KB CSS gzip level-9; Vite 99.45/8.48 KB, HTML 0.49 KB; initial `index-B4cgoZ4u.js`, CSS `index-CEFr42z3.css`; lazy `browserLocalBackend-De2p6922.js` 5.25 KB, `builders-BSUwTNmd.js` 4.75 KB, `ShareCardDialog-Cp0b0jBq.js` 3.93 KB, `TagsDialog-B_v4E624.js` 3.26 KB, `BackupDialog-BS3o5o5Z.js` 1.86 KB, `MoveTaskDialog-DqsswZtS.js` 1.09 KB, `ShortcutsDialog-DJ8AFuY9.js` 0.87 KB). Release WebView2 CDP smoke (clean appdata backed up/restored): chip/filter/edit/waitingOn in exported v5 backup, axe 0 violations active/empty filter (28/26 passes), forced-colors pressed filter, completing cleared chip/count, zero exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **17,038,848 bytes** SHA-256 `18b155774c210a83f9d1dbe5faa7daa560782f10dbae798125ce2360c93c0da0` (19/19 checksums, FileVersion/ProductVersion 0.33.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.33.0_x64-setup.exe` **6,565,430 bytes** SHA-256 `e6afda025046c8679a124668d9667f4727b36c88b69ceae8139217c0a5c48212` (unsigned; old 0.32 removed); `release:verify` passed; `clean:debug` freed **9.18 GB**; clean v0.33 release left running PID **13784** (migrated schema-v5 DB + auto backups; legacy folder untouched); Linux v0.33 not rebuilt (WSL removed; v0.24 manifest 2/2). ADR 0021 + review `docs/reviews/2026-12-23-waiting-on-task-metadata-v0.33-review.md`; README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/backup-compatibility/roadmap/hosting/HANDOFF updated. | Owner (2026-12-23 "next?"); waiting-on metadata/schema v5 + tests/smokes/Windows artifacts verified by agent; remaining human Disability accessibility pass + heatmap 10-24 px target-size decision, real Linux/clean-VM, Node 22, signing/hosted-sync decisions, browser-to-server sync/off-device backups, final v1 tag |
| 2026-12-24 | **v0.34.0 Desktop Always on top pin (ADR 0022):** Owner said "continue" after v0.33.0. Implemented the first slice of the approved reminders/tray/always-on-top/quick-add-hotkey backlog: desktop-only Settings **Always on top** menu item (Off/On meta and matching accessible name, stays open so focus/state stay visible; hidden in browser/PWA), `setDesktopAlwaysOnTop` wrapper (`setAlwaysOnTop` + `isAlwaysOnTop`), `alwaysOnTopPreference.ts` localStorage `ularis.alwaysOnTop` (default Off, restored on launch only when saved true, API refusal reverts Off/clears claim), two added core window permissions (`core:window:allow-set-always-on-top`, `core:window:allow-is-always-on-top`); no new dependency/schema/sync/network/DB changes. Tests: `alwaysOnTopPreference.test.ts` 3 + App restore/toggle and refusal tests 2 + shell/a11y menu assertions => **176 UI/19 files** + 79 core unit + 4 `backup_compat` + 14 desktop + 23 server lib + 1 server main + 3 doctests; full `npm run check` exit 0 at 0.34.0; `check:bundle` PASS (entry JS 98.50 KB / CSS 8.40 KB gzip level-9; Vite 99.68/8.48 KB, HTML 0.50 KB; initial `index-CRzEsJZV.js`, CSS `index-CEFr42z3.css`; lazy `browserLocalBackend-BvkNuna5.js` 5.25 KB, `builders-DzKEUFmv.js` 4.75 KB, `ShareCardDialog-BmNrwmZj.js` 3.94 KB, `TagsDialog-DRflfduC.js` 3.26 KB, `BackupDialog-CYoSo2rk.js` 1.86 KB, `MoveTaskDialog-6b5sFxTK.js` 1.09 KB, `ShortcutsDialog-KxPrNNq6.js` 0.87 KB). Release WebView2 CDP smoke (Roaming appdata + LocalAppData WebView2 profile backed up/restored): Off initial (IPC false) -> On (localStorage true, OS `is_always_on_top` true, menu open) -> Off (false) -> On; graceful close + relaunch restored saved On and OS pin true; cleanup Off; axe 0 violations in both Off/On menu states (26 passes each), zero exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **17,043,456 bytes** SHA-256 `6c443d83915c0262b9764aa0e5663d912c8329d2d49451c740a1ab550986d3ea` (19/19 checksums, FileVersion/ProductVersion 0.34.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.34.0_x64-setup.exe` **6,567,697 bytes** SHA-256 `e43686e5cf3d1e74e741214161096d817783d93c7bbfef3443b075cd716e9c6e` (unsigned; old 0.33 removed); `release:verify` passed; `clean:debug` freed **6.51 GB**; clean v0.34 release left running PID **23456** (schema-v5 DB + auto backups 2026-12-22/23/24; legacy folder untouched); Linux v0.34 not rebuilt (WSL removed; v0.24 manifest 2/2). ADR 0022 + review `docs/reviews/2026-12-24-desktop-always-on-top-v0.34-review.md`; README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/roadmap/HANDOFF/portable README updated. | Owner (2026-12-24 "continue"); Always on top slice + tests/smokes/Windows artifacts verified by agent; tray/reminders/global quick-add hotkey (new plugins/owner decisions), human Disability pass + heatmap 10-24 px decision, Linux/clean-VM, Node 22, signing/hosted-sync decisions, browser-to-server sync/off-device backups, final v1 tag remain |

| 2026-12-24 | **v0.36.0 Undo restore feedback + clearer empty hints:** Owner said "verify that the build is fully functioning, then continue." Re-verified v0.35.0 first: `npm run check` exit 0 (178 UI/19 + same Rust counts), `release:verify` 21/21, production static Chrome smoke passed, clean release PID 4492 responding. Implemented approved simple-improvement #4 (UI-only over existing soft-delete/restore): successful Undo shows accessible 4 s "Task restored." `role="status"` notice; failed restore keeps/restarts 6 s Undo bar + sanitized error alert for retry; Undo disables only while restoring; restored bar accent-strong 7.58:1 + forced-colors border; Today empty copy "Nothing here yet. Add one small thing above to start the day. Completed tasks turn the grid green."; day-detail empty copy "No tasks on this day. Pick another date on the grid, or leave a note below." Tests: updated delete/Undo + new restore-failure/retry, notice-replacement, empty-copy assertions => 180 UI/19 files; full `npm run check` exit 0 at 0.36.0 (79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests); bundle 97.67 KB Vite / 96.58 KB check (3.42 KB headroom), CSS 8.52/8.44 KB (11.56 KB headroom), lazy backendHelpers 1.10/demoBackend 1.92/browserLocal 4.57/builders 4.73/ShareCard 3.93/Tags 3.27/Backup 1.86/MoveTask 1.09/Shortcuts 0.87 KB. Chrome static smoke (`?demo=1`/`?local=1` lazy chunks, empty hints, delete/Undo restored notice, persistence, v5 backup, offline reload, axe 0, gate, zero exceptions) and release WebView2 smoke (hashed entry only/no offline chunks, empty hint, delete bar axe 0 26 passes, "`Task restored.`" notice, task + v5 export, Settings menu, axe 0 default/menu 28 passes, relaunch persistence, zero exceptions) passed. Rebuilt Windows artifacts: portable `Ularis.exe` **17,043,456 bytes** SHA-256 `33f1ad2e1dc92dcb37c7ff1891a6b1902f1b41520b6d1e3e822645687c1489a1` (21/21 checksums, FileVersion/ProductVersion 0.36.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.36.0_x64-setup.exe` **6,565,019 bytes** SHA-256 `862223f7a23a83c5f6382e141717e2af85a29eced088bd23e8e5f1e6856c7835` (unsigned; old 0.35 removed); `release:verify` passed; `clean:debug` freed 8.93 GB; clean release PID 36624 left running (schema-v5 DB + 89-byte auto backup 2026-12-24; legacy untouched); Linux v0.36 not rebuilt (WSL removed; v0.24 manifest 2/2). Review `docs/reviews/2026-12-24-undo-restore-feedback-v0.36-review.md`; README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/roadmap/HANDOFF updated. | Owner (2026-12-24 "verify that the build is fully functioning, then continue."); re-verification + approved #4 polish + tests/smokes/Windows artifacts verified by agent; remaining human Disability pass + heatmap target-size decision, tray/reminders/hotkey, QR pairing/offline phone/browser sync, Linux/clean-VM, Node 22, signing/hosted sync, native mobile, final v1 tag |

| 2026-12-24 | **v0.37.0 Hosted offline cache + offline PWA writes; QR pairing moved last:** Owner said "continue, move QR pairing decision to last." Reordered backlog/product-research so QR pairing is last (still needs opt-in/short-lived token design). Implemented approved simple-improvement #8 (ADR 0023): separate `ularis-hosted-cache` IndexedDB via optional DB name on browser-local engine; lazy `hostedOfflineBackend.ts` local-first mutation wrapper, 350 ms debounced authenticated `POST /api/v1/sync` LWW schema-v5 merge, version/exclusive-lock guard so edits during sync are never overwritten, online/focus/visibility retry, status hooks; `Root` opens after hosted health/token checks with direct-HTTP fallback and reopens `ularis.hostedCache=ready` offline copies; `App` neutral sync badge + `ularis-hosted-synced` live refresh; backup export local, restore online `PUT /api/v1/backup` + local replace + ambiguous-failure cache reset. No dependency/server-route/schema/sync-wire change; static `ularis-browser` stays isolated. Tests: `hostedOfflineBackend.test.ts` 5 + Root +2 + App +1 => **188 UI/20 files**; full `npm run check` exit 0 at 0.37.0 (79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests); bundle 98.18 KB Vite / 97.04 KB check (2.96 KB headroom), CSS 8.53/8.46 KB; lazy hostedOfflineBackend 1.68/backendHelpers 1.10/demoBackend 1.93/browserLocal 4.58/builders 4.74/ShareCard 3.94/Tags 3.27/Backup 1.86/MoveTask 1.09/Shortcuts 0.87 KB. Real `ularis-server` 0.37 Chrome smoke: token gate, online task synced, offline write + "Offline · saved here" badge, offline reload restored both tasks from IndexedDB while server only had online task, reconnect merged offline task schemaVersion 5 and cleared badge, axe 0 online/offline, zero exceptions; static demo/browser-local smoke and release WebView2 smoke passed. Rebuilt Windows artifacts: portable `Ularis.exe` **17,047,552 bytes** SHA-256 `49094d3d00ad17e82102ac765d17489946e244faedbeabd5fea55c254cea1afe` (22/22 checksums, FileVersion/ProductVersion 0.37.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.37.0_x64-setup.exe` **6,566,008 bytes** SHA-256 `e337f6512a4c1644c2448232d9c63066657c99c457e00f088c8a26002ab1f1e6` (unsigned; old 0.36 removed); `release:verify` passed; `clean:debug` freed 6.73 GB; clean release PID 34480 left running (schema-v5 DB + 89-byte auto backup 2026-12-24; legacy untouched); Linux v0.37 not rebuilt (WSL removed; v0.24 manifest 2/2). ADR 0023 + review `docs/reviews/2026-12-24-hosted-offline-cache-v0.37-review.md`; README/CHANGELOG/ARCHITECTURE/UX/install/development/release/maintenance-audit/product-research/roadmap/HANDOFF updated. | Owner (2026-12-24 "continue, move QR pairing decision to last"); QR pairing moved last + hosted offline cache/tests/smokes/Windows artifacts verified by agent; remaining human Disability pass + heatmap target-size decision, tray/reminders/hotkey, QR pairing last, static browser-local sync, Linux/clean-VM, Node 22, signing/hosted sync, native mobile, final v1 tag |

| 2026-12-25 | **v0.38.0 Accessibility quick pass + owner heatmap decision:** Owner said "Awesome lets rock the disability pass, ask defining questions as we go." Defining answers: live owner-guided pass (keyboard + Narrator first, safe test tasks; center ADHD/cognitive, screen reader, keyboard/motor, low-vision/contrast), fix concrete barriers now, built-in Windows tools, documented exception + alternatives for heatmap 10–24 px 2.5.8 (ADR 0024). Late-night check: Win+Ctrl+Enter did not launch Narrator (volume 60% unmuted, voices installed); manual Narrator.exe + SAPI test confirmed audio and owner heard it, then deferred live session to daytime ("Do quick pass yourself then we can circle back and test in the day"). Quick assisted/native pass fixed weekday/Undo/routine-confirm 24 px targets, completed-title hover/focus contrast (4.26→5.38:1), inline task/routine and delete/Undo/restore/modal focus returns (`data-autofocus`), gate role=status/autofocus/describedby, Always on top menuitemcheckbox + aria-checked, Share preview role=img, quick-add sr-only polite "Task added: <title>". Full `npm run check` exit 0 at 0.38.0: **195 UI/21 files** (focusReturn 5 + modalFocus +1 + Root +1) + 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; bundle 98.76 KB Vite / 97.62 KB check (2.38 KB headroom), CSS 8.54/8.47 KB. Live Chrome audit: 0 non-heatmap target failures across all views/dialogs/routine states/mobile/gate, 0 axe violations, 392 interactive AX/0 empty names, no 320/390 overflow, forced colors/reduced motion; contrast checks pass. Static demo/browser-local, release WebView2 (delete→Undo→title focus, Always on top menuitemcheckbox aria-checked false, axe 0 26/28/28, relaunch) and real `ularis-server` 0.38.0 hosted offline/reconnect (axe 0 28/28) smokes passed. Artifacts: portable `Ularis.exe` **17,047,552 bytes** SHA-256 `044e118e79c2da281fb5dfea2c0e46c5cbe46736c092a7b7f60637e10ed96637` (22/22, 0.38.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.38.0_x64-setup.exe` **6,571,227 bytes** SHA-256 `a5e6c7720590ba9ddfbf02054fb1441f402d6275f903014d938fe1242663f64f` (unsigned; old 0.37 removed); `release:verify` passed; `clean:debug` freed 6.72 GB; clean release PID 33852 (DB 61,440 bytes; backups 12-24 + 12-25; legacy untouched); Linux v0.38 not rebuilt (WSL removed; v0.24 manifest 2/2). ADR 0024 + review `docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md`; README/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/product-research/roadmap/disability evidence/HANDOFF updated. | Owner (2026-12-24/25 defining answers + defer live session to daytime); quick pass + tests/smokes/Windows artifacts verified by agent; **owner live Narrator/keyboard session deferred to daytime**, external disabled-user/native screen-reader/switch/voice/phone sessions remain open; no strict heatmap 2.5.8 conformance claim |

| 2026-12-25 | **v0.39.0 Node 22 LTS toolchain verification:** Owner said "continue as needed" after v0.38.0. Completed approved maintenance-audit follow-up Node 22 LTS after Node 20 EOL (Apr 2026): moved `engines.node` + root `package-lock.json` metadata from >=20.19.0 to **>=22.12.0**; added `.nvmrc` and `.node-version` pinned to **22.24.0**; used nvm-windows to install/switch to **Node v22.24.0 / npm 10.9.9** (Node 20.20.2 + 24.12.0 remain installed). Clean `npm ci` exit 0 (248 packages, 251 audited, 0 vulnerabilities, no engine warnings); full `npm run check` exit 0 at 0.39.0: **195 UI/21 files** + 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests; bundle identical `index-qpgwB43A.js` 98.76 KB Vite / 97.62 KB check (2.38 KB headroom), `index-C7BUn_6A.css` 8.54/8.47 KB. Static demo/browser-local, WebView2 (delete/Undo focus return, Always on top menuitemcheckbox aria-checked false, axe 0 26/28/28, relaunch) and real `ularis-server` 0.39.0 hosted offline/reconnect (axe 0 28/28) smokes passed zero exceptions. Rebuilt Windows artifacts under Node 22: portable `release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256 `3881cc1c6f2e94e827d4efa6a59ecf5b9a7310aab165b9b424aca4c28ab7d29a` (22/22, FileVersion/ProductVersion 0.39.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.39.0_x64-setup.exe` **6,568,483 bytes** SHA-256 `d6b43ec963708682d0c027ad3d6ebb5d1b00636c9851363996c6331831ac736d` (unsigned; old 0.38 removed); `release:verify` passed; `clean:debug` freed 6.72 GB; clean release PID 31176 (DB 61,440 bytes; backups 2026-12-24 + 2026-12-25; legacy untouched); Linux v0.39 not rebuilt (WSL removed; v0.24 manifest 2/2). Review `docs/reviews/2026-12-25-node-22-lts-toolchain-v0.39-review.md`; README/CONTRIBUTING/CHANGELOG/ARCHITECTURE/UX/development/install/release/maintenance-audit/performance evidence/product-research/roadmap/HANDOFF updated. No app behavior/schema/server/dependency/UX change. | Owner (2026-12-25 "continue as needed"); Node 22 LTS verification/pinning + clean npm ci/full check/smokes/Windows artifacts verified by agent; Node 20 EOL risk closed; remaining owner live Narrator/keyboard session + external Disability sessions, tray/reminders/hotkey, static browser-local sync, off-machine/encrypted backups, real Linux/clean-VM, signing/hosted sync, native mobile, final v1 items unchanged |

| 2026-12-25 | **v0.40.0 Static app hub:** Owner asked "whats next" and chose **Static app hub**; defining answers: canonical `https://apps.nottco.com/`, Ularis only initially (second app planned; structure ready), donations hidden for now, complete deployable output. Added plain HTML/CSS `hub/` (no JS/scripts/remote assets/external fonts/cookies/trackers) + `hub/site.json` (canonical, optional donationUrl null, apps build array) + screenshots/favicon + `scripts/build-hub.mjs`/`check-hub.mjs`/`serve-hub.mjs` + npm `build:hub`/`preview:hub`/`check:hub` (hub build/check wired into `npm run check`, `hub/dist` git-ignored) + `docs/hub.md` Cloudflare Pages steps. Hub output `index.html` 10,200 B + `styles.css` 11,667 B + assets 174,959 B = 196,826 B (0 JS) + Ularis copy 468,679 B at `hub/dist/ularis/`; `check:hub` PASS (8 refs, app built, 4 assets, donation hidden). Live Chrome smoke: desktop 1280/mobile 360 axe 0 (22 passes each), no 360 overflow, non-inline controls ≥24/44 px, 3 images loaded with alt, 0 scripts/0 external requests, canonical/title/lang/main/nav/skip, no support link; `/ularis/?demo=1` opened Demo · not saved; `/ularis/?local=1` opened Browser only + service worker ready; zero exceptions. Full `npm run check` under Node 22.24.0 exit 0 at 0.40.0: **195 UI/21 files** + 79 core + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests + hub build/check PASS; app bundle unchanged (`index-qpgwB43A.js` 98.76/97.62 KB, `index-C7BUn_6A.css` 8.54/8.47 KB). Static browser, release WebView2 (focus/Undo/Always on top checkbox, axe 0 26/28/28, relaunch) and real `ularis-server` 0.40.0 hosted offline/reconnect (axe 0 28/28) smokes passed. Rebuilt Windows artifacts under Node 22: portable `release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256 `de31e6c0000cb211e7ed474023cc987427c1d33d95adefdad511d37feec281dc` (22/22, FileVersion/ProductVersion 0.40.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.40.0_x64-setup.exe` **6,566,294 bytes** SHA-256 `505479dd4a6eab95bb5aecba6cf909a96a6617cdd697667957bfdad1e298c0f7` (unsigned; old 0.39 removed); `release:verify` passed; `clean:debug` freed 9.14 GB; clean release PID 19944 (DB 61,440 bytes; backups 2026-12-24 + 2026-12-25; legacy untouched); Linux v0.40 not rebuilt (WSL removed; v0.24 manifest 2/2). ADR 0025 + review `docs/reviews/2026-12-25-static-app-hub-v0.40-review.md`; README/CHANGELOG/ARCHITECTURE/development/install/release/maintenance-audit/product-research/roadmap/HANDOFF updated. No app UI/schema/server/runtime-dependency change. | Owner (2026-12-25 "whats next" -> Static app hub + defining answers); hub source/build/check/smokes/Windows artifacts verified by agent; Cloudflare Pages deployment/DNS, GitHub Release binary upload, second app card, and donation URL remain owner ops |

| 2026-12-25 | **v0.41.0 Finite recurring routines + owner-approved Projects/Gantt direction:** Owner asked to "continue, addition: reoccurring tasks (like if i want record a new video everyday for a week) simple and easy to add, and projects for larger tasks to be split into (use gnatt charts as a reference --> research into features that could be included into tabular without infringing...)". Defining answers: End date + presets; New Projects tab; Normal tasks in a project; One subtask level; Focused timeline; Routines first then projects. Implemented finite routines (ADR 0026): migration 0006 `routines.end_date` inclusive, domain/core schedule validation, stats cutoff/streak 0 after end, reschedule rejection, Tauri/HTTP/browser-local/demo parity, Tasks Repeat select (Ongoing, 1 week = start+6, 2 weeks, 1 month clamped, Custom end date) + ENDED badge/read-only cards, sync/backup schema **v6** with lossless v5/v4 upgrades + `backup-v6.json`, migration test. Tests: 200 UI/21 + 82 core + 5 backup-compat + 14 desktop + 24 server lib + 1 server main + 3 doctests; components of `npm run check` pass at 0.41.0; bundle 99.56 KB Vite / 98.40 KB check (`index-YPbSzEpU.js`, 1.60 KB headroom), CSS 8.63/8.54 KB (`index-p6qVX1_P.css`), HTML 0.50 KB. Browser smoke (demo/local/gate, v6 backup, offline, axe 0 28/28), release WebView2 (Undo/focus, backup schema 6, menu, axe 0 26/28/28, relaunch), hosted 0.41.0 offline/reconnect (axe 0 28/28, schema 6) zero exceptions. Artifacts: portable 17,017,856 B SHA-256 `9fcfaf1344d130e79c4d43260c0fb3f6d4f2b6242c4829acdf548aa135082071` (22/22, 0.41.0), NSIS 6,573,492 B SHA-256 `f82c7886f987cc1e70c5879667fd17922c6b97c2d7f56cff5cf112f99d993e78` (unsigned; old 0.40 removed), `release:verify` pass, `clean:debug` 9.73 GB, PID 18172 (DB 61,440 B; backups 12-24 89 B + 12-25 617 B); Linux v0.41 not rebuilt (WSL removed; v0.24 manifest 2/2). ADR 0026 + review `docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md`; docs updated. Projects + focused timeline queued next (v0.42.0). | Owner (2026-12-25 addition + six defining answers); finite routines + tests/smokes/artifacts verified by agent; Projects/focused timeline next; Cloudflare hub deploy/GitHub Releases/second app/donation URL, live Narrator/external accessibility sessions, hardware, Linux/clean-VM, signing/hosted sync, final v1 tag remain |

| 2026-12-26 | **v0.42.0 Projects + focused accessible timeline (ADR 0027):** Owner asked (after v0.41) for projects for larger tasks split into subtasks using Gantt charts as reference + IP-safe research for a solo offline/online-local app; defining answers: optional end-date presets, new lazy Projects tab, project tasks are normal tasks, one subtask level, focused timeline, routines first then projects. Research/scope/IP boundaries recorded in `docs/projects.md` (generic Gantt functional features implemented originally; public-domain lineage; no copied code/assets/branding/trade dress/proprietary formats; no runtime dependency). Implemented: migration 0007 `projects`/`project_dependencies` + task `project_id`/`parent_task_id`/`end_date`/`is_milestone`; core `project_repo` CRUD/summary/detail, one-level subtasks/milestones/parent completion roll-up, finish-to-start duplicate/self/cross-project/cycle validation + topological minimal forward date push, delete detach, transfer rejection; Tauri commands + Bearer HTTP `/api/v1/projects` routes; browser-local/demo/hosted-offline parity + lazy `projectHelpers`; sync/backup schema **v7** with lossless v6/v5/v4 upgrades, duplicate active edge collapse, `backup-v7.json` fixture, migration test. UI: lazy **Projects** tab (`ProjectsBoard` 7.00 KB + `projectHelpers` 2.36 KB) and lazy Tasks ConsistencyBoard (3.63 KB); project cards/workspace, create/rename/two-step delete, task/subtask/milestone form, accessible task table inline edit/delete confirm/Escape/focus, dependencies form/list, original inline SVG timeline (bars/progress, milestone diamonds, elbow arrows, Today dashed line, Week/Month zoom, horizontal scroll, role=img summary/tooltips, forced-colors); project task Project badge in Today/day detail (Move hidden); shortcuts `3`. Tests: **209 UI/22 files** + **87 core + 7 backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests**; full `npm run check` exit 0 at 0.42.0; bundle **96.83 KB Vite / 95.72 KB check** JS (`index-CpJQwUcH.js`, 4.28 KB headroom), CSS **10.54/10.43 KB** (`index-pvD9uEzm.css`, 9.57 KB headroom), HTML 0.49 KB. Browser smoke (demo project/subtask/dependency/timeline flow axe 0 30, compact 844 header fits three tabs, 360 mobile reflow/axe 0 31, browser-local v7 backup/offline, gate), release WebView2 smoke (Tauri project commands + lazy ProjectsBoard, project axe 0 29, Project badge in Today, delete bar/default/menu axe 0 26/28/28, relaunch persisted task/project task) and hosted `ularis-server` 0.42.0 smoke (offline/reconnect axe 0 28/28, schema 7) all zero exceptions. Windows artifacts rebuilt under Node 22.24.0: portable `release/Ularis/Ularis.exe` **17,586,688 bytes** SHA-256 `5a066af271191672193cc496fa7100299f162b720cd0d7f18aec751ed4cabfe8` (25/25, FileVersion/ProductVersion 0.42.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.42.0_x64-setup.exe` **6,697,868 bytes** SHA-256 `38a52e1fd5d5ec9dd1a5ff003b4eea0a8ca9424c701b6d43c5707c99fd2c1392` (unsigned; old 0.41 removed); `release:verify` passed; `clean:debug` freed **7.47 GB**; clean release PID **27276** (106,496-byte schema-v7 DB; backups 2026-12-24 89 B + 2026-12-25 617 B + 2026-12-26 768 B; legacy untouched); Linux v0.42 not rebuilt (WSL removed; v0.24 manifest 2/2). ADR 0027 + research `docs/projects.md` + review `docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`; docs updated. Limits: FS only, inclusive calendar days, parent dates not auto-spanning, generic-parent delete detaches subtasks (Undo restores parent only), no resources/costs/baselines/critical path/drag; no new runtime deps/telemetry. | Owner (2026-12-25 project defining answers); Projects/timeline implementation/tests/smokes/artifacts verified by agent; Cloudflare hub deploy/DNS, GitHub Release upload, second app card, donation URL, live Narrator/external accessibility sessions, M4.5 hardware, Linux/clean-VM, signing/hosted sync, QR pairing last, final v1 tag remain owner ops/pending |

| 2026-12-26 | **v1.0.0 Project scheduling upgrades + final tag (ADR 0028):** Owner asked to fix the v0.42 known project limits and complete the final tag; answers: **all listed, lightweight**; **per-project working weekdays default every day + non-working dates**; **optional assignee + flat cost**; **tag v1.0.0 with owner-accepted known issues**. Implemented working calendar (working weekdays/non-working dates/currency), FS/SS/FF/SF dependencies with working-day lag 0-3650, parent date auto-span + roll-up, critical path badges/arrows, baseline save/update/clear + timeline bars, optional task assignee/flat cost + project total, pointer drag move/resize + accessible table; migration 0008 + sync/backup v8 with lossless v7/v6/v5/v4 upgrades + `backup-v8.json`; Tauri/HTTP/browser-local/demo/hosted parity. Tests **215 UI/22 files** + **94 core + 8 backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests**; full `npm run check` exit 0 at 1.0.0; bundle **97.05 KB Vite / 95.95 KB check** JS (`index-C9kDLKge.js`, 4.04 KB headroom), CSS **11.17/11.04 KB**, HTML 0.49 KB. Browser smoke (settings/calendar/metadata/baseline/FS+lag/critical/real pointer drag move+resize/parent auto-span axe 0 30, compact 844, 360 mobile axe 0 31, local v8/offline axe 0 28, gate), release WebView2 smoke (Tauri project settings/task/baseline/dependency/critical/schema-8 backup axe 0 31; relaunch persisted project/task) and hosted `ularis-server` 1.0.0 smoke (offline/reconnect axe 0 28/28, schema 8) zero exceptions. Artifacts portable **17,991,680 B** SHA-256 `c6b713b0...6463` (25/25, 1.0.0), NSIS `Ularis_1.0.0_x64-setup.exe` **6,787,602 B** SHA-256 `98ab94db...fd66` (unsigned; old 0.42 removed); `release:verify` pass; `clean:debug` freed **10.69 GB**; clean release PID **27684** (106,496-byte schema-v8 DB; backups 12-24 89 B + 12-25 617 B + 12-26 879 B; legacy untouched); Linux v1.0.0 not rebuilt (owner-accepted known issue; v0.24 manifest 2/2). ADR 0028 + docs/projects.md + docs/known-issues.md + review; local skills project-scheduling/release-tag; annotated tag `v1.0.0` pushed. Accepted known issues/owner ops: Linux v0.24 artifacts, human live AT sessions deferred, unsigned installers, clean VM, Cloudflare/GitHub Release, hosted-sync/off-device backups, QR pairing last. | Owner (2026-12-26 scope/tag answers); scheduling/schema/UI/drag implementation, tests, smokes, artifacts, tag verified by agent; accepted issues/ops remain owner decisions |

| 2026-12-26 | **v1.1.0 desktop updater + release workflow + accessibility hardening (ADR 0029):** Owner asked to "continue assistive measures, and begin signed installers (with auto update), whether it is watching for changes on git repo or etc"; answers: **Accessibility hardening now**, **GitHub Releases + prompt**, **GitHub Actions on tags**, asked certificate costs/lone-exe trade-off. Implemented `tauri-plugin-updater` 2.14.1 Rust-only commands + pinned public key + GitHub Releases `latest.json` endpoint; lazy `UpdateDialog` prompt/progress/portable notice/optional launch check (`ularis.updates.autoCheck` default On); public `.github/workflows/release.yml` tag pipeline (verification, Windows portable/NSIS + updater signature, Linux deb/AppImage + updater signature, GitHub Release + `latest.json` + CHANGELOG notes); `scripts/generate-updater-manifest.mjs`, optional Authenticode `windows-signing.mjs`/`package-windows-installer.mjs` + workflow PFX secrets + `release:verify --require-signed`, `docs/signing.md`; accessibility skip link, `aria-keyshortcuts`, modal sibling `inert`, `prefers-contrast: more`, project/task focus returns, timeline hint `aria-describedby`, loading statuses, token-gate `aria-invalid`/error description. Full `npm run check` exit 0 at 1.1.0: **224 UI/23** + 94 core + 8 backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests + hub PASS; bundle **97.60 KB Vite / 96.52 KB check** JS (`index-Ca1dkXN0.js`, 3.48 KB headroom), CSS **11.48/11.35 KB** (`index-Dcs6Onju.css`), HTML 0.49 KB; UpdateDialog 1.89 KB gzip. Release WebView2 smoke axe 0/zero exceptions. Unsigned Windows artifacts portable **19,445,760 B** SHA-256 `9b20fa9f...a770` (26/26, 1.1.0), NSIS **7,137,942 B** SHA-256 `c04496c1...b8ad` + `Ularis_1.1.0_x64-setup.exe.sig` (436 chars); `release:verify` pass; clean release PID 35932; schema v8. Separate sync remote-pull fix commit `eaffd7d`. Owner ops remain: GitHub secrets/certificate, v1.1.0 tag/GitHub Release, local Linux rebuild; human AT sessions deferred. | Owner (scope answers/cert question); implementation/tests/smoke/docs by agent; sync fix separately committed; certificate/secrets/tag/Release owner |

| 2026-12-26 | **v1.1.0 hands-off release (ADR 0029 follow-through):** Owner asked "what is next? i prefer hands off approach. Continue, get as close to release as possible." Agent configured repo secret `TAURI_SIGNING_PRIVATE_KEY` via existing GitHub credential, added `workflow_dispatch` dry-run (publish only on tags) in `5d7e9a0`, ran dry-run workflow `52022612375` (all 3 verify/build jobs green; publish skipped), pushed annotated tag `v1.1.0` (commit `5d7e9a0`, tag `15c5f4c`) and tag run `52024140503` published GitHub Release https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0 with Windows portable zip 7,592,732 B SHA `56a3e170...2584`, NSIS 7,125,126 B SHA `393fa37f...b4a7` + .exe.sig, Linux .deb 8,596,616 B SHA `f1f53e85...9f83`, AppImage 91,392,504 B SHA `c3131a24...7b22` + .AppImage.sig, checksum files and latest.json 4,720 B. Verified manifest signatures equal release .sig assets and downloaded NSIS hash matches; post-release portable live Check for updates reports "Ularis 1.1.0 is up to date." (axe 0 21/28, zero exceptions); published CI NSIS installer downloaded/installed silently/launched installed app (`portable:false, available:null`, up-to-date dialog)/silently uninstalled with DB preserved and shortcut restored; clean portable release PID 22452. Windows builds remain unsigned (no cert); real installed old?new update transition, clean-VM/real Linux checks and Authenticode purchase remain owner ops. | Owner ("hands off", get close to release); agent configured secret/dry-run/tag/release/verification; certificate/real update install owner ops |

| 2026-12-26 | **v1.1.0 real upgrade test + certificate backburner:** Owner asked how to back up the updater key, to run the real upgrade test, and to put the certificate on the backburner ("don't want to pay monthly --> swap with maybe sha 256 check?"). Built temporary signed v1.0.9 NSIS test installer (not published; version restored; deleted), installed, verified live manifest prompt 1.1.0, clicked Install update; Tauri upgraded installed exe 1.0.9 -> 1.1.0 (restarted, schema-v8 DB 106,496 B preserved), direct check returned {currentVersion:"1.1.0", portable:false, available:null}; uninstalled test and restored portable PID 22452. Documented updater-key backup steps in docs/signing.md; recorded owner certificate backburner/SHA-256 integrity policy in ADR 0029/signing/known-issues/release/install/README (unsigned builds accepted; Tauri updater signature + HTTPS + SHA256SUMS manifests; SHA-256 not SmartScreen trust). | Owner (upgrade test request, certificate backburner/SHA-256 question); agent build/install/upgrade/uninstall/cleanup/docs |
