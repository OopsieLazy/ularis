# Releasing Ularis

This is the working release procedure for Ularis (M5). It covers the current
versioning scheme, local Windows and Linux builds, checksums, and the owner
sign-off steps still required before a public release. Desktop auto-update,
GitHub Actions publishing, and code-signing setup live in
[`docs/signing.md`](signing.md). End-user steps live in
[`docs/install.md`](install.md).

> **Naming note:** The app is now named **Ularis** (v0.19.0, 2026-12-21; derived
> from Tabularis, formerly developed under the working name Tabular). See
> [`docs/name-research.md`](name-research.md) and
> [`docs/rename-plan.md`](rename-plan.md). Formal trademark/domain/store checks
> (planned `ularis.app`/`ularis.io` or `getularis.com`/`ularisapp.com` since
> `ularis.com` and GitHub `ularis` are taken) are still recommended before a
> public v1 release. Legacy `com.tabular.desktop` data, `TABULAR_*` env vars /
> `tabular.db`, and `tabular.*` localStorage keys are migrated/fallback-read
> safely as documented in the rename plan and README.

## Versioning (single source of truth)

The app version lives in **root `package.json`** (currently `1.3.0`). Every
other manifest must match it:

- `apps/ui/package.json` and `apps/desktop/package.json` (npm workspaces)
- `package-lock.json` root/workspace entries
- `Cargo.toml` `[workspace.package] version` (inherited by `ularis-core`,
  `ularis-server`, `ularis-desktop`; `/api/v1/health` reports this version)
- `apps/desktop/src-tauri/tauri.conf.json` `version`
- `CHANGELOG.md` heading `## [<version>]`

Run:

```bash
npm run version:check
```

`npm run check` runs this check first. The public tag-release workflow
(`.github/workflows/release.yml`, owner-approved in v1.1.0) also refuses a
`vX.Y.Z` tag whose version does not match root `package.json`.

To bump a release:

1. Run `npm run version:bump -- <version>` (optionally `--date YYYY-MM-DD`;
   supports `--dry-run`). It updates root/workspace/Tauri/Cargo manifests,
   `package-lock.json`, `Cargo.lock` workspace crate entries, and prepends the
   `## [<version>] - <date>` heading in `CHANGELOG.md`.
2. Fill in the new `CHANGELOG.md` section with user-facing notes.
3. Run `npm run version:check` and the full `npm run check`.
4. Rebuild Windows artifacts, run `npm run release:verify`, smoke-test the
   built app, and record hashes/evidence in HANDOFF/release/review docs.

`version:bump` leaves review/docs evidence to a human on purpose; it does not
run packaging or publish anything.

## Local Windows builds

```bash
npm run check                      # version + UI + bundle budget + Rust checks
npm run package:windows            # portable folder: release/Ularis/
npm run package:windows:installer  # NSIS installer + update signature: target/release/bundle/nsis/
npm run release:verify             # hashes, README/exe version, shortcut, NSIS (+Linux if present)
npm run release:verify -- --require-signed  # fail unless Authenticode is Valid
npm run release:manifest           # latest.json + CHANGELOG release notes from signed artifacts
```

Set `TAURI_SIGNING_PRIVATE_KEY` (path or key content; see
[`docs/signing.md`](signing.md)) when building the installer/updater
artifacts: v1.1.0 sets `createUpdaterArtifacts: true`, so the NSIS build
produces `Ularis_<version>_x64-setup.exe.sig` and the GitHub workflow requires
that signature. Optional Windows Authenticode variables
(`WINDOWS_CERTIFICATE_THUMBPRINT` / `WINDOWS_SIGN_COMMAND`) are passed through
`scripts/windows-signing.mjs`; without them builds stay unsigned.

- **Portable folder** (`scripts/package-windows-portable.mjs`): builds the Tauri
  release executable without installers, copies `Ularis.exe`, writes
  `README.txt` + `Create Desktop Shortcut.cmd`, copies the built PWA assets into
  `web/` (used by the embedded Phone host), writes `SHA256SUMS.txt` for the exe
  and `web/` files, and creates/updates the Desktop `Ularis.lnk` shortcut on
  Windows. `release/` is git-ignored. Portable copies are detected by the
  updater and use manual GitHub Releases updates, not automatic installation.
- **NSIS installer (`Ularis_<version>_x64-setup.exe`):** Tauri writes the
  current-user installer under `target/release/bundle/nsis/` (unsigned until a
  certificate is supplied; v1.1.0 also writes `.exe.sig` for auto-update).
  v0.20.0
  configures `installMode: currentUser` (`%LOCALAPPDATA%\Ularis`), English
  language, `installerIcon: icons/icon.ico`, `embedBootstrapper` silent
  WebView2 handling (installer embeds Microsoft's small bootstrapper rather
  than downloading it at install time), `publisher: Ularis`, GitHub `homepage`,
  and `licenseFile: ../../../LICENSE` (MIT license page). Installer size grows
  accordingly (v0.20.0 ~6.20 MiB vs v0.19.0 ~4.39 MiB).
- **NSIS verification (v0.20.0, 2026-12-21, current Windows 11 profile):**
  silent `/S` install of `Ularis_0.19.0_x64-setup.exe` created
  `%LOCALAPPDATA%\Ularis\ularis-desktop.exe`, Desktop + Start Menu `Ularis.lnk`,
  and uninstall registry entry (`Ularis`, 0.19.0); launched installed app
  (`Ularis` title), added a task via CDP (DB SHA-256 preserved), installed
  `Ularis_0.20.0_x64-setup.exe` over it (exit 0) updating registry to 0.20.0 /
  Publisher `Ularis` / URLInfoAbout GitHub homepage and exe
  FileVersion/ProductVersion 0.20.0 while preserving the DB hash; launched
  installed 0.20.0 and confirmed the task marker persisted; ran
  `uninstall.exe /S` which removed install dir/registry/Desktop+Start Menu
  shortcuts while preserving app data DB and the legacy `com.tabular.desktop`
  folder. Then restored clean empty DB/WebView2 profile, rebuilt portable
  v0.20.0, and relaunched cleanly. Limitations: not a separate clean OS VM/new
  Windows user profile; interactive wizard pages (license page visual/etc.) not
  clicked in silent mode; installer unsigned (SmartScreen possible); MSI/WiX and
  certificate/cloud signing are owner decisions; v1.1.0 implements auto-update
  and GitHub Release publishing via tags (see below).
- After packaging, safely trim build/debug caches with `npm run clean:debug`
  (or `-- --dry-run` first): removes `target/debug`, `target/release/build`,
  incremental cache, `*.pdb`, old `tabular-*` files while preserving `release/`,
  top-level release executables, and `target/release/bundle` NSIS installer.
  Repeated Tauri builds can otherwise grow `target/` by many GB.
- Verify checksums from the portable folder with `certutil -hashfile
  Ularis.exe SHA256`, PowerShell `Get-FileHash .\Ularis.exe -Algorithm
  SHA256`, or Git Bash `sha256sum -c SHA256SUMS.txt`.
- **Clean-profile installer verification on a separate fresh Windows
  user/VM remains optional before public v1** (current-profile install/upgrade/
  uninstall verification passed at v0.20.0; see HANDOFF/review for evidence).

## Local Linux builds

On a Linux host (or WSL) with the Tauri WebKitGTK dependencies installed
(`libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev
libssl-dev libgtk-3-dev patchelf file`; Node 22.12+ LTS (see `.nvmrc`/`.node-version`) and Rust stable):

```bash
npm ci
npm run check
npm run package:linux   # tauri build --bundles deb,appimage
```

Artifacts are written under `target/release/bundle/deb/` and
`target/release/bundle/appimage/`. When building from WSL, use a clean Linux
`PATH` (exclude `/mnt/c/...` entries) so `linuxdeploy` does not fail scanning
Windows PATH directories.

**v1.3.0 Human-friendly phone passphrase (2026-12-29, ADR 0013 amendment):**
owner asked for an easier phone access code and chose **Word passphrase**.
New phone-host tokens are 7 lowercase words from a fixed 256-word list joined
by `-` (56 bits from existing OS-backed UUIDv4 random bytes, no new
dependency). Existing tokens (including old 64-hex codes) remain valid;
Settings -> Phone access adds **New passphrase** (stops host, writes fresh
passphrase, restarts host). The phone token gate normalizes all-letter
multi-word input to lowercase hyphens (spaces/case accepted), leaves opaque
tokens unchanged, adds **Show/Hide**, and disables autocorrect/autocapitalize.
Full `npm run check` exit 0 at 1.3.0: **232 UI/24 files** (+ passphrase
normalization, Show/Hide, and rotation tests) + 94 core + 8 backup-compat + 18
desktop (passphrase helper/generation + token rotation/legacy keep) + 25 server
lib + 1 server main + 3 doctests + hub build/check; bundle **97.63 KB check
JS / 98.72 KB Vite** (`index-TD30Cfhq.js`, 2.37 KB check headroom), CSS
**11.57/11.69 KB** (`index-rsg9sxQm.css`), HTML 0.49 KB. Release WebView2 smoke
(`smoke-v130-desktop.mjs`) zero exceptions: schedule dot centered; 2 QR images
loaded; fresh token is 7-word passphrase (32 chars); **New passphrase**
rotated token, restarted host, QR reloaded, new token `/auth/check` 200 and old
token 401, axe 0 (phone dialog 25 passes, default 30), schema v8. Rebuilt
local Windows artifacts (unsigned, updater-signed): portable
`release/Ularis/Ularis.exe` **19,480,576 bytes** SHA-256
`58d8cf043991ee5e6f1613afdfb94a0b846f3e3804eda8a42da871ff292444a1`
(26/26 `SHA256SUMS.txt`, FileVersion/ProductVersion 1.3.0); Desktop
`Ularis.lnk -> release\Ularis\Ularis.exe` verified; NSIS
`Ularis_1.3.0_x64-setup.exe` **7,147,035 bytes** SHA-256
`dd0783e663cb8298c48ec042804de4290368d928bd3b624b757506e126ad754a` +
`Ularis_1.3.0_x64-setup.exe.sig` (436 chars; stale 1.2.0 installer removed);
`clean:debug` freed **7.71 GB**; `release:verify` passed (Authenticode
NotSigned notes expected). Local `release/linux/` remains v0.24.0. Review
`docs/reviews/2026-12-29-phone-passphrase-v1.3.0-review.md`.
**Published (2026-12-29):** after the owner approved commit/push/tag, commits
`1c9e1af` (code/version/CHANGELOG) + `a181f4e` (docs) landed on `main` and
annotated tag `v1.3.0` was pushed. GitHub Actions tag run `52630370944`
completed **success** and published
https://github.com/OopsieLazy/ularis/releases/tag/v1.3.0 with
`latest.json` (3,596 B, version **1.3.0**, signed Windows/Linux platform URLs),
`ularis-1.3.0-windows-x64-portable.zip` (7,599,635 B),
`Ularis_1.3.0_x64-setup.exe` (7,127,923 B) + `.exe.sig`,
`Ularis_1.3.0_amd64.deb` (8,617,800 B), `Ularis_1.3.0_amd64.AppImage`
(91,388,408 B) + `.AppImage.sig`, and Windows/Linux `SHA256SUMS` manifests.
Observed `releases/latest` tag `v1.3.0` and live
`releases/latest/download/latest.json` version **1.3.0** (Windows installer +
Linux AppImage updater entries); installed updater-capable apps (v1.1.0+) will
prompt for 1.3.0, portable copies remain manual-download updates. An installed
binary upgrade smoke was not re-run this chunk (the signed manifest/URLs and
release publication were observed).

**v1.2.0 Phone access QR + centered scheduled dot (2026-12-29, ADR 0013/0009
amendments):** added local QR cards in desktop Settings -> Phone access for
reachable Tailscale/Wi-Fi URLs (`render_phone_url_qr` reuses existing Rust
`qrcode`; plain address only — no userinfo/query/fragment, token never in URL
or QR; loopback-only hint), centered the singleton schedule marker dot in
heatmap cells, and kept schema/sync **v8** unchanged. Full `npm run check`
exit 0 at 1.2.0: **229 UI/24 files** (desktopHost helper tests + App QR/loopback
tests) + 94 core + 8 backup-compat + 15 desktop + 25 server lib + 1 server main
+ 3 doctests + hub build/check; bundle **97.25 KB check / 98.36 KB Vite** JS
(`index-cbZJkHQK.js`, 2.75 KB check headroom), CSS **11.52/11.65 KB**
(`index-BDlbvnpm.css`), HTML 0.49 KB. Release WebView2 smoke passed zero
exceptions: created daily routine through Tasks, measured schedule dot centered
(11.65625 px cell, left/top 5.82812 px, translate -2.5/-2.5), Phone access
dialog showed 2 reachable QR data-URL images (both loaded; Tailscale + Wi-Fi/LAN
labels/captions), token absent from dialog/QR, query-string URL rejected by
validation, Stop closed dialog, axe 0 (phone dialog 25 passes, default 30),
backup schema v8. Rebuilt local Windows artifacts (unsigned, updater-signed):
portable `release/Ularis/Ularis.exe` **19,467,264 bytes** SHA-256
`0ce2dc1b7512ab2db0322ae4040ea1cd8d969c0650653aa2dc4585f7475c6e38`
(26/26 `SHA256SUMS.txt`, FileVersion/ProductVersion 1.2.0); Desktop
`Ularis.lnk -> release\Ularis\Ularis.exe` verified; NSIS
`Ularis_1.2.0_x64-setup.exe` **7,137,119 bytes** SHA-256
`d8f8c5de1f08d3f95c7cf2e6225d608ef0b4d39daafb7d77c0c1d7bf506ca6e4` +
`Ularis_1.2.0_x64-setup.exe.sig` (436 chars; stale 1.1.0 installer removed);
`npm run clean:debug` freed **10.45 GB**, `release:verify` passed (Authenticode
NotSigned notes expected). Local `release/linux/` remains v0.24.0 (CI builds
Linux on a tag). Review
`docs/reviews/2026-12-29-phone-qr-schedule-dot-v1.2.0-review.md`; no tag/push
this chunk (owner step when publishing).

**v1.1.0 Desktop updater + release workflow + accessibility hardening (2026-12-26, ADR 0029):**
added `tauri-plugin-updater` 2.14.1 behind Rust `check_for_updates` /
`install_update` commands, pinned updater public key + GitHub Releases
`latest.json` endpoint, lazy `UpdateDialog` (prompt/progress/portable notice,
optional launch check default On with `ularis.updates.autoCheck`), public
`.github/workflows/release.yml` (tag verify/full check, Windows + Linux signed
updater artifacts, GitHub Release + `latest.json`), optional Windows
Authenticode config/workflow hook (`scripts/windows-signing.mjs`), and
`release:manifest`. Accessibility hardening: skip link, `aria-keyshortcuts`,
modal background `inert`, `prefers-contrast: more` tokens, project/task focus
returns, timeline hint description, loading status, token-gate error
description. Full `npm run check` exit 0 at 1.1.0: **224 UI/23 files** + 94
core + 8 backup-compat + 14 desktop + 25 server lib + 1 server main + 3
doctests + hub build/check; bundle **97.60 KB Vite / 96.52 KB check** JS
(`index-Ca1dkXN0.js`, 3.48 KB check headroom), CSS **11.48/11.35 KB**
(`index-Dcs6Onju.css`), HTML 0.49 KB; lazy `UpdateDialog-C58--u-1.js` 1.89 KB.
Release WebView2 smoke v1.1.0 (skip link/shortcuts/prefers-contrast/update dialog with
inert/focus/auto-check/axe 0 + default axe 0) passed zero exceptions. Rebuilt
Windows artifacts (unsigned): portable `release/Ularis/Ularis.exe`
**19,445,760 bytes** SHA-256
`9b20fa9fbfe37bd40eb719c3010ad5cdcf2d5467547533a3b7dbcec95732a770`
(26/26 `SHA256SUMS.txt`, FileVersion/ProductVersion 1.1.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_1.1.0_x64-setup.exe` **7,137,942
bytes** SHA-256
`c04496c12ada17479f3153222714e7aade07f61d5738b27415a21c7de4e4b8ad`
with updater signature `Ularis_1.1.0_x64-setup.exe.sig` (436 chars);
`release:verify` passed (Authenticode NotSigned notes expected). **Published
release:** `v1.1.0` tag (commit `5d7e9a0`) pushed after configuring GitHub
secret `TAURI_SIGNING_PRIVATE_KEY` and a green manual dry-run `52022612375`;
tag run `52024140503` built both platforms and published
https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0 with Windows portable
7,592,732 B SHA-256 `56a3e170...2584`, NSIS `Ularis_1.1.0_x64-setup.exe`
7,125,126 B SHA-256 `393fa37f...b4a7` + `.exe.sig`, Linux `.deb` 8,596,616 B
SHA-256 `f1f53e85...9f83`, AppImage 91,392,504 B SHA-256 `c3131a24...7b22` +
`.AppImage.sig`, checksums and `latest.json` (4,720 B; both signatures matched
release `.sig` assets; downloaded NSIS hash matched). No Authenticode
certificate was supplied (published Windows builds remain unsigned). Local
`release/linux/` remains v0.24.0; CI built the published Linux 1.1.0 packages.
Live portable update check against the published manifest reports "Ularis 1.1.0
is up to date." The published CI NSIS installer was downloaded (SHA matched
`393fa37f...b4a7`), silently installed/launched on the current Windows profile
(installed app `check_for_updates`: `portable:false, available:null`, dialog
"Ularis 1.1.0 is up to date."), then silently uninstalled with the app-data DB
preserved and Desktop shortcut restored to portable. **Real upgrade test:** a
temporary locally built signed 1.0.9 NSIS test installer (not published; version
restored afterward) checked the live manifest, prompted 1.1.0, and **Install
update** downloaded/verified the published installer and upgraded the installed
exe 1.0.9 -> 1.1.0 (restarted, 106,496-byte schema-v8 DB preserved); test
install was then uninstalled and portable restored. Owner backburnered the
Authenticode certificate on 2026-12-26 (no monthly subscription): published
builds remain unsigned; use published `SHA256SUMS-*.txt` + Tauri updater
signature for integrity (SHA-256 does not remove SmartScreen warnings).
Clean-VM/real Linux checks remain owner ops. See `docs/signing.md`, `docs/known-issues.md`,
`docs/reviews/2026-12-26-v1.1.0-assistive-and-updater-review.md`.

**v1.0.0 Project scheduling upgrades + final tag (2026-12-26, ADR 0028):**
added migration 0008 (project working calendar/currency/baseline, task
assignee/cost/baseline, dependency type/lag), working-day scheduling with
FS/SS/FF/SF + 0-3650 working-day lag, parent date auto-span + progress
roll-up, derived critical path, baseline save/clear + timeline bars,
lightweight assignee/flat cost/currency total, pointer drag move/resize +
accessible table editing, and schema/sync **v8** with lossless v7/v6/v5/v4
upgrades + `backup-v8.json`. Full `npm run check` exit 0 at 1.0.0: **215
UI/22 files** + 94 core + 8 backup-compat + 14 desktop + 25 server lib + 1
server main + 3 doctests + hub build/check; bundle **97.05 KB Vite / 95.95 KB
check** JS (`index-C9kDLKge.js`, 4.04 KB headroom), CSS **11.17/11.04 KB**
(`index-DjITTnNN.css`, 8.96 KB headroom), HTML 0.49 KB. Browser smoke (demo/
Projects settings+calendar+metadata+baseline+FS/lag+critical+pointer drag move/
resize+parent auto-span axe 0 30, compact 844, 360 mobile axe 0 31, local v8
backup/offline axe 0 28, gate), release WebView2 (Tauri project settings/task/
baseline/dependency/critical/schema-8 backup axe 0 31, relaunch persisted
project) and hosted `ularis-server` 1.0.0 (offline/reconnect axe 0 28/28,
schema 8) passed with zero exceptions. Rebuilt Windows artifacts: portable
`release/Ularis/Ularis.exe` **17,991,680 bytes** SHA-256
`c6b713b0aafc054a4bb90be242f7ed2ad95e9ed1032ae774edb9e3aaf3ef6463`
(25/25 `SHA256SUMS.txt`, FileVersion/ProductVersion 1.0.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_1.0.0_x64-setup.exe` **6,787,602
bytes** SHA-256
`98ab94db2f096e152a89194eb489480f7114bf0458989a0a2ac56e447dbefd66`
(unsigned; old 0.42 removed); `release:verify` passed; `clean:debug` freed
**10.69 GB** and `release:verify` re-passed; Linux v1.0.0 not rebuilt
(owner-accepted known issue; v0.24 manifest 2/2); clean release PID **27684**
(106,496-byte schema-v8 DB; backups 2026-12-24 89 B + 2026-12-25 617 B +
2026-12-26 879 B). Owner-accepted v1.0.0 known issues in
`docs/known-issues.md`; review
`docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md`. Tag
`v1.0.0` annotated and pushed with `main`.

**v0.42.0 Projects + focused accessible timeline (2026-12-25, ADR 0027):****v0.42.0 Projects + focused accessible timeline (2026-12-25, ADR 0027):**
added migration 0007 (`projects`, `project_dependencies`, task `project_id`/
`parent_task_id`/`end_date`/`is_milestone`), core project rules (one-level
subtasks/milestones, parent completion roll-up, finish-to-start dependencies
with cycle rejection + minimal forward date push, project/parent delete
detach), Tauri/HTTP/browser-local/demo/hosted parity, sync/backup **v7** with
lossless v6/v5/v4 upgrades + `backup-v7.json`, lazy **Projects** tab +
task table + original SVG timeline (Week/Month zoom, Today line, bars/
milestones/arrows), and lazy Tasks consistency board. Research
`docs/projects.md`. Full `npm run check` exit 0 at 0.42.0: **209 UI/22
files** + 87 core + 7 backup-compat + 14 desktop + 25 server lib + 1 server
main + 3 doctests + hub build/check; bundle **96.83 KB Vite / 95.72 KB check**
JS (`index-CpJQwUcH.js`, 4.28 KB headroom), CSS **10.54/10.43 KB**
(`index-pvD9uEzm.css`), HTML 0.49 KB. Browser smoke (demo Project flow axe 0
30, compact 844 three tabs fit, 360 mobile axe 0 31, local v7/offline, gate),
release WebView2 (Tauri project commands + lazy chunk, project axe 0 29,
Project badge in Today, relaunch persistence) and hosted `ularis-server`
0.42.0 offline/reconnect (axe 0 28/28, schema 7) passed with zero exceptions.
Rebuilt Windows artifacts as **0.42.0**: portable `release/Ularis/Ularis.exe`
**17,586,688 bytes** SHA-256
`5a066af271191672193cc496fa7100299f162b720cd0d7f18aec751ed4cabfe8` (25/25,
FileVersion/ProductVersion 0.42.0), Desktop `Ularis.lnk` verified; NSIS
`Ularis_0.42.0_x64-setup.exe` **6,697,868 bytes** SHA-256
`38a52e1fd5d5ec9dd1a5ff003b4eea0a8ca9424c701b6d43c5707c99fd2c1392`
(unsigned; old 0.41 removed); `release:verify` passed; `clean:debug` freed
**7.47 GB**; Linux v0.42 not rebuilt (WSL removed; v0.24 manifest 2/2
expected). Clean release PID **27276** (DB 106,496 bytes; backups 2026-12-24
89 B + 2026-12-25 617 B + 2026-12-26 768 B). Review
`docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`.

**v0.41.0 Finite recurring tasks (2026-12-25, ADR 0026):** routines gained an
optional inclusive end date (`routines.end_date`, migration 0006) with
Tasks-tab **Repeat** presets (Ongoing, 1 week, 2 weeks, 1 month, Custom end
date), ENDED read-only cards that keep history, stats cutoff/streak 0 after the
end date, core validation, and Tauri/HTTP/browser-local/demo parity. Sync/backup
schema bumped to **v6** with lossless v4/v5 upgrades and new
`backup-v6.json` fixture. Components of `npm run check` passed under Node
22.24.0 at 0.41.0: **200 UI/21 files** + 82 core + 5 backup-compat + 14 desktop
+ 24 server lib + 1 server main + 3 doctests; hub build/check PASS; bundle
**99.56 KB Vite / 98.40 KB check** JS (`index-YPbSzEpU.js`, 1.60 KB
headroom), CSS **8.63/8.54 KB** (`index-p6qVX1_P.css`), HTML 0.50 KB. Browser
smoke (demo/local/gate, v6 backup, offline, axe 0 28/28), release WebView2
smoke (Undo/focus, backup schema 6, menu, axe 0 26/28/28, relaunch) and hosted
`ularis-server` 0.41.0 smoke (offline/reconnect, axe 0 28/28, schema 6) passed
with zero exceptions. Rebuilt Windows artifacts as **0.41.0**: portable
`release/Ularis/Ularis.exe` **17,017,856 bytes** SHA-256
`9fcfaf1344d130e79c4d43260c0fb3f6d4f2b6242c4829acdf548aa135082071` (22/22,
FileVersion/ProductVersion 0.41.0), Desktop `Ularis.lnk` verified; NSIS
`Ularis_0.41.0_x64-setup.exe` **6,573,492 bytes** SHA-256
`f82c7886f987cc1e70c5879667fd17922c6b97c2d7f56cff5cf112f99d993e78`
(unsigned; old 0.40 removed); `release:verify` passed; `clean:debug` freed
**9.73 GB**; Linux v0.41 not rebuilt (WSL removed; v0.24 manifest 2/2
expected). Clean release PID **18172** (DB 61,440 bytes; backups 2026-12-24
89 B + 2026-12-25 617 B). Review
`docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md`.

**v0.40.0 Static app hub (2026-12-25, ADR 0025):****v0.40.0 Static app hub (2026-12-25, ADR 0025):** added `hub/` plain
HTML/CSS landing page + `site.json` config + assets, and dependency-free
`scripts/build-hub.mjs`/`check-hub.mjs`/`serve-hub.mjs`; `npm run build:hub`
assembles `hub/dist/` (hub at `/`, Ularis from `apps/ui/dist` at `/ularis/`,
git-ignored). Owner choices: canonical `https://apps.nottco.com/`, Ularis
only initially (second app later), donations hidden (`donationUrl: null`),
complete deployable output with Cloudflare Pages instructions in
`docs/hub.md`. Hub output 196,826 B (0 JS) + Ularis copy 468,679 B; live
Chrome smoke axe 0 desktop 1280/mobile 360 (22 passes each), no horizontal
overflow at 360, non-inline targets ≥24/44 px, 0 scripts/0 external requests,
demo/local links open **Demo · not saved** / **Browser only** (service worker
ready). `npm run check` (Node 22.24.0) exit 0: **195 UI/21 files** + 79 core +
4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests + hub
build/check PASS; app bundle unchanged (`index-qpgwB43A.js` 98.76/97.62 KB,
`index-C7BUn_6A.css` 8.54/8.47 KB). Static/WebView2/hosted 0.40.0 smokes
passed axe 0/zero exceptions. Rebuilt Windows artifacts as **0.40.0**: portable
`release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256
`de31e6c0000cb211e7ed474023cc987427c1d33d95adefdad511d37feec281dc`
(22/22, FileVersion/ProductVersion 0.40.0), Desktop `Ularis.lnk` verified;
NSIS `Ularis_0.40.0_x64-setup.exe` **6,566,294 bytes** SHA-256
`505479dd4a6eab95bb5aecba6cf909a96a6617cdd697667957bfdad1e298c0f7`
(unsigned; old 0.39 removed); `release:verify` passed; `clean:debug` freed
**9.14 GB**; Linux v0.40 not rebuilt (WSL removed; v0.24 manifest 2/2 expected
note); clean release PID **19944** (DB 61,440 bytes; backups 2026-12-24 +
2026-12-25). Cloudflare Pages deployment/DNS and GitHub Release upload remain
owner ops. Review `docs/reviews/2026-12-25-static-app-hub-v0.40-review.md`.

**v0.39.0 Node 22 LTS toolchain verification (2026-12-25):** approved
maintenance-audit follow-up (Node 20 EOL Apr 2026). Added `.nvmrc` and
`.node-version` pinned to **22.24.0**, moved `engines.node` + root lock
metadata to `>=22.12.0`, updated README/CONTRIBUTING/development/release/docs.
Local nvm-windows switched to **Node 22.24.0 / npm 10.9.9**: clean `npm ci`
exit 0 (248 packages, 251 audited, 0 vulnerabilities, no engine warnings);
full `npm run check` exit 0 at 0.39.0 with **195 UI/21 files** + 79 core + 4
backup-compat + 14 desktop + 23 server lib + 1 server main + 3 doctests;
bundle unchanged (entry JS **97.62 KB** check / 98.76 KB Vite, CSS **8.47/8.54
KB**, HTML 0.49 KB; `index-qpgwB43A.js`, `index-C7BUn_6A.css`). Static demo/
browser-local, WebView2 (delete/Undo focus, Always on top menuitemcheckbox,
axe 0 26/28/28, relaunch) and real `ularis-server` 0.39.0 hosted offline/
reconnect (axe 0 28/28) smokes passed with zero exceptions. Rebuilt Windows
artifacts under Node 22.24.0: portable `release/Ularis/Ularis.exe`
**17,047,552 bytes** SHA-256
`3881cc1c6f2e94e827d4efa6a59ecf5b9a7310aab165b9b424aca4c28ab7d29a`
(`SHA256SUMS.txt` 22/22 verified, FileVersion/ProductVersion 0.39.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.39.0_x64-setup.exe` **6,568,483 bytes**
SHA-256
`d6b43ec963708682d0c027ad3d6ebb5d1b00636c9851363996c6331831ac736d`
(unsigned; old 0.38 removed); `release:verify` passed; `clean:debug` freed
**6.72 GB**; Linux v0.39 not rebuilt (WSL removed; v0.24 manifest 2/2 expected
note); clean release PID **31176** (DB 61,440 bytes; backups 2026-12-24 +
2026-12-25). No app behavior/schema/server/dependency change. Review
`docs/reviews/2026-12-25-node-22-lts-toolchain-v0.39-review.md`.

**v0.38.0 Accessibility quick pass + owner heatmap decision (2026-12-25, ADR 0024):**
owner chose documented exception + alternatives for heatmap 10–24 px WCAG 2.2
2.5.8 (keep dense grid; keyboard/day-detail/Day alternatives; no strict
conformance claim) and live owner-guided pass (deferred to daytime after
manual Narrator audio check; external/native sessions open). Quick pass fixed
weekday picker 20×26→24×26, Undo/routine-confirm min-height 24, completed title
muted contrast (5.77:1 white / 5.38:1 hover-focus tint), task edit/delete/Undo/
restore and routine rename/schedule/archive focus return, modal
`data-autofocus` trigger capture, gate role=status/autofocus/describedby,
Always on top `menuitemcheckbox` + aria-checked, Share preview `role="img"`,
and quick-add polite live announcement. No dependency/schema/server-route/
sync-wire change. Full `npm run check` exit 0: **195 UI tests/21 files** (new
`focusReturn.test.tsx` 5 + modalFocus +1 + Root +1) + 79 core + 4 backup-compat
+ 14 desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS
(entry JS **97.62 KB** / CSS **8.47 KB** gzip; Vite **98.76/8.54 KB**, HTML
0.49 KB; `index-qpgwB43A.js`, `index-C7BUn_6A.css`; lazy
`hostedOfflineBackend-CPl9CSyr.js` 1.67 KB, `backendHelpers-CVOTVXdo.js` 1.10,
`demoBackend-Ce5OR-J8.js` 1.93, `browserLocalBackend-BfrEEOsA.js` 4.58,
`builders-CcXu4KjH.js` 4.74, `ShareCardDialog-nLb8H8no.js` 3.95,
`TagsDialog-BhumyoZk.js` 3.28, `BackupDialog-DpvQWcO_.js` 1.86,
`MoveTaskDialog-CpaGSgWV.js` 1.09, `ShortcutsDialog-CcVoZoEp.js` 0.87 KB).
Live Chrome audit: 0 target failures, 0 axe violations, 392 interactive AX/0
empty names, 320/390 px no overflow, forced colors/reduced motion pass. Static
demo/browser-local smoke, release WebView2 smoke (delete/Undo focus return,
Always on top menuitemcheckbox, axe 0 26/28/28, relaunch) and real
`ularis-server` 0.38.0 hosted offline/reconnect smoke (axe 0 28/28) passed.
Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **17,047,552
bytes** SHA-256
`044e118e79c2da281fb5dfea2c0e46c5cbe46736c092a7b7f60637e10ed96637`
(`SHA256SUMS.txt` 22/22 verified, FileVersion/ProductVersion 0.38.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.38.0_x64-setup.exe` **6,571,227 bytes**
SHA-256
`a5e6c7720590ba9ddfbf02054fb1441f402d6275f903014d938fe1242663f64f`
(unsigned; old 0.37 removed); `release:verify` passed; `clean:debug` freed
**6.72 GB**; Linux v0.38 not rebuilt (WSL removed; v0.24 manifest 2/2 expected
note); clean release PID **33852** (DB 61,440 bytes; backups 2026-12-24 +
2026-12-25). Review
`docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md`.

**v0.37.0 Hosted offline cache + offline PWA writes (2026-12-24, ADR 0023):**
approved simple-improvement #8 (QR pairing moved to last by owner). Hosted
browser/phone mode keeps a separate schema-v5 snapshot in IndexedDB
`ularis-hosted-cache`, performs all TaskBackend mutations locally first, and
merges through existing authenticated `POST /api/v1/sync` with a 350 ms
debounce + version/lock guard so in-flight edits are never lost; failures keep
local data and retry on online/focus/visibility/next edit. `Root.tsx` opens it
after hosted health/token checks with direct-HTTP fallback and reopens a saved
copy when unreachable (`ularis.hostedCache=ready`); header shows neutral
`Syncing…` / `Offline · saved here` / `Sync error` badge and refreshes on
remote merges; backup export local, restore online server PUT + local replace.
No dependency/server-route/schema/sync-wire change; static `?local=1` store
isolated. Full `npm run check` exit 0: **188 UI tests/20 files** (new
`hostedOfflineBackend.test.ts` 5, Root +2, App +1) + 79 core + 4 backup-compat
+ 14 desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS
(entry JS **97.04 KB** / CSS **8.46 KB** gzip; Vite **98.18/8.53 KB**, HTML
0.50 KB; `index-B2FRALnv.js`, `index-BPtgMTDS.css`; lazy
`hostedOfflineBackend-DVEWhzI5.js` 1.68 KB, `backendHelpers-BzXWKqCM.js`
1.10 KB, `demoBackend-B_2KCoTa.js` 1.93 KB,
`browserLocalBackend-oNsH3LDp.js` 4.58 KB, `builders-BP-3iizj.js` 4.74 KB,
`ShareCardDialog-SotEHoYu.js` 3.94 KB, `TagsDialog-DmE5Wkru.js` 3.27 KB,
`BackupDialog-CUMNzKHu.js` 1.86 KB, `MoveTaskDialog--RkaZyfW.js` 1.09 KB,
`ShortcutsDialog-tNZL_D3A.js` 0.87 KB). Real `ularis-server` 0.37.0 Chrome
smoke: token gate, online task synced, offline write saved + badge, offline
reload restored both tasks while server only had online task, reconnect merged
offline task into schemaVersion 5 and cleared badge, axe 0 online/offline, zero
exceptions. Static demo/browser-local smoke and release WebView2 smoke passed.
Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe` **17,047,552
bytes** SHA-256
`49094d3d00ad17e82102ac765d17489946e244faedbeabd5fea55c254cea1afe`
(`SHA256SUMS.txt` 22/22 verified, FileVersion/ProductVersion 0.37.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.37.0_x64-setup.exe` **6,566,008 bytes**
SHA-256
`e337f6512a4c1644c2448232d9c63066657c99c457e00f088c8a26002ab1f1e6`
(unsigned; old 0.36 removed); `release:verify` passed; `clean:debug` freed
**6.73 GB**; Linux v0.37 not rebuilt (WSL removed; v0.24 manifest 2/2 expected
note); clean release PID **34480** (schema-v5 DB + 89-byte backup 2026-12-24).
Review `docs/reviews/2026-12-24-hosted-offline-cache-v0.37-review.md`.

**v0.36.0 Undo restore feedback + clearer empty hints (2026-12-24):**
approved simple-improvement #4, UI-only over the existing soft-delete/restore
contract. Successful Undo shows an accessible "Task restored." status for 4 s;
failed restore keeps/restarts the Undo bar for retry and shows the sanitized
error; Undo disables only while restoring. Today/day-detail empty copy now
guides the next action and explains that completed tasks turn the grid green.
No dependency/schema/sync/backend-contract change. Full `npm run check` exit 0:
**180 UI tests/19 files** + 79 core unit + 4 backup-compat + 14 desktop + 23
server lib + 1 server main + 3 doctests; `check:bundle` PASS (entry JS
**96.58 KB** / CSS **8.44 KB** gzip; Vite **97.67/8.52 KB**, HTML 0.50 KB;
initial `index-BIIy2FDQ.js`, CSS `index-MwVOWHwC.css`; lazy
`backendHelpers-Di58b5An.js` 1.10 KB, `demoBackend-DIiuhMcp.js` 1.92 KB,
`browserLocalBackend-jNCyzhAf.js` 4.57 KB, `builders-BS6iZkHf.js` 4.73 KB,
`ShareCardDialog-BudBM3Ez.js` 3.93 KB, `TagsDialog-CvU2EcFg.js` 3.27 KB,
`BackupDialog-71vWRvm8.js` 1.86 KB, `MoveTaskDialog-DayxUdJa.js` 1.09 KB,
`ShortcutsDialog-BfpUaKle.js` 0.87 KB). Chrome static smoke (`?demo=1`/`?local=1`
lazy chunks, empty hints, delete/Undo restored notice, persistence,
schemaVersion 5 backup, offline reload, axe 0, gate) and release WebView2 smoke
(hashed entry only, empty hint, delete bar axe 0 26 passes, restored notice,
task + schemaVersion 5 backup, Settings menu, axe 0 default/menu 28 passes,
relaunch persistence) passed with zero exceptions. Rebuilt Windows artifacts:
portable `release/Ularis/Ularis.exe` **17,043,456 bytes** SHA-256
`33f1ad2e1dc92dcb37c7ff1891a6b1902f1b41520b6d1e3e822645687c1489a1`
(`SHA256SUMS.txt` 21/21 verified, FileVersion/ProductVersion 0.36.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.36.0_x64-setup.exe` **6,565,019 bytes**
SHA-256
`862223f7a23a83c5f6382e141717e2af85a29eced088bd23e8e5f1e6856c7835`
(unsigned; old 0.35 removed); `release:verify` passed; `clean:debug` freed
**8.93 GB**; Linux v0.36 not rebuilt (WSL removed; v0.24 manifest 2/2 with
expected note); clean release left running PID **36624** (schema-v5 DB +
89-byte backup 2026-12-24). Review
`docs/reviews/2026-12-24-undo-restore-feedback-v0.36-review.md`.

**v0.35.0 Code-growth simplification pass (2026-12-24):** no new feature,
dependency, schema, or sync change. Shared offline backend helpers
(`apps/ui/src/data/backendHelpers.ts`) replace duplicated demo/browser-local
validation, weekday scheduling, routine consistency and projectors; the
in-memory demo backend is lazy-loaded (`Root.tsx` `opening-demo`/`demo-error`
gate) so it and its shared helper leave the initial production bundle; dead
`Routine::is_daily` removed, internal-only helpers made private (TS + Rust),
Settings menu rows deduplicated, stale schema-v4 comments corrected to v5.
CSS audit found no dead selectors/vars; largest modules (`App.tsx` 2,095,
server `lib.rs` 2,432, `styles.css` 3,488, `App.test.tsx` 2,002) recorded for
future tested splits. Full `npm run check` exit 0: **178 UI tests/19 files** +
79 core unit + 4 backup-compat + 14 desktop + 23 server lib + 1 server main + 3
doctests; `check:bundle` PASS (entry JS **96.36 KB** / CSS **8.40 KB** gzip;
Vite **97.47/8.48 KB**, HTML 0.50 KB; initial `index-CRUefY2d.js`, CSS
`index-CEFr42z3.css`; lazy `backendHelpers-DY67DlCx.js` 1.10 KB,
`demoBackend-D3TNJ4jj.js` 1.91 KB, `browserLocalBackend-DOBnquxS.js` 4.57 KB,
`builders-BHTLhmIl.js` 4.73 KB, `ShareCardDialog-RvcqLB0M.js` 3.93 KB,
`TagsDialog-Dav_koAb.js` 3.27 KB, `BackupDialog-XeqyGFxS.js` 1.86 KB,
`MoveTaskDialog-Cw9wJmv-.js` 1.08 KB, `ShortcutsDialog-amt4rHW0.js` 0.87 KB).
Chrome static smoke (`?demo=1`/`?local=1` lazy chunks, badges, task
persistence, schemaVersion 5 backup, offline reload, axe 0; unreachable gate)
and release WebView2 smoke (hashed entry only, no offline chunks; task +
schemaVersion 5 backup; Settings menu `Always on top Off`; axe 0 default/menu;
relaunch persistence) passed with zero exceptions. Rebuilt Windows artifacts:
portable `release/Ularis/Ularis.exe` **17,043,456 bytes** SHA-256
`0d4c4a3dd95cbaf0ac55e0fd2f6c85c3c0070e35e71a0171d514a5921c59fd29`
(`SHA256SUMS.txt` 21/21 verified, FileVersion/ProductVersion 0.35.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.35.0_x64-setup.exe` **6,564,843 bytes**
SHA-256
`ae45033b3a7f591f3971540dddb4c643f6119951e79154aab298a16907450188`
(unsigned; old 0.34 removed); `release:verify` passed; `clean:debug` freed
**8.97 GB**; Linux v0.35 not rebuilt (WSL removed; v0.24 manifest 2/2 with
expected note); clean release left running PID **4492** (schema-v5 DB + auto
backups 2026-12-22/23/24). Review
`docs/reviews/2026-12-24-simplification-pass-v0.35-review.md`.

**v0.34.0 Desktop Always on top pin toggle (2026-12-24, ADR 0022):** desktop-only
`Settings -> Always on top` (`Off`/`On`) pins the widget via Tauri core window
APIs (`setAlwaysOnTop`/`isAlwaysOnTop`) with preference `ularis.alwaysOnTop` in
WebView2 localStorage restored on launch; two permissions added
(`core:window:allow-set-always-on-top`, `core:window:allow-is-always-on-top`),
no new dependency/schema/wire change; browser/PWA hidden. Full `npm run check`
exit 0: **176 UI tests/19 files** + 79 core unit + 4 backup-compat + 14
desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS (entry
JS 98.50 KB / CSS 8.40 KB gzip; Vite 99.68/8.48 KB, HTML 0.50 KB; initial
`index-CRzEsJZV.js`, CSS `index-CEFr42z3.css`; lazy
`browserLocalBackend-BvkNuna5.js` 5.25 KB, `builders-DzKEUFmv.js` 4.75 KB,
`ShareCardDialog-BmNrwmZj.js` 3.94 KB, `TagsDialog-DRflfduC.js` 3.26 KB,
`BackupDialog-CYoSo2rk.js` 1.86 KB, `MoveTaskDialog-6b5sFxTK.js` 1.09 KB,
`ShortcutsDialog-KxPrNNq6.js` 0.87 KB). Release WebView2 CDP smoke (appdata +
local appdata backed up/restored): Off -> On (`ularis.alwaysOnTop="true"`, OS
`is_always_on_top` true) -> Off (false) -> On; graceful relaunch restored `On`
and OS pin true; cleanup Off; axe 0 violations Off/On (26 passes each), zero
exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe`
**17,043,456 bytes** SHA-256
`6c443d83915c0262b9764aa0e5663d912c8329d2d49451c740a1ab550986d3ea`
(`SHA256SUMS.txt` 19/19 verified, FileVersion/ProductVersion 0.34.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.34.0_x64-setup.exe` **6,567,697 bytes**
SHA-256 `e43686e5cf3d1e74e741214161096d817783d93c7bbfef3443b075cd716e9c6e`
(unsigned; old 0.33 removed); `release:verify` passed; `clean:debug` freed
**6.51 GB**; Linux v0.34 not rebuilt (WSL removed; v0.24 manifest 2/2 with
expected note); clean v0.34.0 release left running PID **23456** (schema-v5 DB
+ auto backups 2026-12-22/23/24). ADR 0022 + review
`docs/reviews/2026-12-24-desktop-always-on-top-v0.34-review.md`. Tray/reminders/
global quick-add hotkey remain future (new plugins/owner decisions).

**v0.33.0 "Waiting on / delegated to" metadata + schema v5 (2026-12-23, ADR 0021):**
optional `waitingOn` task field (≤120 chars, trimmed), inline edit input, open-row
**Waiting on …** chip, `Waiting on others (N)` filter, Markdown/HTML/CSV export
support, and schema v5 migration 0005 with lossless v4 backup/sync/browser-local
upgrade (defaults waitingOn empty; old v0.32 sync peers must update both sides;
v3/v6+ reject atomically). Full `npm run check` exit 0: **171 UI tests/18 files**
+ **79 core unit + 4 backup-compat + 14 desktop + 23 server lib + 1 server main +
3 doctests**; `check:bundle` PASS (entry JS 98.28 KB / CSS 8.40 KB gzip; Vite
99.45 KB / 8.48 KB, HTML 0.49 KB; initial `index-B4cgoZ4u.js`, CSS
`index-CEFr42z3.css`; lazy `browserLocalBackend-De2p6922.js` 5.25 KB,
`builders-BSUwTNmd.js` 4.75 KB, `ShareCardDialog-Cp0b0jBq.js` 3.93 KB,
`TagsDialog-B_v4E624.js` 3.26 KB, `BackupDialog-BS3o5o5Z.js` 1.86 KB,
`MoveTaskDialog-DqsswZtS.js` 1.09 KB, `ShortcutsDialog-DJ8AFuY9.js` 0.87 KB).
Release WebView2 CDP smoke: added two tasks, edited waiting text to `Alex`, chip
+ filter (1), Tauri `export_backup` returned schemaVersion 5 + `waitingOn: "Alex"`,
axe-core 0 violations on active waiting filter (28 passes) and waiting-only empty
state (26), forced-colors pressed filter Highlight/black, completing removed chip
and count to 0, zero exceptions. Rebuilt Windows artifacts: portable
`release/Ularis/Ularis.exe` **17,038,848 bytes** SHA-256
`18b155774c210a83f9d1dbe5faa7daa560782f10dbae798125ce2360c93c0da0`
(`SHA256SUMS.txt` 19/19 verified, FileVersion/ProductVersion 0.33.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.33.0_x64-setup.exe` **6,565,430 bytes**
SHA-256 `e6afda025046c8679a124668d9667f4727b36c88b69ceae8139217c0a5c48212`
(unsigned; old 0.32 removed); `release:verify` passed; `clean:debug` freed
**9.18 GB**; Linux v0.33 not rebuilt (WSL removed; v0.24 manifest 2/2 with
expected note); clean v0.33.0 release left running PID **13784** (61,440-byte
migrated schema-v5 DB + 89-byte auto backups, legacy folder untouched). ADR 0021
+ review `docs/reviews/2026-12-23-waiting-on-task-metadata-v0.33-review.md`.

**v0.32.0 Disability accessibility pass — assisted/automated portion (2026-12-23):**
version bumped to 0.32.0; added shared `features/a11y/modalFocus.ts` hook
wired into all dialogs (focus-in, Tab trap, Escape unless busy, trigger/fallback
focus restore), forced-colors heat/routine/focus CSS, 24 px non-heatmap targets
(quick-add date, task title min-height, 16 px checkbox inside 24x24 label),
conditional `aria-controls`, TagsDialog row labels; human disabled-user/native
screen-reader session and heatmap 10–24 px 2.5.8 target-size decision remain
open. Full `npm run check` exit 0: **168 UI tests/18 files** (new
`modalFocus.test.tsx` 4 + `a11y.test.tsx` Backup integration 1) + 77 core unit
+ 2 backup-compat integration + 14 desktop + 23 server lib + 1 server main + 3
doctests; `check:bundle` PASS (entry JS 97.76 KB / CSS 8.24 KB gzip; Vite
98.92 KB / 8.31 KB, HTML 0.50 KB; initial `index-DLi5b3AK.js`, CSS
`index-C2FuXCM7.css`). Live Chrome static + WebView2 release: 0 axe violations
(incomplete/manual-review items documented), 384 interactive AX controls with 0
empty names, 320 px reflow no page overflow, reduced motion 0.01 ms, forced
colors five distinct grayscale legend levels + capture
`docs/assets/forced-colors-v0.32.png`, modal focus/Escape/focus return
verified, zero exceptions. Rebuilt Windows artifacts: portable
`release/Ularis/Ularis.exe` **16,985,600 bytes** SHA-256
`41aa418055ce1e9eb08673b9528c614764c97a2f8b623dbf30f8e4e7c3303896`
(`SHA256SUMS.txt` 19/19 verified, FileVersion/ProductVersion 0.32.0), Desktop
`Ularis.lnk` verified; NSIS `Ularis_0.32.0_x64-setup.exe` **6,556,057 bytes**
SHA-256 `43a6d4b43291d815168f0a1ec3b01b0cdfc467c8491156eae210a62983098a2c`
(unsigned; old 0.31 removed); `release:verify` passed; `clean:debug` freed
**6.50 GB**; clean v0.32.0 release left running PID **36048**. Linux v0.32 not
rebuilt (WSL removed; v0.24 manifest 2/2 with expected note). ADR 0020 +
`docs/disability-accessibility-pass.md` + review
`docs/reviews/2026-12-23-disability-accessibility-pass-v0.32-review.md`.

**v0.31.0 Browser-local IndexedDB static PWA (2026-12-23):** version
bumped with `node scripts/bump-version.mjs 0.31.0 --date 2026-12-23`; added
lazy browser-local `browser` backend (`apps/ui/src/data/browserLocalBackend.ts`
5.11 KB gzip lazy chunk) storing canonical schema-v4 JSON in IndexedDB
(`ularis-browser` -> `kv` -> `snapshot`), validated import/export, Root
selection (`?local=1`/`?local=0`, remembered `ularis.storageMode=browser`,
explicit **Use this browser only** fallback), **Browser only** badge and
backup-dialog copy. Full `npm run check` exit 0: **163 UI tests/17 files**
+ 77 core unit + 2 backup-compat integration + 14 desktop + 23 server lib
+ 1 server main + 3 doctests; `check:bundle` PASS (entry JS 97.15 KB / CSS
7.94 KB gzip; Vite 98.33 KB / 8.02 KB, HTML 0.49 KB; initial
`index-BUDmocR-.js`, CSS `index-B76EYM4G.css`). Real Chrome static smoke on
production `apps/ui/dist` (vite preview): unreachable gate -> **Use this
browser only** -> Browser only badge -> create task -> reload persisted ->
Settings -> Backup downloaded v4 JSON (1 task) -> axe-core 0 violations (28
passes) -> offline reload served cached shell + persisted task; zero
exceptions. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe`
**16,981,504 bytes** SHA-256
`0020dda2853122552b96d0f511141689db940068abc2a47717a23e5acc59d3db`
(`SHA256SUMS.txt` 19/19 verified, FileVersion/ProductVersion 0.31.0, new
`web/assets/browserLocalBackend-H9ODTf9B.js`), Desktop `Ularis.lnk`
verified; NSIS `Ularis_0.31.0_x64-setup.exe` **6,553,491 bytes** SHA-256
`573ad729051b233b849070e00aaf5c469b10e85673698a45b46eea40462a688b`
(unsigned; old 0.30 removed). `release:verify` passed (Linux v0.24 manifest
2/2 with expected no-v0.31 note; WSL removed). `clean:debug` freed **6.51
GB** after final builds (release/ and NSIS preserved). Desktop release CDP smoke
(clean temp appdata backed up/restored): title, no mode badge, Overview +
Settings + Backup desktop copy, live axe 0 violations, zero exceptions. ADR
0019 + review `docs/reviews/2026-12-23-browser-local-static-pwa-v0.31-review.md`;
README/CHANGELOG/ARCHITECTURE/UX/install/development/maintenance-audit/
product-research/roadmap/HANDOFF updated; owner added **Disability
accessibility pass** to the backlog list.

**v0.30.0 Performance/a11y evidence + Settings menu label fix (2026-12-23):**
version bumped with `npm run version:bump -- 0.30.0`; desktop Settings menu
accessible names now include visible labels/metadata (fixing the live axe
WCAG 2.1 2.5.3 label-in-name violation; Sync unconfigured meta appears as
`Off`), with updated App/SyncControls queries and a new desktop menu
accessible-name/axe test. Full `npm run check` exit 0: **151 UI tests/15
files** + 77 core unit + 2 backup-compat integration + 14 desktop + 23 server
lib + 1 server main + 3 doctests; `check:bundle` PASS (entry JS 96.65 KB /
CSS 7.94 KB gzip; Vite 97.81 KB / 8.02 KB, HTML 0.50 KB; initial
`index-Bs_B4At_.js`, CSS `index-B76EYM4G.css`). M6 evidence in
`docs/performance-a11y-evidence.md`: cold 625.1 ms, warm median 521.9 ms,
server idle 10.16 MB, toggle 4.6 ms pass; original 120 MB desktop idle
memory budget not met, but owner revised the budget to ≤350 MB working set /
≤250 MB private commit (ADR 0018) and measured 334.3 / 187.4 MB passes; live
axe after fix 0 violations across six states. Rebuilt Windows
artifacts: portable `release/Ularis/Ularis.exe` **16,977,408 bytes** SHA-256
`59f61075340a05da275d9bd39308ef1d941b7629c08b379a90a398f167d2d31a`
(`SHA256SUMS.txt` 18/18 verified, FileVersion/ProductVersion 0.30.0), Desktop
`Ularis.lnk` verified, NSIS `Ularis_0.30.0_x64-setup.exe` **6,548,977 bytes**
SHA-256
`888607fec8f0ebe227c6389938b623397cd89b3571eb0251ecb89989e910dde0`
(unsigned; old 0.29 removed). `npm run release:verify` passed (Linux manifest
v0.24 2/2 verified with expected no-v0.30 note). `npm run clean:debug` freed
6.72 GB; clean release launched without CDP as **PID 12844** left running.
Linux v0.30 artifacts not rebuilt (WSL removed).

**v0.29.0 Server scheduled backups (2026-12-23):** version bumped with
`npm run version:bump -- 0.29.0`; added opt-in scheduled server JSON backups
(`ULARIS_BACKUP_DIR`, `ULARIS_BACKUP_INTERVAL_HOURS` default 24, range 1-168;
`ULARIS_BACKUP_KEEP` default 7, range 1-365; immediate startup + interval
schema-v4 snapshots, private atomic writes, canonical-only pruning, logged
retries, no new crates) and corrupt-DB recovery guidance in `docs/hosting.md`
?7??9 plus clearer server open-database error. `npm run check` passed on
Windows: 150 UI/15 files + 77 core unit + 2 backup-compat integration + 14
desktop + 23 server lib + 1 server main + 3 doctests; `check:bundle` PASS
(entry JS 96.62 KB / CSS 7.94 KB gzip; Vite 97.77 KB / 8.02 KB, HTML 0.50 KB;
UI bundle unchanged). Runtime server smoke verified startup backup
(schemaVersion 4), restore through `PUT /api/v1/backup`, invalid `KEEP` exit
2, corrupt-DB exit 2 message. Windows artifacts rebuilt: portable
`release/Ularis/Ularis.exe` **16,977,408 bytes** SHA-256
`519c7a1317e2df0af24ca4de338a9960295082720886790bf1de39daaddf1931`
(`SHA256SUMS.txt` 18/18 verified, FileVersion/ProductVersion 0.29.0), Desktop
`Ularis.lnk` verified, NSIS `Ularis_0.29.0_x64-setup.exe` **6,549,207 bytes**
SHA-256
`838b749738afd6cc3709b891f74b83a851c8d302bfd70a93a460cf5f3222c076`
(unsigned; old 0.28 removed). `npm run release:verify` passed (Linux manifest
v0.24 2/2 verified with expected no-v0.29 note). Clean desktop release CDP
smoke opened Settings menu/Backup dialog with zero exceptions; clean PID
**32020** left running. `npm run clean:debug` freed 7.69 GB. Linux v0.29
artifacts not rebuilt (WSL removed).

**v0.28.0 Routine schedule editing (2026-12-22):** version bumped with
`npm run version:bump -- 0.28.0`; active routine cards get **Edit schedule**
(inline Mon-Sun weekday picker; core `set_routine_weekdays`, Tauri/HTTP/demo,
no schema/sync bump, stale open occurrence cleanup, today materialization,
archived rejected, whole-span stats recalc documented in ADR 0016). Full
`npm run check` passed: 150 UI/15 files + 77 core unit + 2 backup-compat
integration + 14 desktop + 19 server lib + 1 server main + 3 doctests;
`check:bundle` PASS (entry JS 96.62 KB / CSS 7.94 KB gzip; Vite 97.77 KB /
8.02 KB, HTML 0.50 KB). Windows artifacts rebuilt: portable
`release/Ularis/Ularis.exe` **16,967,680 bytes** SHA-256
`76089b35d5ecd70340c4ad932f566997f11d282fb13a3368e93af6d350cee3e9`
(`SHA256SUMS.txt` 18/18 verified, FileVersion/ProductVersion 0.28.0), Desktop
`Ularis.lnk` verified, NSIS `Ularis_0.28.0_x64-setup.exe` **6,550,811 bytes**
SHA-256
`116c40b2479c084faae726565ca22613d9cbcb2d3d4971d16d6462bb8df7e593`
(unsigned; old 0.27 removed); portable README Settings/recurring-task notes
refreshed. `npm run release:verify` passed (Linux manifest v0.24 2/2 verified
with expected no-v0.28 note). Runtime CDP verified Tasks schedule edit:
daily Gym -> Monday only removed today's occurrence/card meta; adding Tuesday
back restored Today occurrence + schedule marker, zero exceptions; clean PID
**24376** left running. `npm run clean:debug` freed 7.25 GB. Linux v0.28
artifacts not rebuilt (WSL removed).

**v0.27.0 Tasks CSV export (2026-12-22):** version bumped with
`npm run version:bump -- 0.27.0`; Settings -> Tasks CSV exports the viewed
year's active tasks as `ularis-YYYY-tasks.csv` (lazy builders, RFC 4180
quoting, formula guards, scrollable Settings menu). Full `npm run check`
passed: 148 UI/15 files + 75 core unit + 2 backup-compat integration + 14
desktop + 18 server lib + 1 server main + 3 doctests; `check:bundle` PASS
(entry JS 96.06 KB / CSS 7.88 KB gzip; Vite 97.19 KB / 7.96 KB, HTML 0.49 KB).
Windows artifacts rebuilt: portable `release/Ularis/Ularis.exe` **16,916,992
bytes** SHA-256
`1939051e4bf98620f3be12e42c26c7d02ba33681f5bda6d6fb41a06b632bb757`
(`SHA256SUMS.txt` 18/18 verified, FileVersion/ProductVersion 0.27.0), Desktop
`Ularis.lnk` verified, NSIS `Ularis_0.27.0_x64-setup.exe` **6,538,769 bytes**
SHA-256
`4c9997d1abfa1db002590503cc44f992c86b2da234dd0161dc62b8b346c46998`
(unsigned; old 0.26 removed). `npm run release:verify` passed (Linux manifest
v0.24 2/2 verified with expected no-v0.27 note). Runtime CDP verified Settings
-> Tasks CSV download (`CSV smoke, "task"` quoted in CSV) with zero exceptions;
clean PID **34812** left running. Linux v0.27 artifacts not rebuilt (WSL
removed).

**v0.26.0 maintenance hardening (2026-12-22):** version bumped with
`npm run version:bump -- 0.26.0`; added v4 backup fixture/policy and
`check:bundle`, `audit:deps`, `version:bump`, `release:verify` scripts.
Windows artifacts rebuilt: portable `release/Ularis/Ularis.exe` **16,917,504
bytes** SHA-256
`05152eeec3c5d16639fc32d0369875cde2f95dcc9319ae983ceed605eaae907e`
(`SHA256SUMS.txt` 18/18 verified, FileVersion/ProductVersion 0.26.0), Desktop
`Ularis.lnk` verified, NSIS `Ularis_0.26.0_x64-setup.exe` **6,539,556 bytes**
SHA-256
`e02b88ab6df1c0db6741d5912e82a338c1ee7dda0463e7a52d94a57f0ade4855`
(unsigned; old 0.25 removed). `npm run release:verify` passed (including
portable hashes/README/exe metadata/shortcut, NSIS, Linux v0.24 manifest,
Linux missing-v0.26 note). Linux v0.26.0 artifacts not rebuilt because WSL
Ubuntu was removed during cleanup (`release/linux/` keeps v0.24.0 packages).
Full `npm run check` passed on Windows: version/`Cargo.lock` check + 146 UI/15 +
`check:bundle` (entry JS 95.94 KB / CSS 7.88 KB gzip by script metric; Vite
97.07 KB / 7.96 KB) + 75 core unit + 2 `backup_compat` integration + 14
desktop + 18 server lib + 1 server main + 3 doctests. `npm run audit:deps`: 0
npm production vulnerabilities; RustSec `cargo audit` loaded 1683 advisories
and reported 1 allowed warning (chrono unmaintained RUSTSEC-2026-0543). Runtime
CDP on v0.26 release portable showed title + Settings -> Backup automatic
status, zero exceptions; clean app left running PID 20376 with 61,440-byte
schema-v4 DB + 89-byte auto backup. Review
`docs/reviews/2026-12-22-maintenance-hardening-v0.26-review.md`.

**v0.25.0 rebuild (2026-12-22):** Windows portable
`release/Ularis/Ularis.exe` **16,916,480 bytes** SHA-256
`db9eb26ab4a42e3e76cc95f1bf4e64a0429d262c1c44855030c0adb158761eec`
(`SHA256SUMS.txt` **18/18 verified**, FileVersion/ProductVersion 0.25.0);
Desktop `Ularis.lnk` verified -> `release\Ularis\Ularis.exe`; NSIS
`Ularis_0.25.0_x64-setup.exe` **6,536,349 bytes** SHA-256
`8ca469ee440c26309aab264f19d506ce27c4b42a81026e538a89827d613c7800`
(unsigned; old 0.24 installer removed). Linux v0.25.0 artifacts were **not**
rebuilt: the WSL Ubuntu 24.04 distro was removed during disk cleanup;
`release/linux/` still holds v0.24.0 `.deb`/AppImage with SHA256SUMS. Windows
CDP verified automatic backups end-to-end (seed task -> relaunch refreshed
`backups/ularis-auto-2026-12-22.json` with task -> Settings -> Backup showed
`Automatic backups: 1 of 7 daily copies saved (latest 2026-12-22)` + folder,
zero exceptions; clean app data restored) and left the clean app running as
PID 26612. Full `npm run check` passed on Windows: 146 UI/15 files, 75 core +
14 desktop + 18 server lib + 1 server main + 3 doctests; initial JS 97.07 KB
gzip (~2.93 KB headroom), CSS 7.96 KB. `npm run clean:debug` added to trim
`target/` debug/build caches + PDBs while keeping `release/` and NSIS bundle.

**v0.24.0 rebuild (2026-12-22):** Windows portable
`release/Ularis/Ularis.exe` 16,849,920 bytes SHA-256
`af54c00bd2b451725af2f81213fdcea431011d49f6d9ff4c29257af4c58c40a7`
(`SHA256SUMS.txt` 18/18 verified, FileVersion 0.24.0); Desktop `Ularis.lnk`
verified -> `release\Ularis\Ularis.exe`; NSIS `Ularis_0.24.0_x64-setup.exe`
6,524,190 bytes SHA-256
`b8f243f91a255273748dc7a00f9b66f1b08d8003e9f88d5aefe586c54e202297`
(unsigned; old 0.23 installer removed). Linux Ubuntu 24.04 WSL2:
`Ularis_0.24.0_amd64.deb` 7,449,200 bytes SHA-256
`468a016cdfdbd38583d4943320c85b3f4980d3624e8731da9c44753ce279f9a8`,
`Ularis_0.24.0_amd64.AppImage` 85,502,456 bytes SHA-256
`1379f92773f43b3ffa9626541ffeee9abe1938d003c8e7e7d0dc2a4da54e5491` in
`release/linux/` (`SHA256SUMS.txt`); full Linux `npm run check` passed
(145 UI/15 files); `.deb` Xvfb+openbox launch smoke passed; release portable
CDP verified keyboard shortcuts and left the clean app running as PID 30564.

**v0.23.0 rebuild (2026-12-22):** Windows portable
`release/Ularis/Ularis.exe` 16,850,432 bytes SHA-256
`7e42f76f9c32827274fa2f275d447c2ab6fa1b215ffbe8c48ebabc97dd5856f3`
(`SHA256SUMS.txt` 17/17 verified, FileVersion 0.23.0); Desktop `Ularis.lnk`
updated -> `release\Ularis\Ularis.exe`; NSIS `Ularis_0.23.0_x64-setup.exe`
6,519,256 bytes SHA-256
`4557c7cd466cd3f56c167ffa20a16f7f5b648be696fd7b6ed9612b21d6a86563`
(unsigned; old 0.22 installer removed). Linux Ubuntu 24.04 WSL2:
`Ularis_0.23.0_amd64.deb` 7,447,378 bytes SHA-256
`b14b8e70b9a5b0fecf1580aab183bfb23bf9ff28d80e9065f9fb479fef94d802`,
`Ularis_0.23.0_amd64.AppImage` 85,506,552 bytes SHA-256
`634245f8bf9ac3c20229334fb05bfaeb088b25a4d727cdac4a89b9c9bb7c4fb3` in
`release/linux/` (`SHA256SUMS.txt`); full Linux `npm run check` passed
(144 UI/15 files) and extracted `.deb` launched under Xvfb+openbox
(`Ularis` 1164x444, empty 61,440-byte schema-v4 DB). Release portable CDP
runtime verified end-to-end backup download -> add extra task -> restore from
file -> restored task present/extra gone, zero exceptions.

**v0.22.0 rebuild (2026-12-22):** Windows portable
`release/Ularis/Ularis.exe` 16,794,112 bytes SHA-256
`22b7c331fdb567e7d0e84ca8f1cabb4bf21a13839724c4398b2a037f961c610a`
(`SHA256SUMS.txt` 16/16 verified, FileVersion 0.22.0); NSIS
`Ularis_0.22.0_x64-setup.exe` 6,510,376 bytes SHA-256
`bc21f2b1fdb7e1b5ed4705ee42b30c93c34001a769852afac3561168a11b5315`
(unsigned; old 0.21 installer removed). Linux Ubuntu 24.04 WSL2:
`Ularis_0.22.0_amd64.deb` 7,405,466 bytes SHA-256
`fd4b5d1a8e0b8692d702d6094a323e19a72d8d4255591396a2b6bd69b2b427e0`,
`Ularis_0.22.0_amd64.AppImage` 85,469,688 bytes SHA-256
`d6306b0461c3d675169984e8959e9bacece40939b0265d7d65972e4585986257` in
`release/linux/` (`SHA256SUMS.txt`); full Linux `npm run check` passed
(142 UI/15 files) and extracted `.deb` launched under Xvfb+openbox
(`Ularis` 1164x444, empty 61,440-byte schema-v4 DB). Release portable CDP
runtime verified inline task notes save/reopen/Escape-cancel with zero
exceptions (clean DB backed up/restored).

**v0.21.0 rebuild (2026-12-21):** Windows portable
`release/Ularis/Ularis.exe` 16,794,112 bytes SHA-256
`ffcecbc7e80c0397d3e44ea9b52ba9b48af37c17d251e3ef3fe9cb08d4245f82`
(`SHA256SUMS.txt` 15/15 verified, FileVersion 0.21.0); NSIS
`Ularis_0.21.0_x64-setup.exe` 6,507,810 bytes SHA-256
`e184761f58e2f3252798a5ea65c64899a8c822b158afef27e63d559aec1dc218`
(unsigned; old 0.20 installer removed). Linux Ubuntu 24.04 WSL2:
`Ularis_0.21.0_amd64.deb` 7,403,138 bytes SHA-256
`dcd611490dd5b9a28a4110c4baf8fe295ce4f26fe0efccbfc4a0dc8e06eec4b3`,
`Ularis_0.21.0_amd64.AppImage` 85,461,496 bytes SHA-256
`d7c1b5505fca40d6b97ccf190b0cf6ee2bc2ecb2a435290616ace293c46d9d36` in
`release/linux/` (`SHA256SUMS.txt`); full Linux `npm run check` passed
(141 UI/15 files) and extracted `.deb` launched under Xvfb+openbox
(`Ularis` 1164x444, empty 61,440-byte schema-v4 DB). Release portable CDP
runtime verified `Settings -> Share card` dialog/preview/name update/Close with
zero exceptions.

**v0.20.0 build/launch smoke evidence (2026-12-21, Ubuntu 24.04 WSL2):**
- `npm run check` exit 0 on Linux: version 0.20.0 + 136 UI tests/14 files +
  74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests (build hashes
  unchanged from Windows).
- `Ularis_0.20.0_amd64.deb` **7,396,918 bytes** SHA-256
  `483f835a9f37438d9347ff4e839e9ac976f501acf729d15f0fa1fe38015eede3`;
  depends `libwebkit2gtk-4.1-0, libgtk-3-0`.
- `Ularis_0.20.0_amd64.AppImage` **85,445,112 bytes** (81.5 MiB) SHA-256
  `6a9475bfbd2a13c8e9d8cc4540f4af359c5d47854c5a633d5685c8316276d8d2`.
- Local copies + `SHA256SUMS.txt` are in git-ignored `release/linux/`.
- Launch smoke under Xvfb + openbox: extracted `.deb` binary and AppImage
  (`APPIMAGE_EXTRACT_AND_RUN=1`) both opened a `Ularis` window at 1164x444,
  spawned WebKit processes, created
  `~/.local/share/com.ularis.desktop/ularis.db` (61,440 bytes empty schema v4),
  and stayed alive; logs showed only Xvfb/Mesa EGL warnings.
- Release server (`cargo build --release -p ularis-server`, Linux): health
  `{"status":"ok","service":"ularis-server","version":"0.20.0","authRequired":true}`,
  `/` 200, unauthenticated `/api/v1/tasks` 401, bearer tasks `[]`, DB 61,440
  bytes.
- Still manual/open before marking M5 Done: real Linux desktop compositor
  (frameless/transparent window, resize handles), package-manager install in a
  clean Linux VM, a clean separate Windows VM/interactive installer-wizard
  visual check, install-guide owner sign-off, and release tag/publish decision.

## Legacy working-name migration (v0.19.0 Ularis rename)

- Desktop identifier is now `com.ularis.desktop`; on first launch with no
  `ularis.db`, Ularis copies legacy `com.tabular.desktop/tabular.db` plus
  `sync-settings.json` and `phone-host-token.txt` into the new data folder and
  leaves the legacy folder untouched (never overwriting an existing new DB).
- Server prefers `ULARIS_BIND`/`ULARIS_DB_PATH`/`ULARIS_WEB_DIR`/
  `ULARIS_AUTH_TOKEN` and `ularis.db`; legacy `TABULAR_*` env vars are read when
  new vars are unset, and an existing working-directory `tabular.db` is used
  when `ularis.db` is absent (explicit env path wins; deprecation note logged).
- UI keys are `ularis.authToken`, `ularis.layout`, `ularis.tagBaseUrl`; each
  reads/migrates the old `tabular.*` key once.
- Release's portable README documents the legacy upgrade copy. Full staged plan
  and compatibility choices: [`docs/rename-plan.md`](rename-plan.md).

## CI workflows (local-only; git-ignored)

> **Repo policy (2026-12-21):** `.github/workflows/` is kept on the owner's
> machine and **git-ignored** so the public repository stays pure code/docs.
> The pipeline below is what those local workflow files do if wired to a
> remote; day-to-day verification is `npm run check` locally.

- `.github/workflows/ci.yml`:
  - `ui`: `npm run version:check`, then `npm run check:ui` (lint, typecheck,
    Vitest, production Vite build).
  - `rust`: `cargo fmt --all --check`, `cargo clippy --workspace --all-targets
    -- -D warnings`, `cargo test --workspace` on Linux.
  - `security`: `npm audit --omit=dev --audit-level=high` and RustSec
    `cargo audit` (installed with `cargo install cargo-audit --locked`).
- `.github/workflows/release.yml` (triggered by pushing a `v*` tag or manually):
  - `verify`: installs Linux deps + workspace deps, checks tag vs `package.json`
    version, runs full `npm run check`.
  - `windows`: builds the portable folder + NSIS installer, packages
    `release/ularis-<version>-windows-x64-portable.zip` and
    `release/ularis-<version>-windows-x64-setup.exe`, writes
    `release/SHA256SUMS-windows.txt`, uploads them as workflow artifacts.
  - `linux`: builds `.deb` + AppImage, writes `SHA256SUMS.txt` in
    `release/linux/`, uploads as a workflow artifact.

**Status:** GitHub remote is configured (`origin` =
`https://github.com/OopsieLazy/ularis`). The workflow files were later
untracked/git-ignored on 2026-12-21 to keep the public repo pure, so GitHub
Actions no longer runs them automatically; the historical CI runs below are
kept as evidence from before that cleanup. First CI run on `main`
(`https://github.com/OopsieLazy/ularis/actions/runs/50737516433`, commit
`ff98f26`) completed **success**: UI checks, Rust checks (Linux deps/fmt/clippy/
tests), and Dependency audits (`npm audit --omit=dev` + RustSec `cargo audit`)
all passed. The `release.yml` tag/manual workflow is still **unrun** (no `v*`
tag pushed yet) — push `v0.20.0` or trigger manually when Linux bundles/release
artifacts are wanted, then record the run and fix any Linux AppImage/tooling
issues. The release workflow uploads artifacts to the workflow run only — it
does not publish a GitHub Release or sign binaries. Note: a v0.20.0 code-only
commit (`0e27bd1`) briefly failed `Verify version metadata` because its
`CHANGELOG.md` 0.20.0 heading was in the following docs commit; the corrected
docs commit (`d0a7ffc`) includes the changelog and its CI run
`https://github.com/OopsieLazy/ularis/actions/runs/50739888344` completed
**success** (UI checks, Rust checks, Dependency audits). Later CI runs exposed
two test flakes fixed in `8dbe5f0` (Move-task UI past-day refresh race) and
`40e7459` (day-tag sync merge same-millisecond timestamp tie); final CI run
`https://github.com/OopsieLazy/ularis/actions/runs/50742027430` on `40e7459`
completed **success** (UI checks, Rust checks, Dependency audits).

## Release checklist (execute once per release)

- [x] Owner confirms scope, version, and license — **MIT adopted v0.20.0**
      (`LICENSE`, Copyright (c) 2026 Ularis contributors; owner will not pursue
      trademark registration; website may live under nottco/Cloudflare).
- [x] Version bumped in root `package.json`, workspace/Tauri manifests, Cargo
      workspace; `package-lock.json` and `Cargo.lock` synced; `CHANGELOG.md`
      has `## [<version>]`; `npm run version:check` passes (v0.20.0 includes
      MIT/LICENSE assertions).
- [x] `npm run check` exits 0 (v0.20.0: 136 UI/14 files + 74 core + 13 desktop +
      17 server lib + 1 server main + 3 doctests; lint/typecheck/fmt/clippy
      clean; initial 99.60 KB gzip JS / 7.52 KB CSS, ~0.40 KB headroom).
- [x] `npm run package:windows` exits 0; `release/Ularis/SHA256SUMS.txt`
      (14/14) verifies; clean launch works; v0.20.0 exe 16,790,016 bytes SHA-256
      `8e4c7e40...50da`, Desktop `Ularis.lnk` points to portable folder.
- [x] `npm run package:windows:installer` exits 0; NSIS install 0.19.0 ->
      launch/create task -> upgrade 0.20.0 preserving data -> uninstall
      preserving app data verified on current Windows profile (v0.20.0
      installer 6,503,681 bytes SHA-256 `5f5b1922...75b4`, unsigned; separate
      clean VM/interactive wizard visual not done).
- [x] Linux `.deb` + AppImage built on Ubuntu 24.04 WSL2; launch smoke verified
      under Xvfb + openbox (Xvfb/openbox display only, not a real compositor or
      package-manager clean VM); checksums recorded in git-ignored
      `release/linux/SHA256SUMS.txt` (deb `483f835a...5eede3`, AppImage
      `6a9475bf...76d8d2`).
- [x] GitHub CI runs on `main`: first run `50737516433` success for UI/Rust
      checks + `security` job (`npm audit --omit=dev` 0 vulns + RustSec
      `cargo audit` success).
- [x] No databases, secrets, `release/`, `dist/`, or build output committed;
      `git status` clean; `release/` ignored (2026-12-21 repo hygiene pass;
      workflows/AI tooling untracked+ignored, personal paths/private IPs
      sanitized).
- [ ] Commit the release changes (`docs: release vX.Y.Z ...` or the documented
      release commit); if using the local-only ignored release workflow, create
      annotated tag `vX.Y.Z` on the verified commit and push it where that
      workflow is wired, otherwise build Linux/Windows artifacts on a host.
- [ ] Download the workflow artifacts, verify SHA-256 files, run final smoke
      checks for Windows and Linux, and attach checksums/release notes to the
      GitHub Release once the remote/release process is approved.

## GitHub Actions tag release + auto-update (v1.1.0)

`.github/workflows/release.yml` is public and runs on pushed `v*` tags
(also supports `workflow_dispatch` for dry-run builds without publishing):
`verify` runs the full check, `windows` builds portable + NSIS + updater
signature (and imports optional PFX certificate secrets), `linux` builds
`.deb` + AppImage + updater signature, and `publish` generates
`latest.json` + release notes from `CHANGELOG.md` and creates the GitHub
Release with all assets. Required repository secret:
`TAURI_SIGNING_PRIVATE_KEY` (updater private key; optional
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD`); optional Authenticode secrets:
`WINDOWS_CERTIFICATE`, `WINDOWS_CERTIFICATE_PASSWORD`,
`WINDOWS_CERTIFICATE_TSP`. The desktop app fetches
`https://github.com/OopsieLazy/ularis/releases/latest/download/latest.json`
and verifies it with the pinned public key; it never watches git commits and
never installs without the user clicking **Install update**. Full setup/cost
notes: [`docs/signing.md`](signing.md).

## Out of scope / open items

- Windows Authenticode certificate/cloud signing is backburnered by owner
  decision (no monthly subscription; published builds remain unsigned, SmartScreen
  warnings accepted). Update integrity uses the Tauri updater signature + HTTPS
  GitHub Releases + published SHA-256 manifests. The updater secret, v1.1.0 tag,
  GitHub Release and real 1.0.9->1.1.0 upgrade test are done; clean-VM/real Linux
  checks and store publishing remain out of scope.
- Owner Linux server DNS/TLS deploy and real remote sync/hardware tests remain
  separate ops tasks.
- M4.5 physical hardware (recommended NTAG213/215 NFC tags + printed QR labels,
  USB 2D QR/NFC keyboard-wedge station, always-open helper, optional in-app NFC
  writing, physical tests) is deferred until the owner has funds for hardware;
  implement the recommended path then.
