# Name availability research: "Tabular" and candidates

- **Date checked:** 2026-12-20
- **Status:** Research memo for owner decision. No rename performed; the app,
  package names, identifiers, data folder, and docs still use "Tabular".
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
