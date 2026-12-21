# Senior-developer review — M4.5 phase 2 task transfer/reschedule (one-off tasks)

- **Date:** 2026-12-20
- **Scope:** core `Database::transfer_task`, authenticated server
  `POST /api/v1/tasks/{id}/transfer`, desktop `transfer_task`, shared backend
  `transferTask` (Tauri/HTTP/demo), row arrow action + lazy `MoveTaskDialog`
  (date picker/validation/error states), App refresh wiring, portable README
- **Verdict:** **Approved.** Satisfies the owner's "complete if not done, or
  have a transfer ability" request for scanned past days while preserving
  routine-occurrence invariants. Hardware station helper/in-app NFC write/
  physical hardware tests remain the other M4.5 phase 2 items.

## Findings/resolutions

| Area | Finding/risk | Resolution |
| --- | --- | --- |
| Routine invariants | Moving a routine occurrence's `task_date` could collide with the destination day's materialized `(routine_id, task_date)` unique occurrence and break consistency semantics. | Core rejects routine occurrences with a validation error ("Recurring task occurrences can't be moved…"); UI only renders the Move arrow for one-off tasks (hidden for routine rows and future read-only rows); server test verifies 400 validation. |
| Data semantics | Transfer must preserve task content/history and keep sync/LWW coherent. | `Database::transfer_task` loads active task, updates only `task_date` + `updated_at` (now ms UTC), preserves title/notes/completed_at/created_at; same-date is a no-op; soft-deleted/missing returns NotFound; heatmap summaries follow new date. Core test covers completion preserved + summary move. |
| API/auth/validation | New mutation route must stay behind existing security controls and reject bad input. | Route added to standard API router (Bearer auth/Origin guard/rate limit/headers/no-store/128 KiB body cap), `parse_id` + `parse_date` validation, JSON errors; integration test covers move old/new lists, routine 400, malformed date 400. |
| UI fit/accessibility | Adding a control to 300px task rows could crowd controls; dialog must be keyboard/labelled/error-friendly. | Compact arrow button reuses 24px row action styling (`Move "title" to another day` aria-label/title, hidden for routine/future); lazy `MoveTaskDialog` uses existing dialog classes, labelled native date input min today, autofocus, inline `role=alert` errors, Move task/Close buttons, busy guard; dialog resets default day sensibly (past→today, today→tomorrow, future→today). |
| Refresh/state | After moving task between dates, Today/past lists and heatmap must update without restart and dialog close only on success. | App `handleMoveTaskDate` awaits `transferTask`, then `refreshTasks()`, `refreshSummaries()`, `refreshPastDay()`; dialog catches errors inline and stays open; on success closes. App test moves past task to today and asserts backend lists + past panel removal. |
| Bundle budget | Initial JS headroom was only ~0.8 KB gzip; dialog/UI could exceed 100 KB. | Dialog is lazy chunk `MoveTaskDialog` 1.02 KB gzip; initial JS rises to 99.50 KB gzip (still under 100 KB; ~0.5 KB headroom remains — any further UI should be lazy/split or owner budget review), CSS 7.52 KB, TagsDialog 3.10 KB; build hashes recorded. |
| Verification | Need real runtime + honest limits. | Full check/tests pass (133 UI/14 files, 74 core + 12 desktop + 17 server + 3 doctests). Release CDP+seeded DB: opened Dec 8 2026 past day, only one-off "Transfer check" row had Move arrow (routine Exercise had none), dialog showed title Move task/default date 2026-12-20/copy, click Move task closed dialog, past list refreshed without task, Today shows open task row with Move arrow; zero console errors. Final clean schema-v4 release PID 33400 from empty 61,440-byte DB. |

## Limits / follow-ups

- UI restricts destination to today or a future day (`min=today`); core/server
  allow any valid local date for scripts/future use. Past→another past date is
  not offered in the dialog because the goal is overdue task rescheduling.
- Moving a completed task preserves completion timestamp while changing the
  heatmap day (allowed in core; UI can move completed one-off tasks too).
- Routine schedule editing remains out of scope (routine occurrences stay on
  schedule; archive/rename via Tasks tab).
- Always-open PC station helper, in-app NFC write flow, physical QR/NFC/phone
  tests, phone PWA offline queue, remaining M5 Linux/CI and M6 hardening remain.
