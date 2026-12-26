# ADR 0025 — Static app hub on `apps.nottco.com`

- **Status:** Accepted and implemented locally (2026-12-25, v0.40.0;
  Cloudflare Pages deployment remains owner ops)
- **Deciders:** Owner (selected static app hub; chose canonical
  `apps.nottco.com`, one Ularis card now with room for a second app later,
  donations hidden for now, complete deployable output); Agent (design, build,
  tests, smoke evidence)
- **Related:** `docs/product-research.md` (static-app hub strategy),
  `docs/hub.md`, `docs/reviews/2026-12-25-static-app-hub-v0.40-review.md`,
  ADR 0019 (browser-local static PWA), ADR 0011 (relative path hosting)

## Context

Ularis already supports a complete static browser-local PWA (`apps/ui/dist`,
ADR 0019) and relative-path hosting (ADR 0011). The approved backlog still had
a **Static app hub** item: a landing page for nottco apps with app cards,
demo/local links, docs, GitHub Releases links, and donation links, hosted on
Cloudflare Pages. The owner chose:
- canonical site `https://apps.nottco.com/`, Ularis at `/ularis/`
- Ularis as the only live card at launch (an additional app is planned; keep
  the structure/config ready)
- donations hidden for now behind a config slot
- complete deployable output: hub source + `npm run build:hub` producing
  `hub/dist/` with hub at `/` and Ularis at `/ularis/`, deploy notes, and
  local smoke checks; no runtime dependencies.

## Decision

1. **Static source under `hub/`.** Plain `hub/index.html` template +
   `hub/styles.css` + `hub/assets/` (three existing Ularis screenshots and a
   small SVG favicon), no JavaScript, no external fonts/requests, no cookies,
   analytics, or runtime dependencies.
2. **Single config `hub/site.json`.** Holds canonical `siteUrl`, optional
   `donationUrl` (`null` = hidden), and `apps` build entries
   (`id`, `name`, `path`, `dist`). `scripts/build-hub.mjs` validates the
   config, injects canonical/OG/eyebrow/donation values, rejects unresolved
   tokens, clears `hub/dist`, copies hub assets, and copies each configured app
   build into `hub/dist/<path>/`.
3. **Build/preview/check commands.** `npm run build:hub` builds the Ularis UI
   and assembles `hub/dist/` (git-ignored; explicit `.gitignore` entry);
   `npm run preview:hub` serves only `hub/dist` on loopback for local review;
   `npm run check:hub` performs dependency-free structural checks; `npm run
   check` runs `build-hub` + `check:hub` after the existing UI/bundle checks.
4. **Deployment target Cloudflare Pages.** Recommended setup: connect
   `OopsieLazy/ularis` main branch, build command `npm run build:hub`, output
   directory `hub/dist`, `NODE_VERSION=22.24.0`, custom domain
   `apps.nottco.com`; no Functions/secrets/server. GitHub Releases remain the
   binary download host; the hub never stores binaries. Optional response
   header guidance is documented without applying a blanket CSP across
   `/ularis/` until re-tested with the PWA service worker.
5. **Content/a11y/security defaults.** Semantic landmarks (`header`/`nav`/
   `main`/`footer`), skip link, one `h1`, descriptive image alts with
   width/height, calm paper/green palette, 44 px primary controls, visible
   focus, reduced-motion and forced-colors rules, inline paragraph links
   (WCAG 2.5.8 inline exception) alongside ≥24 px non-inline controls. No
   support link is rendered while `donationUrl` is `null`.
6. **No app/runtime change.** Ularis app code, bundle, schema, server,
   dependencies, and existing offline/sync behavior are unchanged; version is
   bumped to v0.40.0 and release artifacts are rebuilt for version consistency.

## Options considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| Static hub source + `build:hub` assembling hub + Ularis (chosen) | Works locally and on any static host; matches canonical root; one command produces deployable output; no app bundle cost | Adds small scripts and 196 KB static assets (plus copied app build) | Owner chose complete deployable output |
| Hub page only, app deployed separately | Smallest hub output | Demo/local buttons need separately managed URL/domain; easier to drift | Owner chose complete packaging |
| Static site generator/framework | Themes/plugins | New dependency/toolchain; conflicts with boring-proven-technology and no-dependency rules | Plain HTML/CSS is enough and avoids supply-chain/build weight |
| Host hub inside the Ularis app build | One build | Mixes landing page with app bundle/PWA manifest; risks app budget/scope | Keep separate static outputs and roots |
| Add GitHub Pages workflow mirror now | Extra host | Repo policy intentionally keeps workflows local-only/git-ignored; owner picked Cloudflare build notes only | Revisit if owner wants a tracked Pages mirror |
| Show a donation button now | Ready for support | Owner has no URL yet; fake/empty link would be misleading | `donationUrl: null` hides it; config slot ready |

## Consequences

- **Positive:** `apps.nottco.com/` can present Ularis with working browser-local
  and demo paths, GitHub Releases/docs/source links, and accessible responsive
  design without a server or app-bundle growth. The app catalog is a config
  array ready for the planned second app. `npm run check` guards hub links,
  assets, no-script/remote-asset policy, canonical injection, and donation
  state.
- **Limits:** Cloudflare Pages account/DNS deployment and GitHub Release
  publishing remain owner ops; the second app is not listed yet; donations are
  hidden; images are existing docs screenshots; hub copy is English-only.
- **Verification:** See `docs/hub.md` and review
  `docs/reviews/2026-12-25-static-app-hub-v0.40-review.md`: full `npm run
  check` under Node 22.24.0 (195 UI/21 + Rust counts + hub build/check), live
  Chrome axe 0 desktop/mobile, no external requests/scripts, demo/local links
  verified, and Windows release artifacts rebuilt/verified.
