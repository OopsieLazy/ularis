# Rename plan: Tabular (working name) -> Ularis

- **Date:** 2026-12-21
- **Status:** **Executed (v0.19.0, 2026-12-21)** with owner choices **safe
  migration** and **root-folder rename after content commits**. All content,
  docs/skill, repository directory, release artifacts, checksums, screenshots,
  and runtime/legacy-migration verification are complete; see the execution
  record and checked verification checklist below and
  `docs/HANDOFF.md`/`docs/reviews/2026-12-21-tabular-to-ularis-rename-review.md`.
  Original plan text is retained for audit/reference.
  Owner selected **Ularis** (derived from "Tabularis"); see
  `docs/name-research.md` for name evidence and additional Ularis-derived
  suggestions (Tularion, Ularisio, Ularion, Ularity).
- **Why staged:** the rename touches Rust crates/binary, npm workspaces, Tauri
  identifier/data folder, localStorage keys, server env vars/default DB,
  packaging/release scripts, CI workflows, deploy templates, tests, docs,
  screenshots, and the repository folder itself. Each step below is a small,
  reviewable commit that leaves `npm run check` green.

## Decisions needed before executing

| # | Decision | Resolved choice / implementation |
| --- | --- | --- |
| 1 | Tauri identifier + local data folder | **Safe migration (c):** identifier `com.ularis.desktop`; desktop `migrate_legacy_app_data` copies legacy `%APPDATA%\com.tabular.desktop` / `~/.local/share/com.tabular.desktop` `tabular.db`, `sync-settings.json`, and `phone-host-token.txt` once when new `ularis.db` is absent, never overwrites an existing new DB, leaves legacy folder untouched; desktop unit test added. |
| 2 | Server env vars + default DB filename | **Rename + fallback (b):** `ULARIS_BIND`/`ULARIS_DB_PATH`/`ULARIS_WEB_DIR`/`ULARIS_AUTH_TOKEN` and `ularis.db` preferred; legacy `TABULAR_*` vars read when new vars unset (deprecation note), existing working-directory `tabular.db` used if `ularis.db` absent, explicit env path wins; unit test added; `npm run host:pwa` accepts legacy env vars and copies legacy desktop DB/token/settings once. Deploy/docs updated to new names. |
| 3 | localStorage keys | **Rename + one-time fallback:** `ularis.authToken`, `ularis.layout`, `ularis.tagBaseUrl`; each reads/migrates the former `tabular.*` key when new absent (helpers/tests added). |
| 4 | Repository root folder | **Done 2026-12-21:** stopped old release app PID 33560, moved repo contents to `C:\Users\znott\Desktop\Ularis`, removed old `Tabular` folder, moved session (`opencode.session.move`), rebuilt `release/Ularis` + NSIS `Ularis_0.19.0_x64-setup.exe`, verified `Ularis.lnk` and removed old `Tabular.lnk`, verified legacy data copy/checksums/clean launch, recorded evidence in HANDOFF/review. |
| 5 | Historical docs/ADRs/reviews | **Current-state docs/commands/links renamed to Ularis; historical docs/reviews/roadmap log wording also mechanically rebranded except `docs/name-research.md`/`docs/rename-plan.md` which preserve Tabular/Tabularis research facts; git history preserves original commits/messages. `CHANGELOG.md` notes "formerly developed under working name Tabular".** |

## Inventory (from planning grep, 2026-12-21)

`git grep -il tabular` matched ~80 tracked files outside historical docs/logs,
with ~278 occurrences in code/config/tests; plus directory names, assets, and
local/git-ignored paths.

### Directories / filenames

- Repo root: `Tabular` -> `Ularis` (last step, outside git content).
- Skill folder: `.opencode/skills/verify-tabular/` -> `.opencode/skills/verify-ularis/`
  (update `docs/skills.md`, HANDOFF, README/skill references).
- Deploy template: `deploy/nginx-tabular.conf.example` ->
  `deploy/nginx-ularis.conf.example` (update Caddy/nginx examples and hosting
  docs `/tabular/` -> `/ularis/` example paths).
- Portable release folder: `release/Tabular/` -> `release/Ularis/` and
  `Tabular.exe`/`Tabular` -> `Ularis.exe`/`Ularis` (git-ignored; rebuild).
- Release artifacts/CI names: `tabular-<version>-windows-x64-portable.zip`,
  `tabular-<version>-windows-x64-setup.exe` -> `ularis-*`;
  `Tabular_<version>_x64-setup.exe` -> `Ularis_<version>_x64-setup.exe`.
- Screenshots `docs/assets/*.png` show the header brand "Tabular" and will need
  recapture after the UI string rename.

### Packages / crates / binaries

- Root `package.json` name `tabular` -> `ularis` (and package-lock root).
- npm workspaces `@tabular/ui` -> `@ularis/ui`, `@tabular/desktop` ->
  `@ularis/desktop` (package manifests, package-lock, scripts).
- Cargo workspace members: `tabular-core` -> `ularis-core`, `tabular-server` ->
  `ularis-server`, `tabular-desktop` -> `ularis-desktop`; desktop lib
  `tabular_desktop_lib` -> `ularis_desktop_lib`; `Cargo.toml`/`Cargo.lock`/
  imports/tests/examples.
- Desktop binary `tabular-desktop(.exe)` -> `ularis-desktop(.exe)`;
  `scripts/package-windows-portable.mjs` built-binary path + copy name/shortcut
  constants; release workflow path references.
- Server service/health identity `tabular-server` -> `ularis-server` (update
  server tests/docs examples); package scripts still build workspace binaries
  via `-p ularis-server`.
- Temp test dir prefixes `tabular-phone-host-*`, `tabular-sync-*` -> `ularis-*`.

### Tauri / app identity / UI strings

- `apps/desktop/src-tauri/tauri.conf.json`: `productName`, `identifier`
  (decision #1), window `title`, descriptions, bundle metadata.
- `apps/ui/index.html`: apple title, meta description, `<title>`; manifest
  `name`/`short_name`; `public/offline.html`; `public/sw.js` comment/name;
  `public/favicon.svg` comment; desktop `lib.rs`/`sync.rs`/`tags.rs` log prefix
  `[tabular]` -> `[ularis]` and user-facing error strings; server messages;
  tests asserting these strings.
- Export/download filenames and generated content:
  `tabular-task-*`, `tabular-day-*`, `tabular-year-*`,
  `tabular-day-tags.html` -> `ularis-*` (update builders/tests/review docs);
  printable label/export titles and `docs` examples.
- LocalStorage keys: `tabular.authToken`, `tabular.layout`, `tabular.tagBaseUrl`
  -> `ularis.*` (with compatibility read fallback per decision #3).
- Phone/tag URL examples in tests/docs (`https://apps.example.com/tabular/`)
  -> `/ularis/` example paths; actual owner deployment paths remain an ops
  choice.
- Release/versioning: bump to **0.19.0** for the rename release in root
  `package.json`, workspaces, Cargo, Tauri, package-lock/Cargo.lock, and
  `CHANGELOG.md`; `scripts/check-version.mjs` checks names? (currently checks
  versions only — verify package-lock names match package.json after rename).

### Server / deploy / data

- Server config env vars `TABULAR_*` (decision #2), default DB filename, docs
  examples (`docs/hosting.md`, `deploy/`), systemd/Task Scheduler sample names,
  health service string.
- Desktop data paths in docs/help: `%APPDATA%\com.tabular.desktop\tabular.db`
  and `~/.local/share/com.tabular.desktop/tabular.db` (decision #1).
- Portable README/Desktop shortcut helper: title/version, `Ularis.lnk`,
  `Create Desktop Shortcut.cmd`; remove/update old `Tabular.lnk` when moving
  via package script/owner action.
- Sync settings/phone token filenames (`sync-settings.json`,
  `phone-host-token.txt`) can stay as-is inside the app-data folder; only the
  folder/identifier changes (legacy copy per decision #1 if chosen).

### Docs / skills / CI

- README, ARCHITECTURE, UX, development, hosting, release, name-research,
  rename-plan, HANDOFF, roadmap, CHANGELOG, `deepseek.md` brand mentions.
- `.opencode/skills/verify-ularis/SKILL.md` (path/commands/expected artifact
  names/counts); `docs/skills.md` entry.
- `.github/workflows/ci.yml` + `release.yml` titles/paths/artifact/checksum
  names; VS Code/task config if any tracked references exist.
- Historical ADR/review/roadmap approval-log entries: keep dated historical
  wording, add a rename note where useful; do not rewrite past commits.

## Staged execution plan

1. **Rust core/server/desktop rename commit** — rename Cargo package/lib names
   and imports (`tabular-*` -> `ularis-*`, `tabular_desktop_lib` ->
   `ularis_desktop_lib`), log prefixes `[tabular]` -> `[ularis]`, user-facing
   core/server/desktop error/health strings, env/default DB rename decision +
   compatibility tests (if chosen), temp test prefixes; update `Cargo.toml`/
   `Cargo.lock`, main/lib references, and any tests. Run `cargo fmt --check`,
   `cargo clippy --workspace --all-targets -- -D warnings`,
   `cargo test --workspace`. Note: workspace package rename may require updating
   root package scripts/`scripts/host-pwa.mjs` in this or the next commit so
   cargo invocations target `ularis-server`.

2. **UI/PWA rebrand commit** — rename npm workspace package names, Tauri title/
   productName/descriptions (and chosen identifier + legacy data copy), UI/PWA
   brand strings (`Ularis`), manifest/offline/SW/favicon comments, export and
   tags-sheet filenames/labels, localStorage keys with legacy fallback, sync/
   tag error strings, tests updated for all new copy/filenames. Update
   `index.html`, `App.tsx`/components/tests, `export` builders/tests, styles
   comments. Run UI lint/typecheck/test/build; verify bundle gzip stays
   ≤100 KB JS / ≤20 KB CSS (expected unchanged size; UI strings only).

3. **Packaging/version/CI/deploy commit** — bump version to `0.19.0` +
   `CHANGELOG.md` section; update `scripts/package-windows-portable.mjs`
   (`Ularis` folder/exe/shortcut/README/SHA256SUMS), `scripts/host-pwa.mjs`,
   `scripts/check-version.mjs` if name checks added; update
   `.github/workflows/*.yml` artifact names; rename
   `deploy/nginx-tabular.conf.example` -> `nginx-ularis.conf.example` and
   update deploy samples/env examples; update `package.json`/lockfiles; run
   `npm run version:check` + full `npm run check`.

4. **Docs/skills/screenshots/handoff commit** — rewrite current docs/README/
   ARCHITECTURE/UX/development/hosting/release/name-research/rename-plan/
   HANDOFF/roadmap current-state text to Ularis (including paths `/ularis/`,
   `%APPDATA%\com.ularis.desktop\ularis.db`, `ULARIS_*` env vars, `verify-ularis`
   skill path); add a rename note for historical "Tabular" working-name
   references; update `docs/skills.md`; rebuild release app and recapture
   Large/Compact/Tasks/phone/token-gate screenshots with the new brand;
   review completes; update HANDOFF next steps/PID/hashes.

5. **Final local directory/artifact refactor (after owner confirms) —**
   stop running app PID 33560; rename `C:\Users\znott\Desktop\Tabular` ->
   `C:\Users\znott\Desktop\Ularis` from the parent directory (or owner renames
   while closed); move OpenCode session (`opencode.session.move`/reopen) to the
   new directory; rebuild `npm run package:windows` (new
   `release/Ularis/Ularis.exe` + `SHA256SUMS.txt` + `Create Desktop Shortcut.cmd`),
   rebuild `npm run package:windows:installer`
   (`Ularis_0.19.0_x64-setup.exe`); update/remove old Desktop `Tabular.lnk` and
   create `Ularis.lnk`; clean launch from new app-data folder (verify legacy DB
   copy if decision #1(c)); verify checksums, version metadata, FileVersion/
   ProductVersion 0.19.0, and zero console errors; record final evidence in
   HANDOFF. `release/`, `target/`, `dist/`, databases, and secrets remain
   git-ignored/uncommitted.

### Execution record (2026-12-21)

- Commits: `6e30050` (owner name decision/derived candidates/plan docs),
  `9a679bb` (content rename + safe migrations + version 0.19.0), `6b6e292`
  (docs/skill content rename), final evidence docs commit.
- Review: `docs/reviews/2026-12-21-tabular-to-ularis-rename-review.md`.
- Final release: `release/Ularis/Ularis.exe` 16,789,504 bytes,
  FileVersion/ProductVersion 0.19.0, SHA-256
  `b91f6e39b4fe6cdaf14228b219f23493993d914ac6723b2015bc6841998b2582`;
  `SHA256SUMS.txt` 14/14 verified; README includes legacy-upgrade copy notes;
  `Ularis.lnk` verified / old `Tabular.lnk` removed; only `release/Ularis`
  remains. NSIS `Ularis_0.19.0_x64-setup.exe` 4,604,548 bytes, SHA-256
  `ec5b1e8c4de855e458e43fedc8354b1e4cc40b0431f944d058015b86969f84a5`
  (unsigned; install/upgrade/uninstall not executed).
- Runtime: release server health `service:"ularis-server", version:"0.19.0",
  authRequired:true`; seeded Tauri CDP Large 1164x444 panel open + Compact
  844x328 panel hidden, title `Ularis — daily consistency tracker`, brand
  Ularis; hosted m3-visual service worker active/controls/offline unreachable/
  back online + adaptive levels/cards/mobile docWidth=360; all 7 docs assets
  recaptured with Ularis brand (today-panel 1164x444, compact-heatmap 844x328,
  hosted 1140x459, phone 360x780). Legacy migration runtime: new
  `com.ularis.desktop/ularis.db` 61,440 bytes copied from legacy empty
  `com.tabular.desktop/tabular.db`; legacy folder untouched. Final clean
  release launched from `C:\Users\znott\Desktop\Ularis` as **PID 23000**, title
  Ularis, responding True, empty schema-v4 DB 61,440 bytes (no sync settings/
  phone token/tag base). Repo folder `Desktop\Tabular` removed; session/repo at
  `Desktop\Ularis`; git history preserved (original commit messages keep old
  working name).

### Verification checklist for the rename

- [x] `npm run version:check` passes for 0.19.0 (package names/versions, Cargo
      names, Tauri config, lockfiles, CHANGELOG).
- [x] `npm run check` exits 0 (136 UI/14 files + 74 core + 13 desktop + 17
      server lib + 1 server main + 3 doctests; lint/typecheck/fmt/clippy clean;
      initial JS 99.60 KB gzip / CSS 7.52 KB gzip, ~0.40 KB headroom).
- [x] `git grep -in tabular` shows only intentional legacy compatibility
      paths/keys/env names, old-name research/history docs, and git history.
- [x] No build output, DB, secrets, or `release/` committed; `git status` clean
      after final docs commit.
- [x] Portable folder `release/Ularis/` contains `Ularis.exe`, `web/`, README
      version/integrity/hardware/legacy notes, `Create Desktop Shortcut.cmd`,
      `SHA256SUMS.txt` (all 14 lines verified); Desktop `Ularis.lnk` points at it.
- [x] NSIS `Ularis_0.19.0_x64-setup.exe` builds (unsigned; clean-profile
      install/upgrade/uninstall still explicitly pending — NOT performed).
- [x] Real clean-DB launch from new app-data path works; desktop migration
      copies legacy DB/settings/token and leaves legacy folder untouched;
      localStorage fallback keeps token/layout/tag URL (unit tests); server
      env/DB legacy fallback tested (unit + runtime health); Phone host/embedded
      PWA assets verified loading previously; `host:pwa` script updated with
      legacy env/data copy (not separately rerun after rename).
- [ ] Linux `.deb`/AppImage + GitHub workflows + `cargo audit` still unverified
      locally (not run on GitHub yet); formal Ularis trademark/domain/store
      clearance + license pending — recorded honestly in HANDOFF/review.

## Rollback

- Keep rename commits separate (`rust`, `ui`, `packaging/CI`, `docs`, final
  folder/release ops) so they can be reverted independently if a blocker
  appears.
- Because the owner data migration copies rather than moves legacy files, the
  old `com.tabular.desktop` folder and old `tabular.db` remain available for
  recovery.
- Do not rewrite git history; the root folder rename is outside git and can be
  reversed from the Desktop parent folder once the app is closed.
