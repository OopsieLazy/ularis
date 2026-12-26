-- v1.0.0 project scheduling upgrades (ADR 0028):
-- per-project working weekdays + non-working dates, optional currency,
-- baseline snapshot timestamps, task assignee/cost/baseline dates, and
-- dependency type/lag. Existing rows keep safe defaults via ALTER defaults.

ALTER TABLE projects ADD COLUMN work_weekdays_mask INTEGER NOT NULL DEFAULT 127
    CHECK (work_weekdays_mask BETWEEN 1 AND 127);

ALTER TABLE projects ADD COLUMN non_working_dates TEXT NOT NULL DEFAULT '[]';

ALTER TABLE projects ADD COLUMN currency TEXT NOT NULL DEFAULT ''
    CHECK (length(currency) <= 12);

ALTER TABLE projects ADD COLUMN baseline_saved_at TEXT NULL;

ALTER TABLE tasks ADD COLUMN assignee TEXT NOT NULL DEFAULT ''
    CHECK (length(assignee) <= 80);

ALTER TABLE tasks ADD COLUMN cost_cents INTEGER NULL
    CHECK (cost_cents IS NULL OR (cost_cents >= 0 AND cost_cents <= 1000000000000));

ALTER TABLE tasks ADD COLUMN baseline_start_date TEXT NULL;

ALTER TABLE tasks ADD COLUMN baseline_end_date TEXT NULL;

ALTER TABLE project_dependencies ADD COLUMN dependency_type TEXT NOT NULL DEFAULT 'FS'
    CHECK (dependency_type IN ('FS', 'SS', 'FF', 'SF'));

ALTER TABLE project_dependencies ADD COLUMN lag_days INTEGER NOT NULL DEFAULT 0
    CHECK (lag_days >= 0 AND lag_days <= 3650);
