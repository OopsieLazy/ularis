# ADR 0010 — Click-to-export task/day notes and printable HTML year overview

- **Status:** Accepted and implemented (2026-12-19) — owner-approved M3.8,
  implemented and verified (see `docs/reviews/2026-12-19-exports-deploy-packaging-review.md`;
  ADR 0011 unique URL hosting, ADR 0012 portable packaging, M4 sync now 0013)
- **Deciders:** Owner (wants task/day notes downloadable as text/PDF via click
  or right-click without OS drag-out; asked for entire-year download showing
  heatmap/data/notes/tasks as a year-end overview; delegated overview contents
  and format priority to agent recommendation); Agent (architecture, formats,
  accessibility, dependency/budget guardrails)
- **Related:** `docs/roadmap.md` M3.8, ADR 0009 (scheduled tasks),
  M4 sync ADR is now **0011**
- **Amends:** owner initially mentioned drag-and-drop export; clarified **drag
  out is not needed** — click is fine (right-click optional). No native
  drag-out plugin/capability will be added.

## Context

Owner asked: dragging/dropping "notes from list view" should download a PDF or
text to wherever dragged; clarify that list view = how tasks are shown (a task
row); "task note day" scope = task notes and day notes; the entire year should
be downloadable/droppable showing heatmap, data, notes, tasks, etc. as a year-end
overview. Owner does not need drag-out, accepts click (or right-click), and
delegates format priority and overview design to the agent's recommendation.

Constraints: browser/PWA cannot drag files into arbitrary OS folders; a true
Tauri OS drag-out would require a new plugin/Rust command + capability; current
five window permissions stay narrow. PDF generation in the shared JS bundle
would threaten the 100 KB gzip budget (~9.6 KB headroom after M3.7). Everything
must work offline on desktop local data and over the self-hosted HTTP server
(same-origin token-auth), with keyboard-accessible download paths.

## Decision (owner-approved plan)

### 1. Interaction model: click download, accessible fallback first

- Each export control is a normal labelled button (keyboard reachable, visible
  focus/contrast, minimum coarse-pointer target); no drag-only or hover-only
  affordance.
- No native OS drag-out plugin/capability and no custom right-click menu in
  v1. Where a task row already uses click for inline edit, M3.8 adds a small
  explicit export/download action button on the row (and day panel header /
  year control); right-click may later map to the same action if useful, but
  click is the primary path everywhere.
- Downloads use browser-standard Blob + `<a download>` via a small pure helper,
  which works in browser/PWA and desktop WebView; tests use a mocked download
  shim to avoid real file I/O. (If Tauri WebView2 blocks a download attribute
  in practice, verify during M3.8 runtime and fall back to a vetted save path
  only with owner approval — no plugin added silently.)

### 2. Format priority (v1)

1. **Task export (Markdown/plain text `.md`/`.txt` or one chosen plain-text
   format):** per task row — title, date, completed/open status, routine label
   if any, and task notes when present (empty notes noted simply or omitted
   cleanly). Plain text is readable anywhere and small.
2. **Day export (Markdown `.md`):** selected day — date & completion summary,
   tasks grouped status, routine markers, task notes, and that day's daily note
   body verbatim. Works for Today or any selected day.
3. **Year overview (self-contained printable `.html`):** single HTML document
   with inline CSS/SVG, no external assets/network dependencies, opens offline;
   user can print/Save as PDF from the OS/browser print dialog. This is the
   recommended first "PDF" path without adding a PDF runtime dependency or
   inflating the JS bundle.
- A real baked `.pdf` binary generator is **deferred** until owner explicitly
  approves a dependency/approach (e.g., minimal Rust-side generator vs bundled
  JS lib) after measuring bundle budgets; no PDF library in v1.

### 3. Year overview contents (recommended, approved)

Self-contained HTML showing:
- Year heading + generated-on date; annual summary stats (total completed
  tasks, active days, yearly heatmap peak/best day) and legend.
- The full-year contribution heatmap drawn as inline SVG/HTML cells (green
  intensity + accessible text labels/tooltips equivalent; schedule markers
  where present) matching the selected year.
- Recurring-task consistency section: each routine's title, schedule label,
  all-time completion %, 30-day stats, streaks, and full-year mini-grid.
- Chronological day-by-day log for the year: for every day with tasks, tasks,
  and/or a note, show date heading, completed/open tasks (routine tag, task
  notes), and daily note text with preserved line breaks. Quiet days may be
  omitted or summarised to keep the document manageable; document ordering is
  Jan → Dec.
- Data retrieval uses core/backend rules (not UI scraping): add narrow
  year-export data support (core method/API/command or carefully bounded
  backend iteration) so desktop and HTTP/PWA produce identical content; no
  new dependencies, sync-safe read-only queries.
- Escape all user text in HTML (XSS-safe: escape `&`, `<`, `>`, `"`, `'`; never
  inject raw notes/titles into markup); tests cover HTML escaping and
  UTF-8/newlines. Markdown/text export must preserve note text verbatim except
  necessary filename sanitisation (no path traversal; safe file names with
  date/title slug).

### 4. UX placement

- Task row: compact labelled export/download button (`aria-label="Export
  task …"` / title) next to existing row actions; disabled/busy state while
  generating; errors surface in the shared calm banner.
- Day panel: "Export day" action near the day header / note, works for Today
  and selected days; uses the save/flush note controller so unsaved debounced
  text is included or explicitly saved before export.
- Overview/header: "Year overview" export control (and/or in Tasks/Today
  surface) that generates the selected year's printable HTML; browser/PWA and
  desktop behave identically. Copy tone stays brief and non-technical.

### 5. Tests and budgets

- Pure export formatting/escaping/filename helpers with unit tests (HTML
  injection payloads, Markdown/plain text, empty notes, Unicode, line
  breaks); backend contract tests for year data; App tests for each export
  button triggering the download helper with expected filename/content and
  unsaved note flush; axe scans zero violations with new labelled buttons.
- Verify `npm run check`, Tauri debug build, real CDP download behavior or
  documented runtime check, bundle stays ≤100 KB JS / ≤20 KB CSS, docs/review/
  handoff updated. If the bundle or runtime download path needs a tradeoff,
  stop and ask the owner before adding a dependency.

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| Export trigger | Click download buttons (+ optional right-click alias later) | Native drag-out to OS folders; custom context menu only | Owner said drag-out not needed; click is keyboard/phone accessible; avoids new Tauri plugin/permission |
| Formats first | Markdown/plain text task & day + printable HTML year overview | Bundled JS PDF generator | PDF lib threatens 100 KB budget; HTML print/Save as PDF is universal and offline; PDF can be added later with owner approval |
| Year data path | Dedicated read-only year-export data method through core/backend | UI loops 365× per-day API calls | 730 HTTP requests on phone is slow/fragile; core/backend keeps desktop and server identical |
| HTML safety | Escape every user string; self-contained inline CSS/SVG | Raw template interpolation | Notes/titles are user data; avoid stored XSS in downloaded HTML |
| Scope | Task notes + daily note + day log + consistency + overview | Editing task notes UI/PDF only/zip archive | Owner selected task+day notes; keep small increment; zip/PDF later if asked |

## Consequences

**Positive**

- Clear, accessible download path for tasks, days, and the full year without
  new network calls, plugins, or heavy dependencies.
- Printable year overview is self-contained, offline-readable, and can become
  a PDF through the OS print dialog while staying within performance budgets.
- Core/backend data query keeps desktop, hosted server, and future sync
  consistent; escaping/filename tests prevent XSS/path issues.

**Negative / trade-offs**

- Not a baked `.pdf` file in the first cut; users use print → Save as PDF for
  the year overview (task/day text is plain Markdown/text).
- No OS drag-out to arbitrary folders; files land in the browser/OS downloads
  location (user can move them). Right-click context menu is not custom-built.
- Year export can be large if every day has long notes; HTML size limits/UX
  progress and quiet-day summarisation need care in M3.8.
- Implementation pending; roadmap M3.8 and owner decisions recorded now so
  ADR numbering for M4 sync is **0011**.
