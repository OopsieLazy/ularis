# ADR 0015 — Physical day tags (QR + NFC unique IDs, 7/31 reusable tags) and scan station

- **Status:** Accepted and **In progress (phase 1 + task transfer implemented
  2026-12-20; remaining physical hardware work — recommended NTAG213/215 NFC
  tags/QR labels, USB 2D QR/NFC keyboard-wedge station helper, optional in-app
  NFC writer, physical hardware tests — deferred by owner until funds are
  available; recommended path approved)**. Owner approved
  the feature and choices (unique IDs, linked mapping not task data on tags,
  NFC + QR, 7 weekly–31 monthly tags, security utmost priority, recommend
  hardware/station). Added to roadmap as owner-directed **M4.5**.
- **UI amendment (v0.16, 2026-12-20):** footer Tags button moved into the header
  **Settings** dropdown as **Settings → Day tags** alongside Phone access, Sync,
  and Year overview; footer is now plain legends only (Tags dialog/behavior
  unchanged).
- **Hardware funding deferral (v0.18, 2026-12-20):** owner asked to record the
  remaining M4.5 physical hardware work in the roadmap for later, when funds
  are available, and confirmed the recommended physical scanner/NFC path will
  be implemented then. No hardware was purchased or tested; phase 1 + task
  transfer remain complete and usable on the phone camera/keyboard-wedge path.
- **Deciders:** Owner (2026-12-20 feature request + follow-up answers); Agent
  (Tag-as-pointer design, DB/sync schema v4, lazy desktop provisioning dialog,
  QR generation, interactive past-day completion, recommended hardware path)
- **Related:** `docs/roadmap.md` M4.5, ADR 0014 (sync), ADR 0009 (routines),
  ADR 0005 (server auth), `crates/core/migrations/0004_day_tags.sql`,
  `crates/core/src/domain/day_tag.rs`, `crates/core/src/storage/day_tag_repo.rs`,
  `crates/server/src/lib.rs`, `apps/desktop/src-tauri/src/tags.rs`,
  `apps/ui/src/features/tags/`, `docs/reviews/2026-12-20-security-audit.md`

## Context and recommendation (why it stays in Ularis)

The owner wants a physical wall-calendar tracker: reusable QR/NFC tags (7 for
a week or 31 for a month) linked to days; scanning a tag on a phone or an
always-open PC station opens/loads that day so incomplete tasks can be
completed (transfer/reschedule was also mentioned as a possible later ability);
completing saves to the app/database and syncs. The owner asked whether this
should be a separate calendar app or part of Ularis.

**Recommendation (accepted): keep it in Ularis as an input surface.** Ularis
already has the hard parts this feature needs: local SQLite, day-addressed
tasks/notes/routines, heatmap history, interactive completion, offline-first
desktop + sync (ADR 0014), self-hosted auth/PWA (ADR 0005), and Phone host
(ADR 0013). A separate app would duplicate the database/auth/sync/UI and still
need to talk to Ularis to complete Ularis tasks. The tags are just a thin
physical pointer layer; an optional platform-specific station helper (if
hardware requires one) should be a small companion module in this repo, not a
second calendar product. Ularis is more than a "glorified calendar": the
heatmap/routine consistency, local-first sync, exports, and cross-device model
are the core; tags bring that existing data to a physical wall.

## Decision (phase 1 implemented 2026-12-20)

1. **Tag payload = opaque unique ID pointer, never task data/date/token.**
   Each physical tag gets an app-generated UUIDv7 ID stored in the `day_tags`
   table with an optional printable `label` and optional `assigned_date`
   (local `YYYY-MM-DD`). QR labels and NFC NDEF URIs encode the same URL
   `{base}/?tag={uuid}` (base validated http/https, no credentials/query/
   fragment). Reusing 7 or 31 physical tags is trivial: change the tag's
   assigned day in the app without rewriting QR/NFC. Multiple tags may point
   to the same day; deleted tags are soft-deleted tombstones. Storing task
   lists on passive tags was rejected (capacity/privacy/update/conflict
   problems; "linked is better/easier").
2. **Storage + sync (schema v4):** migration `0004_day_tags.sql` adds
   `day_tags` (`id`, `label` ≤80 chars, `assigned_date` nullable, timestamps,
   `deleted_at`) + assigned-date index. Core `day_tag_repo` owns validation
   (labels trimmed/no control chars, ≤80), UUIDv7 IDs, LWW updates, and soft
   delete. Full sync snapshot now includes `dayTags` and bumps
   `SYNC_SCHEMA_VERSION` to 4; label validation + tombstones propagate
   symmetrically; old schema v3 clients get a clear 400 validation error.
3. **Authenticated API + desktop commands:** server routes `/api/v1/day-tags`
   (GET/POST) and `/api/v1/day-tags/{id}` (GET resolve/PATCH/DELETE) live behind
   the existing Bearer auth/Origin/rate-limit/headers middleware and 128 KiB
   body limit. Desktop Tauri commands: `list_day_tags`, `get_day_tag`,
   `create_day_tag`, `rename_day_tag`, `assign_day_tag`, `delete_day_tag`,
   `render_day_tag_qr`. `get_day_tag` is also exposed through the shared
   backend `resolveDayTag` (Tauri local DB / HTTP `/day-tags/{id}`) so scanned
   `?tag=` URLs resolve after the existing token gate on phone/PWA.
4. **Scanning opens the linked day; past days are completable.** App reads
   `?tag=` on mount and resolves the tag to its assigned date; unknown or
   unassigned tags show a calm error without leaking data. It switches to
   Overview/Large + opens the day panel; today maps to the Today view. Past-day
   detail rows now have checkbox controls (future dates remain read-only) so
   scanning an old day tag lets an incomplete task be completed; toggling
   updates that day's heatmap summaries and routine consistency. Retroactive
   completion updates that date's history (with current UTC completion time).
   **Task transfer (phase 2, implemented 2026-12-20):** one-off task rows in
   Today and past day detail have a Move arrow opening a lazy `MoveTaskDialog`
   (new day date min today, default today for past/tomorrow for today/today for
   future; preserves title/notes/completion/created; refreshes lists/heatmap).
   Core `Database::transfer_task` + authenticated `POST
   /api/v1/tasks/{id}/transfer` reject routine occurrences with a validation
   error (their date is owned by the routine schedule and could collide with a
   destination occurrence), treat same-date as no-op, preserve completion/notes,
   and bump `updated_at` for sync. UI hides Move on routine/future read-only
   rows; reviewed in `docs/reviews/2026-12-20-task-transfer-review.md`.
5. **Desktop-only tag manager + QR labels (lazy-loaded):** **Settings → Day tags**
   header menu item (desktop only; hidden in browser/PWA; originally footer
   **Tags** button) opens a lazy-loaded dialog
   ([`apps/ui/src/features/tags/TagsDialog.tsx`]) so the initial bundle stays
   under 100 KB. Dialog lets you create tags, rename inline, assign/clear a day,
   delete, enter a tag URL base (stored locally in localStorage), test/open a
   scan value ("Scan QR/NFC tag URL or paste tag ID"), and **Download QR
   labels** (`ularis-day-tags.html`, self-contained printable HTML with locally
   rendered SVG QR codes). Rust `qrcode` 0.14.1 (`svg` feature only, no image
   defaults) generates QR SVGs from the validated URL; user labels are
   HTML-escaped. The sheet also carries the same URLs for writing NFC NDEF tags.
   No browser/PWA management UI is shipped (only tag resolution), keeping the
   phone UI lean.
6. **Recommended hardware/usage (owner asked for recommendation):**
   - **Phone:** print QR labels and/or write the same URL to NTAG213/215 NFC
     stickers/cards as an NDEF URI (e.g., with the NFC Tools app); scan with the
     phone camera or tap NFC to open the hosted HTTPS Ularis PWA. The token
     gate asks once per browser; HTTPS/Tailscale is required for reliable PWA
     install/NFC; tag URLs contain no secret so the token remains the access
     control.
   - **Always-open PC station:** recommended reliable readers are a USB 2D QR
     imager or USB NFC reader configured as **keyboard-wedge HID emitting the
     tag URL + Enter** (or only the UUID). Phase 1 supports scanning into the
     Tags dialog's "Scan/open tag" field (already works with keyboard-wedge
     readers). Phase 2 adds a dedicated station helper/always-focused capture or
     OS deep-link/auto-start with actual hardware, choosing the least intrusive
     OS integration (no global keyboard hook by default). A dedicated scanner
     with serial/HID SDK may be used if keyboard-wedge focus proves unreliable.
   - **Why not store tasks on tags:** QRs/NFC payloads stay tiny/constant and
     never expose task text if photographed; tasks remain in SQLite/server.
7. **Security:** tag payloads are opaque IDs only; resolving requires the
   normal app auth (phone/PWA token gate). No public unauthenticated tag data
   endpoint. Management commands are local desktop only. QR generation is local
   (no third-party QR service) and SVG is built from the validated URL. URL base
   validation mirrors sync (http/https, host, no credentials/query/fragment);
   HTTPS/Tailscale recommended; printable sheet escapes labels; generated QR
   SVG contains only paths. Current security audit fixes are recorded separately
   in `docs/reviews/2026-12-20-security-audit.md`.

## Options considered

| Topic | Chosen | Alternative | Why not |
| --- | --- | --- | --- |
| App boundary | Extend Ularis (phase 1); optional station helper later | Separate calendar app | Duplicates DB/auth/sync/tasks/heatmap; tags must open Ularis days/tasks; one source of truth |
| Tag payload | App-generated UUID linked to date in DB; QR + NFC encode same `?tag=` URL | Write date directly; store task list on tag | 7/31 reusable tags can be reassigned without rewriting; payload stays tiny/opaque/non-sensitive; no capacity/conflict issues |
| Sync | Include `day_tags` in full snapshot, bump schemaVersion to 4 | Local-only tag mappings / separate endpoint | Desktop-provisioned tags must resolve on phone/PWA/server; existing merge/tombstone machinery reuses cleanly; old clients fail clearly |
| Past-day completion | Enable completion checkboxes on past day detail | Keep all non-today days read-only; only support today | Owner needs to complete undone tasks for the scanned physical day; updates that day's heatmap; future days stay read-only |
| Management UI placement | Desktop footer Tags button → lazy-loaded dialog | Put in header; add browser/PWA manager too | Header compact gap is full; lazy chunk keeps initial JS under 100 KB (98.80 KB initial + 3.10 KB lazy); phone only needs scanning/resolution |
| QR generation | Rust `qrcode` 0.14.1 (`svg` feature) local command + printable HTML sheet | JS QR library; online QR service | JS library would threaten <=100 KB budget; online service leaks tag URLs/needs network; Rust local keeps bundle/offline/privacy |
| Hardware recommendation | Phone camera QR/NFC NTAG NDEF; PC USB 2D QR/NFC keyboard-wedge reader emitting URL+Enter; dedicated station helper phase 2 | Buy proprietary SDK/RFID UID-only hardware now | NDEF URL gives identical payload for QR + NFC and no hardware-UID/QR mismatch; validate actual reader before adding OS helper |

## Consequences

**Positive**

- Physical day tags now have a working end-to-end phase 1: create 7/31
  reusable tags, assign days, print locally generated QR labels, write same URL
  to NFC as NDEF, scan into the desktop dialog or open `?tag=` URL on
  phone/PWA, open linked day, complete an incomplete past task, update heatmap,
  sync mappings through existing auth-protected sync schema v4.
- No new JS/Tauri capability permissions; QR dialog lazy-loaded and initial JS
  bundle stays under 100 KB (98.80 KB gzip + 1.2 KB headroom; lazy chunk 3.10
  KB; CSS 7.45 KB). Phone/PWA remains lean and requires token auth.
- Security-first foundation: opaque tags, auth-protected resolve, local QR,
  escaped labels, URL validation, plus audit hardening (no sync redirects, CSP
  `object-src 'none'`/COOP/CORP, HSTS templates, private-file permission from
  creation, CSPRNG token doc).

**Negative / limits (honest)**

- **Always-open PC auto-scan is deferred until hardware funds are available:**
  phase 1's scan input lives in the Tags dialog; a keyboard-wedge reader works
  when that field is focused, but true background scan → bring up day without
  clicking needs the recommended later station helper/OS deep-link/reader
  validation on the actual Windows station.
- **NFC writing is not in-app yet:** use NFC Tools/Web NFC/another writer to
  write the tag URL from the QR sheet; no hardware writing test performed. An
  optional in-app NFC write flow is part of the approved later hardware work.
- No physical QR/NFC hardware test (tag creation, QR SVG/download, scan-field
  URL resolution, and past-task completion were verified via release CDP); no
  phone NFC tap test.
- Multiple tags can map to the same day; no uniqueness constraint. Deleting a
  tag is soft; printed/NDEF tags become unresolved ("not linked/unknown" calm
  error). QR sheet shows label/day at print time.
- Task transfer/reschedule is implemented for one-off tasks (current/future
  destination via Move dialog; core/server accept any valid local date);
  routine schedule editing/moving routine occurrences remains out of scope.
  **Amendment (v0.28.0, 2026-12-22):** routine *weekday* schedule editing is
  now implemented (ADR 0016); moving an individual routine occurrence remains
  out of scope.
- Phone PWA remains online-only for writes; offline phone tag scan cannot
  complete tasks until server reachable. Sync still LWW/4 MiB/token-reuse limits.
- Initial JS headroom fell to ~0.5 KB gzip after v0.17 transfer wiring (v0.16
  Settings menu was ~0.8 KB); further UI features need lazy-loading/
  code-splitting or owner budget review.

## Verification (phase 1, 2026-12-20)

- `npm run check` / tests: **132 UI tests across 14 files** (new
  `TagsDialog.test.tsx` helpers+dialog tests; App deep-link unassigned error +
  scanned-day completion/heatmap test; updated past-day view test), **73 core +
  12 desktop + 16 server** unit tests + **3 doctests**; lint/typecheck/fmt/clippy
  clean.
  - Core tests: day tag create/assign/unassign/rename/delete/tombstone,
    validation/control chars/unknown IDs, symmetric tag sync assignment +
    tombstone propagation; migration v4 creates `day_tags`.
  - Server tests: day tag routes 401 without token, create/list/resolve/PATCH
    rename preserves date/null clears date/delete/no-content/validation 400;
    sync schemaVersion 4 response + old/mismatch rejection; CSP `object-src
    'none'` + COOP/CORP headers asserted.
  - Desktop tests: tag URL normalization/rejection + local QR SVG; sync
    redirect rejected without following (security); sync settings/fingerprint/
    real-server roundtrip remain.
  - UI tests: tag sheet HTML escaping/QR/NFC note, tag scan parser, dialog
    list/create/assign/QR download/scan/close, deep-link `?tag=` resolution to
    past day + complete task + heatmap update, unassigned tag calm error.
- Build: CSS 39.50 KB raw / **7.45 KB gzip** (`index-CkdBWi70.css`), initial JS
  324.31 KB raw / **98.80 KB gzip** (`index-CpBAqKV_.js`), lazy `TagsDialog`
  7.84 KB raw / **3.10 KB gzip** (`TagsDialog-1kPMHfYF.js`), HTML 0.99 KB /
  **0.50 KB gzip**; initial budget 100 KB met (~1.2 KB headroom remains).
- Real release portable (`release/Ularis/Ularis.exe` 16,742,912 bytes + `web/`)
  CDP + seeded DB: footer Tags/Sync/Year controls fit Large (x586..629 /
  641..693 / 705..803) and Compact 844×328 (Tags 42×24, Sync 53×24, Year 98×24
  all inside 746×34 footer, header brand gap 27, docWidth 844); Tags dialog
  opened/title `Day tags`; created tag; assigned 2026-12-09; QR label download
  produced actual `Downloads/ularis-day-tags.html` (13,674 bytes, contains
  `<svg`, tag ID, label, NFC NDEF note); scanning full `?tag=` URL in dialog
  opened "December 9, 2026" past day and completed an open Exercise task
  (checkbox flipped to not done, heatmap refreshed); zero console errors.
  Refreshed Large/Compact desktop screenshots with Tags button; test download/
  seeded DB removed. Final clean schema-v4 release PID 32424 left running from empty 61,440-byte DB with sync-settings/token/tag base cleared, no sync or phone token files.

### Verification addendum — one-off task transfer (v0.17, 2026-12-20)

- `npm run check` exit 0: **133 UI tests across 14 files** (+1 App test moving
  a past one-off task to Today via Move dialog; includes v0.16 Settings menu/
  footer assertions, tag dialog/deep-link/scanned completion/heatmap tests),
  **74 core + 12 desktop + 17 server** unit tests + **3 doctests**; lint/
  typecheck/fmt/clippy clean.
  - Core `transfer_task_moves_one_off_dates_and_rejects_routine_occurrences`:
    completed task moved with notes/completion preserved, old date empty, new
    date one, same-date no-op, heatmap summary follows new date, routine
    occurrence rejected `Validation`, unknown UUID `NotFound`.
  - Server `task_transfer_route_moves_one_off_and_rejects_routine_occurrence`:
    authenticated `POST /api/v1/tasks/{id}/transfer {taskDate}` moves one-off
    and shows on new day list/not old; routine occurrence 400 `validation`;
    malformed date 400 `validation`.
  - UI: Move arrow `Move "…" to another day` only on one-off Today/past rows;
    lazy `MoveTaskDialog` defaults/date min/labels/errors/busy; App refresh of
    Today/past lists + heatmap summaries after move.
- Build: initial JS 327.26 KB raw / **99.50 KB gzip** (`index-BklRs4hZ.js`) +
  lazy **MoveTaskDialog 1.02 KB gzip** (`MoveTaskDialog-BICGPmbh.js`) and
  **TagsDialog 3.10 KB gzip** (`TagsDialog-xBFJYuap.js`) / CSS 39.64 KB raw /
  **7.52 KB gzip** (`index-DvCVP5RG.css`) / HTML **0.50 KB gzip**; 100 KB/20 KB
  budgets met (~0.5 KB initial JS headroom).
- Real release portable (`release/Ularis/Ularis.exe` 16,772,608 bytes + `web/`)
  CDP + seeded DB: opened Dec 8 2026 past day; only one-off "Transfer check" row
  showed Move arrow (routine Exercise row none); Move dialog title `Move task`,
  default date 2026-12-20, copy names title/source day; moved to Today, dialog
  closed, past list refreshed without the task, Today showed open task row with
  Move arrow; zero console errors. Final clean schema-v4 release PID 33400 left
  running from empty 61,440-byte DB with sync-settings/phone token/tag base
  absent.
