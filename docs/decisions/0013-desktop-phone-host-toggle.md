# ADR 0013 — Built-in desktop Phone server toggle + standalone cross-platform host script

- **Status:** Accepted and implemented (2026-12-20) — owner-directed **M3.9**
- **Amendment (2026-12-29, v1.2.0):** owner asked to add a QR code to the Phone
  access dialog because typing an IP on the phone is tedious. Implemented with
  the existing Rust `qrcode` crate via a new `render_phone_url_qr({ url })`
  Tauri command (`tags.rs`), no new dependency, route, or schema change. The
  dialog shows locally rendered QR cards (`data:image/svg+xml` previews) for
  phone-reachable (non-loopback) Tailscale and Wi-Fi/LAN URLs only, labelled
  Tailscale or Wi-Fi / LAN; loopback-only setups get a calm hint. **Security
  boundary:** the QR payload is a plain `http(s)://host:port/` address only —
  userinfo, query strings, and fragments are rejected, so the access token is
  still never placed in a URL or QR code and must be entered once on the phone.
  Existing URL/token/Copy/Stop dialog content remains.
- **Amendment (2026-12-29, v1.3.0):** owner asked for an easier phone access
  code ("maybe passphrase or something simpler") and chose **Word passphrase**.
  New phone-host tokens are 7 lowercase words from a 256-word list joined by
  `-` (56 bits from OS-backed UUIDv4 random bytes; no new dependency). Existing
  tokens (including older 64-hex codes) keep working so paired phones are not
  locked out; Settings -> Phone access adds **New passphrase** (stops the host,
  writes a fresh passphrase, restarts the host) for explicit rotation. The
  phone token gate normalizes all-letter multi-word input to lowercase
  hyphen-separated words (so spaces/capitalization work), leaves hex/opaque
  tokens unchanged, adds Show/Hide, and disables autocorrect/autocapitalize.
  Security note: 56 bits is sufficient against the 10-attempts/minute server
  rate limit for the local/Tailscale host; keep longer random tokens for any
  public-facing `ULARIS_AUTH_TOKEN` deployment. QR payload/token URL rule is
  unchanged (address only, never the token).
- **Deciders:** Owner ("create an exe or script whatever that builds the pwa on
  desktop (so either windows or linux can host) … can it be built into the
  actual app as a toggleable like my heic-converter that when 'phone' button is
  hit it loads a local server, but this pc has tailscale so the app can be used
  anywhere if connected"); Agent (embedded Axum server, token handling, UI
  dialog, standalone host script, verification)
- **Related:** `docs/roadmap.md` M3.9, ADR 0005 (server/auth), ADR 0011
  (unique-path hosting), ADR 0012 (portable folder), `apps/desktop/src-tauri/src/lib.rs`,
  `apps/ui/src/data/desktopHost.ts`, `apps/ui/src/App.tsx`,
  `apps/ui/src/styles.css`, `scripts/host-pwa.mjs`,
  `scripts/package-windows-portable.mjs`
- **Numbering note:** M4 sync's future ADR is now **0014** (after 0013 host).

## Context

Owner wants two things:
1. A script/executable that builds and hosts the PWA + API on desktop Windows or
   Linux (so this PC could act as the server).
2. If possible, the same local server embedded in the desktop app behind a
   toggleable **Phone** button (like their heic-converter), so with Tailscale
   running the app is reachable from a phone anywhere on the tailnet.

Root cause of the gap: the Tauri app only embedded the UI and local SQLite; the
Axum PWA/API host existed only as the separate `ularis-server` binary. The
release portable folder did not contain the built PWA assets next to the exe.

## Decision

### 1. Embedded Phone server in the Tauri desktop app (ADR 0013)

- Desktop crate now depends on `ularis-server`, `axum`, `tokio`, and workspace
  `uuid` with `v4` (random token generation; no new external crate).
- `AppState` stores `phone_host: Mutex<Option<PhoneHostHandle>>`, `data_dir`,
  `db_path`, and `web_dir`. `web_dir` resolves `web/` beside the executable
  first (packaged portable folder), then compile-time dev fallback
  `apps/ui/dist`; missing assets produce a clear validation error.
- New Tauri commands (no new capability permissions required for app commands):
  - `get_phone_host_status()` → `Option<PhoneHostInfo { running, port, urls,
    token }>`
  - `start_phone_host()` async → if not already running, opens a separate
    SQLite connection to the same local DB (`Database::open(&db_path)` with
    longest connection), loads/creates a persistent 64-hex-char token from
    `%APPDATA%\com.ularis.desktop\phone-host-token.txt` (32 random bytes via
    two UUIDv4s; POSIX mode 600, per-user app-data on Windows), builds
    `ularis_server::AppState::new(database, Some(token))` (**token auth always
    required**), binds the first free port in `4173..=4182` on `0.0.0.0`,
    spawns `axum::serve` with graceful-shutdown oneshot, and returns the token
    plus detected URLs. A second start returns the existing handle.
  - `stop_phone_host()` → takes the handle, signals graceful shutdown; UI clears
    status and server stops accepting connections; process exit also stops it.
- URL detection (`phone_host_urls`): tries a UDP route lookup against
  `100.100.100.100:53` (Tailscale MagicDNS → local 100.x address) then
  `1.1.1.1:80` (LAN address), dedupes non-loopback IPv4s, appends the LAN/IP
  URLs then `http://127.0.0.1:{port}/`. On this PC Tailscale was detected first
  (`http://100.64.0.10:4173/`), then LAN `http://192.168.1.10:4173/`, then
  localhost.
- **UI (desktop shell only):** a new `Phone` pill button in the header action
  row (matching Today/panel-toggle styling, `aria-pressed` = server running,
  disabled while busy) sits before the window controls. Clicking when off
  starts the server and opens a labelled modal dialog (`role="dialog"
  aria-modal="true"`) showing all connection URLs in a list, the read-only
  access token input (click selects all) with Copy button
  (`navigator.clipboard` best-effort), a hint to keep Ularis open, **Stop phone
  access** button, and **Close** button. Clicking Phone while on (dialog
  closed) reopens the dialog. Backdrop click closes dialog; closing the app
  or stopping closes the port. Browser/PWA never renders the Phone button or
  dialog (shared desktopHost module no-ops outside Tauri).
- **Packaging:** `npm run package:windows` now copies `apps/ui/dist` to
  `release/Ularis/web/` so the release portable exe can serve the PWA; README
  documents keeping the folder together and the Phone button/token file.
  `.gitignore` still ignores `release/`.

### 2. Standalone cross-platform host script

- `npm run host:pwa` (`scripts/host-pwa.mjs`, Node cross-platform Windows/Linux)
  builds the UI (`npm run build:ui`) and release server
  (`cargo build --release -p ularis-server`) unless `--no-build`, resolves the
  same per-user app-data DB/token paths as the embedded host (or honors
  `ULARIS_DB_PATH`/`ULARIS_AUTH_TOKEN`), binds `0.0.0.0:4173` with token auth,
  prints Tailscale/LAN/localhost URLs + token, and launches the server with
  Ctrl+C forwarding. This is the standalone "desktop hosts PWA on Windows or
  Linux" companion; production HTTPS/systemd guidance remains `docs/hosting.md`
  + `deploy/` templates.

## Security / privacy notes

- Embedded host enforces token auth on every API route except public health
  (`ULARIS_AUTH_TOKEN` generated/persisted 64 hex chars; never logged by the
  app; displayed only in the local desktop dialog). It binds `0.0.0.0` because
  Tailscale/LAN addresses are dynamic; token/auth/rate-limit/Origin guard/CSP/
  no-store all apply via the shared `ularis-server` router. Firewall/VPN
  guidance: use Tailscale or trusted LAN; the built-in server is HTTP (Tailscale
  encrypts the tunnel) — for browser PWA install/offline over HTTPS use
  Caddy/nginx/Tailscale serve with `deploy/` templates instead.
- Token file is in the per-user app data folder; deleting it while app is closed
  rotates the token on next start. No new Tauri capability permission or JS
  filesystem/network plugin is added; the UI only calls thin app commands.
- Desktop and embedded server open separate SQLite connections to the same DB
  file (busy timeout 5 s); writes from phone/desktop share the same database,
  though the open desktop UI refreshes when you navigate/toggle until M4 sync
  adds live convergence. **M4 Sync remains not implemented**.

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| Embedded server | Reuse `ularis-server` Axum router inside Tauri `async_runtime::spawn` | Reimplement HTTP in desktop or spawn external server exe | Reuses tested auth/API/static hosting; no duplicate routes; one binary/folder |
| PWA assets for host | Copy `apps/ui/dist` into `release/Ularis/web/` beside exe | Embed assets in Rust binary via new embed crate | No new asset-embedding dependency; portable folder stays simple; dev falls back to `apps/ui/dist` |
| Token | Persistent 64-hex token file in app data, displayed in dialog, required always | No token on localhost / per-session token | Phone access on Tailscale/LAN needs auth; persistent token lets phone stay unlocked; rotate by deleting file |
| Bind address/ports | `0.0.0.0`, first free port 4173–4182, URLs detect Tailscale/LAN/localhost | Loopback only; fixed port | Phone needs non-loopback; free port avoids collision with other apps/services; user sees actual URL |
| UI placement | Desktop-only `Phone` pill in header + modal dialog with URL/token/Stop/Close | Separate settings page/menu; external script only | Owner asked like heic-converter toggle; modal gives URL/token/copy/stop clearly; browser/PWA unaffected; fits compact header (gap 27 px at 844) |
| Standalone host | Cross-platform Node script `npm run host:pwa` | Separate Windows exe + shell script | One build/host path for Windows/Linux; builds UI/server and prints URLs/token; owner can still use embedded Phone button |

## Consequences

**Positive**

- Owner can click **Phone** in the desktop app (packaged folder) with Tailscale
  running and open the displayed `http://100.x.x.x:4173/` URL on the phone,
  enter token once, and use the same features online; clicking Stop/Closing app
  closes the server. Tailscale IP was auto-detected and served correctly on this
  PC.
- Standalone `npm run host:pwa` lets a Windows or Linux machine build and host
  the PWA/API without the desktop UI; shares the same DB/token path.
- No new Tauri capability permissions or third-party crates; existing auth/
  security middleware reused; desktop remains fully offline when Phone is off.

**Negative / limits**

- Built-in server is plain HTTP (protected by token; encrypted in transit only
  if tunneled via Tailscale/WireGuard). Phone browsers cannot install the PWA
  or use offline shell from a plain LAN/Tailscale `http://` URL; for proper PWA
  install over HTTPS use reverse proxy/Caddy/Tailscale HTTPS serve (`docs/hosting.md`).
- Embedded host requires the `web/` folder next to `Ularis.exe` (packaged
  folder keeps it; copying only the exe without `web/` shows a clear error).
- Desktop UI does not live-refresh external phone writes until navigation/
  toggle or relaunch; real sync waits for M4 Sync (ADR 0014).
- Windows Firewall may prompt/allows private networks on first bind; Tailscale
  machines need to be on the same tailnet. Actual phone hardware/Tailscale
  remote network not tested from this PC; verified via localhost + Tailscale IP
  interface and local Edge/HTTP requests.
- `npm run host:pwa` builds release server/UI on first run (~47 s on this PC)
  and leaves artifacts in ignored `target/`/`apps/ui/dist`; production ops
  should use `docs/hosting.md` systemd/reverse proxy, not this helper.

## Verification

- `npm run check` passed: **125 UI tests / 12 files**, **67 core + 6 desktop +
  14 server** tests + 3 doctests (new desktop token-persist/URL/loopback test,
  App desktop-shell Phone presence/no-op assertions), lint/typecheck/fmt/clippy
  clean. Build: CSS 38.00 KB raw / **7.21 KB gzip** (`index-IRBrGYZk.css`), JS
  314.91 KB raw / **95.97 KB gzip** (`index-CzglABQ_.js`), HTML 0.99 KB /
  **0.50 KB gzip** (still under 100/20 budgets, ~4.0 KB JS headroom — monitor).
- `npm run package:windows` rebuilt `release/Ularis/Ularis.exe` (12,646,912
  bytes) + `README.txt` (2,126 bytes) + `Create Desktop Shortcut.cmd` +
  `web/` PWA assets; Desktop `Ularis.lnk` target verified.
- Real release portable runtime via WebView2 CDP + HTTP test:
  - Large 1164×444 Phone button present (`aria-pressed=false`, 75 px, header
    fits, brand gap 347); Compact 844×328 header fits with Phone button (actions
    x155..814 width 659, brand gap 27, `docWidth=844`).
  - Click Phone → dialog opened title "Phone access", URLs
    `http://100.64.0.10:4173/`, `http://192.168.1.10:4173/`,
    `http://127.0.0.1:4173/`, token 64 chars, pressed true, zero console
    errors. HTTP checks: health `authRequired=true`, unauth tasks 401, token
    tasks 200, index 200 with relative assets, manifest 200, **Tailscale IP
    health 200**; clicking Stop closed dialog, pressed false, port unreachable.
  - `npm run host:pwa` built UI + release server, printed the same
    Tailscale/LAN/localhost URLs + token, health/token tasks passed, stopped
    cleanly/port closed.
- Screenshots: desktop Large/Compact refreshed with Phone button; final clean
  release portable launched from empty DB (PID 7372) left running.
