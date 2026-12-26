# Static app hub (`apps.nottco.com`)

The static hub is a small, plain HTML/CSS landing page for nottco apps. It
hosts Ularis at `/ularis/` alongside the hub at `/`, so visitors can open the
real browser-local app or the in-memory demo without a separate server.

- **Canonical site:** `https://apps.nottco.com/`
- **Ularis at:** `https://apps.nottco.com/ularis/`
- **Current app catalog:** Ularis only at launch (the app config is an array
  ready for a second app later)
- **Donations:** hidden for now (`donationUrl: null` in `hub/site.json`)
- **No runtime dependencies, scripts, cookies, analytics, external fonts, or
  remote assets** on the hub page.

## Source layout

| Path | Purpose |
| --- | --- |
| `hub/index.html` | Landing page template (`{{SITE_URL}}`, `{{SITE_HOST}}`, `{{DONATION_BLOCK}}`) |
| `hub/styles.css` | Plain CSS (calm paper/green palette, responsive at 860/560 px, reduced-motion/forced-colors rules) |
| `hub/site.json` | Single config: canonical URL, optional donation URL, app build outputs |
| `hub/assets/` | Hub favicon and screenshots (copied from `docs/assets/`) |
| `scripts/build-hub.mjs` | Validates config, injects canonical/donation values, assembles `hub/dist/` |
| `scripts/check-hub.mjs` | Dependency-free checks on built `hub/dist` (links, images, no scripts/remote assets, donation state, one h1/landmarks) |
| `scripts/serve-hub.mjs` | Loopback-only local preview server for `hub/dist` |
| `hub/dist/` | Build output (git-ignored): hub at `/` + Ularis production UI at `/ularis/` |

## Commands

Run from the repository root on Node 22 LTS (`.nvmrc` / `.node-version`):

```bash
npm run build:hub     # build Ularis UI, then assemble hub/dist/
npm run preview:hub   # serve hub/dist at http://127.0.0.1:4184/
npm run check:hub     # structural checks on built hub/dist (requires build)
```

`npm run check` runs `node scripts/build-hub.mjs` and `npm run check:hub` after
the UI tests/build/check:bundle step, so the hub cannot silently rot. `build:hub`
does not affect the Ularis app bundle budgets; it is a separate static output.

## Configuration (`hub/site.json`)

```json
{
  "siteUrl": "https://apps.nottco.com/",
  "donationUrl": null,
  "apps": [
    {
      "id": "ularis",
      "name": "Ularis",
      "path": "ularis/",
      "dist": "apps/ui/dist"
    }
  ]
}
```

- `siteUrl` is the single location for the canonical URL (injected into
  `<link rel="canonical">` and `og:url`) and the eyebrow host name. It must be
  `https://` and end with `/`.
- `donationUrl` is `null` (hidden) or an `https://` URL. When set, the build
  injects a single `Support this project` link in the footer; `check:hub`
  verifies it.
- `apps` drives which built apps are copied into `hub/dist/<path>/`; each
  `dist` must contain `index.html`. Adding a second app means adding its
  config entry and card markup/assets in `hub/index.html` + `hub/assets/`.

## Cloudflare Pages deployment (owner ops)

The site is designed for Cloudflare Pages static hosting (commercial-friendly;
GitHub Pages can mirror a non-commercial open-source showcase later).

1. Push the repository (`OopsieLazy/ularis`, `main`) to GitHub.
2. In Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to
   Git: select `OopsieLazy/ularis`, production branch `main`.
3. Framework preset: **None**.
   - **Build command:** `npm run build:hub`
   - **Build output directory:** `hub/dist`
   - **Root directory:** repository root
   - **Environment variable:** `NODE_VERSION` = `22.24.0` (matches
     `.nvmrc`/`.node-version`; Node 22 LTS)
4. Add custom domain `apps.nottco.com` in Pages → Custom domains (Cloudflare
   DNS/HTTPS is automatic if `nottco.com` is on Cloudflare; otherwise create
   the CNAME target shown by Pages).
5. Deploy. The site publishes `/` (hub) and `/ularis/` (Ularis static PWA).
   No environment secrets, server process, database, or Pages Functions are
   needed. GitHub Releases remain the download host; binaries are never stored
   in this repo or on the hub.

**Checks after deployment:** load `/` and `/ularis/?demo=1`; confirm canonical
`https://apps.nottco.com/`, assets load, `?local=1` opens **Browser only** and
creates a task that survives reload, and downloads link to GitHub Releases.
The hub source has no client-side JavaScript to configure.

**Optional hardening:** add Cloudflare response headers for the hub route
(e.g. `X-Content-Type-Options: nosniff`, `Referrer-Policy:
strict-origin-when-cross-origin`, `X-Frame-Options: DENY`). Do not apply a
strict script/style CSP across `/ularis/` without re-testing the app's PWA and
service worker. Cloudflare deployment is intentionally left to the owner's
account; this repo contains the deployable build and instructions only.

## Verification evidence (v0.40.0, 2026-12-25)

- `npm run build:hub` exit 0: hub `index.html` **10,200 bytes**, `styles.css`
  **11,667 bytes**, assets **174,959 bytes** (3 screenshots + favicon; SVG
  favicon 774 bytes), Ularis copy **468,679 bytes** (19 files in app build).
  Hub page has **0 scripts** and **0 local refs missing**.
- `npm run check:hub` PASS: local refs 8 checked, apps built `ularis@/ularis/`,
  assets copied 4, donation slot hidden (`null` config).
- Live Chrome smoke (`smoke-v040-hub.mjs`, headless Chrome + CDP + axe-core
  4.14.1):
  - desktop 1280×900: canonical/title/lang/one h1/main/nav/skip link/images
    loaded with alt text; 0 scripts; no donation link; **0 axe violations**
    (22 passes); all non-inline controls ≥24 px (buttons/nav/footer ≥32–44 px);
    zero external requests.
  - mobile 360×800 touch: no horizontal overflow, no overflowing elements,
    **0 axe violations**; buttons full-width ≥44 px.
  - `/ularis/?demo=1` opened with **Demo · not saved** badge;
    `/ularis/?local=1` opened with **Browser only** badge and service worker
    ready.
- Hub source is plain HTML/CSS; the hub output is excluded from the app's
  100 KB JS / 20 KB CSS budgets (separate static artifact).

## Limits / follow-ups

- **Cloudflare deployment and DNS are still owner ops**; the hub is built and
  verified locally, not live on `apps.nottco.com` yet.
- **GitHub Releases upload/publishing** is still a separate owner decision;
  hub download buttons currently point to the repository's Releases page.
- The second app is not listed yet (owner has another app planned); add its
  config entry and card when ready.
- Donations are hidden until the owner supplies an `https://` link in
  `hub/site.json`.
- Hub copy is English only; no dark theme (matches the app's current light
  paper theme); screenshots are from the existing docs assets and may be
  refreshed before launch.
