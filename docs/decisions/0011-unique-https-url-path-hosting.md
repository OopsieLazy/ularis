# ADR 0011 — Unique HTTPS URL support for multi-app Linux hosting

- **Status:** Accepted and implemented (2026-12-19) — owner-directed; part of
  v0.11 deployment follow-up
- **Deciders:** Owner ("build a https unique url as the linux server might run
  multiple applications"); Agent (relative-base UI, scope-relative PWA,
  templates, verification)
- **Related:** `docs/roadmap.md` M5/hosting follow-up, `docs/hosting.md`,
  `deploy/Caddyfile.example`, `deploy/nginx-tabular.conf.example`,
  `apps/ui/vite.config.ts`, `apps/ui/index.html`,
  `apps/ui/public/manifest.webmanifest`, `apps/ui/public/sw.js`,
  `apps/ui/src/main.tsx`, `apps/ui/src/data/httpBackend.ts`
- **Numbering note:** ADR 0010 is M3.8 exports; ADR 0012 is portable packaging;
  M4 sync's future ADR is now **0013**.

## Context

The owner plans to run Tabular on a Linux server that hosts multiple
applications, so it needs a unique HTTPS URL rather than assuming it owns the
origin root. The built UI previously used root-absolute paths (`/assets/...`,
`/api/v1`, `/sw.js`, `/manifest.webmanifest`, icons, and `/` service-worker
precache/route checks), which would collide with other apps on a shared host.
We do not control the owner's DNS/TLS/server, so the deliverable is app support
plus copy-ready reverse-proxy templates and verification, not a remote deploy.

## Decision

1. **Recommended primary pattern: unique HTTPS hostname** (e.g.
   `https://tabular.<domain>` or a private `.home.arpa`/Tailscale name) with
   Caddy/nginx terminating TLS and proxying to Tabular bound to
   `127.0.0.1:4173` with `TABULAR_AUTH_TOKEN` set. This requires no path
   changes and isolates cookies/storage/service-worker scope by origin.
2. **Supported secondary pattern: unique HTTPS path** on a shared hostname
   (e.g. `https://apps.<domain>/tabular/`) where the proxy strips the
   `/tabular/` prefix before forwarding to the Tabular upstream. To make the
   same build work at root, subpath, and inside Tauri:
   - Vite build uses relative asset base `base: './'`; `index.html` links
     favicon/manifest/apple-touch-icon relative.
   - Web manifest `id`, `start_url`, `scope` are `./`, icon `src`s relative.
   - Service worker (`tabular-shell-v2`) resolves precache/index/offline URLs
     from `self.registration.scope`, excludes the scoped `api/` prefix and only
     intercepts URLs under its scope; `main.tsx` registers `sw.js` relative to
     `document.baseURI`.
   - `httpBackend.ts` computes the API prefix via `apiBaseForBaseUri(baseUri)`
     (`/tabular/api/v1` at `/tabular/`, `/api/v1` at `/`) and all calls already
     append paths; token/health/auth endpoints follow the same prefix.
   - No server route/env changes are required when the proxy strips the prefix;
     the path must include the trailing slash (`/tabular/`) so relative URLs
     resolve inside the app. Other apps cannot be served under the same prefix.
3. **Templates/docs:** `deploy/Caddyfile.example` and
   `deploy/nginx-tabular.conf.example` include both unique-hostname and
   `/tabular/` `handle_path`/prefix-strip examples; `docs/hosting.md` documents
   HTTPS/CA trust on phone, Host preservation (no CORS), token requirement, and
   the trailing-slash rule. HTTPS/TLS certificates/DNS remain server/owner ops;
   never expose Tabular directly to the public internet.

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| Multi-app uniqueness | Unique subdomain recommended; unique stripped path also supported via relative base | Require origin root only; hard-coded `/tabular` build base | Subdomain is simplest/isolated; relative base additionally covers path hosting without per-deployment rebuilds or server code changes |
| Proxy prefix handling | Reverse proxy strips `/tabular/` to upstream root | Add native `TABULAR_BASE_PATH` prefix nesting in Axum | Keeps server simple; path hosting works anywhere; native prefix can be added later if a proxy cannot strip |
| PWA scope | Runtime `self.registration.scope` + relative manifest | Hard-coded root service worker | Hard-coded root would cross app paths on shared hosts and break offline/PWA installs at subpaths |

## Consequences

**Positive**

- Owner can expose Tabular at a unique HTTPS URL on a shared Linux server via
  Caddy/nginx template; same production bundle works at `/`, `/tabular/`, and
  in Tauri; PWA install/offline still scoped correctly; no new dependencies,
  server routes, permissions, or secrets.
- Verified with a real prefix-stripping proxy + headless Edge CDP at
  `http://127.0.0.1:4180/tabular/`: relative script/stylesheet/manifest links
  resolved under `/tabular/`, token gate/unlock/app loaded, API calls worked,
  service worker scope/controller = `/tabular/`, offline reload showed cached
  shell unreachable screen, console errors none.

**Negative / limits**

- Actual DNS/TLS certificate setup on the owner's Linux server was not
  performed (no remote host access); templates require hostname/upstream/cert
  substitution. HTTPS still depends on the proxy and phone trusting its CA.
- Path hosting requires proxy prefix stripping and trailing slash `/tabular/`;
  direct native server subpath serving without a stripping proxy is not built.
- Root deployment and custom path both keep Tabular's existing auth/origin
  guard; do not add CORS/rewrite Host incorrectly.

## Verification

- `npm run check` (125 UI tests/12 files, 67 core + 5 desktop + 14 server + 3
  doctests, lint/typecheck/fmt/clippy clean); httpBackend unit test covers
  `apiBaseForBaseUri` root/path/subdirectory; production Vite output checked
  for relative `./assets`, `./favicon.svg`, `./manifest.webmanifest`, icons.
- Real path-hosted CDP check via temporary prefix-stripping proxy at
  `http://127.0.0.1:4180/tabular/` (details above); root hosted `m3-visual`
  rerun also passed after scope-relative SW changes (token gate, adaptive
  levels, cards, 360 px, SW active/controls, offline shell/back online).
