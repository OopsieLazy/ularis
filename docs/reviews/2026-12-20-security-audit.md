# Security audit — current program / v0.14+ baseline (2026-12-20)

- **Trigger:** Owner: "security is utmost priority, verify current security
  concerns/release and audit the program."
- **Scope reviewed:** Rust server (`crates/server/src/main.rs`, `lib.rs`),
  desktop Tauri shell (`apps/desktop/src-tauri/src/lib.rs`, `sync.rs`, new
  `tags.rs`, `tauri.conf.json`, `capabilities/`), core boundary validation, UI
  token gate/HTTP adapter/service worker/export builders, Phone host, sync
  client/settings, packaging/host scripts, `deploy/` Caddy/nginx templates,
  hosting docs. Existing tests reviewed and extended.
- **Method/limits:** manual threat-model + code review + unit/integration tests
  + runtime header/route checks. **No external CVE database scanner
  (`cargo audit`/`npm audit`) was run in this environment**, and no third-party
  penetration test occurred; dependency versions are pinned in `Cargo.lock`/
  `package-lock.json` and should still be scanned in CI before release (M5/M6).
- **Verdict:** Strong baseline for a personal, local-first, self-hosted app:
  auth/Origin/rate-limit/headers/body-limits, no CORS, strict CSP, parameterized
  SQL, sanitized errors, no token logging, Rust-only desktop networking, local
  token files private. **Four hardening fixes were applied now** (sync redirects,
  CSP/COOP/CORP + HSTS templates, Unix private-file creation permissions,
  secure PowerShell token example) and physical tag design adds no token/data
  exposure. Residual risks are documented below for M5/M6/owner decisions.

## Findings and resolutions

| # | Severity | Area | Finding / risk | Resolution / status |
| --- | --- | --- | --- | --- |
| 1 | **Medium (fixed)** | Desktop sync HTTP client | `reqwest::Client` used default redirect policy (follows redirects). A malicious/compromised server or network redirect could forward the reused Bearer token to another host or turn sync into redirect-based SSRF; relaxing earlier would mask configured-URL mistakes. | Set `.redirect(reqwest::redirect::Policy::none())` in `sync.rs`; any 3xx is now treated as an error outcome (HTTP 3xx) and never followed. Added desktop test `sync_rejects_redirects_without_following_them` with a real 302 server proving no follow and pending preserved. |
| 2 | **Medium (fixed)** | CSP / browser isolation (server + desktop) | Server CSP allowed same-origin objects (`object-src` omitted, defaults to `default-src 'self'`); no COOP/CORP headers; Tauri CSP lacked `object-src 'none'`, `base-uri`, `form-action`, `frame-ancestors` despite only needing self scripts/IPC. | Server CSP adds `object-src 'none'`; all responses add `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Resource-Policy: same-origin`; Tauri `csp`/`devCsp` add `object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`. Server test asserts new headers/CSP. |
| 3 | **Medium (fixed)** | Reverse-proxy HTTPS templates | Ready-to-use Caddy/nginx templates lacked HSTS; a user relying on them would not get browser HSTS on the unique HTTPS origin. | Added `Strict-Transport-Security "max-age=31536000"` to both templates (server blocks, both path/hostname variants where present). HSTS only applies over HTTPS; plain loopback/Tailscale still works. |
| 4 | **Low-Medium (fixed)** | Local secret files (Phone token, sync settings, future tags) | Token/settings files were written with `fs::write`/Node `writeFileSync` default permissions, then chmod 600 on Unix — a brief window where another local user could read the token under a permissive umask. | Added desktop `write_private_file` using `OpenOptionsExt::mode(0o600)` at creation + reassert 0600 on Unix, used by Phone host token and `sync-settings.json`; `host-pwa.mjs` already creates Node files with `mode: 0o600` + chmod. On Windows protection relies on the per-user `%APPDATA%` ACL (documented). |
| 5 | **Low (fixed)** | Docs token generation sample | Windows PowerShell example used `Get-Random`, which is not a cryptographic RNG, for an access token. | Replaced with `System.Security.Cryptography.RandomNumberGenerator.Fill` 32-byte hex example; `openssl rand -hex 32` / Node `randomBytes(32)` remain. |
| 6 | **Info (fixed)** | Physical tags design (M4.5) | QR/NFC could leak task data/date or bypass auth if payload stored tasks or public resolve endpoint. | New tags are opaque UUID pointers only (`?tag=`), no task/date/token in payload; resolve uses existing authenticated backend/API routes behind Bearer/Origin/rate-limit; management commands desktop-local; local Rust QR (`qrcode` feature `svg` only) avoids external QR service; printable sheet escapes labels and URL base validated http/https/no creds/query/fragment. |
| 7 | **Low (residual)** | Auth failure rate limit | Failure counter is global (10 failures/60 s), not per-IP. An attacker who can reach the server can cause a temporary 429 lockout (DoS) for the legitimate user; conversely it throttles distributed guessing slowly. | Accepted for a personal server kept off the public internet (Tailscale/HTTPS/reverse proxy). Add per-client limits + trusted-proxy IP handling in M5/M6 if exposure grows; do not expose publicly without token. |
| 8 | **Low (residual)** | Shared bearer token reuse | Single shared `TABULAR_AUTH_TOKEN` (and reused for desktop sync) gives no per-device identity, granular revocation/audit, or separate sync rate-limit; theft of token = full API access until rotation. | Owner explicitly chose token reuse for v1. Token never logged/placed in URLs; local files restricted; rotate by changing server env + re-saving desktop/phone tokens. Per-device tokens/revocation remain a documented follow-up (M4 follow-ups/M6). |
| 9 | **Low (residual)** | Plain HTTP transport option | Server/Phone host/sync allow `http://` for loopback/Tailscale/trusted LAN; token is then only protected by network/tunnel, not app-layer encryption. Docs examples may use `http://100.x` for Tailscale. | Docs consistently say use HTTPS reverse proxy or Tailscale; never expose publicly unauthenticated. Sync settings require http/https and reject credentials/query/fragment; HTTPS uses rustls. Consider optional HTTPS-only/lockout for non-loopback in a later hardening pass if owner wants; physical tags QR should use HTTPS hosted PWA (or Tailscale HTTPS) for reliable PWA/NFC. |
| 10 | **Low (residual)** | Token storage in browser localStorage / WebView profile | Browser/PWA token in `localStorage['tabular.authToken']`; desktop sync token in local app-data JSON; Phone token in desktop dialog; XSS/local-profile access could read them. | Strict CSP (no inline scripts; only self scripts), React escaping, escaped printable HTML, no CORS, no third-party scripts/telemetry; tokens never in URLs/logs/bundle; token gate clears stale token on 401; desktop capabilities grant no shell/fs/network to JS (sync networking is Rust `reqwest` behind explicit commands). Residual XSS/local malware risk inherent to web/local apps; OS full-disk/profile protection recommended. |
| 11 | **Low (residual)** | Local DB/logs/backups | SQLite DBs and backups are plaintext; server storage errors logged server-side; `host-pwa.mjs` intentionally prints generated token to the local console. | Docs say backups are plaintext/private, tokens never in logs/repo; storage errors sanitized; log redaction/backup encryption/corrupt-DB guidance tracked for M6. Console token print is an explicit local bootstrap output only (do not run host script in shared/logged terminals). |
| 12 | **Info (accepted)** | Public health endpoint / static UI | `/api/v1/health` is public and reports service/version/authRequired; static UI assets are served without token (no data; API calls 401). | Needed for token gate probe and PWA asset loading; version is already in public release files. If desired remove version later; no task/user data is exposed. |
| 13 | **Info** | CSRF/Origin guard | Origin check compares host portions (port included) but not scheme; cross-site simple requests could reach API but never carry Bearer token header and CORS absent; no-Origin native/CLI allowed. | Existing design appropriate: Bearer auth is required for all data routes when token set; reverse proxy must preserve Host; same-origin guard tested. No change needed; keep Host pass-through in deploy templates. |
| 14 | **Info** | Injection/validation/body bounds | SQL uses parameterized queries; core validates titles/notes/day-note/labels/weekdays at boundaries; sync validates untrusted rows + schema version atomically before replacing tables; ordinary body cap 128 KiB, sync 4 MiB, server 413; error shapes sanitized. | Verified in code/tests (core validation, server malformed/oversized/invalid sync/schema-mismatch tests, desktop CommandError sanitization). Tag routes reuse same validation/body cap; tag UUID parse validated before DB. |
| 15 | **Info** | UI/export/service worker | Exports build HTML/Markdown with `escapeHtml` for all task/note/tag-label text; service worker never caches `/api/*` or non-GET/cross-origin; offline shell has no secret data. | Verified `features/export/builders.ts` escaping/tests and `public/sw.js`; new tag sheet uses the same `escapeHtml`; test asserts `<Week & 1>` escaped. |
| 16 | **Info** | Token generation | Phone host token uses two UUIDv4s (64 hex chars, 256 random bits); `host-pwa` uses `randomBytes(32)`; docs recommend 32 random bytes. | Good entropy; tests cover token length/persistence. Desktop sync settings require ≥16 chars/no whitespace; server validates ≥16 trimmed chars. |

## Positive controls confirmed

- Server refuses non-loopback bind without token; loopback-only no-token mode
  documented for local convenience; constant-time token compare; rate limit;
  Origin/Host guard; no CORS; strict CSP + nosniff/no-referrer/frame-deny/
  Permissions-Policy/COOP/CORP; `no-store` on API; JSON 404; safe errors; no
  token logging.
- Compression/body limits: server has no request decompression; body limit
  layers (`DefaultBodyLimit`) enforced and tested; sync route 4 MiB isolated
  from ordinary 128 KiB.
- Desktop: only `core:default` + five window-control permissions; no fs/shell/
  network JS plugin; CSP tight; Rust sync settings/token private file; URL
  validation rejects credentials/query/fragment; no redirects follow; local QR
  generation; both desktop and server share validation in `tabular-core`.
- Physical tags: opaque pointer design keeps task data out of scannable media;
  token gate still required; management desktop-only; safe HTML sheet.
- Packaging/release: `release/`/DBs/tokens ignored; no secrets/token files in
  repo (audit check via `git status`); portable README explains token paths and
  local-only storage.

## Recommended next security work (M5/M6)

1. Run `cargo audit`/`npm audit` + dependency license review in CI and before
   the v1 tag; add a CI security job.
2. Consider per-IP auth rate limiting with trusted-proxy configuration and
   optional per-device sync tokens/revocation.
3. Add log-redaction/corrupt-DB guidance tests, backup/restore verification, and
   explicit threat model doc for public deployment (M6).
4. When hardware station helper is built, avoid global keyboard hooks or
   privileged auto-start; prefer HID/serial/NDEF URL intake with explicit local
   setup docs and validate reader firmware/vendor software.
5. Add HTTPS-only option/warning for non-loopback sync and tag URL bases if
   desired; document Tailscale ACLs to limit tailnet access to the server port.
6. Physical security: labels/NDEF tags are not secrets, but should still not be
   posted publicly with a reachable URL; server token remains mandatory for
   phone/PWA access.

## Evidence

- Tests added/updated by this audit: sync redirect rejection (desktop), server
  CSP/COOP/CORP header assertions; all workspace tests pass (73 core + 12
  desktop + 16 server + 3 doctests), UI 132 tests/14 files (full `npm run check`
  after final formatting).
- Tag/runtime verification: see `docs/decisions/0015-physical-day-tags-and-scan-station.md`.
- Files touched: `apps/desktop/src-tauri/src/sync.rs`,
  `apps/desktop/src-tauri/src/lib.rs`, `apps/desktop/src-tauri/tauri.conf.json`,
  `crates/server/src/lib.rs`, `deploy/Caddyfile.example`,
  `deploy/nginx-tabular.conf.example`, `docs/hosting.md`.
