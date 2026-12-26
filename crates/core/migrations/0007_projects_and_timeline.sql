-- 0007_projects_and_timeline.sql
-- Projects for larger tasks split into one level of subtasks, with optional
-- inclusive end dates (start=end for milestones) and simple finish-to-start
-- dependencies (ADR 0027). Existing tasks stay ordinary one-off tasks with
-- NULL project/parent/end dates and is_milestone = 0.

CREATE TABLE projects (
    id         TEXT PRIMARY KEY NOT NULL,
    title      TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT NULL
);

CREATE INDEX idx_projects_updated_at
    ON projects (updated_at) WHERE deleted_at IS NULL;

ALTER TABLE tasks ADD COLUMN project_id TEXT NULL;
ALTER TABLE tasks ADD COLUMN parent_task_id TEXT NULL;
ALTER TABLE tasks ADD COLUMN end_date TEXT NULL CHECK (
    end_date IS NULL
    OR end_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
);
ALTER TABLE tasks ADD COLUMN is_milestone INTEGER NOT NULL DEFAULT 0
    CHECK (is_milestone IN (0, 1));

CREATE INDEX idx_tasks_project
    ON tasks (project_id)
    WHERE project_id IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX idx_tasks_parent
    ON tasks (parent_task_id)
    WHERE parent_task_id IS NOT NULL AND deleted_at IS NULL;

-- One simple dependency type for now: finish-to-start (pred -> succ).
CREATE TABLE project_dependencies (
    id                  TEXT PRIMARY KEY NOT NULL,
    project_id          TEXT NOT NULL,
    predecessor_task_id TEXT NOT NULL,
    successor_task_id   TEXT NOT NULL,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    deleted_at          TEXT NULL
);

CREATE INDEX idx_project_dependencies_project
    ON project_dependencies (project_id)
    WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX idx_project_dependencies_active_pair
    ON project_dependencies (project_id, predecessor_task_id, successor_task_id)
    WHERE deleted_at IS NULL;
