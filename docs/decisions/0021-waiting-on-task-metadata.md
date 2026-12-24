# ADR 0021 — "Waiting on / delegated to" task metadata (schema v5)

- **Status:** Accepted and implemented (v0.33.0, 2026-12-23)
- **Deciders:** Owner (approved simple-improvements backlog 2026-12-21; asked
  to continue to the next item 2026-12-23); Agent (design, implementation,
  compatibility policy, tests, evidence)
- **Related:** `docs/product-research.md` §3–4 (delegation-lite recommendation),
  `docs/backup-compatibility.md`, `docs/roadmap.md` future/backlog section,
  review `docs/reviews/2026-12-23-waiting-on-task-metadata-v0.33-review.md`

## Context

Ularis tracks personal daily tasks with optional notes. The owner-approved
simple-improvements backlog includes a lightweight **"waiting on / delegated
to"** chip and filter for tasks handed to another person or blocked on an
external reply, without adding accounts, teams, or a backend service. There is
no existing task field for this, and task rows are part of the portable
backup/sync snapshot (currently schema v4).

## Decision

1. **Data shape.** Add one optional free-text task field:
   `waitingOn: string` in JSON / `waiting_on TEXT NOT NULL DEFAULT ''` in
   SQLite. The value is trimmed, may be empty (meaning not waiting), and is
   capped at **120 Unicode characters** (`WAITING_ON_MAX_CHARS` in core,
   mirrored by the UI and browser-local/demo backends). No structured user
   table, assignee account, or due-date field is introduced.
2. **Migration + wire schema.** Add forward-only migration
   `0005_task_waiting_on.sql` (`ALTER TABLE tasks ADD COLUMN waiting_on ...`)
   and bump `SYNC_SCHEMA_VERSION` from **4 to 5**. `Task` and `SyncTask` JSON
   both expose `waitingOn` (serde default `""` when absent).
3. **Backup/sync compatibility.** Follow `docs/backup-compatibility.md`:
   - Keep `crates/core/tests/fixtures/backup-v4.json` unchanged and add
     `crates/core/tests/fixtures/backup-v5.json` with active/tombstone rows,
     including empty and populated `waitingOn`.
   - `restore_sync_snapshot`, `merge_sync_snapshot`, the HTTP backup route, the
     desktop backup import, and browser-local IndexedDB import/load explicitly
     accept **schema v4** and upgrade it to v5 by defaulting every task's
     `waitingOn` to empty. Other versions (v3 or earlier, v6+) are rejected
     with a validation error before any row changes.
   - Returned/exported snapshots are always v5. Old v0.32 peers that receive a
     v5 sync response reject the mismatch and must update both sides; a new
     v0.33 client/server still accepts an old v4 sync snapshot for merging.
4. **UI.** The inline task edit form adds an optional **Waiting on** text input
   (`maxLength=120`, Escape cancels, saved with title/notes). Open task rows
   show a compact `Waiting on …` chip (static text, tooltip with the full
   value, ellipsized for long text). A `Waiting on others (N)` toggle
   (`aria-pressed`) filters the task list to open tasks with waiting text; the
   filter resets when another day is opened. Completed tasks keep their saved
   data but hide the chip and leave the waiting-only view because they are no
   longer waiting. Forced-colors mode gives the chip/filter explicit
   `Canvas`/`CanvasText`/`Highlight` styles, and the filter retains the 24 px
   target size.
5. **Exports/integration.** Task Markdown exports add a `- Waiting on: …`
   line; day Markdown appends `(Waiting on: …)`; the printable Year overview
   adds an escaped `Waiting on …` tag; Tasks CSV appends a `waiting_on` column
   after the existing columns so prior column positions remain stable. The
   HTTP `PATCH /api/v1/tasks/{id}` and Tauri `update_task` accept an optional
   `waiting_on`/`waitingOn` argument; omitting it leaves the stored value
   untouched, while sending an empty string clears it. Demo, browser-local,
   HTTP, and Tauri adapters share the same semantics.
6. **Scope limits.** This is coordination metadata, not team assignment: no
   notification, reminder, due date, assignee accounts, or automatic clearing
   on completion. Values are plaintext in local DB, exports, and backups like
   task titles/notes.

## Alternatives considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| Optional `waitingOn` string in `tasks` + schema v5 with v4 upgrade (chosen) | Smallest complete delegation-lite flow; editor/filters/exports/sync reuse existing patterns; v4 backups keep restoring | Requires migration, sync schema bump, fixture/conversion tests, and an old-peer update warning | Best fit for the approved backlog and existing architecture |
| Separate `waiting_on` join table / contacts | Could later support structured assignees | Much larger data model/API/UI for a free-text need; needs stronger validation and sync merging | Over-engineered for "waiting on / delegated to" |
| Store the text in task notes or title prefix | No schema/UI changes | Not filterable or chip-renderable without parsing user prose; pollutes notes/exports | Bad data model and fragile UX |
| Boolean "waiting" flag only | Simpler migration | User cannot say who/what they are waiting on; chip would be uninformative | Does not deliver the useful part of the feature |
| Reject v4 backups instead of converting | Simpler code | Violates the compatibility policy's preferred user-backup path and would strand v0.32 backups | Loss of trust/data continuity |

## Consequences

- **Positive:** lightweight delegation metadata is available everywhere tasks
  are edited/listed/exported/synced; old v4 backups and browser-local stores
  upgrade losslessly; all adapters and tests stay aligned; no new dependencies.
- **Costs:** schema/sync version bumps to **5**; old v0.32 sync peers must be
  updated together (clear validation message); initial JS grows ~0.52 KB
  (`check:bundle` 98.28 KB / 100 KB, 1.73 KB headroom; Vite 99.45 KB) and CSS
  ~0.16 KB (8.40 KB check); CSV gains a trailing column; v4 fixtures remain
  checked in and must stay convertible for at least two schema bumps.
- **Follow-ups:** optional structured assignee/reminders or auto-clear policy
  if users ask; richer filter/export options; no changes to QR/NFC day tags or
  share card privacy guarantees.
