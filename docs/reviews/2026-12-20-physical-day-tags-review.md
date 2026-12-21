# Senior-developer review — physical day tags phase 1 (unique QR/NFC IDs, sync schema v4, interactive past-day completion, QR labels)

- **Date:** 2026-12-20
- **Scope:** owner-directed M4.5 phase 1 (ADR 0015): `day_tags` migration v4 +
  core repo/validation + sync schema v4 incl. tombstones; server day-tag routes;
  desktop tag commands + local `qrcode` SVG rendering; UI deep-link `?tag=`
  resolution, past-day completion toggles, lazy desktop Tags dialog/QR sheet;
  recommended QR/NFC/station path; security audit hardening (separate review)
- **Verdict:** **Approved for phase 1.** Data/API/QR/deep-link/interactive
  completion work and are verified; always-open PC station helper, NFC writing,
  transfer/reschedule action, physical QR/NFC hardware tests, and phone remote
  sync/tag tap remain honest phase-2/owner-hardware work.

## Findings/resolutions

| Area | Finding/risk | Resolution |
| --- | --- | --- |
| Separate app vs Tabular | Duplicating calendar/tag app would fork DB/auth/sync/tasks/heatmap. | Kept as thin physical input layer in Tabular; optional station helper later stays a small companion module in repo. ADR 0015 explains recommendation. |
| Tag payload/security | Writing dates/tasks/tokens on tags leaks data and breaks reuse. | App-generated opaque UUIDv7 IDs in `day_tags`; QR/NFC encode only `{base}/?tag={uuid}`; no task/date/token in payload; resolve behind normal bearer auth/backend; desktop-only management; local QR generation; validated base URL; labels escaped. |
| Reusable 7/31 tags | Fixed-date payloads would require rewriting tags when remapping. | ID→date mapping lives in DB; renaming/assigning/clearing/deleting tag updates date without rewriting QR/NFC; multiple tags per date allowed; soft-deleted tags stop resolving with calm error. |
| Sync/schema | Desktop-created mappings must resolve on phone/server and propagate deletes. | `SyncDayTag` included in `SyncSnapshot`; schemaVersion bumped 3→4 with clear old-client rejection; label validation + LWW/tombstones merged atomically/replaced transactionally; core/server tests cover assignment/tombstone/mismatch. |
| Interactive past day | Existing day detail was read-only; scanned past tag wouldn't let owner complete undone task. | `usePastDayTasks` gets `toggleTask` + pending ids; `DayPanel` renders checkboxes on past-date rows (future stays read-only, no rename/delete); success refreshes heatmap summaries and routine consistency. Test + real runtime completed open past Exercise task via tag scan. |
| Deep link/PWA token gate | `?tag=` must work after auth and not bypass gate. | App reads query on mount, calls backend `resolveDayTag` (Tauri local/HTTP `/day-tags/{id}`); HTTP requests go through existing token gate/auth; unknown/unassigned shows calm error; opens Overview/Large + panel via existing methods. Not an auth bypass. |
| Bundle budget | Initial JS headroom was only 2.6 KB; full dialog could exceed 100 KB. | Tag manager is `React.lazy` chunk (`TagsDialog` 3.10 KB gzip); initial JS 98.80 KB gzip (≤100 KB), CSS 7.45 KB (≤20 KB); future UI must continue splitting/trimming. QR done in Rust (`qrcode` svg-only feature), not JS. |
| QR/NFC provisioning | Need practical physical creation without online service. | Desktop Tags dialog list/create/rename/assign/delete + base URL; Download QR labels builds self-contained printable HTML with locally rendered QR SVGs + same URLs + NFC NDEF note; verified actual release download 13,674 bytes with SVG/tag/label/NFC note. NFC writing via NFC Tools/Web NFC documented; not in-app yet. |
| Hardware station | Always-open PC scan without focus is OS-specific/hardware-dependent; global hooks risky. | Recommended reliable path: phone camera QR/NFC NDEF tap to HTTPS PWA; PC USB 2D QR/NFC keyboard-wedge emitting URL+Enter into focused scan field (currently Tags dialog "Scan/open tag" field works). Dedicated always-focused helper/OS deep-link/autostart is explicit phase 2 after reader validation. |
| Compact fit/a11y | Extra Tags footer control could overflow compact header/footer. | Compact 844×328 footer 746×34 fits Tags 42×24 + Sync 53×24 + Year 98×24 all inside; header brand gap 27, docWidth 844; dialog has labelled inputs, buttons, `role=alert`, focusable header; browser/PWA hides Tags button. |
| Transfer/reschedule | Owner mentioned transfer ability; routine occurrences have unique `(routine_id, task_date)` constraints. | Not rushed in phase 1; documented follow-up with explicit UX/routine rules. Completion toggle satisfies "complete if not done" now. |
| Honest limits/tests | Need real evidence + not overclaim hardware. | 132 UI tests/14 files, 73 core + 12 desktop + 16 server + 3 doctests; build hashes/sizes recorded; release CDP verified create/assign/QR download/scan opens Dec 9 2026 past day/completes task/compact fit/zero console errors; no physical QR/NFC/phone hardware test or always-open helper yet; phone PWA still online-only. |

## Verification summary

- `npm run check` (after final formatting) and clippy pass: counts above; see
  HANDOFF for exact command output.
- Release portable rebuilt `release/Tabular/Tabular.exe` 16,742,912 bytes +
  `web/`; runtime evidence documented in ADR 0015/HANDOFF; Large/Compact
  screenshots refreshed with Tags+Sync footer controls.

## Remaining phase 2 / follow-ups

- Always-open Windows station helper (choose reader/interface: keyboard-wedge
  focus capture, serial/HID, or OS URL handler), plus hardware purchase/test.
- Optional in-app NFC write flow (Web NFC Android only) or documented writer
  workflow; test NTAG213/215 URL capacity/behavior.
- Transfer/reschedule task action (including routine occurrences) after UX
  rules agreed.
- Physical phone QR/NFC tap test with hosted HTTPS/Tailscale; phone offline
  write queue remains separate follow-up.
- M5 Linux/CI/versioning + M6 hardening/v1 still pending; initial JS headroom
  1.2 KB must be watched.
