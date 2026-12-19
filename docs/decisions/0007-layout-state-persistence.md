# ADR 0007 — Persist Large/Compact heatmap size and Today panel layout

- **Status:** Accepted and implemented (2026-12-19), owner-directed follow-up
  after M3.5 (roadmap v0.7)
- **Deciders:** Owner (asked "can we keep states? large view looks good as well
  as compact" and chose layout state persistence in follow-up questions);
  Agent (storage shape, fallback behavior, launch restore)
- **Related:** `docs/roadmap.md` M3.6, ADR 0006 (Large/Compact sizing),
  `apps/ui/src/features/layout/layoutPreference.ts`, `apps/ui/src/App.tsx`

## Context

M3.5 added the Large auto-fit / Compact heatmap toggle and a remembered
in-session Today panel preference, but both reset on relaunch (`heatmapSize`
defaulted to Large and `panelOpen` to true). The owner confirmed both Large and
Compact views work well and asked to keep those states across launches.

A focused question asked which UI state should persist. Owner selected
**Layout state**: remember Large/Compact and Today panel open/closed; launch
opens at the matching window size (Compact or panel-hidden = heatmap-only
compact footprint; Large + panel open = with-panel footprint). The year still
follows today, the selected day note-editor state resets, and Overview is the
launch tab. Selected tab, picked day/year, and transient errors were not
requested and stay session-only.

## Decision

### 1. Storage: one tiny localStorage JSON entry per browser/install

- **Key:** `tabular.layout` (via `LAYOUT_STORAGE_KEY` in
  `apps/ui/src/features/layout/layoutPreference.ts`).
- **Value:** `{"heatmapSize":"large"|"compact","panelOpen":boolean}`. Only these
  two fields are written.
- **Defaults:** `{ heatmapSize: 'large', panelOpen: true }`.
- **Validation:** `parseLayoutPreference(raw)` rejects missing/non-JSON/
  non-object values and validates each field independently; a corrupt or
  partially written value falls back to defaults (or the valid sibling field)
  and can never crash startup. Unknown fields are ignored.
- **Storage failures:** `loadLayoutPreference`/`saveLayoutPreference` wrap
  localStorage in try/catch. Private/hardened browsers that block storage get
  defaults and still use the app; persistence is a convenience, never a
  blocker.
- **Where it lives:** the Tauri WebView2 profile's localStorage (persisted by
  WebView2 under the app data folder) and each hosted browser/PWA origin's own
  localStorage. It is deliberately **not** stored in SQLite or sent to the
  server: it is a per-device display preference, needs no schema/API/sync
  migration, and clearing site data resets to defaults. Layout preferences are
  not synced across devices.

### 2. App initialization, saving, and window restore

- `App` lazily reads the saved layout once (`const [initialLayout] =
  useState(loadLayoutPreference)`) and initializes `panelOpen` and
  `heatmapSize` from it. Effects write `{heatmapSize, panelOpen}` back whenever
  either state changes (including first mount, normalizing invalid data).
- Layout derivation stays exactly as ADR 0006: `panelVisible = panelOpen &&
  heatmapSize === 'large'`; Compact hides the panel while retaining the
  remembered `panelOpen`; Large restores it; Today/day selection/Tasks transitions
  are unchanged.
- **Desktop relaunch window footprint:** Tauri starts the window from
  `tauri.conf.json` at the with-panel size. If the stored layout is Compact or
  panel-hidden (`initialLayout.heatmapSize === 'compact' || !initialLayout.panelOpen`),
  App calls `backend.setTaskPanelOpen(false)` once on mount to restore the
  compact window size (`844 × 348` logical with the M3.6 custom frame, which
  preserves the approved 820 × 304 content area). A stored Large + panel-open
  layout relies on the launch default and performs **no** extra resize IPC. In
  the browser/PWA `setTaskPanelOpen` is a harmless no-op because the page cannot
  resize the browser window.
- Adjacent decisions unchanged: note flush/autosave, quick-add focus, selected
  day reset on Compact/panel hide, Tasks-tab full-width widen/restore, and
  Desktop Large/Compact switching.
- The remembered layout takes effect immediately in React; the desktop window
  shrinks to the compact footprint just after the first mount (one brief default
  frame during startup; reading the preference in Rust before window creation
  was rejected as extra desktop persistence surface for a cosmetic flash).

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| Storage location | localStorage `tabular.layout` in UI | SQLite table / core preference / server sync | Layout is per-device presentation, not user data; SQLite-core changes would require a migration, desktop + server + sync plumbing for a cosmetic preference |
| Validation/fallback | Per-field validation + safe defaults; swallow storage errors | Trust JSON / crash / reset entire layout on one bad field | A corrupt or partially written value must never block startup; graceful fallback is cheap |
| What persists | Large/Compact + Today panel open/closed | Also last tab, picked day/year, note editor, view | Owner picked layout state; selected date/tab/year following today is intentional and avoids reopening stale days |
| Launch window restore | Request compact footprint once on mount when stored layout needs it; Large+open uses config default | Always call `setTaskPanelOpen(open)` on mount; persist window size in Rust config/state | Avoid unnecessary IPC/desktop changes for the default path; one effect handles only the compact/panel-hidden case |
| Scope | Shared UI helper, no server/core/API change | Sync layout preference via server | No requirement/benefit for multi-device; each device can prefer Large vs Compact independently |

## Consequences

**Positive**

- Users who prefer Compact or a hidden Today panel get that exact layout on
  next launch (and the compact window footprint is restored automatically);
  Large + Today-open remains the no-IPC default.
- Storage issues are harmless: blocked/corrupt localStorage falls back to the
  approved defaults rather than breaking startup.
- No SQLite migration, server endpoint, sync shape change, or new runtime
  dependency; the helper is pure and unit-tested.
- Existing UI tests were isolated from layout writes by clearing
  `tabular.layout` after each App test, and new tests cover round-trip,
  corrupt fallback, Compact restore, panel-hidden restore, and Large+open
  no-resize relaunch.

**Negative / trade-offs**

- Layout is per browser/WebView2 profile, not synced across devices; clearing
  site data resets to Large + panel open.
- On desktop, a Compact/panel-hidden relaunch opens at the default Tauri size
  and shrinks to the compact size after mount (brief cosmetic transition);
  measured final geometry is exact, but no desktop-side pre-read was added.
- Selected tab, year/browsing offset, selected day, and note-editor expansion
  remain session-only by design.
- A corrupt/locked-down storage environment silently loses layout memory
  (defaults still work).

**Follow-ups**

- If M6 adds a settings surface or desktop window-state persistence, consider
  reading layout in Rust before window creation to avoid the brief resize (and
  optionally restoring last window position/size). Keep the UI localStorage
  fallback in sync.

## Verification

- New `layoutPreference.test.ts` (3 tests): parse valid/missing/corrupt/array/
  partial values, round-trip Large/Compact + panel open/closed via localStorage,
  defaults + no throw when Storage get/set throw.
- New App integration tests (3): Compact saved → relaunch starts Compact +
  panel hidden and calls `setTaskPanelOpen(false)`, Large restores remembered
  panel; hidden Today saved → relaunch starts panel hidden with compact window
  call while Large remains active, opening Today widens/saves, third launch with
  Large+panel-open makes zero resize calls; corrupt saved JSON falls back to
  Large + panel open.
- Live Tauri WebView2 CDP runtime: click Compact → window becomes `844 × 348`,
  compact grid, panel hidden, localStorage `{"heatmapSize":"compact","panelOpen":true}`;
  stop/relaunch with remote debugging → app restores `844 × 348`, compact,
  panel hidden, 8 resize handles, main content `784 × 224` (approved 820 × 304
  card geometry); click Large → `1164 × 464`, panel visible, main
  `1104 × 340`, layout `{"heatmapSize":"large","panelOpen":true}`; clear layout +
  click Close → process exits. No console issues.
- Current overall gate: `npm run check` passed (109 UI tests across 11 files;
  62 core + 5 desktop + 12 server tests + 3 doctests; lint/typecheck/fmt/clippy
  clean). Production UI build: 88.90 KB gzip JS / 6.69 KB gzip CSS / 0.50 KB
  gzip HTML (budgets 100 KB / 20 KB met).
