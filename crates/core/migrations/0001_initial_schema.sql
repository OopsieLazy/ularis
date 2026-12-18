-- 0001_initial_schema.sql
-- The first schema for Tabular. Applied automatically by `Database::open`.
--
-- Design notes for future maintainers:
--   * IDs are client-generated UUIDs stored as text, so tasks can be created
--     offline and synced later without needing a central ID counter.
--   * Dates (`task_date`, `date`) are local calendar days in YYYY-MM-DD form.
--     Timestamps (`*_at`) are UTC ISO-8601 strings.
--   * Deletes are soft (`deleted_at`) so a future sync can tell "deleted here"
--     apart from "never existed on the other device".

CREATE TABLE tasks (
    id           TEXT PRIMARY KEY NOT NULL,
    title        TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
    notes        TEXT NOT NULL DEFAULT '',
    task_date    TEXT NOT NULL CHECK (task_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    completed_at TEXT,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    deleted_at   TEXT
);

-- The heatmap and the daily list both ask for "active tasks on a given day".
CREATE INDEX idx_tasks_active_date
    ON tasks (task_date)
    WHERE deleted_at IS NULL;

-- Future sync pulls rows changed since a cursor.
CREATE INDEX idx_tasks_updated_at
    ON tasks (updated_at);

CREATE TABLE day_notes (
    date       TEXT PRIMARY KEY NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    body       TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);
