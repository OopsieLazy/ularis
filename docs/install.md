# Installing Ularis

Ularis runs as a desktop app on Windows and Linux, as a self-hosted
web/PWA for phone use, and as a static browser-local PWA (IndexedDB) with no
Ularis server. Everything is local-first: the desktop app stores its SQLite
database in your user profile and never needs an account or network.

## Windows (v1.1.0)

### Portable folder (no installer)

1. Build/download the portable folder (`npm run package:windows` creates the
   git-ignored `release/Ularis/` folder).
2. Keep `Ularis.exe` and the `web/` folder together; `web/` holds the PWA assets
   used by the built-in Phone access feature.
3. Run `Ularis.exe`. The included `Create Desktop Shortcut.cmd` recreates a
   Desktop `Ularis.lnk` shortcut after moving the folder. Portable copies
   update manually: download the newest release from
   https://github.com/OopsieLazy/ularis/releases (Settings -> Check for updates
   points portable users there instead of installing in place).
4. Verify files with `SHA256SUMS.txt` and `certutil -hashfile Ularis.exe SHA256`
   (or PowerShell `Get-FileHash .\Ularis.exe -Algorithm SHA256`, or Git Bash
   `sha256sum -c SHA256SUMS.txt`).

Requires Windows 10/11 with the WebView2 Runtime (preinstalled on current
Windows). Data lives in `%APPDATA%\com.ularis.desktop\ularis.db`; automatic
rolling JSON backups are saved in `%APPDATA%\com.ularis.desktop\backups\`
(newest 7 daily copies, refreshed each launch). Remove the
portable folder to uninstall the app.

### NSIS installer

- Build with `npm run package:windows:installer`; the installer is written to
  `target/release/bundle/nsis/Ularis_<version>_x64-setup.exe` plus the updater
  signature `.exe.sig` (unsigned until a certificate is supplied, so Windows
  SmartScreen may warn; see [`signing.md`](signing.md)).
- v1.1.0 installer is a current-user install (`%LOCALAPPDATA%\Ularis`), English
  with no language selector, embeds the WebView2 bootstrapper for offline
  runtime setup, publisher `Ularis`, GitHub homepage, MIT license page.
- Verified silently on a Windows 11 profile at v0.20.0: install 0.19.0 ->
  launch/create a task -> upgrade to 0.20.0 -> data preserved -> uninstall
  removes app files/shortcuts/registry while preserving app-data database and
  legacy `com.tabular.desktop` folder. The v1.1.0 installer was rebuilt
  locally and is unsigned; a separate clean Windows VM and visual interactive-
  wizard/license-page check are still recommended.
- **Updates (v1.1.0, published):** download the current release from
  https://github.com/OopsieLazy/ularis/releases/tag/v1.1.0. The installed NSIS
  app can use Settings -> Check for updates (signed GitHub Releases manifest;
  asks before download/install; an optional launch check defaults On and can be
  turned off in the dialog). The first updater-capable build must be installed
  manually once; portable copies and `.deb` installs update manually. v1.1.0
  Windows builds are unsigned because the owner backburnered the certificate
  subscription (SmartScreen may warn). Verify manual downloads against the
  published `SHA256SUMS-windows.txt` / `SHA256SUMS-linux.txt` (and the signed
  `latest.json` signatures); SHA-256 checks are not a SmartScreen trust
  substitute. See [`signing.md`](signing.md).
- Uninstall through Windows Settings -> Apps, or run the uninstaller in the
  install folder. App data in `%APPDATA%\com.ularis.desktop` is preserved unless
  you delete it yourself.

## Linux (v0.24.0 local artifacts; v0.25.0-v1.1.0 were Windows-only local rebuilds; v1.1.0 CI workflow builds Linux on tags; accepted v1.0.0 known issue)

Local `release/linux/` artifacts remain at **v0.24.0** because the temporary
WSL Ubuntu build environment was removed during the 2026-12-22 disk cleanup.
Rebuild on Linux/WSL to produce current `.deb`/AppImage packages (v0.25.0,
v0.26.0, v0.27.0, v0.28.0, v0.29.0, v0.30.0, v0.31.0, v0.32.0, v0.33.0,
v0.34.0, v0.35.0, v0.36.0, v0.37.0, v0.38.0, v0.39.0, v0.40.0, v0.41.0, v0.42.0, v1.0.0, and local v1.1.0 were Windows-only rebuilds; the v1.1.0 tag-release workflow builds Linux artifacts and an updater signature on ubuntu-latest; see docs/known-issues.md).

Build on a Linux host (or WSL) with Tauri's WebKitGTK build dependencies; see
[`development.md`](development.md#1-toolchain). Then run:

```bash
npm ci
npm run check
npm run package:linux   # .deb + AppImage
```

Outputs:

- `target/release/bundle/deb/Ularis_<version>_amd64.deb`
- `target/release/bundle/appimage/Ularis_<version>_amd64.AppImage`

v0.24.0 local build evidence (Ubuntu 24.04 under WSL2):

| Artifact | Size | SHA-256 |
| --- | --- | --- |
| `Ularis_0.24.0_amd64.deb` | 7,449,200 bytes | `468a016cdfdbd38583d4943320c85b3f4980d3624e8731da9c44753ce279f9a8` |
| `Ularis_0.24.0_amd64.AppImage` | 85,502,456 bytes | `1379f92773f43b3ffa9626541ffeee9abe1938d003c8e7e7d0dc2a4da54e5491` |

- `.deb` runtime dependencies: `libwebkit2gtk-4.1-0`, `libgtk-3-0`
  (installed automatically by `apt`/`dpkg` resolution). Install with:
  `sudo apt install ./Ularis_0.24.0_amd64.deb`.
- AppImage: make executable (`chmod +x`) and run. In environments without a
  FUSE mount (such as WSL), run with `APPIMAGE_EXTRACT_AND_RUN=1`.
- Local build copies/checksums are in git-ignored `release/linux/`
  (`SHA256SUMS.txt`; local artifacts remain v0.24.0). v1.1.0 Linux
  `.deb`/AppImage were built by GitHub Actions and published on the
  `v1.1.0` GitHub Release (`Ularis_1.1.0_amd64.deb` 8,596,616 B SHA-256
  `f1f53e8575e4055fcfa73931211cf4b8d89545f3d1051273cd3ee89f10e69f83`,
  AppImage 91,392,504 B SHA-256
  `c3131a24bf911465a3690495198292856ccfade65ecb407320ac32dd0e6f7b22`,
  AppImage signature 436 B); clean-VM/real Linux compositor checks remain open.
- Launch smoke verified under Xvfb + openbox (no real compositor): both the
  extracted `.deb` binary and AppImage opened a `Ularis` window at 1164x444 and
  created `~/.local/share/com.ularis.desktop/ularis.db` (61,440 bytes, empty
  schema v4). A real Linux desktop compositor (frameless/transparent window,
  resize handles) and package-manager install in a clean VM remain manual checks.
- On WSL, run the bundle command with a clean Linux `PATH` (excluding
  `/mnt/c/...` entries); otherwise `linuxdeploy` can fail scanning Windows PATH
  directories.

Desktop data lives in `~/.local/share/com.ularis.desktop/ularis.db`. The
self-hosted server release binary reported `ularis-server` version 0.20.0 with
health/401/200 auth checks passing on Linux; the v0.21.0 desktop artifact
launch smoke passed (`Ularis` 1164x444 + 61,440-byte DB); the v0.24.0 desktop
artifact launch smoke passed the same way.

## Static browser-local PWA (v0.31.0, no server)

`npm run build:ui` produces `apps/ui/dist/` with relative assets, manifest,
service worker, and offline shell. Upload that folder to any static HTTPS host
(Cloudflare Pages/Workers static assets, GitHub Pages, object storage). Then:

1. Open `/ularis/?local=1` (or the site root `/?local=1`) to open browser-local
   mode directly; alternatively open `/` and click **Use this browser only**
   when no Ularis server answers. The choice is remembered in that browser
   profile and `?local=0` clears it.
2. The header shows a **Browser only** badge. Tasks, task notes, daily notes,
   routines, heatmap summaries, year exports, and `Settings -> Backup` JSON
   export/import are stored in this browser profile's IndexedDB
   (`ularis-browser` database) with schema-v8 snapshots (saved v7/v6/v5/v4 stores upgrade with v8 scheduling defaults, empty projects + null/false task project fields, routine end-date, and waiting-on defaults). The
   service worker serves the cached app shell offline.
3. Keep JSON backups: clearing this browser's site data erases browser-local
   tasks/notes (backups are plain personal JSON, not encrypted). There is no
   server sync from browser-local mode yet. Imported day tags can resolve
   `?tag=` links; physical tag provisioning stays desktop-only.

Browser-local mode calls no server at all. If a same-origin Ularis server is
present and you want to use it, open `?local=0` (or clear the browser
preference) and use the hosted token gate/API described in
[`hosting.md`](hosting.md).

## Phone / self-hosted server

See [`hosting.md`](hosting.md) for token-protected server setup (Tailscale,
HTTPS reverse proxy, systemd/Task Scheduler), PWA install steps, backups, and
the desktop **Settings -> Phone access** host. The Phone access dialog shows
scannable QR codes for the Tailscale and Wi-Fi/LAN addresses (address only;
enter the access passphrase on the phone once). New tokens are easy 7-word
passphrases (v1.3.0; **New passphrase** rotates the existing code; type words
with spaces or hyphens and any capitalization; legacy 64-hex codes still work).
Use HTTPS or a trusted VPN such as Tailscale whenever the server is reachable
beyond loopback.

## Build from source

See [`development.md`](development.md) for prerequisites, `npm ci`, everyday
commands, and `npm run check`. Release steps and the checklist live in
[`release.md`](release.md).

## Data, backups, and migration notes

- Desktop database: `%APPDATA%\com.ularis.desktop\ularis.db` (Windows) or
  `~/.local/share/com.ularis.desktop/ularis.db` (Linux); schema v5 (v0.33.0
  adds `waiting_on`; opening an older database migrates automatically and v4
  JSON backups still restore). The desktop Settings menu also has an **Always
  on top** pin (`Off`/`On`); that preference lives in WebView2 localStorage
  `ularis.alwaysOnTop` (per Windows profile, not in backups/sync).
- Automatic desktop rolling backups: `backups/ularis-auto-YYYY-MM-DD.json`
  beside the database (newest 7 daily copies, refreshed each launch; private
  permissions on Unix). They are plain JSON containing personal task/note data
  (not encrypted; no tokens/sync settings), so keep them private and use
  Settings -> Backup for manual off-machine copies. Manual backup files are
  never pruned automatically.
- Server database: `ULARIS_DB_PATH` (default `ularis.db`), with legacy
  `TABULAR_*`/`tabular.db` fallbacks.
- Browser-local data: IndexedDB database `ularis-browser` (store `kv`, key
  `snapshot`, schema-v8 JSON snapshot; v7/v6/v5/v4 stores upgrade) scoped to the browser profile and site
  origin. Clearing site data erases it; download `Settings -> Backup` JSON
  copies for off-browser backup. Do not treat browser storage or JSON backups
  as encrypted.
- On first launch with no new database, Ularis copies legacy
  `com.tabular.desktop/tabular.db` plus `sync-settings.json` and
  `phone-host-token.txt` once and leaves the legacy folder untouched.
- Databases, `.env` files, tokens, and sync settings are local and git-ignored;
  never commit them.
