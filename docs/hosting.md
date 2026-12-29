# Hosting Ularis for phone and web

This guide is for running the small self-hosted Ularis server so a phone (or
desktop browser) can use the same shared UI as an installable web app. It is
written for a single owner on a home PC, LAN, or private VPN — **not** for
exposing Ularis to the public internet.

For architecture and security rationale see
[`decisions/0005-m3-server-api-auth-pwa.md`](decisions/0005-m3-server-api-auth-pwa.md).
For local development commands see [`development.md`](development.md).

## 1. What you need

- A Windows or Linux PC that stays on (or wakes) when you want to use Ularis
  from your phone.
- Rust toolchain to build (or a built `ularis-server` binary).
- Node.js + npm to build the shared UI once (`npm run build:ui`) so the server
  has web assets to serve.
- A phone on the same LAN/Wi-Fi, or connected via a VPN such as Tailscale.
- **HTTPS or localhost for PWA install/offline shell.** Browsers only register
  service workers and offer "Install app"/"Add to Home Screen" PWA behavior in a
  secure context. `http://localhost` / `127.0.0.1` counts as secure; plain
  `http://192.168.x.x` does **not**. Over plain LAN HTTP the UI still works
  online, but it cannot cache the shell/offline screen or install as a proper
  PWA. See §5 for HTTPS options.

## 2. Build

From the repository root:

```bash
npm install
npm run build:ui                       # writes apps/ui/dist (HTML, JS, CSS, manifest, sw.js, icons)
cargo build --release -p ularis-server
# Linux:   target/release/ularis-server
# Windows: target\release\ularis-server.exe
```

Keep the `apps/ui/dist` folder next to the binary (or point
`ULARIS_WEB_DIR` at it). Do **not** edit `apps/ui/dist` by hand; rebuild it.

## 3. Configure (environment variables)

| Variable | Default | Meaning |
| --- | --- | --- |
| `ULARIS_BIND` | `127.0.0.1:4173` | Listen address. Loopback is local-only. For LAN/phone exposure choose a specific address or `0.0.0.0:4173` / `:4173`, **with a token** (required — the server refuses to start on a non-loopback address without `ULARIS_AUTH_TOKEN`). |
| `ULARIS_DB_PATH` | `ularis.db` (working directory) | SQLite file to open/create and migrate at startup. Point this at a persistent data folder, not the repo. |
| `ULARIS_WEB_DIR` | `apps/ui/dist` (working directory) | Folder with the built UI/PWA assets. |
| `ULARIS_AUTH_TOKEN` | unset | Shared access token. Required for non-loopback binds; strongly recommended for any phone/network use. After trimming, must be **at least 16 characters**; use a long random token (32+ random bytes hex/base64). |
| `ULARIS_BACKUP_DIR` | unset (disabled) | Folder for automatic scheduled server JSON backups (v0.29.0). When set, the server writes a complete schema-v5 snapshot (v0.33.0; v4 backups still restore) at startup and every interval; keep this folder private. |
| `ULARIS_BACKUP_INTERVAL_HOURS` | `24` | Hours between automatic server backups (whole number 1?168; invalid values fail startup with exit 2). |
| `ULARIS_BACKUP_KEEP` | `7` | Number of newest automatic server backups kept (whole number 1?365; older canonical files are pruned, manual/unrelated files are untouched). |
| `RUST_LOG` | `info` | Optional tracing filter, e.g. `ularis_server=debug`. |

**Upgrading from the former working name (v0.19.0):** new `ULARIS_*` variable
names take precedence; if unset, the server still accepts legacy `TABULAR_BIND`,
`TABULAR_DB_PATH`, `TABULAR_WEB_DIR`, and `TABULAR_AUTH_TOKEN` (logging a
deprecation note). With no explicit DB env path, an existing working-directory
`tabular.db` is kept when `ularis.db` does not exist; an explicit env path
always wins. Update systemd/Task Scheduler unit files to `ULARIS_*` and rename
`tabular.db` to `ularis.db` when convenient. Desktop app data is copied once
from `com.tabular.desktop` to `com.ularis.desktop` when the new `ularis.db` is
absent (legacy folder left untouched).

Generate a token:

```bash
# Linux/macOS
openssl rand -hex 32

# Windows PowerShell (cryptographic RNG — avoid Get-Random for secrets)
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
-join ($bytes | ForEach-Object { $_.ToString('x2') })
```

Keep the token out of the repository, shell history where possible, screenshots,
and chat messages. Store it in a permissions-restricted env file (systemd
`EnvironmentFile` with mode 600) or user environment. Changing it and
restarting the server rotates access; browsers clear the stale token on the
next load/401 and ask for the new one.

**Do not put the token in a URL, query string, or reverse-proxy access log.**
The web app sends it as `Authorization: Bearer <token>` on same-origin requests.

## 4. Run on Linux (systemd)

Example layout:

```text
/opt/ularis/ularis-server          # release binary
/opt/ularis/dist/                   # apps/ui/dist copied here
/var/lib/ularis/ularis.db          # server database
/etc/ularis/ularis.env             # secrets + env vars, chmod 600, owned by root:ularis
```

`/etc/ularis/ularis.env` (example — replace the token; bind loopback when a
reverse proxy terminates HTTPS on the same machine, as recommended):

```ini
ULARIS_BIND=127.0.0.1:4173
ULARIS_DB_PATH=/var/lib/ularis/ularis.db
ULARIS_WEB_DIR=/opt/ularis/dist
ULARIS_AUTH_TOKEN=replace-with-a-long-random-token-at-least-16-chars
ULARIS_BACKUP_DIR=/var/lib/ularis/backups
ULARIS_BACKUP_INTERVAL_HOURS=24
ULARIS_BACKUP_KEEP=7
RUST_LOG=info
```

If you want the phone to connect directly over the LAN/Tailscale without a
reverse proxy, set `ULARIS_BIND=0.0.0.0:4173` (or the specific interface IP).
Without a token the server will refuse to start; keep the token set. Remember
plain LAN HTTP works online but does not install/offline-cache as a PWA — use
§5 for a proper HTTPS origin.

`/etc/systemd/system/ularis.service`:

```ini
[Unit]
Description=Ularis self-hosted server
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=ularis
Group=ularis
WorkingDirectory=/opt/ularis
EnvironmentFile=/etc/ularis/ularis.env
ExecStart=/opt/ularis/ularis-server
Restart=on-failure
RestartSec=2
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/lib/ularis

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo useradd --system --home /var/lib/ularis --shell /usr/sbin/nologin ularis
sudo mkdir -p /var/lib/ularis /opt/ularis /etc/ularis
# copy binary + dist as above; set ownership/permissions
sudo chown ularis:ularis /var/lib/ularis
sudo chown root:root /etc/ularis/ularis.env && sudo chmod 600 /etc/ularis/ularis.env
sudo systemctl daemon-reload
sudo systemctl enable --now ularis
sudo systemctl status ularis
curl -s http://127.0.0.1:4173/api/v1/health
# {"status":"ok","service":"ularis-server","version":"0.19.0","authRequired":true}
```

Check logs with `journalctl -u ularis -f`. Request logs are not emitted by
default; tokens are never logged. With `ULARIS_BACKUP_DIR` set, startup logs
`scheduled server backups enabled` and each success/failure logs
`server backup written` / `server backup failed; will retry`.

## 5. Reach it from your phone safely

Pick one of these. All keep the server off the public internet.

### Quick desktop-hosted option: desktop Settings → Phone access or `npm run host:pwa`

- The packaged Windows desktop app has **Settings → Phone access** in its
  header (v0.16 dropdown). Choosing it starts an embedded token-protected Ularis PWA/API server
  on the first free port in 4173–4182, bound to all interfaces, using the same
  local DB and a persistent token at
  `%APPDATA%\com.ularis.desktop\phone-host-token.txt`. New tokens are
  human-friendly 7-word passphrases (v1.3.0; existing 64-hex codes are kept
  until **New passphrase** is clicked). The dialog shows locally rendered QR
  codes for the phone-reachable Tailscale and Wi-Fi/LAN addresses (v1.2.0; scan
  with the phone camera instead of typing the IP; the QR carries the address
  only, never the token), the detected Tailscale address first
  (e.g. `http://100.x.x.x:4173/`), LAN address, and localhost, plus
  token/Copy/**New passphrase**/Stop controls. Keep the `web/` folder beside
  `Ularis.exe`, keep the app open, and scan/open the Tailscale URL on your
  phone (same tailnet) — enter the passphrase once (spaces or hyphens work;
  capitalization does not matter; use Show on the gate if needed). Closing the
  app or Stop phone access stops the server.
- From a source checkout on Windows or Linux, `npm run host:pwa` builds the UI
  and release `ularis-server`, uses the same per-user DB/token paths (or
  `ULARIS_DB_PATH`/`ULARIS_AUTH_TOKEN`), binds `0.0.0.0:4173`, prints
  Tailscale/LAN/localhost URLs + token, and hosts until Ctrl+C (`--no-build`
  skips rebuilding).
- The built-in host is plain HTTP protected by the token; Tailscale encrypts
  traffic inside the tailnet. Phone browsers cannot install the PWA/offline
  shell from a plain `http://` origin — for HTTPS/PWA install, use the reverse
  proxy templates below (or Tailscale HTTPS serve) with `deploy/`.
- `npm run host:pwa` is a convenience host for a dev/desktop machine; for an
  always-on deployment use systemd + Caddy/nginx as documented below.

### Connect desktop app to a server (M4 Sync, ADR 0014)

- In the packaged desktop app open header **Settings → Sync**. Enter the
  **Server URL** (for example `https://ularis.your-domain`, Tailscale/LAN
  `http://100.x.x.x:4173/`, or path-hosted `https://apps.your-domain/ularis` —
  the app appends `/api/v1/sync`), the server **Access token** (same
  `ULARIS_AUTH_TOKEN` as the server, or the Phone host token when syncing with
  the built-in host), and an optional device name; click **Sync now** (saves
  settings first) or **Save**. Status shows Synced/Pending/Offline/Error and
  never blocks local logging.
- Settings and token stay only on that desktop in
  `%APPDATA%\com.ularis.desktop\sync-settings.json` (Linux
  `~/.local/share/com.ularis.desktop/`; Unix mode 600). They are never sent to
  the browser/PWA or bundled/logged. To rotate a reused token, change/restart
  the server token and re-save sync settings on each desktop; per-device tokens
  are not implemented yet.
- Sync posts the full local snapshot (tasks, notes, routines incl. tombstones;
  ≤4 MiB) with Bearer auth to `{server}/api/v1/sync`, merges last-write-wins
  (device timestamps; large clock skew can affect which edit wins), and refreshes
  the desktop UI after success. Auto-sync runs after local changes settle, on
  focus/online, and retries every 30 s while configured. HTTPS uses rustls;
  plain `http://` is appropriate only over loopback/Tailscale/trusted LAN. The
  phone PWA remains online-only (no offline phone write queue), so phone edits
  made online show up on desktop at the next sync.
- Sync does not replace backups (§7): still back up the server DB and desktop
  `ularis.db`; `sync-settings.json` is credentials/config, not backup data.

### Physical day tags with QR/NFC (M4.5, ADR 0015)

- **Provision tags on desktop:** **Settings → Day tags** → add 7 weekly or 31 monthly
  tag labels → assign each to a day (or leave unassigned) → enter the **Tag URL
  base** (for example `https://apps.your-domain/ularis/`, or a Tailscale HTTPS
  base) → **Download QR labels**. The printable HTML sheet is self-contained
  with locally rendered SVG QR codes, label/date/ID, and the same URLs for NFC
  writers. Tag payloads are opaque `{base}/?tag={uuid}` pointers only — no
  task text, dates, or access tokens.
- **NFC + QR:** attach printed labels and/or write the same URL to NTAG213/215
  cards as an NFC NDEF URI (for example with the NFC Tools app). Reassign a
  tag to another day in the app; you never rewrite its QR/NFC payload.
- **Phone:** use the phone camera on the QR label or tap the NFC card; the URL
  opens the hosted Ularis PWA (after the normal access-token gate, saved once
  per browser). HTTPS/Tailscale is recommended/required for reliable PWA/NFC.
  Scanning opens the linked day; past-day open tasks can be completed and the
  heatmap/routines update.
- **Always-open PC station (phase 1; dedicated helper deferred):** recommended
  reader is a USB 2D QR imager or USB NFC reader configured as **keyboard-wedge
  HID emitting the tag URL + Enter**, scanned into the Tags dialog's
  **Scan/open tag** field. A dedicated always-focused helper/OS deep-link/
  autostart is deferred until the owner has funds for the recommended hardware
  (no global keyboard hook by default). Keep station PC on a trusted account;
  token never appears in a tag URL.
- **Auth/security:** desktop tags use local SQLite; phone/PWA resolves via
  authenticated `GET /api/v1/day-tags/{id}` behind the existing Bearer gate.
  Tags are links, not secrets: do not publish photos of labels alongside a
  publicly reachable unauthenticated server — keep token auth + Tailscale/HTTPS.
  The printed sheet and QR generation are local (no online QR service).

### Unique HTTPS URL when the Linux server runs multiple apps

Give Ularis its own URL so it never collides with other apps on the same
machine. Two patterns work with the same build; copy-ready templates live in
[`deploy/Caddyfile.example`](../deploy/Caddyfile.example) and
[`deploy/nginx-ularis.conf.example`](../deploy/nginx-ularis.conf.example).

1. **Unique hostname (recommended): `https://ularis.your-domain` or a private
   `.home.arpa` / Tailscale name.** Terminate HTTPS in Caddy/nginx and proxy to
   Ularis bound to `127.0.0.1:4173` with `ULARIS_AUTH_TOKEN` set. No path
   configuration is needed; phones install the PWA from that hostname.
   - Caddy: `ularis.example.com { tls you@example.com; reverse_proxy 127.0.0.1:4173 }`
   - nginx: `server_name ularis.example.com; location / { proxy_pass http://127.0.0.1:4173; proxy_set_header Host $http_host; ... }`
2. **Unique path on a shared hostname: `https://apps.your-domain/ularis/`.**
   Proxy the prefix and strip it before forwarding to the Ularis upstream
   root, e.g. Caddy `handle_path /ularis/* { reverse_proxy 127.0.0.1:4173 }`
   or nginx `location /ularis/ { proxy_pass http://127.0.0.1:4173/; ... }`
   (trailing slash on `proxy_pass` strips `/ularis`).
   - The production UI uses relative assets, a scope-relative PWA service
     worker/manifest, and API calls relative to the document base
     (`/ularis/api/v1/...`), so the same build works at `/`, at `/ularis/`,
     and inside the desktop app. Verified with a real prefix-stripping proxy at
     `http://127.0.0.1:4180/ularis/` (assets, manifest, token gate, API,
     service-worker scope, offline cached shell).
   - Always include the **trailing slash** when opening `/ularis/`; other apps
     cannot share that exact prefix.
   - Keep `Host` preserved (Caddy default; nginx `$http_host`) and do not add
     CORS headers — Ularis's same-origin guard relies on it.
3. Keep the token set whenever a proxy exposes Ularis; do not port-forward to
   the public internet. Trust the proxy's certificate (or public CA) on the
   phone so PWA install/offline works. The example templates include
   `Strict-Transport-Security`; Ularis itself sends strict CSP (`object-src
   'none'`), COOP/CORP `same-origin`, frame-deny, no-referrer, Permissions-
   Policy and `Cache-Control: no-store` on API responses. Desktop sync rejects
   HTTP redirects so the Bearer token only goes to the configured URL. Token and
   sync settings files are created with private permissions (0600 on Unix).

### Option A (recommended): private HTTPS reverse proxy on the LAN

On the same PC/VM/LXC that runs Ularis, put a reverse proxy such as Caddy in
front of `127.0.0.1:4173` and give the phone an HTTPS URL.

- **Caddy** (e.g. internal TLS or a LAN DNS name; example with a local CA /
  internal issuer, adjust to your setup):

  ```caddyfile
  https://ularis.home.arpa {
      tls internal
      reverse_proxy 127.0.0.1:4173
  }
  ```

  Caddy passes the original `Host` header through by default, which the
  server's same-origin guard requires. Install Caddy's root certificate on the
  phone (or use a publicly trusted certificate for a hostname you control with
  DNS challenge) so the phone trusts the HTTPS origin. With Caddy's `tls
  internal`, the phone must trust Caddy's local CA before PWA install/offline
  caching works.
- **nginx**: proxy to `http://127.0.0.1:4173` and **preserve** `Host
  $http_host` (or `Host $host` matching the external port), e.g.:

  ```nginx
  server {
      listen 443 ssl;
      server_name ularis.home.arpa;
      # ssl_certificate / ssl_certificate_key ...
      location / {
          proxy_pass http://127.0.0.1:4173;
          proxy_set_header Host $http_host;
          proxy_set_header X-Forwarded-Proto https;
          proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
      }
  }
  ```

  If the proxy rewrites `Host` to something different from the browser's
  `Origin`, API mutations are rejected with 403 `forbidden` by design. No CORS
  headers should be added.

If you keep Ularis bound to `127.0.0.1`, **still set
`ULARIS_AUTH_TOKEN`** because the proxy exposes the app to the phone/LAN.

### Option B: Tailscale / WireGuard / private VPN

A private VPN like Tailscale lets only your devices reach the server and can
provide HTTPS on a `*.ts.net` name (`tailscale serve` / MagicDNS). Two common
patterns:

1. Ularis bound to `127.0.0.1:4173`, `tailscale serve` proxying HTTPS to the
   local port (preserves the external `Host`), and your phone signed into the
   tailnet. Keep a token set.
2. Ularis bound to the tailnet interface address with a token; HTTP works
   online but PWA install/offline still needs HTTPS, so prefer pattern 1.

Do not port-forward Ularis to the public internet.

### Option C: plain HTTP on the LAN (online only)

For quick testing only: bind `0.0.0.0:4173` with a token and open
`http://<pc-lan-ip>:4173/` on the phone. It loads the hosted UI and talks to the
live API, but:
- the token crosses the LAN in cleartext HTTP — avoid on untrusted Wi-Fi;
- browsers will not register the service worker or install it as a PWA from a
  plain LAN HTTP origin; no offline screen/cached shell.

Do not use this for daily phone use; use A or B.

### First phone visit / install

1. Open your HTTPS (or VPN HTTPS) URL on the phone.
2. If the server requires a token, enter it on the Ularis unlock screen. The
   token is stored in this browser only (this is separate per browser/profile;
   clearing site data or rotating the token asks again). This browser/profile
   also remembers the Large/Compact heatmap size + Today panel layout in
   localStorage `ularis.layout` (per device, not synced; clearing site data
   resets to Large + panel open). The custom rounded desktop window frame is
   Tauri-only and does not appear in the browser/PWA.
3. **Install:** in Safari use Share → **Add to Home Screen**; in Chrome/Android
   use the browser menu → **Install app / Add to Home screen**. The installed
   app opens standalone at `/` using the manifest name/icon/theme colour.
4. Load it once online so the service worker can cache the app shell. Later
   offline launches show the cached shell with an honest "could not reach its
   server / Your tasks and notes are safe on the server" screen; reconnect and
   reload. Toggling/notes need the server (phone PWA is online-only; desktop
   sync handles offline desktop edits/retry).
5. If the browser address bar has no install option on a plain `http://<lan-ip>`
   URL, that is expected — switch to an HTTPS origin (§5 A/B).

## 6. Run on Windows (Task Scheduler)

Simplest reliable approach: create a small wrapper `start-ularis.cmd` (outside
the repo, e.g. `C:\Ularis\start-ularis.cmd`) that sets env vars and starts the
exe; point Task Scheduler at the wrapper:

```bat
@echo off
set ULARIS_BIND=127.0.0.1:4173
set ULARIS_DB_PATH=C:\UlarisData\ularis.db
set ULARIS_WEB_DIR=C:\Ularis\dist
set ULARIS_AUTH_TOKEN=replace-with-a-long-random-token-at-least-16-chars
set ULARIS_BACKUP_DIR=C:\UlarisData\backups
set RUST_LOG=info
"C:\Ularis\ularis-server.exe"
```

- Restrict file permissions on the wrapper/secret folder to your user.
- For LAN/phone use, put HTTPS in front (Caddy for Windows or a VPN) and keep
  Ularis bound to loopback; if you bind a LAN address directly, the token is
  required and plain HTTP is online-only (§5 C).
- Task Scheduler: Create Task → **Run whether user is logged on or not** →
  trigger **At startup** → action starts `C:\Ularis\start-ularis.cmd` with
  **Start in** `C:\Ularis` → Settings: restart on failure / do not stop after
  3 days. Avoid running two instances against the same DB file.
- Allow the chosen port through Windows Firewall only for the private network
  profile if the phone connects directly; with a reverse proxy on the same PC
  only the proxy port needs a private-profile rule.

## 7. Backups and restore

The server keeps everything in one SQLite file (`ULARIS_DB_PATH`), same schema
as the desktop build. Sync (M4) converges clients but is **not** a backup - keep
independent backups of both server and desktop databases.

### Automatic scheduled JSON backups (v0.29.0)

Set these in the server environment (for example `/etc/ularis/ularis.env` or
the Windows wrapper) to enable rolling on-host JSON backups:

```ini
ULARIS_BACKUP_DIR=/var/lib/ularis/backups
ULARIS_BACKUP_INTERVAL_HOURS=24
ULARIS_BACKUP_KEEP=7
```

| Variable | Default | Meaning |
| --- | --- | --- |
| `ULARIS_BACKUP_DIR` | unset (disabled) | Dedicated folder for automatic JSON backups; created if missing. Keep it private. |
| `ULARIS_BACKUP_INTERVAL_HOURS` | `24` | Hours between backups (whole number 1-168; invalid values stop startup with exit 2). |
| `ULARIS_BACKUP_KEEP` | `7` | Newest canonical backups kept (whole number 1-365; older automatic files are pruned). |

- The server writes one backup at startup and then every interval while it is
  running. Files are named `ularis-server-YYYY-MM-DDTHH-MM-SS-mmmZ.json` in UTC
  and contain the complete schema-v5 JSON snapshot (tasks, task notes, waiting-on, daily
  notes, routines, day tags incl. tombstones) - the same format as
  `Settings -> Backup` / `GET /api/v1/backup`.
- Files are written through a private temp file + rename (0600; new folder 0700
  on Unix). Pruning only deletes canonical `ularis-server-<timestamp>.json`
  files beyond `ULARIS_BACKUP_KEEP`; manual/unrelated files in that folder are
  never touched.
- Backup failures are logged (`server backup failed; will retry`) and retried
  on the next interval; they do not stop the API. Check logs for
  `scheduled server backups enabled` and `server backup written`.
- Backups are plaintext personal data on the same machine; copy the backup
  folder off-host periodically and keep it private. There is no encryption.
- Restore while the server is running: open the hosted app **Settings -> Backup
  -> Restore from a backup file** (choose the server JSON backup) or use the API:

```bash
curl -X PUT http://127.0.0.1:4173/api/v1/backup \
  -H "Authorization: Bearer $ULARIS_AUTH_TOKEN" \
  -H "Content-Type: application/json" \
  --data-binary @/var/lib/ularis/backups/ularis-server-2026-12-23T06-57-54-387Z.json
```

  The route validates the snapshot and atomically replaces all server rows
  (invalid/newer-schema files are rejected without changing data). The HTTP
  route limit is 4 MiB; for very large snapshots restore the file on desktop or
  use a stopped-server raw SQLite copy below.

### Raw SQLite file backup

1. Stop the server (desktop and server keep separate databases even with sync,
   which merges copies rather than acting as backup - back up each independently
   if you use both).
2. Copy `ularis.db` to a safe/versioned location (a timestamped folder outside
   the app folder is fine). If you ever enable WAL/SQLite sidecar files
   (`ularis.db-wal`, `ularis.db-shm`), copy them together or checkpoint first;
   the current server uses default journal mode so a stopped copy of
   `ularis.db` is sufficient.
3. Restart.

Desktop automatic backups live in `%APPDATA%\com.ularis.desktop\backups\`
(`~/.local/share/com.ularis.desktop/backups/` on Linux) as
`ularis-auto-YYYY-MM-DD.json` (newest 7 daily copies). `Settings -> Backup`
shows that folder/latest date/count; manual backups downloaded there or elsewhere
are never pruned. `sync-settings.json` holds local credentials/config and need
not be backed up. Physical day-tag mappings are in DB `day_tags` (migration 0004)
and sync; printed QR labels/NFC tags only hold opaque IDs and can be
re-provisioned/reassigned if labels are lost.

### Restore raw SQLite backup

Stop the server, put the backup `ularis.db` at `ULARIS_DB_PATH` (remove any
stale `-wal`/`-shm` files), start the server. Migrations run automatically on
startup. If the DB has a newer schema version than the binary, core refuses to
open it rather than risk corruption - restore a matching backup or upgrade the
server.

### Corrupt or unopenable database recovery

Symptoms: startup logs `could not open database <path>: ...` and exits with
code 2, SQLite reports `file is not a database` / `database disk image is
malformed`, or the app/server cannot load data after a crash or disk problem.
Do not delete the only copy of the database or hand-edit migration tables.

1. **Stop the app/server and preserve evidence.** Copy the corrupt
   `ularis.db` (and any `-wal`/`-shm` sidecars) aside with a timestamped name so
   you can inspect/retry later. Do not overwrite known-good backups.
2. **Server:** move the corrupt DB aside, start `ularis-server` on a fresh
   database at the same `ULARIS_DB_PATH` (it creates schema v5), then restore the
   newest JSON backup through the hosted **Settings -> Backup** or the `curl`
   command above. Verify `/api/v1/health` and your tasks; alternatively stop the
   server and place a raw SQLite backup copy at `ULARIS_DB_PATH` (removing stale
   sidecars) before starting.
3. **Desktop:** close Ularis. First copy the whole app-data `backups/` folder
   somewhere safe - launching with a missing DB writes a fresh empty backup for
   today and would replace today's same-day automatic copy. Move the corrupt
   `ularis.db` aside, launch Ularis so it creates a fresh database, then use
   **Settings -> Backup -> Restore from a backup file** with the newest JSON
   backup (desktop or server backup; schema v5, v4 backups upgrade). Verify tasks/heatmap and keep
   the corrupt file aside until you are confident.
4. **Schema too new:** if core refuses to open a DB because its schema version
   is newer than the binary, restore a backup matching this binary or upgrade
   Ularis; never edit `schema_migrations` by hand.
5. **Restore drill:** periodically restore a backup into a throwaway database
   or test folder and check a few tasks/notes. Keep copies off-machine/private.
   JSON backups are plaintext and unencrypted; do not commit `*.db*` or backups
   to git.

## 8. Upgrade checklist

1. Make/refresh a backup: automatic JSON backup or stopped `ularis.db` copy (see section 7).
2. Stop the service (`sudo systemctl stop ularis` / stop the scheduled task).
3. Rebuild or replace `ularis-server` and copy the fresh `apps/ui/dist`.
4. Start the service; check `/api/v1/health` and open the app on phone/desktop
   browser. Migrations (e.g. 0002 routines) upgrade existing DBs in place on
   first open.
5. If a service-worker shell strategy changed, bump `SHELL_CACHE` in
   `apps/ui/public/sw.js` before building the UI so old cached shells are
   evicted. Hashed JS/CSS changes are picked up automatically by the
   network-first navigation.
6. Hard-reload/reopen the phone PWA once online if it seems stale.

## 9. Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| Server exits immediately with `configuration error: refusing to listen on non-loopback address ... without ULARIS_AUTH_TOKEN` | You bound a LAN address without a token. Set a ≥16-char `ULARIS_AUTH_TOKEN` or switch to `127.0.0.1`. |
| Server exits with `ULARIS_AUTH_TOKEN must be at least 16 characters long` | Token too short after trimming whitespace. Use a long random token. |
| Browser shows blank/404 at `/` | `ULARIS_WEB_DIR` doesn't point at `apps/ui/dist`; run `npm run build:ui` and fix the path. |
| API returns HTML instead of JSON | You hit an old binary or wrong URL; `/api/*` should always be JSON. Check version in `/api/v1/health`. |
| Phone shows "This server is protected" repeatedly | Wrong token, or token rotated on server. Reload the page and enter the current token; a stale saved token is cleared automatically after 401. |
| 403 `forbidden` with "Cross-origin requests are not allowed" after adding a reverse proxy | Proxy rewrites `Host` so it no longer matches the browser's `Origin`. Pass the original `Host` (nginx `$http_host`, Caddy default). Do not add CORS headers. |
| 429 `rateLimited` after failed attempts | 10 failed auth attempts within 60 s; wait a minute and retry with the correct token. |
| PWA doesn't install / no offline screen on phone | Origin is not HTTPS/localhost (plain LAN HTTP), or the phone doesn't trust the proxy's local CA. Use a trusted HTTPS origin or VPN HTTPS. |
| Offline launch works but turning online shows old UI | Phone cached old `sw.js`/shell; reopen online and reload. Bump `SHELL_CACHE` in `sw.js` and redeploy if needed. |
| Only 127.0.0.1 works, phone can't connect | Server bound loopback and no proxy/VPN is exposing it, or firewall blocks the port. Bind the LAN interface with a token or use reverse proxy/VPN. |
| `database is locked` under rare concurrent use | One personal server is serialized behind a mutex; ensure you didn't point two server processes at the same DB file. |
| Server exits with `configuration error: ULARIS_BACKUP_KEEP` or `ULARIS_BACKUP_INTERVAL_HOURS` | Use whole numbers: keep 1-365, interval hours 1-168 (or unset for defaults 7 / 24). |
| No automatic server backups appear | `ULARIS_BACKUP_DIR` is unset/unwritable. Set it to a writable private folder and check logs for `scheduled server backups enabled` / `server backup failed`. |
| Server exits with `could not open database ...` / `database error` | Database missing/corrupt or newer schema. Follow section 7 corrupt-DB recovery (preserve the file, fresh DB + JSON restore or raw backup). |
| Hosted Settings -> Backup restore says file too large / invalid | Server JSON backups over the 4 MiB API route limit or from a different schema version cannot be uploaded via HTTP; restore a matching snapshot or use a stopped-server raw SQLite copy. |
