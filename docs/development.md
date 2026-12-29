# Development guide

A beginner-friendly handbook for running, changing, and verifying Ularis.
Everything here is runnable from the repository root.

## 1. Toolchain

| Tool | Minimum | Verified with (2026-12-25) |
| --- | --- | --- |
| Node.js | 22.12 (Node 22 LTS; Vite 8 Node 22 requirement) | **22.24.0** (pinned in `.nvmrc`/`.node-version`) |
| npm | 10 | **10.9.9** (bundled with Node 22.24.0) |
| Rust / Cargo | 1.92 (Tauri 2.13 + rusqlite 0.44 MSRV) | 1.100.1 |
| Git | any recent | 2.45.1 |

Use **Node 22 LTS**: `package.json` `engines.node` requires `>=22.12.0`, and
`.nvmrc` / `.node-version` pin the verified **22.24.0** release. With nvm or
nvm-windows run `nvm install 22.24.0` then `nvm use 22.24.0` (or `nvm install`
/ `nvm use` in the repo directory); fnm/asdf/mise can read `.node-version`.
Node 20 reached end-of-life in April 2026 and is no longer supported.

Platform prerequisites:

- **Windows:** Visual Studio 2022 Build Tools with the "Desktop development with
  C++" workload, plus WebView2 Runtime (preinstalled on current Windows 10/11).
  Icons generation and packaging use the Tauri CLI in `apps/desktop`.
- **Linux (desktop + server):** Tauri's Debian/Ubuntu packages, e.g.
  `libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev
  libayatana-appindicator3-dev librsvg2-dev libgtk-3-dev`. The server alone only
  needs a Rust toolchain and a C compiler for bundled SQLite.
- No Docker, database server, or global Tauri CLI is required; all tools are
  dev dependencies or Cargo dependencies.

## 2. First-time setup

```bash
git clone <repo-url> ularis
cd ularis
nvm use              # reads .nvmrc (22.24.0); install it first if needed
npm ci               # clean install from package-lock (UI + Tauri CLI + workspaces)
```

`npm ci` creates `node_modules/` from the committed `package-lock.json` (248
packages, 0 vulnerabilities at v1.1.0). `cargo` downloads Rust crates on the first check/build.

## 3. Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev:ui` | Vite dev server at <http://localhost:1420> — plain browser uses the in-memory demo backend (**"Demo · not saved"**); append `?local=1` to test the real IndexedDB browser-local backend |
| `npm run dev:desktop` | Runs Tauri dev: starts Vite, builds/launches the native window |
| `npm run build:ui` | Type-checks (`tsc -b`) and builds `apps/ui/dist` |
| `npm run build:hub` | Builds the UI and assembles `hub/dist/` (hub at `/`, Ularis at `/ularis/`; requires Node 22 LTS) |
| `npm run preview:hub` | Serve built `hub/dist/` at `http://127.0.0.1:4184/` (loopback only) |
| `npm run check:hub` | Structural checks on built `hub/dist` (links/assets/canonical/no scripts/remote assets/donation state) |
| `npm run preview:ui` | Serves the built UI with Vite preview (static/browser-local mode with no server: open `/?local=1` or click **Use this browser only**) |
| `npm run build:desktop` | Full Tauri build including installers |
| `npm run package:windows` | Release portable folder `release/Ularis/` (+ `SHA256SUMS.txt`, Desktop shortcut) |
| `npm run package:windows:installer` | NSIS installer under `target/release/bundle/nsis/` |
| `npm run package:linux` | Linux `.deb`/AppImage bundles (Linux host/WSL) |
| `npm run clean:debug` | Trim `target/debug`, release build caches, PDBs, old `tabular-*` files; keeps `release/`, release executables, and NSIS bundle (`-- --dry-run` preview) |
| `npm run version:check` | Verify single-source version across manifests/Cargo/Cargo.lock/Tauri/lockfile/CHANGELOG |
| `npm run version:bump -- <version>` | Update all version manifests/locks/Cargo/Tauri and prepend a CHANGELOG heading (`--date`, `--dry-run` supported); fill notes then run checks |
| `npm run check:bundle` | After `build:ui`, fail if entry JS >100 KB or CSS >20 KB gzip (uses built `dist/index.html`) |
| `npm run audit:deps` | npm production audit + RustSec `cargo audit` if installed (prints install guidance otherwise) |
| `npm run release:verify` | Verify portable SHA-256 manifest/README/exe version/shortcut + NSIS (+Linux manifest if present); `--allow-missing-installer`, `--require-linux` options |
| `npm run server` | Builds and starts Axum server on `127.0.0.1:4173` (debug) serving `apps/ui/dist` |
| `npm run server:release` | Same server, optimized release binary |
| `npm run lint` / `typecheck` / `test:ui` | Individual UI checks |
| `npm run check:ui` | Lint, typecheck, tests, production build, then `check:bundle` gzip budget check |
| `npm run check:rust` | `cargo fmt --check` → clippy `-D warnings` → tests |
| `npm run check` | Version check + UI checks + hub build/check + Rust checks (the full gate) |

### Fast desktop build without installers (verified in M0–M2)

```bash
npm run tauri --workspace @ularis/desktop -- build --debug --no-bundle
# Binary: target/debug/ularis-desktop.exe (Windows) / target/debug/ularis-desktop (Linux)
```

This runs the UI production build, embeds `apps/ui/dist`, compiles the Tauri
shell, and writes the executable without invoking installer tooling.

### Disk cleanup / debug files

Rust/Tauri builds are large. Each `target/debug` tree and repeated hashed
`target/release/build` build-script cache can accumulate many GB (on
2026-12-22 `target/` reached ~42.4 GB). Remove safe build/debug artifacts
without deleting deliverables:

```bash
npm run clean:debug -- --dry-run   # show what would be removed and reclaimable size
npm run clean:debug                # trims target/debug, target/release/build, *.pdb, stale tabular-* files
```

It preserves `release/` (portable app, Linux packages), top-level release
executables, `target/release/bundle/` (NSIS installer), source, docs, and
`node_modules/`. Run it after heavy builds or when disk usage grows; the next
Rust build will recompile dependencies. If a WSL Linux distro is only installed
for Linux packages, remove it afterward (`wsl --unregister Ubuntu`) to reclaim
the VM disk image too.

### Backup/sync schema changes

Before changing fields covered by `SyncSnapshot` (tasks/notes/routines/day tags),
follow [`docs/backup-compatibility.md`](backup-compatibility.md). The checked-in
fixtures `crates/core/tests/fixtures/backup-v4.json`, `backup-v5.json`,
`backup-v6.json`, `backup-v7.json`, and `backup-v8.json` are exercised by
`crates/core/tests/backup_compat.rs`; a schema bump must add explicit
conversion or rejection tests (v7→v8 defaults v8 scheduling metadata; v6→v8
adds empty projects/dependencies + null/false task project fields; v5→v8 also
routine `endDate` null; v4→v8 also `waitingOn` empty) and
preserve old-backup guidance rather than silently changing old fixtures.

### Server smoke test (M3 API + PWA)

```powershell
# Terminal: build the UI once, then start the server on loopback (no token needed for local-only)
npm run build:ui
npm run server
```

```bash
# Another terminal
curl http://127.0.0.1:4173/api/v1/health
# {"status":"ok","service":"ularis-server","version":"0.20.0","authRequired":false}
curl -I http://127.0.0.1:4173/            # 200 HTML + CSP/nosniff/referrer/frame headers
curl -I http://127.0.0.1:4173/manifest.webmanifest
curl -I http://127.0.0.1:4173/sw.js
curl http://127.0.0.1:4173/api/v1/nope
# {"code":"notFound","message":"That API route does not exist."} with HTTP 404
curl 'http://127.0.0.1:4173/api/v1/days?year=2026'
# []
```

To smoke auth locally, set `ULARIS_AUTH_TOKEN` (≥16 chars) in the server
environment before starting; `health` then reports `"authRequired":true`, an
unauthenticated `GET /api/v1/tasks?date=2026-12-18` returns 401 JSON
`{"code":"unauthorized",...}`, and the same request with header
`Authorization: Bearer <token>` returns 200 `[]`. Browser/PWA smoke:
`http://127.0.0.1:4173/` (or localhost) shows the token gate; production build
is required for service-worker/offline test (`npm run dev:ui` is the badged
in-memory demo). For LAN/phone HTTPS, reverse proxy/VPN, systemd/Task Scheduler,
backups and install steps see [`hosting.md`](hosting.md).

On Windows PowerShell use `Invoke-WebRequest -UseBasicParsing <url>` or
`Invoke-RestMethod` with `-Headers @{ Authorization = 'Bearer <token>' }`.

Server environment variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `ULARIS_BIND` | `127.0.0.1:4173` | Listen address. Loopback can run without a token; **non-loopback refuses to start without `ULARIS_AUTH_TOKEN`**. |
| `ULARIS_DB_PATH` | `ularis.db` (in current working directory) | SQLite file to open/create and migrate at startup. |
| `ULARIS_WEB_DIR` | `apps/ui/dist` (relative to current working directory) | Built UI/PWA folder to serve. |
| `ULARIS_BACKUP_DIR` | unset (disabled) | Folder for automatic scheduled server JSON backups (v0.29.0); created if missing, keep it private. |
| `ULARIS_BACKUP_INTERVAL_HOURS` | `24` | Hours between server backups (whole 1-168; invalid fails startup exit 2). |
| `ULARIS_BACKUP_KEEP` | `7` | Newest canonical automatic server backups kept (whole 1-365); manual/unrelated files untouched. |
| `ULARIS_AUTH_TOKEN` | unset | Shared bearer token (trimmed ≥16 chars required when set; required for non-loopback bind). Rotate by changing and restarting; browsers re-prompt. |
| `RUST_LOG` | `info` | Tracing filter, e.g. `ularis_server=debug`. |

**Legacy working-name compatibility (v0.19.0):** when a new `ULARIS_*` variable
is unset/blank the server still reads the former `TABULAR_BIND`,
`TABULAR_DB_PATH`, `TABULAR_WEB_DIR`, and `TABULAR_AUTH_TOKEN` (logging a
deprecation note). With no explicit DB env path, the default is `ularis.db`
unless that file is absent and a legacy working-directory `tabular.db` exists,
in which case the server keeps using `tabular.db` (explicit env path always
wins). `npm run host:pwa` accepts the same legacy env vars and copies a legacy
desktop `tabular.db`/token/settings once into `com.ularis.desktop`.

> Running the server from outside the repo root without setting
> `ULARIS_WEB_DIR` / `ULARIS_DB_PATH` will serve 404s or create `ularis.db`
> wherever you launched it. Set both variables explicitly for services.
> Reverse proxies must preserve the original `Host` header (standard nginx/Caddy
> defaults) so the API's same-origin Origin/Host guard keeps accepting browser
> mutations.

## 4. Where data lives

- **Desktop app:** `ularis.db` inside the per-app data directory for
  `com.ularis.desktop`:
  - Windows: `%APPDATA%\com.ularis.desktop\ularis.db`
  - Linux: `~/.local/share/com.ularis.desktop/ularis.db`
  - **Automatic rolling backups (desktop, v0.25.0):** on each launch Ularis
    writes/refreshes `<app data>/backups/ularis-auto-YYYY-MM-DD.json` (plain
    JSON `SyncSnapshot` schema v5 (v4 copies still restore/upgrade), private
    0600 perms on Unix) and keeps the newest **7 daily** auto files. Only `ularis-auto-YYYY-MM-DD.json` names are
    pruned; manual backups/unrelated files are untouched. Settings -> Backup
    shows the folder/latest date/retained count; select a file from that folder
    to restore. These files contain personal tasks/notes (not encrypted, no
    tokens/settings), so keep them private and include manual downloads for
    off-machine backups.
  - **Legacy upgrade:** on first launch, if `ularis.db` is absent and the old
    working-name folder (`%APPDATA%\com.tabular.desktop\tabular.db` or
    `~/.local/share/com.tabular.desktop/tabular.db`) exists, Ularis copies the
    DB plus `sync-settings.json` and `phone-host-token.txt` into the new folder
    without modifying/deleting the old folder; an existing new DB is never
    overwritten.
  - Optional desktop sync settings/token live beside it in
    `sync-settings.json` (local-only, Unix mode 600; not synced; delete/resave
    in the Sync dialog to rotate a token). Phone host token lives in
    `phone-host-token.txt` (same private creation permissions); new tokens are
    v1.3.0 7-word passphrases from `passphrase.rs`, legacy tokens are kept until
    **New passphrase** in the Phone access dialog rotates them.
  - Physical day-tag mappings live in the DB `day_tags` table (schema v5,
    migration 0004); desktop tag URL base is stored only in WebView2
    localStorage `ularis.tagBaseUrl` (legacy `tabular.tagBaseUrl` is migrated
    on read; not secret). Printable QR labels include only
    `{base}/?tag={uuid}` + label/date/ID, never task data/token.
- **Server:** wherever `ULARIS_DB_PATH` points (legacy `TABULAR_DB_PATH` / an
  existing working-directory `tabular.db` fallback as noted above).
- Neither file is committed (`*.db*` is ignored). Do not put test databases in
  the repository.

## 5. Verification expectations

Before claiming a code task is done, run `npm run check` (version check + UI
lint/typecheck/tests/build/bundle-budget + hub build/check + Rust fmt/clippy/
tests) and update `docs/HANDOFF.md`. Latest run (v1.1.0 desktop updater +
release workflow + accessibility hardening; on top of v1.0.0 project scheduling
upgrades + final tag, v0.42.0 Projects + focused timeline, v0.41.0
finite recurring tasks, v0.40.0 static app hub, v0.39.0 Node 22 toolchain,
v0.38.0 accessibility quick pass, v0.37.0 hosted offline cache, v0.36.0
Undo/empty polish, v0.35.0 simplification/lazy demo, v0.34.0 desktop Always on
top pin, v0.33.0 waiting-on metadata + schema v5, v0.32.0 Disability
accessibility pass, v0.31.0 browser-local static PWA, v0.30.0 performance/a11y
evidence, v0.29.0 server scheduled backups, v0.28.0 routine schedule editing,
v0.27.0 Tasks CSV, v0.26.0 maintenance hardening, v0.25.0 rolling backups,
v0.24.0 shortcuts, v0.23.0 JSON backup/restore, v0.22.0 task notes/lazy
exports, v0.21.0 share card, v0.20.0 MIT/NSIS/Linux; version `1.1.0`
single-source metadata incl. MIT/LICENSE and Cargo.lock checks; 2026-12-26):
**Node 22.24.0 / npm 10.9.9**, full `npm run check` exit 0 on Windows -
**224 UI tests** across 23 files, **94 core unit + 8 core backup-compat
integration + 14 desktop + 25 server lib + 1 server main** tests, **3
doctests**; `check:bundle` passes (entry JS **96.52 KB** / CSS **11.35 KB**
gzip by its zlib level-9 metric; Vite prints **97.60 KB** / 11.48 KB; 3.48 KB
check / 2.40 KB Vite JS headroom); hub build + `check:hub` PASS.

Additional evidence:

- **v1.1.0 Desktop updater + release automation + accessibility hardening (ADR
  0029):** `tauri-plugin-updater` 2.14.1 behind Rust `check_for_updates`/
  `install_update`, signed GitHub Releases `latest.json`, lazy `UpdateDialog`
  prompt/progress/portable notice/optional launch check, public
  `.github/workflows/release.yml` + `scripts/generate-updater-manifest.mjs`,
  optional `windows-signing.mjs`/PFX workflow + Authenticode verification;
  skip link, `aria-keyshortcuts`, modal background `inert`,
  `prefers-contrast: more` tokens, project/task focus returns, timeline hint,
  loading status, token-gate error description. Tests **224 UI/23** + same Rust
  counts; bundle **97.60 KB Vite / 96.52 KB check** JS (`index-Ca1dkXN0.js`,
  3.48 KB check headroom), CSS **11.48/11.35 KB** (`index-Dcs6Onju.css`),
  HTML 0.49 KB; `UpdateDialog-C58--u-1.js` 1.89 KB gzip; release WebView2 smoke
  (skip link/shortcuts/prefers-contrast/update dialog inert+focus+auto-check
  axe 0 21 + default axe 0 28, zero exceptions); Windows artifacts portable
  19,445,760 B SHA-256 `9b20fa9f...a770` / NSIS 7,137,942 B SHA-256
  `c04496c1...b8ad` with `Ularis_1.1.0_x64-setup.exe.sig`; unsigned;
  `release:verify` passed; schema remains v8. Review
  `docs/reviews/2026-12-26-v1.1.0-assistive-and-updater-review.md`; signing
  setup `docs/signing.md`.

- **v1.0.0 Project scheduling upgrades + final tag (ADR 0028):** owner-directed
  fix of v0.42 project limits: per-project working weekdays (default every day)
  + non-working dates, FS/SS/FF/SF dependencies with 0-3650 working-day lag,
  parent date auto-span + progress roll-up, critical path badges/arrows,
  baseline save/update/clear with timeline bars, lightweight assignee + flat
  cost/currency total, pointer drag move/resize + accessible table editor;
  migration 0008 + sync/backup **v8** with lossless v7/v6/v5/v4 upgrades +
  `backup-v8.json`; owner-accepted known issues in `docs/known-issues.md`.
  Tests **215 UI/22** + **94 core + 8 backup-compat + 14 desktop + 25 server lib
  + 1 server main + 3 doctests**; full `npm run check` exit 0 at 1.0.0; bundle
  **97.05 KB Vite / 95.95 KB check** JS (`index-C9kDLKge.js`, 4.04 KB
  headroom), CSS **11.17/11.04 KB** (`index-DjITTnNN.css`, 8.96 KB headroom),
  HTML 0.49 KB; browser smoke (settings/calendar/metadata/baseline/FS+lag/
  critical/pointer drag move+resize/parent auto-span axe 0 30, compact 844,
  360 mobile axe 0 31, local v8/offline axe 0 28, gate), release WebView2
  (Tauri commands + project settings/baseline/dependency/critical/schema-8
  backup axe 0 31, relaunch persisted) and hosted `ularis-server` 1.0.0
  (offline/reconnect axe 0 28/28, schema 8) all zero exceptions; artifacts
  portable **17,991,680 B** SHA-256 `c6b713b0...6463` (25/25), NSIS
  **6,787,602 B** SHA-256 `98ab94db...fd66`, `release:verify` pass,
  `clean:debug` freed **10.69 GB**, clean release PID **27684**; Linux
  v1.0.0 not rebuilt (accepted known issue; v0.24 manifest 2/2). Review
  `docs/reviews/2026-12-26-v1.0.0-project-scheduling-review.md`; ADR 0028;
  skills `project-scheduling` + `release-tag`.

- **v0.42.0 Projects + focused timeline (ADR 0027):** owner-directed projects/subtasks/milestones/finish-to-start dependencies + original accessible SVG timeline; migration 0007 `projects`/`project_dependencies` + task `project_id`/`parent_task_id`/`end_date`/`is_milestone`; lazy Projects tab and lazy Tasks consistency board (`ProjectsBoard` 7.00 KB, `ConsistencyBoard` 3.63 KB, shared `projectHelpers` 2.36 KB gzip); task table editor + timeline bars/milestones/dependency arrows/Today line/Week-Month zoom; parent roll-up, duplicate/cycle rejection, forward push; sync/backup **v7** with lossless v6/v5/v4 upgrades + `backup-v7.json`. Tests **209 UI/22** + **87 core + 7 backup-compat + 14 desktop + 25 server lib + 1 server main + 3 doctests**; full `npm run check` exit 0 at 0.42.0; bundle **96.83 KB Vite / 95.72 KB check** (`index-CpJQwUcH.js`, 4.28 KB headroom), CSS **10.54/10.43 KB** (`index-pvD9uEzm.css`, 9.57 KB headroom), HTML 0.49 KB; browser smoke (demo project flow axe 0 30, compact 844 three tabs fit, 360 mobile axe 0 31, local v7/offline, gate), release WebView2 smoke (Tauri project commands + lazy chunk, project axe 0 29, Today Project badge, relaunch persisted) and hosted `ularis-server` 0.42.0 smoke (offline/reconnect axe 0 28/28, schema 7) all zero exceptions; artifacts portable 17,586,688 B SHA-256 `5a066af2…aff8` (25/25), NSIS 6,697,868 B SHA-256 `38a52e1f…1392`, `release:verify` pass, `clean:debug` 7.47 GB, PID 27276; Linux v0.42 not rebuilt (v0.24 manifest 2/2). Research `docs/projects.md`; review `docs/reviews/2026-12-25-projects-timeline-v0.42-review.md`.

- **v0.41.0 Finite recurring tasks (ADR 0026):** optional inclusive `routines.end_date` (migration 0006, localStorage/demo/browser-local/server/Tauri parity), Repeat select presets (Ongoing/1 week/2 weeks/1 month/Custom), ended-card badge/meta/read-only history, stats cutoff + current-streak 0 after end, reschedule rejection; sync schema **v6** with lossless v4/v5 upgrades + `backup-v6.json`; tests **200 UI/21** (new quick-add week preset, ended card, demo finite routine, browser-local v6 fixture/finite routine, HTTP endDate), **82 core + 5 backup-compat + 14 desktop + 24 server lib + 1 server main + 3 doctests**; components of `npm run check` passed at 0.41.0; bundle **99.56 KB Vite / 98.40 KB check** (`index-YPbSzEpU.js`, 1.60 KB headroom), CSS **8.63/8.54 KB** (`index-p6qVX1_P.css`), HTML 0.50 KB; browser smoke (demo/local/gate, v6 backup, offline, axe 0 28/28), release WebView2 smoke (Undo/focus, Tauri backup schema 6, menu, axe 0 26/28/28, relaunch), hosted `ularis-server` 0.41.0 smoke (offline/reconnect, axe 0 28/28, schema 6) all zero exceptions; artifacts portable 17,017,856 B SHA-256 `9fcfaf13…2071` (22/22), NSIS 6,573,492 B SHA-256 `f82c7886…3e78`, `release:verify` pass, `clean:debug` 9.73 GB, PID 18172; Linux v0.41 not rebuilt (v0.24 manifest 2/2). Review `docs/reviews/2026-12-25-finite-recurring-tasks-v0.41-review.md`.

- **v0.40.0 Static app hub (ADR 0025):** added `hub/` plain HTML/CSS + `site.json` + assets, `scripts/build-hub.mjs`/`check-hub.mjs`/`serve-hub.mjs`, `build:hub`/`preview:hub`/`check:hub`, and `docs/hub.md` Cloudflare Pages deployment steps. Owner choices: canonical `https://apps.nottco.com/`, Ularis at `/ularis/`, one card now (second app later), donations hidden (`donationUrl: null`), complete deployable output. `npm run build:hub` output: hub `index.html` 10,200 B + `styles.css` 11,667 B + assets 174,959 B = 196,826 B (0 JS) + Ularis copy 468,679 B; `check:hub` PASS. Live Chrome smoke: axe 0 desktop 1280 and mobile 360 (22 passes each), no horizontal overflow at 360, non-inline controls ≥24 px (primary ≥44 px), 0 scripts/0 external requests, 3 images loaded with alt, donation hidden, canonical injected; `/ularis/?demo=1` Demo · not saved, `/ularis/?local=1` Browser only + service worker ready. Full `npm run check` exit 0 at 0.40.0 with 195 UI/21 + same Rust counts; bundle unchanged (`index-qpgwB43A.js` 98.76/97.62 KB, `index-C7BUn_6A.css` 8.54/8.47 KB); static/WebView2/hosted 0.40.0 smokes passed axe 0/zero exceptions. Rebuilt Windows artifacts under Node 22.24.0: portable `release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256 `de31e6c0000cb211e7ed474023cc987427c1d33d95adefdad511d37feec281dc` (22/22, FileVersion/ProductVersion 0.40.0), Desktop `Ularis.lnk` verified; NSIS `Ularis_0.40.0_x64-setup.exe` **6,566,294 bytes** SHA-256 `505479dd4a6eab95bb5aecba6cf909a96a6617cdd697667957bfdad1e298c0f7` (unsigned; old 0.39 removed); `release:verify` passed; `clean:debug` freed **9.14 GB**; clean release PID **19944** left running (DB 61,440 bytes; backups 2026-12-24 + 2026-12-25; legacy untouched); Linux v0.40 not rebuilt (WSL removed; v0.24 manifest 2/2). Cloudflare deployment/DNS and GitHub Release upload remain owner ops. Review `docs/reviews/2026-12-25-static-app-hub-v0.40-review.md`.

- **v0.39.0 Node 22 LTS toolchain verification:** installed/switched to Node
  v22.24.0 LTS via nvm-windows, added `.nvmrc`/`.node-version` (22.24.0), moved
  `engines.node` + root lock metadata to `>=22.12.0`, and updated docs.
  `npm ci` exit 0 (248 packages, 0 vulnerabilities); full `npm run check`
  exit 0 with 195 UI/21 and same Rust counts; identical UI bundle hashes
  (`index-qpgwB43A.js` 98.76 KB Vite / 97.62 KB check, `index-C7BUn_6A.css` 8.54/8.47
  KB); static/WebView2/hosted 0.39.0 smokes passed with axe 0/zero exceptions.
  Rebuilt Windows artifacts under Node 22.24.0: portable
  `release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256
  `3881cc1c6f2e94e827d4efa6a59ecf5b9a7310aab165b9b424aca4c28ab7d29a`
  (22/22 checksums, FileVersion/ProductVersion 0.39.0), Desktop `Ularis.lnk`
  verified; NSIS `Ularis_0.39.0_x64-setup.exe` **6,568,483 bytes** SHA-256
  `d6b43ec963708682d0c027ad3d6ebb5d1b00636c9851363996c6331831ac736d`
  (unsigned; old 0.38 removed); `release:verify` passed; `clean:debug` freed
  **6.72 GB**; clean release PID **31176** left running (DB 61,440 bytes;
  backups 2026-12-24 + 2026-12-25; legacy untouched); Linux v0.39 not rebuilt
  (WSL removed; v0.24 manifest 2/2 expected note). No app/dependency/UX change;
  review `docs/reviews/2026-12-25-node-22-lts-toolchain-v0.39-review.md`.

- **v0.38.0 Accessibility quick pass (ADR 0024):** owner chose live
owner-guided pass (keyboard + Narrator first, safe test tasks; centered on
ADHD/cognitive load, screen reader, keyboard/motor, low vision/contrast) and
**documented exception + alternatives** for heatmap 10–24 px WCAG 2.2 2.5.8
(ADR 0024). Late-night Narrator check: Win+Ctrl+Enter did not launch Narrator;
manual `Narrator.exe` + SAPI test confirmed audio, owner deferred the live
session to daytime. Quick assisted pass fixed and verified: weekday picker
20×26→24×26, Undo/routine-confirm min-height 24; completed title muted
(5.77:1 white, 5.38:1 hover/focus tint vs 4.26:1); task edit/delete/Undo/
restore and routine rename/schedule/archive focus return; modal `data-autofocus`
trigger capture; gate role=status/autofocus/describedby; Always on top
`menuitemcheckbox` + aria-checked; Share preview role=img; quick-add polite
"Task added: <title>" announcement. Tests: new `focusReturn.test.tsx` 5 +
modalFocus +1 + Root +1 => **195 UI/21 files**; 79 core + 4 backup-compat + 14
desktop + 23 server lib + 1 server main + 3 doctests. Bundle: initial JS
**98.76 KB Vite / 97.62 KB check** (2.38 KB check headroom; `index-qpgwB43A.js`),
CSS **8.54/8.47 KB** (`index-C7BUn_6A.css`), HTML 0.49 KB; lazy
hostedOfflineBackend 1.67, backendHelpers 1.10, demoBackend 1.93,
browserLocalBackend 4.58, builders 4.74, ShareCardDialog 3.95, TagsDialog 3.28,
BackupDialog 1.86, MoveTaskDialog 1.09, ShortcutsDialog 0.87 KB. Live Chrome
audit (1280/640/320/390 touch): 0 target failures across all views/dialogs/
routine states/gate, 0 axe violations, 392 interactive AX nodes/0 empty names,
no 320/390 page overflow, forced colors/reduced motion intact, contrast waiting
chip 6.87, filter/sync 5.77, restored 7.58:1. Static demo/browser-local, release
WebView2 (delete/Undo focus return, Always on top menuitemcheckbox, axe 0
26/28/28, relaunch) and real `ularis-server` 0.38.0 hosted offline/reconnect
smokes passed. Rebuilt Windows artifacts: portable
`release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256
`044e118e79c2da281fb5dfea2c0e46c5cbe46736c092a7b7f60637e10ed96637`
(22/22 checksums, FileVersion/ProductVersion 0.38.0), Desktop `Ularis.lnk`
verified; NSIS `Ularis_0.38.0_x64-setup.exe` **6,571,227 bytes** SHA-256
`a5e6c7720590ba9ddfbf02054fb1441f402d6275f903014d938fe1242663f64f`
(unsigned; old 0.37 removed); `release:verify` passed; `clean:debug` freed
**6.72 GB**; clean release PID **33852** left running (DB 61,440 bytes;
backups 2026-12-24 89 B + 2026-12-25 269 B; legacy untouched). Linux v0.38 not
rebuilt (WSL removed; v0.24 manifest 2/2 expected note). Owner live Narrator/
keyboard session deferred to daytime; external disabled-user/native
assistive-tech sessions remain open. ADR 0024 + review
`docs/reviews/2026-12-25-accessibility-quick-pass-v0.38-review.md`.

- **v0.37.0 Hosted offline cache + offline PWA writes (ADR 0023):**
  `data/hostedOfflineBackend.ts` wraps the browser snapshot engine in separate
  IndexedDB database `ularis-hosted-cache`: local-first mutations, 350 ms
  debounced `POST /api/v1/sync` merge, in-flight edit/version guard,
  online/focus/visibility retry, status subscription, and online-only backup
  restore; `Root.tsx` opens it after hosted health/token checks (fallback to
  direct HTTP on setup failure) and reopens `ularis.hostedCache=ready` offline
  copies; `App.tsx` shows a neutral `mode-badge--sync` status and refreshes
  on `ularis-hosted-synced`. Tests: new
  `hostedOfflineBackend.test.ts` 5 (pull/persist, offline write/reconnect,
  failure retry, in-flight edit protection, backup restore) + Root +2 + App +1
  => **188 UI/20 files**. Bundle: initial JS **98.18 KB Vite / 97.04 KB check**
  (2.96 KB check headroom; `index-B2FRALnv.js`), CSS **8.53/8.46 KB**
  (`index-BPtgMTDS.css`), HTML 0.50 KB; lazy hostedOfflineBackend 1.68 KB,
  backendHelpers 1.10 KB, demoBackend 1.93 KB, browserLocalBackend 4.58 KB,
  builders 4.74 KB, ShareCardDialog 3.94 KB, TagsDialog 3.27 KB, BackupDialog
  1.86 KB, MoveTaskDialog 1.09 KB, ShortcutsDialog 0.87 KB. Real
  `ularis-server` 0.37.0 Chrome smoke (token gate, online sync, offline write
  + "Offline · saved here", offline reload with both tasks, server still only
  online task, reconnect merge both tasks schemaVersion 5/clear badge; axe 0
  online/offline; zero exceptions), static demo/browser-local smoke, and
  release Windows WebView2 smoke (same 0.37 checks, axe 0 delete bar/default/
  menu) passed. Rebuilt Windows artifacts: portable
  `release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256
  `49094d3d00ad17e82102ac765d17489946e244faedbeabd5fea55c254cea1afe`
  (22/22 checksums, FileVersion/ProductVersion 0.37.0), Desktop `Ularis.lnk`
  verified; NSIS `Ularis_0.37.0_x64-setup.exe` **6,566,008 bytes** SHA-256
  `e337f6512a4c1644c2448232d9c63066657c99c457e00f088c8a26002ab1f1e6`
  (unsigned; old 0.36 removed); `release:verify` passed; `clean:debug` freed
  **6.73 GB**; clean release PID **34480** left running (schema-v5 DB +
  89-byte auto backup 2026-12-24; legacy untouched). Linux v0.37 not rebuilt
  (WSL removed; v0.24 manifest 2/2 expected note). Owner moved QR pairing to
  last.

- **v0.36.0 Undo restore feedback + clearer empty/first-run hints:** delete/Undo
  keeps the soft-delete + `restoreTask` contract; `useTaskData` adds guarded
  in-flight state, a 4 s "Task restored." `role="status"` notice, and keeps or
  restarts the 6 s Undo bar on restore failure with the sanitized error alert.
  `DayPanel` renders the restored confirmation in the same in-flow status slot,
  uses accent-strong (7.58:1) with forced-colors border, and clarifies Today /
  day-detail empty copy. Tests: updated delete/Undo success assertion + new
  restore-failure/retry, notice-replacement, and empty-copy assertions => **180
  UI/19 files**. Bundle: initial JS **97.67 KB Vite / 96.58 KB check** (3.42 KB
  check headroom; `index-BIIy2FDQ.js`), CSS **8.52/8.44 KB**
  (`index-MwVOWHwC.css`), HTML 0.50 KB; lazy
  `backendHelpers-Di58b5An.js` 1.10 KB, `demoBackend-DIiuhMcp.js` 1.92 KB,
  `browserLocalBackend-jNCyzhAf.js` 4.57 KB, `builders-BS6iZkHf.js` 4.73 KB,
  `ShareCardDialog-BudBM3Ez.js` 3.93 KB, `TagsDialog-CvU2EcFg.js` 3.27 KB,
  `BackupDialog-71vWRvm8.js` 1.86 KB, `MoveTaskDialog-DayxUdJa.js` 1.09 KB,
  `ShortcutsDialog-BfpUaKle.js` 0.87 KB. Production static Chrome smoke
  (`?demo=1`/`?local=1` lazy chunks, empty hints, delete/Undo restored toast,
  persistence, schemaVersion 5 backup, offline reload, axe 0, gate intact, zero
  exceptions) and release WebView2 smoke (hashed entry only/no offline chunks,
  empty hint, delete bar axe 0 26 passes, "Task restored." notice, task +
  schemaVersion 5 export, Settings menu, axe 0 default/menu 28 passes, relaunch
  persistence, zero exceptions) passed. Rebuilt Windows artifacts: portable
  `release/Ularis/Ularis.exe` **17,043,456 bytes** SHA-256
  `33f1ad2e1dc92dcb37c7ff1891a6b1902f1b41520b6d1e3e822645687c1489a1`
  (21/21 checksums, FileVersion/ProductVersion 0.36.0), Desktop `Ularis.lnk`
  verified; NSIS `Ularis_0.36.0_x64-setup.exe` **6,565,019 bytes** SHA-256
  `862223f7a23a83c5f6382e141717e2af85a29eced088bd23e8e5f1e6856c7835`
  (unsigned; old 0.35 removed); `release:verify` passed; `clean:debug` freed
  **8.93 GB**; clean release PID **36624** left running (schema-v5 DB + 89-byte
  auto backup 2026-12-24; legacy untouched). Linux v0.36 not rebuilt (WSL
  removed; v0.24 manifest 2/2 expected note).

- **v0.35.0 code-growth simplification pass / lazy demo transport:** shared
  `apps/ui/src/data/backendHelpers.ts` consolidates validation, ISO weekday
  scheduling, routine consistency formulas and `toDayNote`/`toRoutine` used by
  both offline adapters (`demoBackend.ts` -208 lines,
  `browserLocalBackend.ts` -202 lines; demo also reuses
  `features/tasks/sortTasks.ts` and validates note length like core);
  `backend.ts` adds `shouldUseDemoBackend()`, `Root.tsx` lazy-imports
  `demoBackend` for Vite dev/`?demo=1` with `opening-demo`/`demo-error` retry
  gate states, and `App.tsx` takes a required `backend` prop; dead
  `Routine::is_daily` removed; internal-only helpers un-exported in TS and
  Rust; Settings menu rows deduped via `SettingsMenuItem`; stale schema-v4
  comments corrected to v5; CSS audit found no dead selectors/custom properties.
  Tests: Root lazy-demo success (no server probe) + failure/retry => **178
  UI/19 files**. Bundle: initial JS **97.47 KB Vite / 96.36 KB check** (3.64 KB
  check headroom; `index-CRUefY2d.js`), CSS **8.48/8.40 KB**
  (`index-CEFr42z3.css`), HTML 0.50 KB; lazy shared
  `backendHelpers-DY67DlCx.js` 1.10 KB + `demoBackend-D3TNJ4jj.js` 1.91 KB
  (loaded only for demo mode), `browserLocalBackend-DOBnquxS.js` 4.57 KB,
  `builders-BHTLhmIl.js` 4.73 KB, `ShareCardDialog-RvcqLB0M.js` 3.93 KB,
  `TagsDialog-Dav_koAb.js` 3.27 KB, `BackupDialog-XeqyGFxS.js` 1.86 KB,
  `MoveTaskDialog-Cw9wJmv-.js` 1.08 KB, `ShortcutsDialog-amt4rHW0.js`
  0.87 KB. Production static Chrome smoke (`?demo=1`/`?local=1` lazy chunks,
  badges, persistence, schemaVersion 5 backup, offline reload, unreachable gate,
  axe 0, zero exceptions) and release WebView2 smoke (only hashed entry +
  CSS/IPC loaded, no offline chunks; task + schemaVersion 5 export;
  `Always on top Off` intact; axe 0 default/menu; relaunch persistence; zero
  exceptions) passed. Rebuilt Windows artifacts: portable
  `release/Ularis/Ularis.exe` **17,043,456 bytes** SHA-256
  `0d4c4a3dd95cbaf0ac55e0fd2f6c85c3c0070e35e71a0171d514a5921c59fd29`
  (21/21 checksums, FileVersion/ProductVersion 0.35.0), Desktop `Ularis.lnk`
  verified; NSIS `Ularis_0.35.0_x64-setup.exe` **6,564,843 bytes** SHA-256
  `ae45033b3a7f591f3971540dddb4c643f6119951e79154aab298a16907450188`
  (unsigned; old 0.34 removed); `release:verify` passed; `clean:debug` freed
  **8.97 GB**; clean release PID **4492** left running (schema-v5 DB + backups
  2026-12-22/23/24; legacy untouched). Linux v0.35 not rebuilt (WSL removed;
  v0.24 manifest 2/2 expected note).

- **v0.34.0 Desktop Always on top pin toggle (ADR 0022):** desktop-only
  `Settings -> Always on top` menu item (`Off`/`On`, accessible name matches
  label+meta, menu stays open while toggling) backed by
  `setDesktopAlwaysOnTop` (`setAlwaysOnTop` + `isAlwaysOnTop`) in
  `data/desktopWindow.ts`; preference `ularis.alwaysOnTop` in WebView2
  localStorage restored on launch only if saved true, cleared to Off when the
  window API refuses. Added only `core:window:allow-set-always-on-top` and
  `core:window:allow-is-always-on-top`; no new dependency/schema/wire change;
  browser/PWA hides the item. Tests: `alwaysOnTopPreference.test.ts` 3 + App
  restore/toggle/refusal tests 2 + updated shell/a11y menu assertions => **176
  UI/19 files**. Release WebView2 CDP smoke (appdata + local appdata backed up/
  restored): Settings menu Off -> click On (`ularis.alwaysOnTop="true"`, OS
  `is_always_on_top` true) -> Off (false) -> On; graceful close + relaunch
  restored saved On and OS pin true; cleanup Off; axe 0 violations Off/On
  (26 passes each), zero exceptions. Build: initial JS **99.68 KB gzip**
  (`index-CRzEsJZV.js`; check 98.50 KB / 1.50 KB headroom), lazy
  `browserLocalBackend-BvkNuna5.js` 5.25 KB, `builders-DzKEUFmv.js` 4.75 KB,
  `ShareCardDialog-BmNrwmZj.js` 3.94 KB, `TagsDialog-DRflfduC.js` 3.26 KB,
  `BackupDialog-CYoSo2rk.js` 1.86 KB, `MoveTaskDialog-6b5sFxTK.js` 1.09 KB,
  `ShortcutsDialog-KxPrNNq6.js` 0.87 KB, CSS `index-CEFr42z3.css` 8.48/8.40 KB,
  HTML 0.50 KB. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe`
  **17,043,456 bytes** SHA-256
  `6c443d83915c0262b9764aa0e5663d912c8329d2d49451c740a1ab550986d3ea` (19/19,
  FileVersion/ProductVersion 0.34.0), Desktop `Ularis.lnk` verified; NSIS
  `Ularis_0.34.0_x64-setup.exe` **6,567,697 bytes** SHA-256
  `e43686e5cf3d1e74e741214161096d817783d93c7bbfef3443b075cd716e9c6e`
  (unsigned; old 0.33 removed); `release:verify` passed; `clean:debug` freed
  **6.51 GB**; Linux v0.34 not rebuilt (WSL removed; v0.24 manifest 2/2 with
  expected note). Clean v0.34.0 release left running PID **23456** (schema-v5
  DB + 89-byte auto backups 2026-12-22/23/24; legacy folder untouched). Remaining
  from this backlog slice: tray icon, daily reminder notifications, global
  quick-add hotkey (new plugins/owner decisions); human Disability accessibility
  pass + heatmap 10–24 px decision, real Linux/clean-VM, Node 22, signing/
  hosted-sync, browser-to-server sync/off-device backups, final v1 tag remain.

- **v0.33.0 waiting-on/delegated-to metadata + schema v5 (ADR 0021):** optional
  `waitingOn` task field (trimmed, ≤120 chars); inline editor field, open-row
  **Waiting on …** chip, `Waiting on others (N)` filter (resets on day switch,
  hides completed chips but keeps saved text), task/day Markdown, printable
  Year overview HTML tag, trailing Tasks CSV `waiting_on` column, and HTTP/
  Tauri/demo/browser-local adapters. Migration 0005 adds `tasks.waiting_on`;
  `SYNC_SCHEMA_VERSION = 5`, with explicit v4→v5 upgrade (defaults waitingOn
  empty) for core restore/merge, backup endpoints/desktop import, and saved
  browser-local IndexedDB stores; v3/v6+ reject atomically. Tests: `waiting_on`
  validation/trim/bounds + migration v4→v5 + core `set/clear` (79 core unit),
  `backup_compat.rs` 4 (v4 upgrade, v5 exact roundtrip, active/tombstone
  waitingOn coverage, merge v4 + atomic rejection), browser-local v5 fixture
  validation + saved-v4 store load/upgrade + v5 payload tests, builders
  CSV/HTML/Markdown waiting-on assertions, App edit/chip/filter/complete flow
  => **171 UI/18 files**. Release WebView2 CDP smoke: added two tasks, edited
  waiting text to `Alex`, chip + filter (1), Tauri `export_backup` returned
  schemaVersion 5 + waitingOn, axe 0 violations active filter (28 passes) and
  empty view (26), forced-colors pressed filter Highlight/black, completing
  cleared chip/count, zero exceptions. Build: initial JS **99.45 KB gzip**
  (`index-B4cgoZ4u.js`; check 98.28 KB / 1.73 KB headroom), lazy
  `browserLocalBackend-De2p6922.js` 5.25 KB, `builders-BSUwTNmd.js` 4.75 KB,
  `ShareCardDialog-Cp0b0jBq.js` 3.93 KB, `TagsDialog-B_v4E624.js` 3.26 KB,
  `BackupDialog-BS3o5o5Z.js` 1.86 KB, `MoveTaskDialog-DqsswZtS.js` 1.09 KB,
  `ShortcutsDialog-DJ8AFuY9.js` 0.87 KB, CSS `index-CEFr42z3.css` 8.48/8.40 KB,
  HTML 0.49 KB. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe`
  **17,038,848 bytes** SHA-256
  `18b155774c210a83f9d1dbe5faa7daa560782f10dbae798125ce2360c93c0da0` (19/19,
  FileVersion/ProductVersion 0.33.0), Desktop `Ularis.lnk` verified; NSIS
  `Ularis_0.33.0_x64-setup.exe` **6,565,430 bytes** SHA-256
  `e6afda025046c8679a124668d9667f4727b36c88b69ceae8139217c0a5c48212` (unsigned;
  old 0.32 removed); `release:verify` passed; `clean:debug` freed **9.18 GB**;
  Linux v0.33 not rebuilt (WSL removed; v0.24 manifest 2/2 with expected note).
  Clean v0.33.0 release left running PID **13784** (61,440-byte migrated
  schema-v5 DB + 89-byte auto backups; legacy folder untouched). Human
  Disability accessibility pass + heatmap target-size decision remain open.

- **v0.32.0 Disability accessibility pass (assisted/automated portion, ADR 0020):**
  baseline live Chrome/WebView2 audit found Backup dialog opened with focus on
  BODY, Escape did not close it and Tab escaped behind; forced colors collapsed
  heatmap/routine colour encoding; non-heatmap targets (date 23 px, title
  20.9 px, checkbox 16 px) were below WCAG 2.2 2.5.8 24 px; Settings/tab
  `aria-controls` referenced absent IDs. Fix: shared
  `features/a11y/modalFocus.ts` hook (focus-in, Tab trap, Escape unless busy,
  trigger/fallback focus restore) wired to Backup/Move/Share/Shortcuts/Tags/
  Phone host/Sync dialogs; forced-colors CSS with system `Highlight` focus
  outlines, `Canvas`/`CanvasText` heat levels 0/24/46/70/100%, distinct
  schedule/routine states; quick-add date 24 px, task title min-height 24 px,
  checkbox 16 px visual inside 24x24 label; conditional `aria-controls`;
  TagsDialog row labels include tag names. Tests: new
  `modalFocus.test.tsx` 4 + Backup focus/Escape integration in
  `a11y.test.tsx` 1 => **168 UI/18 files**. Live Chrome static: axe 0
  violations (29 passes; incomplete manual-review items documented), 384
  interactive AX controls / 0 empty names, 320 px reflow no page overflow,
  reduced-motion 0.01 ms, forced-colors five distinct grayscale legend levels;
  release WebView2: modal focus/Escape/return + forced-colors verified, axe 0
  violations on Overview/Backup/Tasks settled, zero exceptions. Evidence
  `docs/disability-accessibility-pass.md` + `docs/assets/forced-colors-v0.32.png`
  + review `docs/reviews/2026-12-23-disability-accessibility-pass-v0.32-review.md`.
  Build: initial JS **98.92 KB gzip** (`index-DLi5b3AK.js`, raw 329.18 KB,
  ~1.08 KB Vite headroom; check 97.76 KB / 2.24 KB headroom), lazy
  `browserLocalBackend-CXVxfSqM.js` 5.13 KB, `builders-BCJkyWcj.js` 4.64 KB,
  `ShareCardDialog-u0gD8IjD.js` 3.93 KB, `TagsDialog-Bl-7fOtK.js` 3.27 KB,
  `BackupDialog-B7srcNtX.js` 1.86 KB, `MoveTaskDialog-uSEzSW05.js` 1.09 KB,
  `ShortcutsDialog-VpkVcPSP.js` 0.87 KB; CSS `index-C2FuXCM7.css` 8.31/8.24
  KB; HTML 0.50 KB. Rebuilt Windows artifacts: portable
  `release/Ularis/Ularis.exe` **16,985,600 bytes** SHA-256
  `41aa418055ce1e9eb08673b9528c614764c97a2f8b623dbf30f8e4e7c3303896`
  (19/19 checksums, FileVersion/ProductVersion 0.32.0), Desktop shortcut
  verified; NSIS `Ularis_0.32.0_x64-setup.exe` **6,556,057 bytes** SHA-256
  `43a6d4b43291d815168f0a1ec3b01b0cdfc467c8491156eae210a62983098a2c`
  (unsigned; old 0.31 removed); `release:verify` passed; `clean:debug` freed
  **6.50 GB**; Linux v0.32 not rebuilt (WSL removed; v0.24 manifest 2/2).
  Human Disability accessibility pass (disabled participants/native screen
  readers/switch/voice/phones) + heatmap 10-24 px target-size decision remain
  open.
- **v0.31.0 Browser-local IndexedDB static PWA backend (ADR 0019):** new
  lazy-loaded `backend.mode === 'browser'` (`data/browserLocalBackend.ts`,
  5.11 KB gzip chunk) stores a canonical schema-v4 JSON snapshot in IndexedDB
  (`ularis-browser` -> `kv` -> `snapshot`), validates imported backups
  (schema version, UUID/date/timestamp/weekdays/limits/duplicates/active empty
  notes) before replacing data, serializes mutations, and rolls back on failed
  writes. `Root.tsx` offers **Use this browser only** when no server answers
  (remembered `ularis.storageMode=browser`), opens directly with `?local=1`,
  clears the preference with `?local=0`, and lazy-loads the backend; Tauri
  ignores the pref. Header shows **Browser only** and Backup dialog explains
  browser data/backup guidance. Tests: `browserLocalBackend.test.ts` 7
  (reload persistence, shared `backup-v4.json` fixture import/canonical
  export/exact restore, invalid backup rejection, write-failure rollback,
  concurrent queue writes, routine schedule/archive, corrupt store/note
  clear/revive), `browserMode.test.ts` 1, Root +3, App +1 =>
  **163 UI/17 files**. Real Chrome static smoke on production `apps/ui/dist`:
  unreachable gate -> Use this browser only -> Browser only badge -> create
  task -> reload persisted -> Settings -> Backup downloaded v4 JSON -> axe-core
  0 violations (28 passes) -> offline reload served cached shell with persisted
  task; zero exceptions. Build: initial JS **98.33 KB gzip** (`index-BUDmocR-.js`,
  raw 327.10 KB, ~1.67 KB Vite headroom; check 97.15 KB / 2.85 KB headroom),
  lazy `browserLocalBackend-H9ODTf9B.js` 5.11 KB, `builders-BbqRtbK4.js` 4.63
  KB, `ShareCardDialog-CFuiT9F5.js` 3.88 KB, `TagsDialog-BwQowv8D.js` 3.18 KB,
  `BackupDialog-BhDVIrq7.js` 1.78 KB, `MoveTaskDialog-CXEJ66Iv.js` 1.02 KB,
  `ShortcutsDialog-CxoEczV9.js` 0.80 KB; CSS `index-B76EYM4G.css` 8.02/7.94
  KB; HTML 0.49 KB. Rebuilt Windows artifacts: portable
  `release/Ularis/Ularis.exe` **16,981,504 bytes** SHA-256
  `0020dda2853122552b96d0f511141689db940068abc2a47717a23e5acc59d3db`
  (`SHA256SUMS.txt` 19/19 verified, FileVersion/ProductVersion 0.31.0, new
  `browserLocalBackend-H9ODTf9B.js` in `web/assets/`), Desktop shortcut
  verified; NSIS `Ularis_0.31.0_x64-setup.exe` **6,553,491 bytes** SHA-256
  `573ad729051b233b849070e00aaf5c469b10e85673698a45b46eea40462a688b`
  (unsigned; old 0.30 removed); `release:verify` passed; Linux v0.31 not
  rebuilt (WSL removed; `release/linux/` v0.24). Desktop release CDP smoke
  (clean temp appdata backed up/restored): title, no mode badge, Overview/
  Settings/Backup desktop copy, live axe 0 violations in all three states,
  zero exceptions. Review
  `docs/reviews/2026-12-23-browser-local-static-pwa-v0.31-review.md`; owner
  added **Disability accessibility pass** to roadmap backlog.

- **v0.30.0 Performance/accessibility evidence + Settings menu label-in-name fix:**
  live axe-core 4.14.1 audit of the release WebView2 UI across six states found
  a serious WCAG 2.1 2.5.3 `label-content-name-mismatch` on all seven desktop
  Settings menu items (custom `aria-label`s omitted visible metadata). Menu
  item accessible names now include visible label + metadata (explicit
  `{' '}` text nodes: `Phone access Off`, `Day tags QR / NFC`, `Sync Off`,
  `Year overview HTML ? print to PDF`, `Tasks CSV Spreadsheet`, `Share card
  SVG / HTML`, `Backup JSON`; `Keyboard shortcuts` unchanged); unconfigured
  Sync menu meta now shows `Off` instead of repeating `Sync`. Updated
  App/SyncControls queries + new desktop Settings menu accessible-name and axe
  test in `a11y.test.tsx` => **151 UI/15 files**. Live axe rerun on rebuilt
  release: **0 violations** across Overview empty/task, Settings menu, Backup
  dialog, Tasks routine card and Shortcuts dialog, zero exceptions. Measured
  M6 evidence in `docs/performance-a11y-evidence.md`: cold fresh-profile
  spawn-to-load 625.1 ms (<=1.5 s); warm 5-run median 521.9 ms / max 584.5 ms
  (<=800 ms); JS 97.81 KB Vite / 96.65 KB check, CSS 8.02/7.94 KB; release
  server idle 10.16 MB working set / 1.79 MB private (<=30 MB); click-to-heatmap
  update 4.6 ms; desktop idle memory 334.3 MB working set / 187.4 MB private
  commit at 20 s exceeded the original pre-measurement 120 MB budget; owner
  revised the budget to ≤350 MB working set / ≤250 MB private commit (ADR 0018)
  and the measured 334.3 / 187.4 MB passes. Build: initial JS **97.81 KB gzip**
  (`index-Bs_B4At_.js`, raw 324.77 KB, ~2.19 KB Vite headroom; check 96.65 KB),
  lazy `builders-Bhf2SKTE.js` 4.63 KB, `ShareCardDialog-Bu4PJyBh.js` 3.87 KB,
  `TagsDialog-CoPJ_tao.js` 3.18 KB, `BackupDialog-DXRV8PUk.js` 1.70 KB,
  `MoveTaskDialog-w-JDAp0Z.js` 1.02 KB, `ShortcutsDialog-CPtZyUVC.js` 0.80 KB;
  CSS `index-B76EYM4G.css` 8.02 KB/7.94 check; HTML 0.50 KB. Rebuilt Windows
  artifacts: portable 16,977,408 bytes SHA-256 `59f61075...d31a` (18/18
  checksums, FileVersion/ProductVersion 0.30.0), Desktop shortcut verified,
  NSIS `Ularis_0.30.0_x64-setup.exe` 6,548,977 bytes SHA-256
  `888607fe...10dde0` (unsigned; old 0.29 removed); `release:verify` passed;
  `clean:debug` freed 6.72 GB; Linux v0.30 not rebuilt (WSL removed;
  `release/linux/` v0.24.0). Clean release launched without CDP PID **12844**
  left running (61,440-byte schema-v4 DB + 89-byte auto backups 2026-12-22/23).
  New review `docs/reviews/2026-12-23-performance-a11y-evidence-v0.30-review.md`;
  README/CHANGELOG/ARCHITECTURE/UX/install/release/maintenance-audit/
  product-research/roadmap/CONTRIBUTING/HANDOFF updated.
- **v0.29.0 Server scheduled JSON backups + recovery guidance:** new
  `crates/server/src/backup.rs` (re-exported from lib) adds an opt-in backup
  scheduler: `ULARIS_BACKUP_DIR` (unset disables), `ULARIS_BACKUP_INTERVAL_HOURS`
  default 24 range 1-168, `ULARIS_BACKUP_KEEP` default 7 range 1-365; invalid
  values fail startup exit 2. It writes a schema-v4 `export_sync_snapshot` JSON
  immediately + every interval as `ularis-server-YYYY-MM-DDTHH-MM-SS-mmmZ.json`
  via private temp+rename (0600 files/new folder 0700 Unix), prunes only
  canonical files, logs failures and retries; DB export runs on
  `spawn_blocking`. Tokenless/old server behavior unchanged when disabled; no
  new crates (existing tokio `time` feature enabled). Server `Database::open`
  failure now prints DB path/error/`docs/hosting.md (Backups and restore)` and
  exits 2. `docs/hosting.md` ?3/`?7`-`?9` documents env vars, systemd/Task
  Scheduler examples, automatic JSON/raw SQLite restore, corrupt-DB recovery
  (desktop + server), schema-too-new handling, restore drills and
  troubleshooting. Tests: 4 new server tests (config validation, filename
  parser, schema-v4/private/prune/refresh/zero-retention, scheduler initial +
  periodic) -> **23 server lib tests**; runtime server smoke verified startup
  backup schemaVersion 4 -> create task -> `PUT /api/v1/backup` restores empty
  snapshot, `ULARIS_BACKUP_KEEP=0` exit 2 config error, corrupt DB exit 2 with
  recovery message. Rebuilt Windows artifacts: portable exe 16,977,408 bytes
  SHA-256 `519c7a13...f1931` (18/18 checksums, FileVersion 0.29.0), Desktop
  shortcut verified, NSIS `Ularis_0.29.0_x64-setup.exe` 6,549,207 bytes
  SHA-256 `838b7497...2c076` (unsigned; old 0.28 removed); `release:verify`
  passed; `clean:debug` freed 7.69 GB; Linux v0.29 not rebuilt (WSL removed,
  `release/linux/` v0.24.0). Desktop release CDP smoke: clean app, Settings
  menu + Backup dialog, zero exceptions; clean PID **32020** left running with
  auto backups for 2026-12-22 + 2026-12-23. UI bundle unchanged (initial JS
  97.77 KB, CSS 8.02 KB, same hashes); ADR 0017 + review
  `docs/reviews/2026-12-23-server-backups-v0.29-review.md`.
- **v0.28.0 Routine schedule editing:** active routine cards on the Tasks tab
  get an **Edit schedule** calendar action opening an inline Mon-Sun weekday
  picker (shared with quick-add; Save/Cancel, Escape cancel, zero-day guard).
  Core `Database::set_routine_weekdays(id, weekdays, today)` validates
  weekdays, rejects archived routines, updates the existing schema-v4
  `weekdays_mask` (no migration or sync schema bump), soft-deletes open
  occurrences the new mask no longer includes, keeps completed history, and
  materializes today's occurrence if newly scheduled. Tauri
  `update_routine_schedule`; server Bearer-protected
  `PATCH /api/v1/routines/{id}/schedule` `{weekdays,today}`; demo/HTTP
  adapters; `useRoutineData.updateSchedule` reloads board then App refreshes
  Today's tasks. Tests: 2 new core routine tests + server route test + demo
  mirror + HTTP mapping + App inline edit/Escape/Today-sync test -> **150 UI/15
  files**. Runtime CDP on release portable: added daily `Gym`, scheduled to
  Monday only -> card `Mon . no scheduled days yet`, Today empty, today cell
  schedule null; added Tuesday back -> card `Mon, Tue . 0% all-time (0/1 days)`,
  Today shows open `Gym` with Routine badge, today cell schedule `open`; zero
  exceptions, clean appdata restored, clean PID **24376** left running. Rebuilt
  portable exe 16,967,680 bytes SHA-256 `76089b35...e3e9` (18/18 checksums,
  FileVersion 0.28.0), Desktop shortcut verified, NSIS
  `Ularis_0.28.0_x64-setup.exe` 6,550,811 bytes SHA-256 `116c40b2...e593`
  (unsigned; old 0.27 removed); portable README refreshed; `release:verify`
  passed; `clean:debug` freed 7.25 GB; Linux v0.28 not rebuilt (WSL removed,
  `release/linux/` v0.24.0). Build initial JS **97.77 KB gzip**
  (`index-C6-J8F_6.js`, raw 324.64 KB, ~2.23 KB Vite headroom), lazy builders
  4.63 KB (`builders-aCO-NjSj.js`), ShareCardDialog 3.87 KB, TagsDialog 3.18 KB,
  BackupDialog 1.70 KB, MoveTaskDialog 1.02 KB, ShortcutsDialog 0.80 KB, CSS
  8.02 KB (`index-B76EYM4G.css`), HTML 0.50 KB; ADR 0016 + ADR 0009 amendment,
  review `docs/reviews/2026-12-22-routine-schedule-editing-v0.28-review.md`.
- **v0.27.0 Tasks CSV export:** `Settings -> Tasks CSV` exports the viewed
  year's active tasks as `ularis-YYYY-tasks.csv` via existing
  `getYearExport(year)` + lazy builders (RFC 4180 quoting, spreadsheet
  formula-injection guards, deterministic date/createdAt/id ordering, columns
  date/title/notes/completed/completed_at/routine/created_at/updated_at/id);
  Settings menu scrolls within viewport. New builder CSV test + App download
  test -> **148 UI/15 files**. Runtime CDP on release portable: seed task
  `CSV smoke, "task"` -> Settings -> Tasks CSV -> downloaded
  `ularis-2026-tasks.csv` with quoted title/expected columns, zero exceptions;
  clean appdata restored, final clean PID **34812** left running. Rebuilt
  portable exe 16,916,992 bytes SHA-256 `1939051e...b757` (18/18 checksums,
  FileVersion 0.27.0), Desktop shortcut verified, NSIS
  `Ularis_0.27.0_x64-setup.exe` 6,538,769 bytes SHA-256 `4c9997d1...6998`
  (unsigned; old 0.26 removed); `release:verify` passed; Linux v0.27 artifacts
  not rebuilt (WSL removed, `release/linux/` v0.24.0). Build initial JS 97.19 KB
  gzip (`index-F1cigXvf.js`, ~2.81 KB headroom), lazy builders 4.63 KB
  (`builders-BzabiXfb.js`), CSS 7.96 KB (`index-a9BAN5pq.css`), HTML 0.49 KB;
  review `docs/reviews/2026-12-22-tasks-csv-v0.27-review.md`.
- **v0.26.0 maintenance hardening:** checked-in
  `crates/core/tests/fixtures/backup-v4.json` + integration tests
  (`v4_backup_fixture_parses_and_restores_exactly`,
  `v4_fixture_covers_active_and_tombstone_rows_for_every_table`) + policy
  `docs/backup-compatibility.md`; `scripts/check-bundle-budget.mjs` wired into
  `check:ui`; `scripts/audit-deps.mjs` (`npm audit --omit=dev` 0 vulns, RustSec
  `cargo audit` loaded 1683 advisories, 1 allowed warning: chrono
  unmaintained RUSTSEC-2026-0543); `scripts/bump-version.mjs` used to bump
  0.25.0 -> 0.26.0 across 8 files + CHANGELOG; `scripts/verify-release-artifacts.mjs`
  added; `check-version.mjs` now checks Cargo.lock workspace versions; docs
  updated. Rebuilt Windows artifacts: portable `release/Ularis/Ularis.exe`
  **16,917,504 bytes** SHA-256
  `05152eeec3c5d16639fc32d0369875cde2f95dcc9319ae983ceed605eaae907e`
  (18/18 checksums, FileVersion/ProductVersion 0.26.0), Desktop `Ularis.lnk`
  verified, NSIS `Ularis_0.26.0_x64-setup.exe` 6,539,556 bytes SHA-256
  `e02b88ab6df1c0db6741d5912e82a338c1ee7dda0463e7a52d94a57f0ade4855`;
  `release:verify` passed; runtime CDP verified title + Settings -> Backup
  automatic status, clean PID 20376 left running.
- **v0.25.0 automatic rolling backups + debug cleanup:** desktop writes
  `<app data>/backups/ularis-auto-YYYY-MM-DD.json` after DB open/migrate on
  each launch, refreshes same-day file, keeps newest 7 auto files (manual/
  unrelated untouched), 0600 Unix perms, logs failures without blocking;
  `get_backup_status` Tauri command + `TaskBackend.getBackupStatus` (null for
  HTTP/demo) + Settings -> Backup status/folder; desktop helper test covers
  schema/title/notes, pruning, malformed/manual preservation, same-day refresh,
  invalid dates; App status test (**146 UI/15 files**). Runtime CDP: seed task
  -> close -> relaunch refreshed 417-byte backup with task -> Settings ->
  Backup showed `Automatic backups: 1 of 7 daily copies saved (latest
  2026-12-22)` + folder, zero exceptions; clean data restored, final clean app
  PID 26612 left running with 89-byte empty auto backup + 61,440-byte DB.
  `npm run clean:debug` script + docs added. Build initial JS **97.07 KB gzip**
  (`index-Dpi9QTpF.js`, ~2.93 KB headroom), lazy BackupDialog 1.70 KB
  (`BackupDialog-Dsi9XoPm.js`), ShortcutsDialog 0.80, MoveTaskDialog 1.02,
  TagsDialog 3.18, ShareCardDialog 3.87, builders 4.40; CSS 7.96 KB
  (`index-rECaZ3_K.css`), HTML 0.50 KB; portable/NSIS rebuilt (18/18 checksums,
  Desktop shortcut verified). Linux v0.25 artifacts not rebuilt (WSL removed).
- **v0.24.0 keyboard shortcuts + maintenance audit:** global `N`/`T`/`1`/`2`/`?`
  shortcuts with input/dialog/menu guards; lazy `ShortcutsDialog` 0.80 KB;
  Settings -> Shortcuts item; App shortcut test (145 UI/15 files); release
  portable CDP verified panel hidden -> `2` Tasks -> `N` opens Today/focuses
  quick-add -> `?` sheet -> Escape closes -> Settings item/Close, zero
  exceptions, final clean app left running PID 30564. Added
  `docs/maintenance-audit.md` (risks/calendar/streamlining) and
  `CONTRIBUTING.md`. Build initial JS 97.03 KB gzip (~2.97 KB headroom), CSS
  7.90 KB; artifacts rebuilt (18/18 checksums) + Desktop shortcut verified.
- **v0.23.0 portable JSON backup & restore:** `Database::restore_sync_snapshot`
  validates schema/rows and atomically replaces all tables; `GET`/`PUT
  `/api/v1/backup` protected by auth + 4 MiB route limit; Tauri
  `export_backup`/`import_backup`; `TaskBackend.exportBackup`/`importBackup` in
  Tauri/HTTP/demo (demo rejects, menu hidden); lazy `BackupDialog`
  (`Settings -> Backup`) downloads `ularis-backup-YYYY-MM-DD.json`, reads a
  selected `.json`, confirms replace, shows errors/status; App refreshes tasks/
  heatmap/routines/past day/note after restore. Tests: core restore + server
  backup route + HTTP mapping + App dialog (144 UI/15 files; 75 core + 13
  desktop + 18 server lib + 1 server main + 3 doctests). Release portable CDP
  verified export -> add extra task -> restore from file -> restored task present/
  extra gone, zero exceptions (DB backup/restored). Backups are plain JSON user
  data, not encrypted, excluding tokens/settings.
- **v0.22.0 task notes editor + lazy export builders:** Today one-off task
  inline edit form now has title + optional multi-line `Task notes`
  (`TASK_NOTES_MAX_CHARS = 4000`), saved/cleared together with title through
  `useTaskData.updateTaskDetails` (optimistic update, rollback on error,
  Escape cancels; notes reopen prefilled). Export builders
  (`features/export/builders.ts`) are now loaded on demand via dynamic import
  (`builders-DrDLT4OI.js` 4.40 KB gzip), cutting initial JS from 99.73 to
  **96.46 KB gzip** (~3.54 KB headroom); release portable CDP runtime verified
  notes save/reopen/cancel with zero exceptions; tests 142 UI/15 files.
- **v0.21.0 share progress card:** lazy `ShareCardDialog` + pure
  `features/share/shareCard.ts` build a privacy-safe SVG/standalone HTML card
  in the original widget layout (year heatmap, completed tasks, active days,
  longest streak, routine count; optional display name/tagline/http(s) link;
  no task titles/notes/routine names, escaped user text). Settings menu has
  `Share card` in desktop + browser/PWA; tests cover stats/escaping/link
  sanitization and App dialog SVG/HTML downloads (141 UI/15 files); no Rust
  changes beyond version/lockfile.
- **Roadmap/docs:** future backlog adds OpenCode agent integration plan (Phase
  0 local API recipe / Phase 1 tiny local MCP adapter / Phase 2 optional task
  flags + review/audit) and approved simple improvements; `docs/product-research.md`
  adds Todoist draw-backs/wedge + recommended model/launch playbook; static hub
  + browser-local PWA remains future.

- UI tests include 4 `axe-core` scans (Today + note editor + Large/Compact; day
  detail + note; Tasks consistency board with routine cards; desktop widget
  frame with header-integrated window controls; zero violations; `color-contrast`
  disabled because jsdom has no paint engine), hook tests for note autosave/
  serialization/retry/date-switch flush, midnight rollover helper + `useToday`,
  heatmap keyboard/tooltip/component sizing tests, adaptive heat + auto-fit
  metrics helper tests, layoutPreference parse/round-trip/blocked-storage tests,
  App persistence/relaunch tests, DesktopFrame window-controls/handles tests,
  App desktop-shell-only test (asserts no titlebar/drag-zone, header drag attr
  only in local mode, controls nested in header actions, 8 handles, browser path
  has none), Large/Compact state-machine tests, demo backend routine
  consistency/archive + weekday-routine/future-task tests, HTTP adapter
  mocked-fetch weekdays test, Root token-gate tests, contribution heatmap
  schedule-marker tooltip/aria test, App weekday-picker/live-marker test and
  future-date quick-add test, Tasks tab add/toggle/rename/archive + keyboard-tab
  tests, export builder/download/escaping tests, App task/day/year export click
  tests (incl. daily-note flush) and one-off past-task Move dialog test, demo/
  HTTP year-export and API base-path tests,
  SyncControls tests (Settings menu Sync status/dialog/manual sync, inline
  validation + browser hidden, auto-sync trigger), TagsDialog/tagSheet tests
  (QR sheet escaping, scan parser, list/create/assign/QR download/scan/close),
  App scanned-tag deep-link past-day completion/heatmap + unassigned-tag error
  tests, header Settings menu items/keyboard Arrow/Escape/focus/browser-only
  Year overview, a keyboard-only App flow (updated tab stops without footer
  action buttons), v0.17 one-off past-task Move dialog -> Today refresh, and
  v0.19 legacy `tabular.*` localStorage migration tests for token/layout/tag
  base URL. The axe scan prints a harmless jsdom
  "HTMLCanvasElement getContext not implemented" notice to stderr; it does not
  fail the run.
- Tauri `build --debug --no-bundle` / release portable build succeeds with the
  embedded final UI (hashes `index-DvCVP5RG.css`, `index-DPxIVI1W.js` + lazy
  `MoveTaskDialog-5Gcog_el.js` and `TagsDialog-DDNJeKqT.js`) and real SQLite
  storage. The debug
  binary opens as the frameless rounded card widget at **1164 × 444** logical
  (12 px transparent margin + 1140 × 420 card; main 1104 × 340) and
  shrinks/compacts to **844 × 328** (12 px margin + 820 × 304 card; main
  784 × 224). Config + capability additions validated: five window permissions
  (`start-dragging`, `start-resize-dragging`, `minimize`, `toggle-maximize`,
  `close`), no new Rust commands/plugins/network.
- Live Tauri/WebView2 runtime check via `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=
  --remote-debugging-port=9223` + CDP/WinAPI on the M3.7 build: Large window
  1164 × 444, app/card 1140 × 420 at (12,12), main 1104 × 340, brand x30..128
  (logo + single-line "Ularis" only, mark/title vertical center delta 0 px),
  actions x558..1134 width 576, `headerFits=true`, `controlsInActions=true`,
  `data-tauri-drag-region="deep"` on header, no titlebar/drag-zone elements,
  computed `maskImage=none`, radius 22 px, 8 handles. Overview panel 300 × 340
  fits (`panelFits=true`): quick-add area 61 px, date input 112 × 23 px labelled
  "Task date" defaulting today, task list region 153 px, note bottom 403 ≤ panel
  bottom 414; today cell `data-schedule="done"`, aria includes "2 tasks
  completed; 2 scheduled recurring tasks, all completed (today)", footer
  schedule legend marker present, Routine badge text, no page overflow. Tasks
  tab: heading "Recurring tasks", 2 cards with `Daily · …` meta, 7 weekday
  buttons all `aria-pressed=true`, form x647..1117 width 470 and heading
  x47..350 fit toolbar x47..1117 (`addFits=true`), no overflow. Compact click →
  844 × 328, card 820 × 304, main 784 × 224, `docWidth=844`, today marker
  still done; back Large → 1164 × 444 panel visible; clear layout + Close exits
  process; console issues none. (Earlier M3.6 runtime checks also verified
  Maximize → 1920 × 1040 work area, radius 0, handles 0, label Restore; Restore;
  header-brand double-click maximize; Minimize `IsIconic`; persisted Compact
  relaunch.)
- M3.8 release/portable runtime check via real `release/Ularis/Ularis.exe`
  (CDP + WinAPI): Large 1164×444 export buttons/footer fit (footer 754×34 inside
  card 792×340; Year overview button x705..803; day export 26×26; 2 task export
  buttons; panel fits; docWidth 1164); Compact 844×328 footer fits/year button
  x697..795/docWidth 844; Tasks tab heading + 7 weekday picker buttons intact;
  zero console issues. Real Tauri click on task export downloaded
  `ularis-task-2026-12-19-Exercise.md` to Downloads with correct Markdown
  (removed afterward). `npm run package:windows` exit 0; release `Ularis.exe`
  12,646,912 bytes + README + shortcut cmd; Desktop `Ularis.lnk` target/working
  dir verified; clean release launch window 1164×444, empty DB 49 KB.
- Unique-path HTTPS hosting check via temporary prefix-stripping proxy at
  `http://127.0.0.1:4180/ularis/` + headless Edge CDP: relative script/css/
  manifest resolved under `/ularis/`; manifest `start_url/scope` `./`, icon
  relative; token unlock/app loaded/export button present; service worker scope
  and controller `http://127.0.0.1:4180/ularis/`; offline reload showed cached
  shell unreachable screen; zero console errors. Root hosted `m3-visual` rerun
  also passed after scope-relative SW changes (token gate, adaptive levels,
  cards, 360 px, SW active/controls, offline shell/back online); refreshed docs
  screenshots.
- Browser-mode/UI behavior unchanged: earlier hosted CDP checks (token gate,
  adaptive levels, routine cards, 360 px layouts, service worker/offline shell)
  remain covered by tests and the browser path has no desktop shell/window
  controls/wrapper; headless sizing checks from M3.5 remain valid (Large
  11.66 px / 2 px at 1140, Compact 10 px / 3 px, 360 scroll fallback).
- Manual desktop smoke history: M1 task loop, M2 notes/day detail, M3.5
  auto-fit/Large-Compact, M3.6 custom frame controls/maximize/restore/minimize/
  close/header-brand double-click/Compact relaunch persistence verified via UI
  tests + CDP + real `PrintWindow` captures; docs screenshots `today-panel.png`
  (Large 1164 × 444) and refreshed `compact-heatmap.png` (Compact 844 × 328)
  captured from the seeded final Tauri window then composited over a neutral
  backdrop with a rounded 22 px clip (no notch cutouts) because GDI PrintWindow
  renders transparent margins black; seeded DB removed afterwards.
- UI production bundle sizes (v1.1.0, built under Node 22.24.0): initial **97.60 KB gzip JS** (raw 324.24 KB, `index-Ca1dkXN0.js`; `check:bundle` level-9 metric **96.52 KB**, 3.48 KB headroom), CSS **11.48 KB** (`index-Dcs6Onju.css`; 11.35 KB check, 8.96 KB headroom), HTML 0.49 KB; lazy `ProjectsBoard` 10.56 KB, `projectHelpers` 4.18 KB, `browserLocalBackend` 7.14 KB, `demoBackend` 3.44 KB, `hostedOfflineBackend` 1.82 KB, `ConsistencyBoard` 3.63 KB, `schedule` 1.08 KB, `builders` 4.76 KB, `ShareCardDialog` 3.94 KB, `TagsDialog` 3.27 KB, `BackupDialog` 1.86 KB, `MoveTaskDialog` 1.09 KB, `ShortcutsDialog` 0.88 KB.
- **M4.5 physical day tags phase 1 + security audit (ADR 0015, 2026-12-20):**
  schema migration 0004 `day_tags` + sync schemaVersion 4; server day-tag
  routes; desktop tag/QR commands + local Rust qrcode SVG; `?tag=` deep-link
  resolution; past-day completion toggles/heatmap refresh; lazy desktop Tags
  dialog/QR sheet; security fixes (sync redirect rejection test, CSP
  `object-src 'none'` + COOP/CORP, Tauri CSP hardening, HSTS templates,
  private-file permissions, CSPRNG token doc). Core tests 73 (tag CRUD/sync
  tombstones/mismatch), desktop 12 (tag URL/QR + redirect rejection + sync
  roundtrip/settings/fingerprint), server 16 (day-tag route flow + schema v4 +
  headers), UI 132/14. Real release portable (`Ularis.exe` 16,742,912 bytes +
  `web/`) CDP + seeded DB: footer Tags/Sync/Year fit Large 1164×444 and Compact
  844×328 (footer 746×34; Tags 42×24, Sync 53×24, Year 98×24 inside; brand gap
  27; docWidth 844); Day tags dialog opened; created/assigned 2026-12-09;
  actual QR label download `Downloads/ularis-day-tags.html` 13,674 bytes with
  `<svg`, tag ID, label, NFC NDEF note; scanning full `?tag=` URL opened
  "December 9, 2026" past day and completed an open Exercise task; zero console
  errors; screenshots refreshed. Final clean release PID 34448 left running
  from empty schema-v4 DB (61,440 bytes) with no sync-settings/token/tag base.
  Always-open station helper, in-app NFC write, physical QR/NFC/phone hardware
  tests, and phone PWA offline queue remain future (one-off task transfer was
  delivered in v0.17).
- **v0.16 header Settings menu refinement (2026-12-20):** footer Tags/Sync/Year
  pills + header Phone pill consolidated into one Settings pill/dropdown
  (desktop Phone access/Day tags/Sync/Year overview; browser/PWA Year overview
  only); footer now Today stat + plain legends. UI/SyncControls tests updated
  (132/14 still pass): desktop/browser menu contents, keyboard ArrowDown/Escape
  focus return, manual sync via menu item, clean footer keyboard tab order.
  Real release portable CDP: Settings 85×34, Large headerFits true brand gap
  337; footer 754×27 with 0 buttons/text `Today… Less More Scheduled`; menu
  232×153 inside viewport at x804..1036/y69..222 with 4 items (Phone access Off
  focused first, Day tags QR/NFC, Sync settings: Sync, Year overview HTML ·
  print to PDF); ArrowDown focuses Day tags, Escape closes/focuses Settings;
  opened Tags/Sync/Phone dialogs from menu and stopped Phone; Compact 844×328
  Settings 85×34, headerFits true, brand gap 17, footer 746×27 0 buttons,
  headerOverflow false/docWidth 844; zero console errors; screenshots refreshed;
  final clean release PID 34448 from empty 61,440-byte schema-v4 DB.
- **v0.17 one-off task transfer (M4.5 phase 2, 2026-12-20):** core
  `Database::transfer_task` moves an active one-off task to another local date,
  preserving title/notes/completion/created, same-date no-op, rejecting routine
  occurrences validation, NotFound for unknown/soft-deleted IDs, and heatmap
  summaries follow the new date (core 74 tests); authenticated server
  `POST /api/v1/tasks/{id}/transfer {taskDate}` integration test covers old/new
  day lists, routine-occurrence 400 validation, bad-date 400 validation
  (server 17); desktop Tauri command + HTTP/demo backend parity; UI lazy
  `MoveTaskDialog` (1.02 KB gzip) + compact Move arrow only on one-off Today/
  past rows, App refresh of today/past lists + heatmap, and App test moving a
  past task to today (133 UI/14 files). Build initial 99.50 KB gzip JS
  (`index-BklRs4hZ.js`) + lazy MoveTaskDialog 1.02 KB (`MoveTaskDialog-BICGPmbh.js`)
  + TagsDialog 3.10 KB (`TagsDialog-xBFJYuap.js`) / 7.52 KB CSS
  (`index-DvCVP5RG.css`) / 0.50 KB HTML (~0.5 KB initial JS headroom). Real
  release portable (`release/Ularis/Ularis.exe` 16,772,608 bytes + `web/`)
  CDP + seeded DB: opened Dec 8 2026 past day, only one-off "Transfer check" had
  a Move arrow (routine Exercise row had none), dialog title `Move task` with
  default date 2026-12-20 and explanatory copy, clicking `Move task` closed the
  dialog, past day refreshed without the task, Today showed the open task row
  with Move arrow; zero console errors. Final clean schema-v4 release PID 33400
  left running from empty 61,440-byte DB with no sync-settings/token/tag base.
  Always-open station helper, in-app NFC write, physical QR/NFC/phone hardware
  tests, and phone PWA offline queue remain future (hardware items deferred
  pending owner funds in v0.18).
- **v0.18 release engineering + M4.5 hardware deferral/name research
  (2026-12-20):** aligned single-source version **0.18.0** across
  `package.json` workspaces, `package-lock.json`, `Cargo.toml` workspace,
  `Cargo.lock`, `apps/desktop/src-tauri/tauri.conf.json`, and new
  `CHANGELOG.md`; added `scripts/check-version.mjs` (`npm run version:check`,
  included first in `npm run check`). Portable script now reads version, writes
  version/deferred-hardware/integrity README text, and writes
  `release/Ularis/SHA256SUMS.txt` (14 files: exe + web assets; all 14 verified;
  exe SHA-256 `914b4ca430957caeca9bb634da27afb4e212412b9275c3999710cf13e819de8f`);
  release exe is 16,772,608 bytes with Windows FileVersion/ProductVersion
  **0.18.0** (UI hashes unchanged: initial 99.50 KB gzip JS
  `index-BklRs4hZ.js` + lazy MoveTaskDialog 1.02 KB/TagsDialog 3.10 KB / 7.52 KB
  CSS `index-DvCVP5RG.css` / 0.50 KB HTML). Added
  `npm run package:windows:installer`; NSIS built
  `target/release/bundle/nsis/Ularis_0.18.0_x64-setup.exe` **4,599,566 bytes**
  SHA-256 `45736a06abb07e415137c2802fc75b4e496ae6a9d4846998cb2574bd3293b479`
  (clean-profile install/upgrade/uninstall not yet executed). Added
  `npm run package:linux` script for `.deb`/AppImage (not yet built locally).
  `npm audit --omit=dev --audit-level=high` reports 0 vulnerabilities locally;
  CI gained version check + `security` job (npm prod audit + RustSec
  `cargo audit`) and new `.github/workflows/release.yml` tag workflow uploading
  Windows portable zip/NSIS + Linux `.deb`/AppImage with checksums — both YAML
  files parse, **CI/release workflows still not run on GitHub**. `npm run check`
  exit 0 (version check + 133 UI/14 files + 74 core + 12 desktop + 17 server + 3
  doctests, lint/tsc/fmt/clippy clean). Docs: `docs/release.md`,
  `docs/name-research.md` (Tabular taken by active products; candidates Fernwins,
  Plotfern, Yeargrove, Tallyear), roadmap v0.18 owner deferral, ADR 0015
  addendum. Final clean release portable launched from empty schema-v4 DB
  **PID 33560** (61,440 bytes; no sync-settings/phone token/tag base); Desktop
  shortcut verified. Linux/CI runs and clean-profile installer verification
  remain M5 open; M6 hardening/v1 next.
- **v0.19.0 Ularis rename (2026-12-21):** completed content rename from working
  name Tabular -> **Ularis** (derived from Tabularis) across UI/PWA strings,
  `@ularis/ui` + `@ularis/desktop` packages, `ularis-core`/`ularis-server`/
  `ularis-desktop` crates/lib/binary, Tauri identifier `com.ularis.desktop` and
  window title, release folder/artifacts (`release/Ularis`, `Ularis.exe`,
  `Ularis_0.19.0_x64-setup.exe`), CI/release workflow artifact names, deploy
  `nginx-ularis.conf.example` + `/ularis/` examples, export/QR filenames
  (`ularis-task-*`, `ularis-day-*`, `ularis-<year>-overview`,
  `ularis-day-tags.html`), docs/skill (`verify-ularis`), and version 0.19.0.
  Safe legacy migrations added + tested: desktop copies legacy
  `%APPDATA%\com.tabular.desktop\tabular.db` + settings/token once into
  `com.ularis.desktop` when new DB absent (legacy untouched, existing new DB
  never overwritten; desktop test `legacy_working_name_data_is_copied_once_
  without_touching_source`); server prefers `ULARIS_*` env / `ularis.db` with
  legacy `TABULAR_*` env and existing working-dir `tabular.db` fallbacks (env
  precedence unit test); `host:pwa` accepts legacy env vars and copies legacy
  desktop data; UI `ularis.authToken`/`ularis.layout`/`ularis.tagBaseUrl` read
  and migrate `tabular.*` keys (3 new UI tests). Restored CSS
  `font-variant-numeric: tabular-nums` after bulk rename caught the technical
  keyword. `npm run check` exit 0: version check 0.19.0 + **136 UI/14 files +
  74 core + 13 desktop + 17 server lib + 1 server main + 3 doctests**;
  lint/typecheck/fmt/clippy clean. Build initial 99.60 KB gzip JS
  (`index-DPxIVI1W.js`, ~0.40 KB headroom) + MoveTaskDialog 1.02 KB
  (`MoveTaskDialog-5Gcog_el.js`) + TagsDialog 3.16 KB
  (`TagsDialog-DDNJeKqT.js`) / 7.52 KB CSS (`index-DvCVP5RG.css`) / 0.50 KB
  HTML. Commits `9a679bb` (content rename) + `6b6e292` (docs/skill rename) +
  `6e30050` (name/plan) + final evidence docs commit. Repo folder moved
  `C:\path\to\Tabular` -> `C:\path\to\Ularis` (old
  folder removed; session moved; old release/Tabular + old NSIS artifact
  removed). Rebuilt portable `release/Ularis/Ularis.exe` **16,789,504 bytes**
  (FileVersion/ProductVersion 0.19.0, SHA-256
  `b91f6e39b4fe6cdaf14228b219f23493993d914ac6723b2015bc6841998b2582`),
  SHA256SUMS 14/14 verified, `Ularis.lnk` verified/old `Tabular.lnk` removed;
  rebuilt NSIS `Ularis_0.19.0_x64-setup.exe` **4,604,548 bytes** SHA-256
  `ec5b1e8c4de855e458e43fedc8354b1e4cc40b0431f944d058015b86969f84a5`
  (unsigned, not installed). Release server health returned
  `service:"ularis-server", version:"0.19.0", authRequired:true`; seeded Tauri
  CDP title `Ularis — daily consistency tracker`/brand Ularis Large 1164x444
  panel open + Compact 844x328 panel hidden; hosted m3-visual refreshed all 7
  docs screenshots with Ularis branding and passed adaptive/cards/mobile/
  service-worker/offline/back-online checks. Legacy migration runtime verified
  (new 61,440-byte `com.ularis.desktop/ularis.db` copied from empty legacy
  `com.tabular.desktop/tabular.db`, legacy untouched); final clean release
  launched from renamed folder **PID 23000**, title Ularis, empty schema-v4 DB
  61,440 bytes. Review `docs/reviews/2026-12-21-tabular-to-ularis-rename-review.md`;
  Linux/CI runs, clean-profile NSIS install/upgrade/uninstall, cargo audit, and
  formal Ularis trademark/domain/store clearance remain open.
- **v0.20.0 MIT license + completed NSIS installer + GitHub remote/CI
  (2026-12-21):** added root `LICENSE` (MIT, Copyright (c) 2026 Ularis
  contributors), license/repository/homepage/bugs metadata in package
  manifests, Cargo workspace/member crates, and Tauri bundle (publisher
  `Ularis`, GitHub homepage `https://github.com/OopsieLazy/ularis`,
  `licenseFile` license page); `version:check` now also verifies `license: MIT`
  and root `LICENSE`. Completed NSIS config in `tauri.conf.json` (`installMode:
  currentUser` -> `%LOCALAPPDATA%\Ularis`, English language/no selector,
  installer icon `icons/icon.ico`, silent `embedBootstrapper` WebView2, license
  page). Verified NSIS silently end-to-end on current Windows 11 profile:
  installed 0.19.0 (`Ularis_0.19.0_x64-setup.exe /S`) -> Desktop + Start Menu
  `Ularis.lnk` + uninstall registry `Ularis` 0.19.0 created -> launched
  installed app title `Ularis` -> CDP added task `NSIS upgrade check
  2026-12-21` (DB hash `4d5c9920...6263`) -> installed `Ularis_0.20.0_x64-setup.exe
  /S` over it (exit 0: registry DisplayVersion 0.20.0, Publisher `Ularis`,
  URLInfoAbout GitHub homepage, CompanyName `Ularis`, exe FileVersion/
  ProductVersion 0.20.0; DB hash unchanged) -> launched installed 0.20.0 and
  confirmed task marker persisted -> `uninstall.exe /S` removed install dir,
  registry, Desktop + Start Menu shortcuts while preserving app-data DB hash and
  legacy `com.tabular.desktop` folder; restored clean 61,440-byte DB backup and
  removed seeded WebView2 profile, then rebuilt/relaunched portable release.
  Remaining limits: unsigned installer (SmartScreen possible), interactive
  wizard pages not visually clicked, separate clean OS VM/user profile not used,
  MSI/WiX/auto-update/GitHub Release publishing/code signing out of scope.
  Linux `.deb`/AppImage were built and launch-smoke verified separately on
  Ubuntu 24.04 WSL2 (see below; `release/linux/`); real Linux compositor and
  clean-VM install checks remain, and workflows are local-only/git-ignored.
  `npm run check` exit 0: version check 0.20.0 + **136 UI/14 files + 74 core +
  13 desktop + 17 server lib + 1 server main + 3 doctests**; build initial
  99.60 KB gzip JS (`index-DPxIVI1W.js`, ~0.40 KB headroom) + MoveTaskDialog
  1.02 KB + TagsDialog 3.16 KB / 7.52 KB CSS / 0.50 KB HTML (UI hashes
  unchanged). Rebuilt portable `release/Ularis/Ularis.exe` **16,790,016 bytes**
  (FileVersion/ProductVersion 0.20.0, SHA-256
  `8e4c7e40c5a8ead4d33f7d0b9a2402e835b68495b86948783b787775396950da`),
  `SHA256SUMS.txt` 14/14 verified, Desktop `Ularis.lnk` -> portable exe; NSIS
  `Ularis_0.20.0_x64-setup.exe` **6,503,681 bytes** (6.20 MiB) SHA-256
  `5f5b19226e079353e1bf650ad7767f11638682ffb4c4fb9404cc6ac12deb75b4`
  (unsigned; old 0.19 installer removed); final clean portable release running
  **PID 22976**, window rect 1164x444 Large/panel open, title `Ularis`, empty
  schema-v4 DB 61,440 bytes; legacy folder untouched; install dir/Start Menu
  shortcut absent, old `Tabular.lnk` absent. GitHub `origin` =
  `https://github.com/OopsieLazy/ularis.git`; `main` pushed; first CI run
  `50737516433` on `ff98f26` success (UI checks, Rust checks, Dependency audits
  `npm audit --omit=dev` + RustSec `cargo audit`). Review
  `docs/reviews/2026-12-21-nsis-license-release-review.md`.
- **M4 Sync complete (ADR 0014 phase 1+2, 2026-12-20):** core tests cover merge
  symmetry/idempotence/LWW/tiebreak, routine-occurrence different-id collapse,
  tombstone propagation into active queries, atomic rejection of invalid
  rows/empty active notes, and schema-version mismatch rejection. Server test
  covers `POST /api/v1/sync` auth 401, empty snapshot, task+note merge visible
  through ordinary reads, newer-wins/older-ignored LWW, >128 KiB snapshot (400
  tasks) accepted under 4 MiB route limit, blank-title validation 400, schema
  mismatch 400, and ordinary routes still 413. Desktop tests cover settings
  validation/persistence/endpoint normalization, fingerprint changes, no-redirect
  rejection, real local server roundtrip (push/pull, wrong token error, offline
  outcome, idempotent second sync, auto-skip), plus existing token/URL tests.
  Real release portable (`Ularis.exe` 16,448,512 bytes + `web/`) CDP +
  token-protected server check: footer Sync opened accessible dialog (labels
  Server URL/Access token/Device name, status region, Sync now/Save/Close);
  manual sync pushed local task and pulled server task + server day note that
  refreshed live in UI; offline URL showed Offline message with local task
  still visible; restoring URL synced again; new local task auto-synced to
  server; compact 844×328 header unchanged (brand gap 27) and footer 746×34
  with Sync 65×24 inside; zero console errors. Large/Compact screenshots
  refreshed with Sync footer button; final clean release PID 23564 left running
  from empty DB with no sync-settings/token files. Phone PWA remains online-only
  (no offline phone write queue).

The repository keeps GitHub Actions workflow files **local-only and git-ignored**
(`.github/workflows/` is untracked on purpose to keep the public repo pure). If
you wire them locally, the intended CI runs version metadata, UI/Rust checks,
and npm/Rust dependency audits on pushes/PRs to `main`, and the release workflow
builds Windows portable/NSIS + Linux `.deb`/AppImage artifacts and checksums on
`v*` tags (or manual dispatch). Run `npm run check` locally before committing;
full release steps/checklist: [`docs/release.md`](release.md).

### Portable Windows folder, installers & unique HTTPS URL

- **Build folder + shortcut:** `npm run package:windows` runs the Tauri release
  build without installers and writes git-ignored `release/Ularis/` containing
  `Ularis.exe` (version 0.32.0), `web/` PWA assets, `README.txt` (version,
  current Settings list incl. Tasks CSV/Share card/Backup/Shortcuts, recurring
  schedule edit, phone/Sync/day tags, Move tasks, Integrity, deferred hardware,
  legacy-Tabular-upgrade notes; portable README refreshed in v0.28.0), `SHA256SUMS.txt` (SHA-256 for exe + web assets), and
  `Create Desktop Shortcut.cmd`; it also creates `Desktop\Ularis.lnk` pointing
  at the folder. Drag the folder into an apps folder; if moved, run the
  included `.cmd` to refresh the shortcut. Data stays in
  `%APPDATA%\com.ularis.desktop\ularis.db`, so moving/updating the folder
  keeps tasks/notes. WebView2 Runtime is required (preinstalled on Windows
  10/11). Remove the folder to uninstall the app; delete app-data separately to
  erase data. Verify with `certutil -hashfile Ularis.exe SHA256`,
  `Get-FileHash .\Ularis.exe -Algorithm SHA256`, or Git Bash
  `sha256sum -c SHA256SUMS.txt`.
- **NSIS installer:** `npm run package:windows:installer` writes
  `target/release/bundle/nsis/Ularis_<version>_x64-setup.exe` (unsigned;
  code signing out of scope). Silent current-profile install 0.19 -> create
  task -> upgrade 0.20 preserving DB -> uninstall preserving app data verified
  at v0.20.0; a separate clean OS VM/interactive wizard visual check remains
  optional before v1.
- **Linux bundles (v0.20.0, Ubuntu 24.04 WSL2):** `npm run package:linux` built
  `Ularis_0.20.0_amd64.deb` (7,396,918 bytes, SHA-256 `483f835a...5eede3`,
  depends `libwebkit2gtk-4.1-0, libgtk-3-0`) and
  `Ularis_0.20.0_amd64.AppImage` (85,445,112 bytes, SHA-256
  `6a9475bf...76d8d2`); full `npm run check` passed on Linux; extracted `.deb`
  binary and AppImage launched under Xvfb+openbox (`Ularis` window 1164x444,
  empty 61,440-byte schema-v4 DB in `~/.local/share/com.ularis.desktop/`), and
  the Linux release server passed health/auth checks. Real compositor
  frameless/transparency/resize, package-manager clean-VM install, and end-user
  install guide sign-off remain manual checks. On WSL use a clean Linux `PATH`
  when bundling (see `docs/install.md`).
- **Unique HTTPS URL:** behind Caddy/nginx use a unique hostname
  (`https://ularis.example.com`) or a stripped unique path
  (`https://apps.example.com/ularis/`). Templates:
  `deploy/Caddyfile.example`, `deploy/nginx-ularis.conf.example`; details in
  `docs/hosting.md`. Keep Ularis bound to loopback with `ULARIS_AUTH_TOKEN`,
  preserve Host, add no CORS, and include the trailing slash for `/ularis/`.
  The build uses relative assets/API/manifest and scope-relative service worker,
  so no rebuild or path-specific server config is needed.

### Manual desktop smoke checklist (Windows)

1. Run `npm run tauri --workspace @ularis/desktop -- build --debug --no-bundle`
   and launch `target/debug/ularis-desktop.exe`.
2. The window opens as the frameless rounded card widget at **1164 × 444**
   logical (12 px transparent margin + 1140 × 420 card; main 1104 × 340) with
   the Day panel on Today and the quick-add input focused. No "Demo" badge
   appears (real SQLite is active). Check the frame: paper card with rounded
   corners/soft shadow, inset ring/hairline, **no** separate titlebar or notch
   cutouts. The existing header is the top line — logo left, then tabs/year/
   Large-Compact/Today, then a matching pill of circular Minimize / Maximize /
   Close buttons at the far right; nothing overflows or overlaps at this width or
   at Compact. Browser/PWA does not show a window-control pill or card frame.
3. Test the frame: click **Maximize window** (window fills the work area
   edge-to-edge; margins/shadow/radius/hairline/handles disappear; button becomes
   **Restore window**); click Restore (back to 1164 × 444); double-click the
   header brand/logo (toggles maximize via the `data-tauri-drag-region="deep"`
   header); drag the brand/empty header area to move the window (header buttons
   and window controls should still click normally); resize from the invisible
   edge/corner handles; click **Minimize window** then restore from the OS
   taskbar. **Close window** should exit cleanly (relaunch for the next steps).
4. Type a task and press Enter. The row appears and the input stays focused.
   Type a second task and press Enter. Below quick-add, the `Day` date field
   defaults to Today; change it to tomorrow, add a task, confirm the polite
   "Task added for <date>." notice, the task staying off Today's list, the date
   resetting to Today, and selecting tomorrow's heatmap square showing that task
   read-only. Also try a past date (rejected with a notice).
5. Check the first task. Its checkbox turns green, the title gets a line
   through, today's square gets the ink ring + level-1 green, and the footer
   reads "Today: 1 of 2 tasks done".
6. Expand **Daily note** at the bottom of the panel, type a sentence, and wait
   ~0.5 s → status shows **Saved**. Collapse the note → one-line preview shows
   your text.
7. Use the heatmap: Tab to today's square, then arrow keys move by day/week,
   Home/End jump to Jan 1/Dec 31, Enter opens the focused day. In day detail the
   header shows a `‹ Today` pill, the date, and a read-only task list + note.
   Type a note on that day, click `‹ Today`, and confirm the Today view returns.
8. Switch the header tab to **Tasks**: the toolbar shows "Recurring tasks", the
   input, a 7-button weekday picker (Mon–Sun all pressed by default), and "+".
   Add a daily task ("Exercise") with all days selected → a card appears with
   `Daily · 0%` and an outlined future/today grid. Also create a weekday task
   (e.g. deselect Tue/Thu/Sat/Sun, add "Gym") → card meta lists its weekdays;
   on Overview it appears in Today only if today is selected, and only scheduled
   days show a centered heatmap dot (solid done / half partial / hollow missed
   or open / faint upcoming) plus footer `Scheduled` legend. Switch back to
   **Overview** → today's task list contains "Exercise" with a **ROUTINE** badge,
   no edit/delete icons, and a working checkbox; checking it fills the today
   schedule dot and updates its aria/tooltip schedule line. Return to Tasks →
   card shows 100% (1/1 days), current streak 1 day, today's square green with
   ink ring. Rename inline (pencil → Enter), archive with the inline two-step
   confirmation → card becomes muted "ARCHIVED", today's open occurrence
   disappears, history stays.
9. On Overview, confirm the grid fills the white card width in the default
   **Large** mode (cells larger than 10 px, no horizontal scrollbar). Click
   **Compact**: the Day panel disappears, the widget window shrinks to
   **844 × 328** logical (card 820 × 304/main 784 × 224), the grid uses the
   small 10 px cells, and the button shows pressed. Click **Large** again: the
   panel/window state before Compact is restored at 1164 × 444. With the panel
   hidden, selecting a heatmap day or clicking Today from Compact opens the
   panel in Large mode.
10. Click the header **Today** toggle on Overview. The panel disappears and the
    window shrinks to 844 × 328. Click **Today** again to restore the panel and
    1164 × 444. Opening Tasks widens the window; returning to Overview restores
    the panel-derived or Compact width.
11. **Persisted layout:** with Compact active (or Today hidden in Large), close
    and relaunch. The app should reopen in Compact (or panel-hidden Large) with
    the compact window footprint and the header controls/handles intact;
    clicking Large (or Today) restores the panel and 1164 × 444. Clear WebView site data
    / remove `ularis.layout` from localStorage to reset layout defaults.
12. Close and relaunch. Tasks, routines, notes (today and the other day), and
    checked state are still there. Clearing a note's textarea and waiting for
    Saved removes it. Selected tab/year/day and note-editor open state reset to
    Overview/today/default by design.
13. Try editing a one-off task title (click it, change, Enter), deleting a
    task (trash → Undo bar → Undo), and switching years. With more than 8
    completed tasks on one day, smaller days in the same year render lighter
    (adaptive scale).
14. Data is at `%APPDATA%\com.ularis.desktop\ularis.db`; layout preference is
    in the WebView2 localStorage under `%APPDATA%\com.ularis.desktop`
    (`ularis.layout`, not in the DB). To reset test data, close the app and
    delete the app-data folder (it is not in the repo).

## 6. How to make common changes

### Add a database migration

1. Create `crates/core/migrations/000N_short_name.sql` (next number, forward-only;
   never edit a released migration). Current migrations: 0001 tasks/day_notes,
   0002 routines/`tasks.routine_id`, 0003 `routines.weekdays_mask` (default
   127 = all days; CHECK 1..127).
2. Add a `Migration { version: N, name: "short_name", sql: include_str!(...) }`
   entry to `MIGRATIONS` in `crates/core/src/storage/migrations.rs`.
3. Update the migration tests (fresh DB asserts the latest version; add focused
   tests for new constraints and upgrade-from-previous-version where
   relevant — e.g. 0002 leaves existing one-off tasks untouched).
4. Run `cargo test -p ularis-core`.

### Add a UI feature

1. Put pure logic in `apps/ui/src/features/<feature>/<name>.ts` with a colocated
   `<name>.test.ts` (Vitest).
2. Keep components in `.tsx` files whose names do not differ only by case from
   another file in the same folder (Windows/macOS portability).
3. Use the CSS custom properties in `src/styles.css`; add new tokens there.
4. Preserve the compact layout, keyboard focus rings, and heatmap priority.
5. Run `npm run check:ui`.

### UI data flow (Milestones 1–3)

- Components never call `invoke`/`fetch` directly. They use `TaskBackend`
  methods through hooks:
  - `useTaskData` — today's tasks + yearly adaptive summaries + optimistic
    mutations, plus `refreshTasks()` called after routine add/rename/schedule-edit/archive;
  - `usePastDayTasks` — read-only tasks for a selected non-today day;
  - `useDayNote` — daily note load, 500 ms debounced autosave, serialized save
    chain, flush/retry/clear, keyed by `{backend, date}`;
  - `useRoutineData` - Tasks board load only when active, keyed by
    `{backend, year, today}`, create/rename/schedule-edit/archive reload;
  - `useToday` — local day tracking plus midnight rollover.
- `createBackend()` in `apps/ui/src/data/backend.ts` picks Tauri IPC
  (`tauriBackend.ts`) or hosted HTTP (`httpBackend.ts`) synchronously;
  `shouldUseDemoBackend()` detects Vite dev/`?demo=1` and `Root.tsx`
  dynamically imports `demoBackend.ts` for that path, `hostedOfflineBackend.ts`
  for hosted HTTP mode (separate `ularis-hosted-cache` IndexedDB + debounced
  `POST /api/v1/sync`; direct-HTTP fallback if setup fails, cached reopen when
  unreachable), and `browserLocalBackend.ts` for static browser-local mode
  (`?local=1`, remembered `ularis.storageMode=browser`, or explicit **Use this
  browser only**). Offline transport modules share `backendHelpers.ts`; keep
  them lazy. Tauri ignores the browser preference.
- JS argument names to Tauri commands are camelCase (`taskDate`) and map to
  snake_case Rust parameters (`task_date`). Command names stay snake_case.
- **Adaptive heatmap rendering:** `App` merges loaded summaries with today's
  live completed count, computes `yearPeak`, and passes it to
  `buildHeatmapWeeks(year, days, yearPeak)`. Do not drop the third argument or
  adaptive levels silently revert to the fixed table. `levelForCompleted`
  mirrors `crates/core/src/heatmap.rs`; keep both copies identical.
- **Heatmap cell sizing:** `ContributionHeatmap` takes `size: 'large' |
  'compact'` (App passes `heatmapSize`). Large measures the stage and applies
  fitted `--cell`/`--gap` inline; Compact leaves inline vars absent so CSS-root
  10 px / 3 px governs. Helper tests and mocked-width component test guard this;
  if you change weekday width/gap constants update `HEATMAP_WEEKDAY_RESERVE` and
  docs/ADR 0006.
- Heatmap cells/notes rely on delegated events + memoised `DayCell`s. Keep the
  exported `ContributionHeatmap`'s `onSelectDay` prop fresh: do not write custom
  memo comparators that ignore it (the delegated click handler reads it via a
  ref updated by an effect).
- **Routine mutations:** update `server`/`api` and Tauri together; core
  `list_day_tasks` materializes occurrences for shell-facing day lists while raw
  `list_tasks` stays pure. `useRoutineData` mutations reload the board before
  resolving so App can sequence `refreshTasks()`; keep that order so Overview
  never shows a stale routine occurrence/title. **Schedule editing (v0.28.0,
  ADR 0016):** `set_routine_weekdays(id, weekdays, today)` updates the existing
  `weekdays_mask` for the whole span (no migration/schema bump), soft-deletes
  open occurrences not matching the new mask, keeps completed rows, materializes
  today when newly due, and rejects archived routines. Mirror changes in demo and
  the `PATCH /api/v1/routines/{id}/schedule` `{weekdays,today}` route; UI card
  Edit schedule picker calls `useRoutineData.updateSchedule` then App
  `handleUpdateRoutineSchedule` refreshes Today.

### Add a Tauri command

The current commands live in `apps/desktop/src-tauri/src/lib.rs` (task CRUD,
summaries, notes, routines, panel resize). To add another:

1. Put business logic in `crates/core`; commands only translate arguments and
   errors (`CommandError { code, message }`).
2. Register commands in `tauri::generate_handler![...]`.
3. Add matching methods to `TaskBackend` in `apps/ui/src/data/types.ts` and all
   four adapters (`tauriBackend.ts`, `httpBackend.ts`, `demoBackend.ts`,
   `browserLocalBackend.ts`), plus the HTTP endpoint in `crates/server` and its
   server + mocked-fetch UI tests. Add UI tests for both success and failure
   paths.
4. Add only the permissions/capabilities actually needed. Keep the production
   CSP tight. Custom app commands need no extra capability; plugins do.
5. If a command changes window size, update BOTH `tauri.conf.json` and the
   `WINDOW_*` constants in `lib.rs` so launch size and toggle size match
   (currently **1164 × 444** open, **844 × 328** compact/panel-hidden with the
   amended ADR 0008 card widget; these include 12 px transparent margin on each
   side and the 1140 × 420 / 820 × 304 cards equal the working content
   geometry). Also keep `--widget-margin` and the card padding/gap CSS in sync
   if frame chrome changes.
6. Run `cargo clippy --workspace --all-targets -- -D warnings` and
   `npm run tauri --workspace @ularis/desktop -- build --debug --no-bundle`.

### Change note or heatmap behaviour

- **Note semantics:** validation lives in `crates/core/src/validation.rs`
  (`DAY_NOTE_MAX_CHARS`), clear/revive/UPSERT logic in
  `storage/day_note_repo.rs`. Never clear a note by deleting the row — keep the
  tombstone and wipe `body` so sync parity and privacy both hold. Mirror any
  behaviour change in `apps/ui/src/data/demoBackend.ts`.
- **Note autosave timing:** `NOTE_AUTOSAVE_MS = 500` in
  `features/tasks/useDayNote.ts`. Saves must stay serialized (single promise
  chain) and be flushed on blur, collapse, day change, panel hide, and year
  change. Hook tests use a short debounce; add cases for failure/retry or
  stale-date writes if you touch the logic.
- **Heatmap keyboard/tooltip:** update
  `features/heatmap/ContributionHeatmap.tsx` plus its colocated tests
  (`Home`/`End`, ±1/±7 arrows, clamping, Enter/Space, tooltip show/hide, roving
  tabindex). Keep `aria-label`s complete because the tooltip is decorative
  (`aria-hidden`). Keep only one cell at `tabIndex=0`.
- **Adaptive heat / routines:** scoring lives in `crates/core/src/heatmap.rs`
  (`heat_scale`, `heat_level_for`); stats/schedules in
  `storage/routine_repo.rs` + `domain/routine.rs`. Mirror TS changes in
  `features/heatmap/heatmap.ts` and `data/backendHelpers.ts` (shared by the
  offline adapters) / `data/demoBackend.ts`; keep `yearPeak`
  passed to `buildHeatmapWeeks`. Routine UI is `ConsistencyBoard` +
  `RoutineHeatmap` + `useRoutineData`; `RoutineHeatmap` is one `role="img"` (no
  per-cell tab stops) and shrinks to 4 px cells at ≤640 px so the full year fits
  a phone card. Archive is permanent by design; don't add unarchive without an
  ADR update. **Weekday schedules (ADR 0009):** `Routine.weekdays` is an ISO
  1–7 (Mon–Sun) sorted list serialized on `Routine`; core stores
  `weekdays_mask` (bit0=Mon..bit6=Sun, default 127 daily) with validation
  helpers. Keep `is_scheduled_on`, materialization filter, archive cleanup,
  stats/streaks (walk previous scheduled dates; today grace only when today is
  scheduled/open; best streak compares previous scheduled date), heatmap flags,
  demo mirror, and `features/routines/schedule.ts` labels/picker in sync.
  Existing `create_routine`/requests without `weekdays` stay daily; desktop/HTTP
  accept optional `weekdays`. Weekday schedule editing (v0.28.0, ADR 0016) uses
  `set_routine_weekdays` + `update_routine_schedule` + `PATCH
  /api/v1/routines/{id}/schedule`; it updates the same mask for the whole span,
  removes stale open occurrences, keeps completed rows, and materializes today
  when newly due.
- **Future one-off task dates (ADR 0009):** no schema change — `tasks.task_date`
  already supports any local day. Today quick-add's `Day` input uses
  `scheduleDate: null` to follow today, `min=today`, rejects past dates, and
  resets to Today after success; `useTaskData.addTask(title, taskDate = today)`
  only inserts into today's list when `taskDate === todayIso` (other dates show
  read-only in `usePastDayTasks` detail and become interactive when that date
  becomes Today). Keep room for the 22 px date row inside the 300 px panel.
- **Heatmap schedule markers (ADR 0009):** App enables `useRoutineData` on both
  tabs, builds `Map<date, {scheduled, completed}>` from routine
  `RoutineHeatmap.days` (today overridden from live tasks), and passes it to
  `ContributionHeatmap`. `scheduleCellStateFor` yields
  `done|partial|missed|open|upcoming`; CSS draws the teal-blue centered dot
  pseudo-element (`--schedule-accent`) with solid/half/hollow/faint shapes,
  and tooltip/aria/legend/caption describe counts. Toggling a routine occurrence
  refreshes routine data (`useRoutineData.refresh`). Keep the green adaptive
  count scale primary and never rely on colour alone; update
  `ContributionHeatmap` tests when touching markers.
- **Heatmap sizing (Large / Compact, ADR 0006):** `fitHeatmapMetrics` in
  `features/heatmap/heatmap.ts` computes `{ cell, gap }` from measured
  `.heatmap-stage` width, week count, weekday reserve (32 px = 24 px column +
  8 px gap), 10–24 px cell bounds, 2–6 px gap targeting 22%, and 10 px / 3 px
  scroll fallback. `ContributionHeatmap` owns the layout-effect measure +
  ResizeObserver and applies `--cell`/`--gap` inline only when `size='large'`
  (`data-size` reflects mode); Compact relies on CSS-root 10 px / 3 px. Keep
  helper constants in sync with `--weekday-width`/gap CSS. App state is
  `heatmapSize` plus `panelOpen`; `panelVisible = panelOpen && heatmapSize ===
  'large'`. Compact hides panel, flushes note, resets picked date, requests
  compact window (`setTaskPanelOpen(false)`) and keeps `panelOpen`; Large
  restores it; Today/selecting a day exits Compact; Tasks widens and Overview
  return uses `compact ? false : panelOpen`. Today and size toggles render only
  on Overview; size switching disables quick-add autofocus so focus stays on
  the header button.
- **Layout persistence (ADR 0007):** `features/layout/layoutPreference.ts`
  reads/writes localStorage key `ularis.layout` (`{heatmapSize, panelOpen}`)
  with safe per-field validation/defaults and try/catch around storage. `App`
  lazily initializes from it, saves via effect on layout change, and calls
  `backend.setTaskPanelOpen(false)` **once** on mount only when stored layout
  is Compact or panel-hidden (Large+panel-open uses the launch default with no
  extra IPC). Tests clear `LAYOUT_STORAGE_KEY` after each App test so persisted
  state cannot leak between tests. Selected year/day/tab/note expansion remain
  session-only.
- **Desktop widget frame (ADR 0008, amended, Tauri only):** `main.tsx` adds
  `html.desktop-shell` synchronously in Tauri; `App` (`isDesktopShell =
  backend.mode === 'local'`) toggles the class, subscribes to maximize state
  via `subscribeDesktopWindowMaximized`, wraps content in `.desktop-stage` >
  `.app.app--desktop`, marks the normal `.app-header` with
  `data-tauri-drag-region="deep"` (brand/empty area drags + double-click
  maximizes; built-in clickable guard keeps header buttons normal clicks), and
  renders `DesktopWindowControls` at the end of `.header-actions` (labelled
  "Window controls" group with three circular 26 px Minimize /
  Maximize↔Restore / Close buttons styled like the other header pill/icon
  controls) + 8 `DesktopResizeHandles` (4 px edges/8 px corners; removed when
  maximized) wired to `data/desktopWindow.ts` wrappers (no-op/catch outside
  Tauri). CSS scoped to `html.desktop-shell`/`.app.app--desktop` makes body
  transparent, draws 12 px margin CSS drop shadow stage, rounded 22 px paper
  card with browser-rhythm padding/gap (14/18/18 + 12) and inset ring
  `box-shadow`, inset hairline `::after`, header drag affordance (brand grab
  cursor/header user-select none), maximized edge-to-edge mode, and
  desktop-shell flex overrides so Compact content fills the fixed card under the
  ≤920 media rule. There is **no** titlebar/drag-zone/mask/notch markup or CSS.
  Window logical sizes live in `lib.rs` (`WINDOW_COMPACT=(844,328)`,
  `WINDOW_WITH_PANEL=(1164,444)`), `tauri.conf.json` (`1164×444`,
  min `384×324`, `decorations:false`, `transparent:true`, `shadow:false`), and
  CSS margin (12 px) + card padding/gap — keep them consistent so card size
  equals 1140×420/820×304. Capability permissions are limited to
  `core:window:allow-start-dragging`, `allow-start-resize-dragging`,
  `allow-minimize`, `allow-toggle-maximize`, `allow-close`. Browser/PWA renders
  no window controls/drag attr/wrapper/classes. Tests: `DesktopFrame.test.tsx`,
  `layoutPreference.test.ts`, App desktop-shell/persistence tests, fourth axe
  scan; runtime features verified via WebView2 remote debugging (see HANDOFF).
- **Hosted server/auth/PWA:** routes/handlers in `crates/server/src/lib.rs`
  mirror `data/httpBackend.ts`; auth env/token rules in `main.rs`/`AuthState`.
  Keep token comparisons constant-time, no token logging/URLs, JSON errors
  `{code,message}`, same-origin Origin/Host guard, security headers, and body
  limit intact. Run `cargo test -p ularis-server`; smoke live via
  `docs/hosting.md`. Service-worker changes: never cache `/api/*`/non-GET, bump
  `SHELL_CACHE` when shell strategy changes. `Root.tsx` token gate validates
  saved tokens and clears invalid ones; keep `httpBackend.test.ts` route/body
  assertions in sync with server routes.
- **Rollover:** pure helpers in `features/time/dayRollover.ts`; timers/focus
  resync in `useToday.ts`. App uses `pickedDate === null` to mean "follow
  Today" and `viewedYear === null` to mean "follow current year"; preserve those
  meanings when editing App state.
- **Browser-local storage (v0.31.0, ADR 0019; schema v5 since v0.33.0):**
  `browserLocalBackend.ts` stores one canonical schema-v5 JSON snapshot in
  IndexedDB database `ularis-browser` (store `kv`, key `snapshot`); imports
  validate before replacing data, saved v4 stores upgrade with empty
  `waitingOn`, and mutations serialize through a queue with rollback on failed
  writes. `browserMode.ts` owns the `ularis.storageMode=browser` preference and
  `?local=1`/`?local=0` overrides. Extend `browserLocalBackend.test.ts`
  (in-memory persistence adapter) for engine changes and use the real Chrome
  static smoke for IndexedDB/service-worker behavior; keep the backend lazy so
  the 100 KB initial JS budget passes. Data is per browser profile/origin -
  backup export/import uses the shared v4/v5 fixture policy.
- **Accessibility checks:** `src/a11y.test.tsx` runs axe-core on Today + day
  detail (`color-contrast` disabled in jsdom). If you add controls, extend that
  test and update measured contrast/CVD notes in `docs/ux.md`.

### Regenerate desktop icons

Edit `apps/desktop/app-icon.svg`, then from `apps/desktop`:

```bash
npm run tauri -- icon app-icon.svg
```

This writes desktop icons and mobile icon folders under
`apps/desktop/src-tauri/icons/`. The repo commits only desktop icon assets
(`android/` and `ios/` generated folders are removed because native mobile is
not planned yet). Remember XML comments cannot contain `--`.

### Add a server endpoint

1. Put domain/storage logic in `crates/core` (shared with desktop), not in the
   handler.
2. Add a route under the `/api` nested router in `crates/server/src/lib.rs`,
   using `ApiJson`/`ApiQuery` (plus `parse_id`/`parse_date` for path values)
   and returning `Result<Json<_>, ApiError>` so errors stay JSON
   `{code,message}`, never SPA HTML. Keep handlers thin: parse transport values, call `with_db(&state,
   move |db| …)`, map into the response. Remember `require_auth`,
   `reject_cross_origin`, the 128 KiB `DefaultBodyLimit`, and security headers
   wrap the whole `/api` router; keep health/auth/check public/protected rules
   intact.
3. Extend the request/response body structs with camelCase serde matching
   `apps/ui/src/data/httpBackend.ts`; map core `Validation`/`NotFound`/`CoreError`
   through `ApiError` (storage errors sanitized + logged, never leaked).
4. Add a `TaskBackend` method in `types.ts` and implement it in
   `tauriBackend.ts` (plus desktop command), `httpBackend.ts` (route/body +
   mocked-fetch test), and `demoBackend.ts`. Update `demoBackend` tests.
5. Add a `tower::ServiceExt::oneshot` integration test in `crates/server` covering
   success, validation failure, JSON error shape, and auth behavior; update
   `docs/ARCHITECTURE.md` route/table + ADR 0005 if security semantics change.
   Run `cargo fmt --all`, `cargo clippy --workspace --all-targets -- -D
   warnings`, `cargo test --workspace`, and `npm run check`.

## 7. Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| `TS1149: File name ... differs ... only in casing` | Two files in one folder differ only by case. Rename one (see `ContributionHeatmap.tsx`). |
| Tauri build fails looking for WebView2 / linker | Install Visual Studio Build Tools C++ workload (Windows) or WebKitGTK dev packages (Linux). |
| `npm run dev:ui` says port 1420 is in use | Another Vite/Tauri dev process is running. Stop it; `strictPort` refuses to silently pick another port. |
| Server returns 404 HTML page for `/` | `ULARIS_WEB_DIR` does not point at `apps/ui/dist`. Run `npm run build:ui` and set the variable. |
| Server API path returns the UI | It should not: `/api/*` is nested before the static fallback. Check you are running the current build. |
| Server exits immediately: "refusing to listen on non-loopback address … without ULARIS_AUTH_TOKEN" | Deliberate safety gate. Set a ≥16-char random `ULARIS_AUTH_TOKEN`, or bind `127.0.0.1` and put HTTPS/VPN in front (see `docs/hosting.md`). |
| Browser shows token gate repeatedly / 401 after rotating token | Old token was cleared on 401; reload and enter the new token. Token is stored per browser/localStorage. |
| 403 `forbidden` "Cross-origin requests are not allowed" behind reverse proxy | Proxy rewrote `Host` so it differs from browser `Origin`. Preserve original Host (Caddy default; nginx `proxy_set_header Host $http_host`). Don't add CORS headers. |
| PWA install/offline unavailable on phone | Plain `http://<lan-ip>` is not a secure context. Use HTTPS reverse proxy/Tailscale or localhost; see `docs/hosting.md`. |
| Mini routine grids show blank/January on phone | Should be fixed by responsive 4 px cells at ≤640 px; verify CSS rebuild/version. `RoutineHeatmap` scrolls to newest weeks only if a tiny screen still overflows. |
| Large heatmap doesn't grow / looks like small cells | Check the window/card width: square cells fill width up to 24 px and stay 10 px + horizontal scroll below the fitted minimum on phones/narrow cards. Ensure `fitHeatmapMetrics` receives measured stage width and `ContributionHeatmap` has `size="large"`; resizing the window or hiding the panel increases available width. |
| Clicking Compact in a browser tab doesn't shrink the browser window | Expected: browser tabs cannot be resized by the page. Compact hides the Day panel and switches to the 10 px grid; the desktop Tauri window shrinks to 844 × 328 logical (820 × 304 content area). |
| Large/Compact or Today panel state not remembered | Layout is stored per browser/WebView2 profile in localStorage key `ularis.layout`; corrupt/blocked storage falls back to Large + panel open. Check site data isn't cleared/blocked; selected year/day/tab are intentionally not persisted. |
| Desktop relaunch starts large then shrinks to Compact/panel-hidden | Expected: WebView2 local layout restores just after mount and calls `set_task_panel_open(false)` once; final geometry is 844 × 328 compact. Large + panel-open uses the launch default with no resize IPC. |
| Header window controls/resize handles missing | Expected in browser/PWA/demo modes — the frame renders only when `backend.mode === 'local'` (Tauri) under `html.desktop-shell`. If missing in Tauri, check `main.tsx`/App class toggle and rebuilt embedded UI. |
| Window controls or resize handles do nothing in Tauri | Check `capabilities/default.json` still grants `core:window:allow-minimize`, `allow-toggle-maximize`, `allow-close`, `allow-start-dragging`, `allow-start-resize-dragging`; wrappers swallow errors, so inspect WebView2 devtools/console or test via CDP. Ensure handles aren't hidden by maximized state (`data-maximized=true`). |
| PrintWindow screenshot shows black corners around the widget | GDI PrintWindow cannot capture window transparency; transparent margins render black. Use actual desktop capture or composite the rounded 22 px clip over a neutral background for docs (see ADR 0008 verification). |
| Linux transparency/frame looks wrong around corners | Frameless transparent windows depend on compositor support; Linux launch was smoke-verified under Xvfb+openbox only, not a real compositor, so frameless transparency/resize remain unverified. Revert frame commits `4b356d7` + `b35e7b6` or try an opaque fallback if needed. |
| WSL `linuxdeploy` fails with "Permission denied" scanning `/mnt/c/WINDOWS/...` | The Windows PATH is inherited into WSL; prepend/use a clean Linux PATH (`PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$HOME/.cargo/bin`) when running `npm run package:linux`. |
| Cargo warns about a newer schema version | Open the DB with a newer Ularis build or restore a backup; the core refuses to read unknown future schemas by design. |
| Fonts/colours look different | Only system fonts are used; rendering varies slightly by OS. Palette tokens live in `apps/ui/src/styles.css`. |
| `npm install` fails resolving a version | Check `package.json` against `npm view <pkg> versions`; versions were pinned to the tested set on 2026-12-18. Use the committed `package-lock.json`. |

## 8. Working agreements

- Read `docs/HANDOFF.md` and `docs/roadmap.md` before making changes.
- Only build what the owner-approved roadmap allows; ask before adding
  dependencies, platforms, or scope.
- Document decisions in ADRs; update handoff and roadmap status.
- Do the senior-developer review after every code change.
