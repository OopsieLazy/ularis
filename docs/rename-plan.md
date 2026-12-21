# Rename plan: Tabular (working name) -> Ularis

- **Date:** 2026-12-21
- **Status:** Planned, **not executed**. The app, packages, crates, binaries,
  identifiers, data folder, release folder, and docs still use "Tabular".
  Owner selected **Ularis** (derived from "Tabularis"); see
  `docs/name-research.md` for name evidence and additional Ularis-derived
  suggestions (Tularion, Ularisio, Ularion, Ularity).
- **Why staged:** the rename touches Rust crates/binary, npm workspaces, Tauri
  identifier/data folder, localStorage keys, server env vars/default DB,
  packaging/release scripts, CI workflows, deploy templates, tests, docs,
  screenshots, and the repository folder itself. Each step below is a small,
  reviewable commit that leaves `npm run check` green.

## Decisions needed before executing

| # | Decision | Options | Recommendation |
| --- | --- | --- | --- |
| 1 | Tauri identifier + local data folder | (a) Keep `com.tabular.desktop` (zero data-path change); (b) change to `com.ularis.desktop` (clean public ID) with no migration; (c) change to `com.ularis.desktop` **and copy legacy data on first launch** from `%APPDATA%\com.tabular.desktop` / `~/.local/share/com.tabular.desktop` if the new DB is absent (leave legacy folder untouched) | **(c)** if this is the public v1 identity: clean identifier plus a small one-time copy of `tabular.db`, `sync-settings.json`, and `phone-host-token.txt` from the sibling legacy app-data folder when present. **(a)** is also acceptable if you want zero migration code; note the public bundle ID would still say `tabular`. |
| 2 | Server env vars + default DB filename | (a) Rename `TABULAR_BIND`/`TABULAR_DB_PATH`/`TABULAR_WEB_DIR`/`TABULAR_AUTH_TOKEN` -> `ULARIS_*`, default DB `tabular.db` -> `ularis.db`, clean break documented; (b) same rename but read legacy env vars / existing `tabular.db` as fallback with a warning | **(b)** if any server config/DB already exists; **(a)** is fine if this is pre-deployment and you accept updating docs/units. Either way update `deploy/` templates and `docs/hosting.md`. |
| 3 | localStorage keys | `tabular.authToken`, `tabular.layout`, `tabular.tagBaseUrl` -> `ularis.*` | **Rename with one-time read/fallback migration** (read old key when new key absent, write new key). Tiny code, preserves saved token/layout/tag URL base. |
| 4 | Repository root folder | `C:\Users\znott\Desktop\Tabular` -> `C:\Users\znott\Desktop\Ularis` | Do this **last**, after content commits: stop running app (currently PID 33560), rename from the parent Desktop folder, update the OpenCode session directory / reopen in the new path, rebuild `release/Ularis`, update Desktop shortcut. Can also be done manually by owner while workspace is closed. |
| 5 | Historical docs/ADRs/reviews | Bulk replace every historical "Tabular" vs rename current-state docs and keep dated historical records as history with a rename note | **Rename all current-state docs/commands/links; keep historical dated review/ADR/roadmap log entries as historical record** (optionally add one top rename note in README/HANDOFF/CHANGELOG). Avoid rewriting git history. |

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

### Verification checklist for the rename

- [ ] `npm run version:check` passes for 0.19.0 (package names/versions, Cargo
      names, Tauri config, lockfiles, CHANGELOG).
- [ ] `npm run check` exits 0 (same test counts or documented updates; lint/
      typecheck/fmt/clippy clean; JS gzip budgets met).
- [ ] `git grep -in tabular` shows only intentional historical docs/log entries
      and compatibility code/legacy path references.
- [ ] No build output, DB, secrets, or `release/` committed; `git status` clean.
- [ ] Portable folder `release/Ularis/` contains `Ularis.exe`, `web/`, README
      version/integrity/hardware notes, `Create Desktop Shortcut.cmd`,
      `SHA256SUMS.txt` (all lines verified); Desktop `Ularis.lnk` points at it.
- [ ] NSIS `Ularis_0.19.0_x64-setup.exe` builds (unsigned; clean-profile
      install/upgrade/uninstall still explicitly pending if not performed).
- [ ] Real clean-DB launch from new app-data path works; desktop data migration
      (if chosen) copies legacy DB/settings/token and leaves legacy folder
      untouched; localStorage fallback keeps token/layout/tag URL if chosen;
      server env/DB legacy fallback (if chosen) tested; Phone host/embedded PWA
      assets load; `npm run host:pwa` works under new binary name.
- [ ] Linux `.deb`/AppImage + GitHub workflows still unverified locally unless
      actually run on GitHub; record honestly.

## Rollback

- Keep rename commits separate (`rust`, `ui`, `packaging/CI`, `docs`, final
  folder/release ops) so they can be reverted independently if a blocker
  appears.
- Because the owner data migration copies rather than moves legacy files, the
  old `com.tabular.desktop` folder and old `tabular.db` remain available for
  recovery.
- Do not rewrite git history; the root folder rename is outside git and can be
  reversed from the Desktop parent folder once the app is closed.
