-- 0003_routine_weekdays.sql
-- Allows recurring tasks ("routines") to be scheduled on specific ISO weekdays
-- instead of every day. Existing routines default to all seven days, so their
-- behavior and history are unchanged.
--
-- `weekdays_mask` is a 7-bit mask: bit 0 = Monday ... bit 6 = Sunday.
-- 127 (all bits) = every day; a value of 0 is rejected by the CHECK constraint.
-- Future one-off tasks need no schema change: tasks already carry `task_date`,
-- which can be any local calendar day.

ALTER TABLE routines ADD COLUMN weekdays_mask INTEGER NOT NULL DEFAULT 127
    CHECK (weekdays_mask BETWEEN 1 AND 127);
