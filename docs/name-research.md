# Name availability research: "Tabular" and candidates

- **Date checked:** 2026-12-20 (original candidates); **owner update
  2026-12-21** (see bottom section: owner selected **Ularis**, derived from
  Tabularis, and asked for more Ularis/Tabularis-based recommendations).
- **Status:** Owner selected **Ularis** on 2026-12-21 and the rename was
  executed in **v0.19.0**, including packages/crates/binary/UI/PWA/docs, legacy
  compatibility migrations, the repository folder refactor, and a rebuilt
  release (see `docs/rename-plan.md` and HANDOFF). In v0.20.0 (2026-12-21) the
  owner adopted the **MIT License**, decided **not to pursue trademark
  registration**, published source at `https://github.com/OopsieLazy/ularis`,
  and may host project pages under **nottco**/Cloudflare. Formal trademark/
  domain/store clearance was not performed (not needed for the open-source
  project per owner); third-party rights should still be respected.
- **Scope:** Preliminary public availability check before choosing a name for a
  public release. **This is not legal advice or trademark clearance.**

## How this was checked

- Public web searches for the exact name and product category.
- Package registries: npm registry (`registry.npmjs.org`), crates.io API,
  pub.dev listings in search results.
- GitHub handle/account lookup, app-store and product listings found in search.
- DNS-over-HTTPS lookups (`.com`, `.app`, `.io`) and Verisign `.com` RDAP
  registration status for candidate domains.
- No paid comprehensive trademark search (USPTO/EUIPO/other registers), social
  handle sweep, or domain-purchase check was performed. "No DNS record" only
  means the domain did not resolve at check time; it is not proof it is
  purchasable or unregistered. Candidate results should be re-checked and
  cleared by an attorney/registrar before spending money on branding.

## "Tabular" — taken, not recommended for a public release

"Tabular" is an ordinary dictionary word and is already used by multiple active
software products, apps, packages, and websites:

| Where | Finding |
| --- | --- |
| Data platform (Databricks) | Tabular, the Apache Iceberg data-platform company (`tabular.io`, GitHub org `tabular-io`, `@tabulario`), was acquired by Databricks (press release "Databricks Agrees to Acquire Tabular"; acquisition completed 2024). |
| Email template builder | **Tabular** at `tabular.email` — active free email template builder with pricing/blog/marketplace listings. |
| Business intelligence tooling | **Tabular Editor** at `tabulareditor.com` (title "Tabular Editor 3 - Better Data Models Faster") and GitHub `TabularEditor/TabularEditor`. |
| Legacy desktop/mobile app | **Tabular** by Chromatic Labs — Mac/Android tablature editor for guitar/bass/drums, still listed on MacUpdate/Softonic/apponic. |
| iOS App Store | **Tabular: Scan Tables to CSV** (App Store id `6767537740`) — active table-scanning app. |
| npm | `tabular` package exists (v0.0.2, "Create fluid lists in which the first column adapts to the content", `IndigoUnited/node-tabular`). |
| crates.io | `tabular` crate exists (v0.2.0, "Plain text tables, aligned automatically", `tabular-rs/tabular-rs`). |
| Domains / GitHub | `tabular.com` is registered and serves an active site titled "TABULAR"; `tabular.app` shows a Porkbun "domain for sale" page; the GitHub handle `tabular` is taken (lookup returned 200). |

**Conclusion:** "Tabular" is not distinctive or available for a new public app.
For a local/personal build it is harmless, but before a public v1 release,
store listing, domain purchase, or trademark filing, a rename is recommended.
Changing the Tauri identifier (`com.tabular.desktop`) would move the local data
folder (`%APPDATA%\com.tabular.desktop`); plan to either keep the identifier
until a documented data migration exists or migrate the SQLite database and
settings explicitly.

## Name candidates that fit the product

The product is a calm, local-first daily task tracker with a green
contribution heatmap, daily notes, routines, yearly overview, and physical
day-tag scanning. Names below were chosen to be short, pronounceable, and
evocative of green growth/small wins/grids rather than generic productivity
words. All five were free in the npm registry, crates.io, and the GitHub
handle lookup at check time, had no matching `.com`/`.app`/`.io` DNS records
(Verisign `.com` RDAP returned not found), and returned no exact active
software product in public web searches.

| Candidate | Fit | Preliminary checks (2026-12-20) | Caveats |
| --- | --- | --- | --- |
| **Fernwins** | Fern = calm green growth; wins = small daily wins / the existing "Small wins, one square at a time" spirit. Warm and positive without streak shaming. | Exact web search: no results. npm/crates/GitHub handle: free. `fernwins.com`, `.app`, `.io`: no DNS records / `.com` RDAP not found. | Coined compound; confirm pronunciation/spelling with a few people and run a formal trademark/app-store/social check. |
| **Plotfern** | Plot = the grid/heatmap/year plot and a garden plot; fern = green, quiet growth. Distinctive and visually suggestive of the green grid. | Exact web search: no results. npm/crates/GitHub handle: free. `plotfern.com`, `.app`, `.io`: no DNS records / `.com` RDAP not found. | Slightly whimsical; formal trademark/app-store/social check still needed. |
| **Yeargrove** | A year of growth in a calm grove; fits the yearly heatmap, routines, and "leave it open all day" feeling. | Exact web search: no results. npm/crates/GitHub handle: free. `yeargrove.com`, `.app`, `.io`: no DNS records / `.com` RDAP not found. | Broader/less explicitly task-grid than the others; check whether it reads as a habit tracker. |
| **Tallyear** | Tally + year: a yearly tally of small wins, close to the heatmap's yearly overview. | Exact web search: no active product/app found. npm/crates/GitHub handle: free. `tallyear.com`, `.app`, `.io`: no DNS records / `.com` RDAP not found. | Public company-registry search surfaced a deleted Estonian company "TallYear UÜ" (registered 2021, deleted 2023), and "Tally" is a crowded brand space (accounting/forms/etc.), so a formal trademark search is especially important. Pronunciation could read as "tally-ear" or "tall-year". |
| **Heatfern** | Heatmap + fern; directly evokes the green heatmap grid. | Exact web search: no results. npm/crates/GitHub handle: free. `heatfern.com`, `.app`, `.io`: no DNS records / `.com` RDAP not found. | "Heat" can feel stressful rather than calm; lower pick for an ADHD-friendly tone. |

### Suggested ordering

- **Most distinctive + tagline-aligned:** **Fernwins** (or **Plotfern** if you
  prefer a more graphical/grid feel).
- **Calmest, broadest:** **Yeargrove**.
- **Most literal yearly-heatmap meaning:** **Tallyear**, with the caveat that
  "Tally" is crowded and the deleted company record should be cleared first.

### Similar names rejected during this check

- **Plotday** — active to-do/calendar app (`plotday.app`, App Store id
  `6833948506`).
- **Daytile** — active habit/goal tracker apps in the App Store.
- **Gridmoss** / **Mossgrid** — calm Sudoku puzzle apps on Google Play/App
  Store.
- **Habitgrove / Habit Grove** — active cozy habit tracker (`habitgrove.app`).
- **Tabulo** — active budget/receipt apps and a Steam game.
- **Tinyplot** — established R plotting package (CRAN).
- **Weekplot** — active weekly planner (`weekplot.com`).
- **Gridmint** — active Gridfinity browser generator.
- **Tallytile** — tile puzzle game (`hamelton.games`).
- **Squarewins** — `squarewins.com` already registered; generic "square wins"
  phrasing is noisy.
- **Plotmoss** / **Tallyfern** — contain incidental web/code-template hits;
  kept off the shortlist.
- **Tabula** — npm/crates/GitHub packages and active products exist.

## Recommended next steps before committing to a name

1. Owner picks a direction (or asks for a second batch with different tone:
   e.g. more literal, more playful, one-word).
2. Run a formal trademark search for the chosen name in the relevant software
   classes/countries and check app stores, social handles, npm/crates/GitHub,
   and domain pricing/registration.
3. If renamed, decide whether to keep the Tauri identifier
   `com.tabular.desktop` for data compatibility or implement a migration, and
   update product name, package names, identifiers, docs, screenshots, and
   local data guidance in one documented change.

## Owner update (2026-12-21): Ularis selected, derived candidates

**Owner decision:** New name is **Ularis**, derived from "Tabularis". Owner
asked for a few more names based on this and noted that a rename (including
directory refactor) would follow. The owner then chose **safe migration**
(legacy data/config fallbacks) and **root-folder rename after content commits**;
v0.19.0 completed the rename (packages/crates/binaries/UI/PWA/data
compatibility/CI/deploy/docs), repository folder move to
`C:\Users\znott\Desktop\Ularis`, rebuilt release/checksums/NSIS, refreshed
screenshots, and runtime legacy-migration verification. `docs/rename-plan.md`
and `docs/HANDOFF.md` record the plan, compatibility implementation, and final
directory/release evidence.

### Source name "Tabularis" — already taken

Public search shows **Tabularis** (`tabularis.dev`) is an active open-source
cross-platform desktop SQL workspace built with **Tauri + React** (PostgreSQL,
MySQL/MariaDB, SQLite drivers, plugin-based drivers, Reddit/Hacker News/blog
posts, `oursqlfoundation.org` listing). npm registry has a `tabularis` package
(HTTP 200), the GitHub handle `tabularis` is taken, and `tabularis.com` is
registered. Full "Tabularis" is therefore **not recommended** — it is very
close to an existing same-technology desktop product.

### Chosen name "Ularis" — check on 2026-12-21

| Check | Result |
| --- | --- |
| npm registry / crates.io | `ularis` not found (HTTP 404 both) |
| GitHub handle | `ularis` taken (lookup HTTP 200) |
| `.com` | `ularis.com` registered/active (RDAP 200, resolving DNS); public search shows "International Trading House Ualaris LLC" uses `@ularis.com` email format, so treat the domain as in use |
| `.app` / `.io` | No DNS records at check time; `.io` RDAP not found (preliminary — not a purchase guarantee) |
| Alternative domains | `getularis.com` and `ularisapp.com` were not registered (RDAP 404, no DNS at check); `ularis.app`/`ularis.io` no DNS |
| Public web/search footprint | Music track "Ularis (Original Mix)" by KoRs (Purple Haze Records, 2020); "Ularis Badler" is a solo game developer alias (Archrebel Tactics) — no active task-tracker/habit/product named Ularis found in public search |
| App category | No task tracker/habit app using the Ularis name surfaced in search results |

**Preliminary verdict:** **Ularis is usable for this product category** and is
much clearer than "Tabular"/"Tabularis" for software, with caveats: `.com` is
not available, GitHub handle `ularis` is taken, and there are minor music/
personal-alias mentions. Recommended to use `ularis.app` or `ularis.io` (or
`getularis.com`/`ularisapp.com`) and to run formal trademark/store/social
checks before public release. These checks are preliminary, not legal advice.

### Additional names derived from Ularis / Tabularis (checked 2026-12-21)

All candidates below were checked with public web search, npm registry,
crates.io, GitHub handle lookup, `.com` RDAP registration, and DNS-over-HTTPS
for `.com`/`.app`/`.io`:

| Name | Derivation / feel | Preliminary checks | Notes / caveats |
| --- | --- | --- | --- |
| **Tularion** | Blend of Tabularis/Ularis + `-ion`; sounds like a focused software product/company | npm/crates 404 free; GitHub handle free; `.com` RDAP not found + no DNS; `.app`/`.io` no DNS; web search only shows a WoW character name/Instagram tags — no software/company found | **Cleanest derived alternative** if you want a namespace without the `ularis.com`/GitHub-handle collisions |
| **Ularisio** | Ularis + soft `-io`; distinctive, slightly Romance/Latin feel | npm/crates 404 free; GitHub handle free; `.com` RDAP not found + no DNS; `.app`/`.io` no DNS; exact web search returned no results | Very clean namespace but less immediately natural to say/spell than Ularis; good if you want to own all three domains |
| **Ularion** | Ularis + `-ion`; compact variant of Ularis | npm/crates 404 free; GitHub handle free; `.app`/`.io` no DNS; however `.com` is registered/active and there is an active **Ularion** digital-services agency (Midland-Odessa, TX) in web/social search | Only if accepting `.io`/`.app` and existing agency noise; lower choice |
| **Ularity** | Ularis + clarity/regularity/quality suffix | npm/crates 404 free; `.app`/`.io` no DNS; however `.com` is registered/active and GitHub handle is taken; public hits include "Ularity Publishing Group" | Less clean namespace; only a fallback |
| **Ularisly** / **Ularisian** | Ularis + adverbial/adjectival suffix | npm/crates/GitHub/domains free at check time | Namespace clean, but read like adverbs/demonyms rather than a product brand; not recommended |

### Owner follow-up (v0.20.0, 2026-12-21): license, trademark, website

Owner confirmed **no trademark registration planned**; project/website pages
may be hosted under **nottco** (Cloudflare website) rather than buying a
separate Ularis domain. Ularis is released under the **MIT License** (root
`LICENSE`, `Copyright (c) 2026 Ularis contributors`), so anyone can use, modify,
and redistribute it with the copyright/license notice and no warranty.
Repository: `https://github.com/OopsieLazy/ularis`. These are owner decisions,
not legal advice; formal trademark clearance remains unnecessary for the
project's open-source use, though third-party rights should still be respected.

### Other notes for the rename (see `docs/rename-plan.md`)

- Do **not** use "Tabularis" as the public product name because of the active
  Tauri/React SQL client at `tabularis.dev`; "Ularis" keeps the derivation while
  avoiding a direct collision.
- "Ularis" capitalization: use **Ularis** in UI/docs, `ularis` for lowercase
  identifiers/paths/package names, `ULARIS_*` for environment variables if the
  full rename is approved.
- The existing Tauri identifier `com.tabular.desktop` controls the local app
  data folder; changing it affects where the SQLite database, sync settings,
  and phone token live. Decide between keeping it vs. `com.ularis.desktop` with
  a one-time migration; see `docs/rename-plan.md`.
