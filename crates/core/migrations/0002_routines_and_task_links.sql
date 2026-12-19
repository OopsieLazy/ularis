-- 0002_routines_and_task_links.sql
-- Adds daily recurring tasks ("routines") and links their per-day occurrences
-- to the existing tasks table so the whole task loop (toggle, summaries, undo,
-- notes) keeps working unchanged.
--
-- Design notes:
--   * A routine is scheduled every day from `start_date` (inclusive) until
--     `archived_on` (exclusive). NULL `archived_on` means still active.
--   * Each scheduled day gets at most one active occurrence task, enforced by a
--     partial unique index. Soft-deleted tombstones (deleted_at NOT NULL) never
--     block a future occurrence.
--   * One-off tasks keep `routine_id = NULL`, so every existing query and row
--     continues to work.
--   * Local dates use the same YYYY-MM-DD shape as migration 0001.

CREATE TABLE routines (
    id          TEXT PRIMARY KEY NOT NULL,
    title       TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
    start_date  TEXT NOT NULL CHECK (start_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    archived_on TEXT NULL CHECK (archived_on IS NULL OR archived_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT NULL
);

CREATE INDEX idx_routines_updated_at
    ON routines (updated_at);

-- SQLite allows adding a nullable column in place; existing rows read NULL.
ALTER TABLE tasks ADD COLUMN routine_id TEXT;

CREATE INDEX idx_tasks_routine_date
    ON tasks (routine_id, task_date)
    WHERE routine_id IS NOT NULL AND deleted_at IS NULL;

-- A routine can have only one active occurrence per calendar day.
CREATE UNIQUE INDEX idx_tasks_routine_day_unique
    ON tasks (routine_id, task_date)
    WHERE routine_id IS NOT NULL AND deleted_at IS NULL;
