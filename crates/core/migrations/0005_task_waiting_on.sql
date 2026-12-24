-- 0005_task_waiting_on.sql
-- Delegation-lite metadata: an optional short note on a task describing who or
-- what the user is waiting on (for example "Alex" or "client reply"). Empty
-- string means the task is not waiting on anyone. Existing rows default to
-- empty, so upgrading is lossless and old data stays as it was.
ALTER TABLE tasks ADD COLUMN waiting_on TEXT NOT NULL DEFAULT ''
    CHECK (length(waiting_on) <= 120);
