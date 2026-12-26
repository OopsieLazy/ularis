# Senior-developer review — v0.40.0 static app hub

- **Date:** 2026-12-25
- **Scope:** Approved **Static app hub** backlog item. Adds the plain HTML/CSS
  hub at `hub/`, config-driven build/check/preview scripts, complete
  deployable `hub/dist/` output (hub at `/`, Ularis at `/ularis/`), docs/ADR,
  and version/artifact consistency. Owner choices: canonical
  `https://apps.nottco.com/`, Ularis only initially (second app later), no
  donation link yet, complete deployable output with Cloudflare Pages notes.
- **Related:** ADR 0025, `docs/hub.md`, `docs/product-research.md`,
  `docs/ARCHITECTURE.md`, `CHANGELOG.md`, `docs/HANDOFF.md`
- **Verdict:** **Accepted.** The hub builds reproducibly, has zero runtime JS
  or external requests, passes structural checks and live Chrome axe 0 at
  desktop/mobile, and its demo/local paths open the real Ularis static app.
  Cloudflare deployment and GitHub Release uploads remain owner ops.

## Findings / resolutions

| Area | Risk / considered issue | Resolution |
| --- | --- | --- |
| Canonical URL drift | Hard-coded canonical/OG/eyebrow could disagree when the domain changes. | Single `hub/site.json` `siteUrl` validated as `https://` ending `/`; `build-hub.mjs` injects `{{SITE_URL}}` and `{{SITE_HOST}}` into canonical/OG/eyebrow and fails on unresolved tokens. `check-hub` verifies the built canonical/OG URLs. |
| Self-contained demo/local links | A hub linking to a separately deployed app is easy to break and can't be verified locally. | `npm run build:hub` builds the UI and assembles `hub/dist/ularis/` from `apps/ui/dist`; Google-free relative links `./ularis/?local=1` and `./ularis/?demo=1` open the real static app in both local preview and Cloudflare output. Verified in Chrome: demo badge + Browser only badge + service worker ready. |
| No runtime deps/telemetry | A marketing page could accidentally add external fonts, scripts, analytics, or trackers. | Hub source is HTML/CSS only, 0 `<script>` tags; screenshots/favicon are local; `check-hub` rejects scripts, inline handlers, `http://`, remote stylesheets/images, remote CSS `@import`/URLs; live smoke captured 0 external network requests. |
| Accessibility | Landing page still needs contrast, targets, landmarks, responsive layout, forced colors. | Skip link, one h1, labelled primary nav, main landmark, image alt + dimensions; paper/green palette; axe-core 0 violations desktop 1280 and mobile 360 (22 passes each); no horizontal overflow at 360; non-inline controls ≥24 px (primary buttons ≥44 px); focus-visible outlines, reduced-motion and forced-colors rules. Inline paragraph links remain inline text links (WCAG 2.5.8 inline exception); contrast fix for figcaptions on `#f7faf7` (muted, ≥5.4:1). |
| Config flexibility/future apps | Owner has a second app planned; donation disabled now but wanted a clean slot. | `apps` array in `site.json` drives copied builds; `donationUrl: null` renders no support link; setting an `https://` URL renders one verified footer link. Docs explain adding a second app and card. |
| Cloudflare deployment fit | Hub output must be obvious to deploy and safe to host beside the Ularis PWA under `/ularis/`. | `docs/hub.md` gives Cloudflare Pages build command `npm run build:hub`, output `hub/dist`, root `/`, `NODE_VERSION=22.24.0`, custom domain steps, and warns not to apply a blanket strict CSP across `/ularis/` without re-testing the service worker. No Functions/secrets/server; binaries stay on GitHub Releases. |
| Build check integration | Hub could rot between releases. | Added `npm run build:hub`, `preview:hub`, `check:hub`; `npm run check` now runs `node scripts/build-hub.mjs` + `npm run check:hub` after UI/bundle checks. `hub/dist/` explicit in `.gitignore`. |
| Release consistency | Repo version bump affects app manifests/artifacts even though app code did not change. | Bumped to 0.40.0; rebuilt portable/NSIS under Node 22; updated hashes/PID in docs; app bundle hashes unchanged. No runtime dependency/schema/server/API change. |

## Verification evidence

- **Full gate (`npm run check`, Node 22.24.0, 2026-12-25):** exit 0 at
  **0.40.0**; UI **195 tests / 21 files**; 79 core + 4 `backup_compat` + 14
  desktop + 23 server lib + 1 server main + 3 doctests; lint/typecheck/fmt/
  clippy clean; bundle unchanged (`index-qpgwB43A.js` **98.76 KB Vite / 97.62
  KB check**; `index-C7BUn_6A.css` 8.54/8.47 KB); hub build + hub-check PASS
  inside `check`.
- **Hub build (`npm run build:hub`):** `hub/dist` = hub `index.html` 10,200 B
  + `styles.css` 11,667 B + `assets` 174,959 B (3 screenshots + favicon) =
  **196,826 B** hub output (no JS), plus Ularis copy 468,679 B at
  `hub/dist/ularis/`.
- **Hub check (`npm run check:hub`):** PASS — 8 local refs checked, Ularis app
  built at `/ularis/`, 4 assets copied, donation slot hidden (`null`), script
  scans clean.
- **Live Chrome smoke (`smoke-v040-hub.mjs`, headless Chrome + CDP + axe-core
  4.14.1):**
  - desktop 1280×900: title/canonical `https://apps.nottco.com/`/lang/one h1/
    main/nav/skip link; 3 images loaded with alt text; 0 scripts; no support
    link; **axe 0 violations (22 passes)**; non-inline controls all ≥24 px
    (primary buttons ≥44 px); 0 external requests.
  - mobile 360×800 touch: `innerWidth=360`, `scrollWidth=360`, no overflowing
    elements; **axe 0 violations (22 passes)**; primary buttons full width
    ≥44 px.
  - `/ularis/?demo=1`: demo app mounted with **Demo · not saved** badge;
    `/ularis/?local=1`: **Browser only** badge and service worker `ready`.
  - zero exceptions/errors.
- **Release smokes on v0.40.0 build:** static browser smoke (demo/browser-local
  lazy chunks, empty hint, delete/Undo restored notice, schema-v5 backup,
  offline reload, axe 0 28/28, gate, zero exceptions); release Windows
  WebView2 smoke (hashed entry/no offline chunks, focus/Undo return, Always on
  top `menuitemcheckbox`, axe 0 26/28/28, relaunch, zero exceptions); real
  `ularis-server` 0.40.0 hosted offline/reconnect smoke (health 0.40.0, token
  gate, reuse offline reload/merge schema 5, axe 0 28/28, zero exceptions).
- **Artifacts (rebuilt under Node 22.24.0):** portable
  `release/Ularis/Ularis.exe` **17,047,552 bytes** SHA-256
  `de31e6c0000cb211e7ed474023cc987427c1d33d95adefdad511d37feec281dc`
  (`SHA256SUMS.txt` 22/22 verified, FileVersion/ProductVersion 0.40.0),
  Desktop `Ularis.lnk` verified; NSIS `Ularis_0.40.0_x64-setup.exe`
  **6,566,294 bytes** SHA-256
  `505479dd4a6eab95bb5aecba6cf909a96a6617cdd697667957bfdad1e298c0f7`
  (unsigned; old 0.39 removed); `release:verify` passed; `clean:debug` freed
  **9.14 GB**; Linux v0.40 not rebuilt (WSL removed; v0.24 manifest 2/2
  expected note); clean release left running **PID 19944** (DB 61,440 bytes;
  backups 2026-12-24 + 2026-12-25; legacy untouched).

## Limits / follow-ups

- **Cloudflare Pages deployment/DNS and GitHub Release upload remain owner
  ops.** The hub is locally verified and deployable but not live yet.
- Donations remain hidden until the owner supplies an `https://` URL in
  `hub/site.json`; second app not listed yet; screenshots are existing docs
  assets and may be refreshed before launch.
- Existing open items unchanged: owner live Narrator/keyboard session +
  external Disability/native sessions, tray/reminders/hotkey plugins/owner
  decisions, static browser-local server sync, off-machine/encrypted backups,
  real Linux/clean-VM checks, signing/hosted-sync decisions, native mobile vs
  PWA, final known-issues/tag v1.0.0.
