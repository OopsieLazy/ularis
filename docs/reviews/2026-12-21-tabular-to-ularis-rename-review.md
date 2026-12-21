# Senior-developer review — v0.19.0 rename from Tabular to Ularis + directory refactor

- **Date:** 2026-12-21
- **Scope:** full content rename from working name Tabular to **Ularis** (derived
  from Tabularis): Rust crates/lib/binary/messages, server env/DB/health,
  npm workspaces, UI/PWA strings/manifest/export+QR filenames, Tauri identifier
  `com.ularis.desktop`, release folder/scripts/README/checksums, CI/release
  workflow artifact names, deploy templates (`nginx-ularis.conf.example` /
  `/ularis/` examples), docs, skill (`verify-ularis`), version `0.19.0` +
  `CHANGELOG.md`; safe legacy migrations for desktop data, server env/DB, and
  localStorage; repository directory rename `Desktop\Tabular` ->
  `Desktop\Ularis`; release rebuild + screenshots + runtime verification.
- **Verdict:** **Approved for the verified scope.** All automated checks pass
  and the real rebuilt release works from the renamed directory/folder with
  legacy migration. Linux bundles, GitHub workflows, `cargo audit`, clean-profile
  NSIS install/upgrade/uninstall, and formal trademark/domain clearance remain
  explicitly unverified M5/pre-release follow-ups.

## Findings / resolutions

| Area | Finding/risk | Resolution |
| --- | --- | --- |
| Bulk rename collateral | Mechanical replacement can corrupt technical terms or research facts (e.g. CSS keyword `tabular-nums`, product names "Tabular Editor"/"tabular.email", `Tabular` inside `Tabularis`/`Ularisis`). | Caught and restored CSS `font-variant-numeric: tabular-nums`; kept `docs/name-research.md`/`docs/rename-plan.md` facts about old names/products manually; corrected corrupted historical research mentions (`Tabularis`, `tabularis.dev`, `tabular.email`, `Tabular Editor`, Databricks `Tabular`, old `Tabular` research names) in README/HANDOFF/roadmap/development/review. Historical commit messages unchanged. `git grep -in tabular` now shows only intended legacy compatibility paths/keys/env names and old-name research/history. |
| Desktop data compatibility | Changing identifier `com.tabular.desktop` -> `com.ularis.desktop` changes `%APPDATA%`/`~/.local/share` folder; existing DB/settings/token would be orphaned. | `migrate_legacy_app_data` runs before DB open: if new `ularis.db` absent and sibling legacy `com.tabular.desktop/tabular.db` exists, copies DB + `sync-settings.json` + `phone-host-token.txt` (missing only; Unix 0600 for copied secret files) into `com.ularis.desktop`; never overwrites existing new DB; never edits/deletes legacy folder. Unit test covers copy, idempotence, existing-new-DB, missing legacy. Runtime verified: launching rebuilt `Ularis.exe` with legacy empty 61,440-byte `tabular.db` created new 61,440-byte `ularis.db` (same timestamp) and left legacy folder untouched. |
| Server env/DB compatibility | Existing units/scripts using `TABULAR_*` env or working-directory `tabular.db` could silently bind wrong DB or fail auth. | New `ULARIS_BIND`/`ULARIS_DB_PATH`/`ULARIS_WEB_DIR`/`ULARIS_AUTH_TOKEN` and `ularis.db` preferred; `pick_env` falls back to legacy `TABULAR_*` when new var unset/blank and logs a deprecation note; default DB uses existing working-directory `tabular.db` when `ularis.db` absent; explicit env path always wins. Unit test covers new>legacy>default precedence; release server runtime health returned `{"status":"ok","service":"ularis-server","version":"0.19.0","authRequired":true}`. `npm run host:pwa` accepts legacy env vars and copies legacy desktop DB/token/settings once. |
| UI localStorage compatibility | Renaming keys could log out PWA users, reset layout, or lose saved tag URL base. | `httpBackend.ts` (`ularis.authToken`; legacy `tabular.authToken` read/written then removed), `layoutPreference.ts` (`ularis.layout`; legacy read/migrated), and `tagSheet.ts` (`ularis.tagBaseUrl`; legacy read/migrated) all keep old keys working once; UI tests added for all three (136 total, +3). |
| Version/package identity | Renaming workspace/crate/package names or bumping version can drift manifests/locks or break release tags. | Single-source 0.19.0 aligned across npm workspaces/lock, Cargo workspace/lock, Tauri config, CHANGELOG; `scripts/check-version.mjs` also verifies package-lock root name matches package.json; `npm run version:check` and full `npm run check` exit 0. |
| Release artifacts/directory refactor | Rebuilding under old folder would leave wrong names or stale exe/shortcut; old `release/`/Desktop shortcut could confuse. | Stopped legacy app PID 33560; repo folder content moved/renamed to `C:\Users\znott\Desktop\Ularis` (old folder removed; session moved); deleted old `release/Tabular` and old NSIS `Tabular_0.18.0_x64-setup.exe`; rebuilt `release/Ularis/Ularis.exe` (16,789,504 bytes, FileVersion/ProductVersion 0.19.0, SHA-256 `b91f6e39...2582`), `SHA256SUMS.txt` 14/14 verified, `Ularis.lnk` verified and old `Tabular.lnk` removed; built `Ularis_0.19.0_x64-setup.exe` (4,604,548 bytes, SHA-256 `ec5b1e8c...84a5`, unsigned; install/upgrade/uninstall not executed). |
| Screenshots/docs | Old screenshots showed "Tabular"; stage rename needs current-state docs/agent handoff. | Recaptured all 7 docs assets from rebuilt Ularis app/hosted UI: `today-panel.png` 1164x444, `compact-heatmap.png` 844x328 (real Tauri seeded DB, `PrintWindow` + rounded 22px neutral composite), hosted `token-gate.png`/`server-overview.png`/`tasks-consistency.png` 1140x459, phone `phone-view.png`/`tasks-phone.png` 360x780 via headless Edge CDP with service-worker/offline/back-online checks; updated README/ARCHITECTURE/UX/development/hosting/release/roadmap/name-research/rename-plan/HANDOFF/skill/review. |
| Performance/budget | Rename/migration helpers could grow initial JS budget or slow tests. | Initial JS 99.60 KB gzip (`index-DPxIVI1W.js`, ~0.40 KB under 100 KB budget); lazy MoveTaskDialog 1.02 KB (`MoveTaskDialog-5Gcog_el.js`) + TagsDialog 3.16 KB (`TagsDialog-DDNJeKqT.js`; +0.06 KB for legacy lookup); CSS 7.52 KB (`index-DvCVP5RG.css`), HTML 0.50 KB; all budgets met. |
| Security/privacy | Legacy data copy must keep tokens/settings private; no secrets in release/docs; token auth unchanged. | Copied desktop secret files reassert Unix 0600; `host:pwa` chmod 0600 on copied token/settings; release/CI permissions unchanged; no secrets/build outputs committed (`release/`, `target/`, `dist/`, DBs gitignored); new tests use fake tokens/paths only. Name research remains preliminary, not legal clearance. |
| Docs/roadmap | Rename affects future agents; old working-name handling and M4.5 hardware deferral must stay clear. | Roadmap v0.19 row/status, ADR/README/ARCHITECTURE/UX/development/hosting/release/name-research/rename-plan/HANDOFF/skill updated; `docs/rename-plan.md` records executed checklist/decisions/rollback; M4.5 hardware deferral until owner funds preserved; `CHANGELOG.md` v0.19.0 notes "formerly developed under the working name Tabular". |

## Verification evidence (v0.19.0)

- Commits: `6e30050` (owner name decision/derived candidates/rename plan
  docs), `9a679bb` (content rename + safe migrations + version 0.19.0),
  `6b6e292` (docs/skill/handoff content rename), plus final folder/release
  evidence docs commit.
- Full `npm run check` exit 0 (in renamed root after moving):
  `version:check` 0.19.0 matches package workspaces/Cargo/Tauri/package-lock
  names+versions/CHANGELOG and member Cargo inheritance; **136 UI tests / 14
  files** (httpBackend 11, layoutPreference 4, TagsDialog 3 incl. legacy
  localStorage migration tests), **74 core + 13 desktop + 17 server lib + 1
  server main + 3 doctests**; lint/typecheck/fmt/clippy clean. Build initial
  **99.60 KB gzip JS** (`index-DPxIVI1W.js`, raw 327.70 KB) + lazy
  **MoveTaskDialog 1.02 KB** (`MoveTaskDialog-5Gcog_el.js`, raw 2.15 KB) +
  **TagsDialog 3.16 KB** (`TagsDialog-DDNJeKqT.js`, raw 8.07 KB) / **7.52 KB
  CSS** (`index-DvCVP5RG.css`, raw 39.64 KB) / **0.50 KB HTML** (raw 0.99 KB);
  ~0.40 KB initial JS headroom.
- Portable release: `release/Ularis/Ularis.exe` **16,789,504 bytes**,
  FileVersion/ProductVersion **0.19.0**, ProductName/FileDescription `Ularis`,
  SHA-256 `b91f6e39b4fe6cdaf14228b219f23493993d914ac6723b2015bc6841998b2582`;
  `SHA256SUMS.txt` 14 files verified 14/14; README documents version,
  integrity, deferred hardware, and legacy-Tabular upgrade copy; Desktop
  `Ularis.lnk` -> `C:\Users\znott\Desktop\Ularis\release\Ularis\Ularis.exe`;
  legacy `Tabular.lnk` removed; only `release/Ularis` remains.
- NSIS installer: `target/release/bundle/nsis/Ularis_0.19.0_x64-setup.exe`
  **4,604,548 bytes**, SHA-256
  `ec5b1e8c4de855e458e43fedc8354b1e4cc40b0431f944d058015b86969f84a5`
  (unsigned; clean-profile install/upgrade/uninstall not performed).
- Runtime: rebuilt release server health returned
  `{"status":"ok","service":"ularis-server","version":"0.19.0","authRequired":true}`;
  seeded Tauri app via CDP showed title `Ularis — daily consistency tracker`,
  brand `Ularis`, Large 1164x444 panel open and Compact 844x328 panel hidden,
  seeded Exercise 83% 40/48 + Read 10 pages 69% 20/29 cards, adaptive levels
  4/3/2/1/1, mobile 360px docWidth=360; hosted PWA service worker active/
  controlling, offline unreachable screen, back online mounted. Legacy
  migration verified by launching with empty legacy
  `%APPDATA%\com.tabular.desktop\tabular.db` and new folder absent -> new
  `%APPDATA%\com.ularis.desktop\ularis.db` 61,440 bytes, legacy untouched.
  Final clean release launched from `C:\Users\znott\Desktop\Ularis` as **PID
  23000**, window title `Ularis`, responding True, clean empty schema-v4 DB
  61,440 bytes (no sync settings/phone token/tag base).
- Repo folder: `C:\Users\znott\Desktop\Tabular` removed; active repo/session at
  `C:\Users\znott\Desktop\Ularis`; git status clean after final docs commit.

## Limits / remaining pre-release work

- Linux `.deb`/AppImage not built; GitHub Actions `ci.yml`/`release.yml` not run
  (no remote yet); `cargo audit` not run locally; NSIS installer unsigned and
  clean-profile install/upgrade/uninstall not executed.
- Formal trademark/domain/store/social checks for Ularis not performed; `.com`
  and GitHub handle taken (preliminary `ularis.app`/`ularis.io` or
  `getularis.com`/`ularisapp.com`); additional derived candidates Tularion,
  Ularisio, Ularion, Ularity recorded if owner wants another option.
- Legacy data migration copies rather than moves; users may delete the old
  `com.tabular.desktop` folder manually later. Server legacy `TABULAR_*`/
  `tabular.db` fallbacks are transitional and should be removed in a future
  release once deployments are updated.
- M4.5 physical hardware remainder remains deferred until owner funds are
  available (recommended NTAG213/215 NFC + printed QR labels, USB 2D QR/NFC
  keyboard-wedge station helper, optional in-app NFC write, physical tests).
