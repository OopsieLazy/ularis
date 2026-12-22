# Senior-developer review — v0.20.0 MIT license, completed NSIS installer, GitHub remote/CI

- **Date:** 2026-12-21
- **Scope:** MIT `LICENSE` + manifest/Cargo/Tauri license/repository/homepage
  metadata; `scripts/check-version.mjs` MIT/LICENSE assertions; explicit Tauri
  NSIS/Windows bundle config (`currentUser`, English, installer icon,
  `embedBootstrapper` silent WebView2, publisher `Ularis`, GitHub homepage,
  `licenseFile` page); version `0.20.0`; GitHub remote
  `https://github.com/OopsieLazy/ularis` pushed; NSIS install/upgrade/uninstall
  verification on Windows; rebuilt portable release/final clean launch.
- **Verdict:** **Approved for the verified scope.** NSIS packaging is complete
  for an unsigned current-user open-source release (install/launch/create task/
  upgrade/uninstall verified on this Windows profile). Remaining pre-release
  items are explicit: Linux bundles/release-workflow tag run, code signing
  (not planned now), clean OS VM/interactive wizard visual check, MSI/auto-update
  (not planned), and M4.5 hardware deferred until owner funds.

## Findings / resolutions

| Area | Finding/risk | Resolution |
| --- | --- | --- |
| NSIS completeness before v0.20 | Default Tauri NSIS build used implicit defaults: no explicit current-user mode/icon/webview strategy/publisher/homepage/license page; installer built but never installed/tested; installer fetched WebView2 bootstrapper over network. | Added explicit `bundle.windows.nsis` (`installMode: currentUser`, `languages: ["English"]`, `displayLanguageSelector: false`, `installerIcon: icons/icon.ico`), `bundle.windows.webviewInstallMode` `embedBootstrapper` silent (installer embeds bootstrapper; size 4,604,548 -> 6,503,681 bytes), `publisher: "Ularis"`, `homepage: https://github.com/OopsieLazy/ularis`, and `licenseFile: ../../../LICENSE` for the installer license page. |
| NSIS behavior verification | Installer could fail to install/upgrade, overwrite/lose app data, leave shortcuts/registry behind, or conflict with legacy data. | Verified on current Windows 11 profile via silent `/S`: installed 0.19.0 to `%LOCALAPPDATA%\Ularis\ularis-desktop.exe`, Desktop + Start Menu `Ularis.lnk` created, uninstall registry DisplayName `Ularis`/DisplayVersion 0.19.0; launched installed app, title `Ularis`, CDP added task `NSIS upgrade check 2026-12-21` (DB hash `4d5c9920...6263`). Installed 0.20.0 over it (exit 0): registry DisplayVersion 0.20.0, Publisher `Ularis`, URLInfoAbout GitHub homepage, CompanyName `Ularis`, FileVersion/ProductVersion 0.20.0; DB hash unchanged. Launched installed 0.20.0 -> task marker still present. Silent uninstall -> install dir, registry key, Desktop and Start Menu shortcuts removed; app-data DB hash preserved and legacy `com.tabular.desktop` folder preserved. Restored clean empty DB + clean WebView2 profile and relaunched final portable release. |
| License/open source | Manifests intentionally omitted license; owner confirmed open source and now requested standard open-source license (not pursuing trademark; site may live under nottco/Cloudflare). | Added MIT `LICENSE` (`Copyright (c) 2026 Ularis contributors`, standard warranty disclaimer), license/repository/homepage/bugs metadata to root/workspace `package.json`, license/repository to Cargo workspace and member crates, Tauri publisher/homepage/licenseFile; `check-version` now fails if package license is not MIT or root LICENSE missing; README License section updated. Owner decision recorded in `docs/name-research.md`/HANDOFF: no trademark filing planned, site can be under nottco/Cloudflare, MIT allows anyone to use/modify/redistribute with notice. |
| GitHub remote/CI | Repo had no remote; CI/release workflows unrun. | Added `origin https://github.com/OopsieLazy/ularis.git`, pushed `main`; repo is public. First CI run on `ff98f26` (v0.19.0 rename) completed **success** for UI checks, Rust checks, and Dependency audits (npm prod audit + RustSec cargo audit) — run `https://github.com/OopsieLazy/ularis/actions/runs/50737516433`. The v0.20.0 code-only commit `0e27bd1` triggered CI that failed UI job step "Verify version metadata" because the `CHANGELOG.md` 0.20.0 heading was intentionally in the following docs commit, so the checked-in tree still had only `[0.19.0]`. Fixed by v0.20 release docs commit `d0a7ffc` including `CHANGELOG.md`; CI run `50739888344` on `d0a7ffc` completed **success** (UI checks, Rust checks, Dependency audits). Follow-up docs-only commit `2bb701d` CI run `50740175465` failed UI checks due to a Move-task test race (panel asserted before `refreshPastDay()` settled), fixed in `8dbe5f0` with `waitFor` on the past-day list/panel; local `npm run check` exit 0. Runs `50740650843` (`8dbe5f0`) and `50741550703` (`d4ef367`) then failed Rust checks on `merge_syncs_day_tags_assignments_and_tombstones` (`left Some(2026-12-20)` vs `right Some(2026-12-21)` at `sync_repo.rs:540`): create on device A and reassign on device B could share a millisecond, so the deterministic equal-`updated_at` label tiebreak kept older `"Week tag"` over `"Next day"`. Fixed in test-only commit `40e7459` with a 3 ms sleep before reassignment; local `npm run check:rust` exit 0; final CI run `50742027430` on `40e7459` completed **success** (UI checks, Rust checks, Dependency audits). |
| Versioning/artifacts | Version bump/config edits can drift manifests/locks or release artifacts; old v0.19 artifacts could be confused with v0.20. | All 0.20.0 manifests/locks/Cargo/Tauri/CHANGELOG aligned; full `npm run check` exit 0 in renamed root (version check 0.20.0 + 136 UI/14 files + 74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests; build initial 99.60 KB gzip JS, ~0.40 KB headroom; UI hashes unchanged). Rebuilt portable `Ularis.exe` 16,790,016 bytes FileVersion/ProductVersion 0.20.0 ProductName/CompanyName Ularis SHA-256 `8e4c7e40c5a8ead4d33f7d0b9a2402e835b68495b86948783b787775396950da`, SHA256SUMS 14/14 verified; rebuilt NSIS `Ularis_0.20.0_x64-setup.exe` 6,503,681 bytes SHA-256 `5f5b19226e079353e1bf650ad7767f11638682ffb4c4fb9404cc6ac12deb75b4`; removed old `Ularis_0.19.0_x64-setup.exe`; only `release/Ularis` remains. |
| Final local state | Test installs/shortcuts/screenshot seeding could leave non-clean state or wrong layout. | Removed test installed app via uninstaller; restored clean 61,440-byte DB backup; removed seeded WebView2 profile so layout defaults to Large/panel-open; final clean portable release launched from `release/Ularis/Ularis.exe` as **PID 22976**, window title `Ularis`, window rect **1164x444** (Large + panel open), responding True, clean empty schema-v4 DB 61,440 bytes; Desktop `Ularis.lnk` points to portable `release/Ularis/Ularis.exe`; old `Tabular.lnk` absent; legacy `%APPDATA%\com.tabular.desktop` untouched; Start Menu shortcut removed with uninstaller; install dir absent. |

## Verification evidence (v0.20.0)

- Commits: `0e27bd1` (MIT license + NSIS config + version 0.20.0 code/manifests)
  + `d0a7ffc` (v0.20.0 docs/evidence: CHANGELOG/README/docs/skill/review)
  + `2bb701d` (docs CI record) + `8dbe5f0` (Move-task UI test `waitFor` flake
  fix; full local `npm run check` re-run exit 0) + `65679b9`/`d4ef367` (CI
  records) + `40e7459` (day-tag sync merge test strictly-newer timestamp fix;
  local `npm run check:rust` exit 0; CI run `50742027430` **success**).
- Full `npm run check` exit 0 in `C:\path\to\Ularis`: version check
  0.20.0 (workspaces/Cargo/Tauri/package-lock names+versions/CHANGELOG + MIT
  license metadata + LICENSE file) + **136 UI tests/14 files** + **74 core + 13
  desktop + 17 server lib + 1 server main + 3 doctests**; lint/typecheck/fmt/
  clippy clean; build initial **99.60 KB gzip JS** (`index-DPxIVI1W.js`, raw
  327.70 KB) + lazy MoveTaskDialog 1.02 KB (`MoveTaskDialog-5Gcog_el.js`) +
  TagsDialog 3.16 KB (`TagsDialog-DDNJeKqT.js`) / 7.52 KB CSS
  (`index-DvCVP5RG.css`) / 0.50 KB HTML; ~0.40 KB headroom.
- Portable `release/Ularis/Ularis.exe` 16,790,016 bytes, README v0.20.0,
  `SHA256SUMS.txt` 14/14 verified, Desktop shortcut verified; NSIS
  `target/release/bundle/nsis/Ularis_0.20.0_x64-setup.exe` 6,503,681 bytes
  (6.20 MiB) SHA-256 `5f5b1922...75b4`, unsigned.
- NSIS end-to-end on current Windows 11 profile: install 0.19.0 -> launch ->
  create task via CDP -> upgrade to 0.20.0 -> install metadata changed to
  0.20.0/Publisher Ularis/URLInfoAbout GitHub -> DB hash unchanged -> launch
  installed 0.20.0 -> task preserved -> silent uninstall removed app
  dir/registry/shortcuts while preserving DB + legacy folder. Interactive wizard
  pages (e.g., license page visual) not clicked in silent mode; clean separate
  Windows user profile/VM not used.
- GitHub: origin configured/pushed public
  `https://github.com/OopsieLazy/ularis`; first CI run `50737516433` on
  `ff98f26` success (UI, Rust, Dependency audits); code-only v0.20 commit
  `0e27bd1` CI failed version metadata because CHANGELOG heading was in docs
  commit; corrected `d0a7ffc` CI run `50739888344` completed **success**
  (UI checks, Rust checks, Dependency audits). A later docs-only commit exposed
  a UI Move-task test race fixed in `8dbe5f0`; subsequent Rust CI failures were
  traced to a same-millisecond create/reassign tie in the day-tag sync merge
  test (both failed snapshots recorded `left Some(2026-12-20)` vs
  `right Some(2026-12-21)` at `sync_repo.rs:540`), fixed in `40e7459`; final CI
  run `50742027430` on `40e7459` completed **success** (UI checks, Rust checks,
  Dependency audits).
- Linux follow-up (same day, Ubuntu 24.04 WSL2): full `npm run check` exit 0 on
  Linux; `Ularis_0.20.0_amd64.deb` 7,396,918 bytes SHA-256
  `483f835a...5eede3` and `Ularis_0.20.0_amd64.AppImage` 85,445,112 bytes
  SHA-256 `6a9475bf...76d8d2` built and copied with `SHA256SUMS.txt` to
  git-ignored `release/linux/`. Extracted `.deb` binary and AppImage
  (`APPIMAGE_EXTRACT_AND_RUN=1`) launched under Xvfb+openbox: `Ularis` window
  1164x444, WebKit processes alive, empty 61,440-byte schema-v4 DB created;
  Linux release server health 0.20.0 `authRequired:true`, `/` 200, unauth tasks
  401, bearer `[]`. `docs/install.md` added. Repo hygiene (commit `43915e5`):
  `.github/workflows/`, `.opencode/`, `AGENTS.md`, `deepseek.md`, and
  `docs/skills.md` untracked+git-ignored; owner paths/private Tailscale+LAN IPs
  replaced with placeholders in tracked files; history not rewritten per owner
  choice; secret scan clean.

## Remaining limits / next steps

- Linux artifacts were launch-smoke verified only under Xvfb+openbox on WSL;
  real desktop compositor frameless/transparency/resize and clean-VM
  `apt install` remain manual checks. Workflows are now local-only/git-ignored,
  so `.github/workflows/release.yml` tag builds do not run automatically;
  artifacts are local (not a GitHub Release) and no `v0.20.0` tag is pushed.
- NSIS remains unsigned (SmartScreen warning possible); code signing, MSI/WiX,
  auto-update, GitHub Release publishing, and interactive wizard visual check
  are out of scope for now.
- No trademark registration planned per owner; formal Ularis name clearance is
  not performed. Website/project pages may be hosted under nottco on Cloudflare;
  repository is the GitHub URL above. MIT license governs use/modification/
  redistribution with copyright + license notice and no warranty.
- M4.5 physical hardware remainder (recommended NFC/QR tags/scanner station
  helper, optional in-app NFC write, physical tests) deferred until owner funds;
  M5 real-display/clean-VM + install-guide sign-off, M6 hardening/v1 (budgets,
  backup/import, a11y, security follow-ups) remain.
