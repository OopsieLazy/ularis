-- 0006_routine_end_date.sql
-- Optional inclusive end date for finite recurring tasks (for example
-- "record a video every day for one week"). NULL keeps the existing ongoing
-- behavior, so every existing routine upgrades without changing history.
ALTER TABLE routines ADD COLUMN end_date TEXT NULL
    CHECK (
        end_date IS NULL
        OR end_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    );
