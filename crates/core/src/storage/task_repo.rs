//! Task storage: create, list, complete, edit, soft-delete, and restore tasks.
//!
//! These methods are the only code allowed to touch the `tasks` table. Both
//! the desktop shell and (from Milestone 3) the HTTP API call them, so every
//! client shares the same validation, ID generation, and timestamp rules.
//!
//! Conventions used throughout this file:
//! - **IDs** are UUIDv7 strings generated on the device (`Uuid::now_v7()`),
//!   giving a stable identity for offline-created rows and future sync.
//! - **Dates** (`task_date`) are local calendar days stored as `YYYY-MM-DD`.
//! - **Timestamps** (`*_at`) are UTC instants stored as RFC 3339 with
//!   millisecond precision and a trailing `Z`.
//! - **Deletes are soft**: `deleted_at` is set and the row stays in SQLite so
//!   future sync can propagate the deletion. Normal queries ignore dead rows.
//!
//! Each public method is documented on `Database` below. SQL is always
//! parameterised; no user text is ever interpolated into a statement.

use chrono::NaiveDate;
use rusqlite::{params, Connection, OptionalExtension, Row};
use uuid::Uuid;

use crate::domain::{DaySummary, Task};
use crate::error::CoreError;
use crate::validation::{validate_notes, validate_title, validate_waiting_on};

use super::codec::{
    format_date, format_timestamp, now_utc, parse_stored_date, parse_stored_timestamp,
};
use super::Database;

/// Columns selected whenever a full `Task` is loaded. Kept in one place so the
/// row-reading code and every SELECT stay in sync.
pub(super) const TASK_COLUMNS: &str = "id, title, notes, task_date, completed_at, created_at, \
     updated_at, routine_id, waiting_on, project_id, parent_task_id, end_date, is_milestone, \
     assignee, cost_cents, baseline_start_date, baseline_end_date";

/// Raw text columns exactly as SQLite stores them. Converting to typed values
/// happens in `TaskRow::into_task`, where parse failures become `CorruptData`
/// instead of being hidden inside a generic SQLite error.
pub(super) struct TaskRow {
    id: String,
    title: String,
    notes: String,
    task_date: String,
    completed_at: Option<String>,
    created_at: String,
    updated_at: String,
    routine_id: Option<String>,
    waiting_on: String,
    project_id: Option<String>,
    parent_task_id: Option<String>,
    end_date: Option<String>,
    is_milestone: i64,
    assignee: String,
    cost_cents: Option<i64>,
    baseline_start_date: Option<String>,
    baseline_end_date: Option<String>,
}

impl TaskRow {
    pub(super) fn from_row(row: &Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            id: row.get(0)?,
            title: row.get(1)?,
            notes: row.get(2)?,
            task_date: row.get(3)?,
            completed_at: row.get(4)?,
            created_at: row.get(5)?,
            updated_at: row.get(6)?,
            routine_id: row.get(7)?,
            waiting_on: row.get(8)?,
            project_id: row.get(9)?,
            parent_task_id: row.get(10)?,
            end_date: row.get(11)?,
            is_milestone: row.get(12)?,
            assignee: row.get(13)?,
            cost_cents: row.get(14)?,
            baseline_start_date: row.get(15)?,
            baseline_end_date: row.get(16)?,
        })
    }

    pub(super) fn into_task(self) -> Result<Task, CoreError> {
        let id = Uuid::parse_str(&self.id)
            .map_err(|_| CoreError::CorruptData(format!("invalid task id '{}'", self.id)))?;
        let task_date = parse_stored_date(&self.task_date)?;
        let created_at = parse_stored_timestamp(&self.created_at, "created_at")?;
        let updated_at = parse_stored_timestamp(&self.updated_at, "updated_at")?;
        let completed_at = self
            .completed_at
            .as_deref()
            .map(|value| parse_stored_timestamp(value, "completed_at"))
            .transpose()?;
        let parse_optional_id =
            |raw: Option<&str>, label: &str| -> Result<Option<Uuid>, CoreError> {
                raw.map(|value| {
                    Uuid::parse_str(value)
                        .map_err(|_| CoreError::CorruptData(format!("invalid {label} '{value}'")))
                })
                .transpose()
            };
        let routine_id = parse_optional_id(self.routine_id.as_deref(), "routine id")?;
        let project_id = parse_optional_id(self.project_id.as_deref(), "project id")?;
        let parent_task_id = parse_optional_id(self.parent_task_id.as_deref(), "parent task id")?;
        let end_date = self
            .end_date
            .as_deref()
            .map(parse_stored_date)
            .transpose()?;
        let is_milestone = match self.is_milestone {
            0 => false,
            1 => true,
            other => {
                return Err(CoreError::CorruptData(format!(
                    "invalid is_milestone value {other}"
                )))
            }
        };
        let baseline_start_date = self
            .baseline_start_date
            .as_deref()
            .map(parse_stored_date)
            .transpose()?;
        let baseline_end_date = self
            .baseline_end_date
            .as_deref()
            .map(parse_stored_date)
            .transpose()?;

        Ok(Task {
            id,
            title: self.title,
            notes: self.notes,
            waiting_on: self.waiting_on,
            task_date,
            completed_at,
            routine_id,
            project_id,
            parent_task_id,
            end_date,
            is_milestone,
            assignee: self.assignee,
            cost_cents: self.cost_cents,
            baseline_start_date,
            baseline_end_date,
            created_at,
            updated_at,
        })
    }
}

/// Error returned when an operation names a task that is missing or deleted.
pub(super) fn task_not_found(id: Uuid) -> CoreError {
    CoreError::NotFound {
        entity: "task",
        id: id.to_string(),
    }
}

/// Load one non-deleted task inside an existing connection or transaction.
pub(super) fn find_active_task(conn: &Connection, id: Uuid) -> Result<Option<Task>, CoreError> {
    let sql = format!("SELECT {TASK_COLUMNS} FROM tasks WHERE id = ?1 AND deleted_at IS NULL");
    let row = conn
        .query_row(&sql, params![id.to_string()], TaskRow::from_row)
        .optional()?;
    row.map(TaskRow::into_task).transpose()
}

/// Count active direct subtasks and how many are completed for a parent task.
fn child_completion(conn: &Connection, parent_id: Uuid) -> Result<(u32, u32), CoreError> {
    let (total, done): (u32, u32) = conn.query_row(
        "SELECT COUNT(*),
                COALESCE(SUM(CASE WHEN completed_at IS NOT NULL THEN 1 ELSE 0 END), 0)
         FROM tasks
         WHERE parent_task_id = ?1 AND deleted_at IS NULL",
        params![parent_id.to_string()],
        |row| Ok((row.get(0)?, row.get(1)?)),
    )?;
    Ok((total, done))
}

/// Keep a parent's `completed_at` aligned with its direct children (ADR 0027).
/// A parent with active subtasks is complete exactly when all of them are.
fn sync_parent_completion(
    conn: &Connection,
    parent_id: Uuid,
    now_text: &str,
) -> Result<(), CoreError> {
    let (total, done) = child_completion(conn, parent_id)?;
    if total == 0 {
        return Ok(());
    }
    let parent_completed: Option<Option<String>> = conn
        .query_row(
            "SELECT completed_at FROM tasks WHERE id = ?1 AND deleted_at IS NULL",
            params![parent_id.to_string()],
            |row| row.get(0),
        )
        .optional()?;
    let Some(parent_completed) = parent_completed else {
        return Ok(());
    };
    let should_complete = done == total;
    if should_complete && parent_completed.is_none() {
        conn.execute(
            "UPDATE tasks SET completed_at = ?1, updated_at = ?1
             WHERE id = ?2 AND deleted_at IS NULL",
            params![now_text, parent_id.to_string()],
        )?;
    } else if !should_complete && parent_completed.is_some() {
        conn.execute(
            "UPDATE tasks SET completed_at = NULL, updated_at = ?1
             WHERE id = ?2 AND deleted_at IS NULL",
            params![now_text, parent_id.to_string()],
        )?;
    }
    Ok(())
}

/// Shared by project task creation/deletion/toggle helpers in project_repo.
pub(super) fn sync_parent_after_child_change(
    conn: &Connection,
    parent_id: Uuid,
    now_text: &str,
) -> Result<(), CoreError> {
    sync_parent_completion(conn, parent_id, now_text)
}

impl Database {
    /// Create a new open task for a local calendar day.
    ///
    /// The title is trimmed and validated (1–200 characters). Notes are
    /// optional and capped at 4000 characters. The ID is a fresh UUIDv7 and
    /// timestamps are the current UTC instant. The task starts open
    /// (`completed_at = None`).
    pub fn create_task(
        &mut self,
        title: &str,
        notes: &str,
        task_date: NaiveDate,
    ) -> Result<Task, CoreError> {
        let title = validate_title(title)?;
        let notes = validate_notes(notes)?;
        let now = now_utc();
        let now_text = format_timestamp(now);

        let task = Task {
            id: Uuid::now_v7(),
            title,
            notes,
            waiting_on: String::new(),
            task_date,
            completed_at: None,
            routine_id: None,
            project_id: None,
            parent_task_id: None,
            end_date: None,
            is_milestone: false,
            assignee: String::new(),
            cost_cents: None,
            baseline_start_date: None,
            baseline_end_date: None,
            created_at: now,
            updated_at: now,
        };

        self.conn.execute(
            "INSERT INTO tasks
                (id, title, notes, task_date, completed_at, created_at, updated_at, deleted_at,
                 routine_id, waiting_on)
             VALUES (?1, ?2, ?3, ?4, NULL, ?5, ?6, NULL, NULL, ?7)",
            params![
                task.id.to_string(),
                task.title,
                task.notes,
                format_date(task.task_date),
                now_text,
                now_text,
                task.waiting_on,
            ],
        )?;

        Ok(task)
    }

    /// List the active tasks for one local calendar day.
    ///
    /// Rows are ordered by creation time (oldest first) so completing a task
    /// never makes it jump around the list under the user's cursor.
    pub fn list_tasks(&self, task_date: NaiveDate) -> Result<Vec<Task>, CoreError> {
        let sql = format!(
            "SELECT {TASK_COLUMNS}
             FROM tasks
             WHERE task_date = ?1 AND deleted_at IS NULL
             ORDER BY created_at ASC, id ASC"
        );
        let mut statement = self.conn.prepare(&sql)?;
        let rows = statement.query_map(params![format_date(task_date)], TaskRow::from_row)?;

        let mut tasks = Vec::new();
        for row in rows {
            tasks.push(row?.into_task()?);
        }
        Ok(tasks)
    }

    /// Flip a task between open and complete.
    ///
    /// Completing sets `completed_at` to now (UTC); reopening clears it. Both
    /// bump `updated_at`. Runs in a transaction so the read and write operate
    /// on the same view of the database. Returns the updated task.
    pub fn toggle_task(&mut self, id: Uuid) -> Result<Task, CoreError> {
        let tx = self.conn.transaction()?;
        let task = find_active_task(&tx, id)?.ok_or_else(|| task_not_found(id))?;

        let now = now_utc();
        let now_text = format_timestamp(now);
        let (child_total, _) = child_completion(&tx, id)?;
        let completed_at = if child_total > 0 {
            // Parent tasks roll up from their direct children: toggling the
            // parent completes/uncompletes every direct subtask together.
            let target_complete = task.completed_at.is_none();
            let target_value = if target_complete {
                Some(now_text.clone())
            } else {
                None
            };
            tx.execute(
                "UPDATE tasks
                 SET completed_at = ?1, updated_at = ?2
                 WHERE parent_task_id = ?3 AND deleted_at IS NULL",
                params![target_value.clone(), now_text.clone(), id.to_string()],
            )?;
            if target_complete {
                Some(now)
            } else {
                None
            }
        } else if task.completed_at.is_some() {
            None
        } else {
            Some(now)
        };

        tx.execute(
            "UPDATE tasks
             SET completed_at = ?1, updated_at = ?2
             WHERE id = ?3 AND deleted_at IS NULL",
            params![
                completed_at.map(format_timestamp),
                now_text.clone(),
                id.to_string(),
            ],
        )?;
        if child_total == 0 {
            if let Some(parent_id) = task.parent_task_id {
                sync_parent_completion(&tx, parent_id, &now_text)?;
            }
        }
        tx.commit()?;

        Ok(Task {
            completed_at,
            updated_at: now,
            ..task
        })
    }

    /// Change a task's title and optionally its notes or waiting-on text,
    /// keeping everything else (date, completion state, creation time) intact.
    ///
    /// Passing `None` for `notes` or `waiting_on` leaves that field untouched,
    /// which lets a UI that only edits one field avoid erasing the others.
    pub fn update_task(
        &mut self,
        id: Uuid,
        title: &str,
        notes: Option<&str>,
        waiting_on: Option<&str>,
    ) -> Result<Task, CoreError> {
        let new_title = validate_title(title)?;
        let new_notes = match notes {
            Some(raw) => Some(validate_notes(raw)?),
            None => None,
        };
        let new_waiting_on = match waiting_on {
            Some(raw) => Some(validate_waiting_on(raw)?),
            None => None,
        };

        let tx = self.conn.transaction()?;
        let task = find_active_task(&tx, id)?.ok_or_else(|| task_not_found(id))?;

        let now = now_utc();
        let updated = Task {
            id: task.id,
            title: new_title,
            notes: new_notes.unwrap_or(task.notes),
            waiting_on: new_waiting_on.unwrap_or(task.waiting_on),
            task_date: task.task_date,
            completed_at: task.completed_at,
            routine_id: task.routine_id,
            project_id: task.project_id,
            parent_task_id: task.parent_task_id,
            end_date: task.end_date,
            is_milestone: task.is_milestone,
            assignee: task.assignee,
            cost_cents: task.cost_cents,
            baseline_start_date: task.baseline_start_date,
            baseline_end_date: task.baseline_end_date,
            created_at: task.created_at,
            updated_at: now,
        };

        tx.execute(
            "UPDATE tasks
             SET title = ?1, notes = ?2, waiting_on = ?3, updated_at = ?4
             WHERE id = ?5 AND deleted_at IS NULL",
            params![
                updated.title,
                updated.notes,
                updated.waiting_on,
                format_timestamp(now),
                id.to_string(),
            ],
        )?;
        tx.commit()?;

        Ok(updated)
    }

    /// Move a one-off task to another calendar day (M4.5 phase 2 transfer).
    ///
    /// Title, notes, completion state, and creation time are preserved; only
    /// `task_date` and `updated_at` change. Recurring routine occurrences are
    /// rejected because their date is owned by the routine schedule and moving
    /// them could collide with another materialized occurrence.
    pub fn transfer_task(&mut self, id: Uuid, new_date: NaiveDate) -> Result<Task, CoreError> {
        let tx = self.conn.transaction()?;
        let task = find_active_task(&tx, id)?.ok_or_else(|| task_not_found(id))?;
        if task.routine_id.is_some() {
            return Err(CoreError::Validation(
                "Recurring task occurrences can't be moved to another day. Complete it here or manage the routine in the Tasks tab.".to_owned(),
            ));
        }
        if task.project_id.is_some() {
            return Err(CoreError::Validation(
                "Project tasks are rescheduled in the Projects tab.".to_owned(),
            ));
        }
        if task.task_date == new_date {
            return Ok(task);
        }
        let now = now_utc();
        tx.execute(
            "UPDATE tasks
             SET task_date = ?1, updated_at = ?2
             WHERE id = ?3 AND deleted_at IS NULL",
            params![format_date(new_date), format_timestamp(now), id.to_string(),],
        )?;
        tx.commit()?;
        Ok(Task {
            task_date: new_date,
            updated_at: now,
            ..task
        })
    }

    /// Soft-delete a task by setting `deleted_at`. The row remains in SQLite
    /// as a tombstone for future sync but disappears from lists and heatmap
    /// counts. Use [`Database::restore_task`] to undo.
    pub fn delete_task(&mut self, id: Uuid) -> Result<(), CoreError> {
        let tx = self.conn.transaction()?;
        let task = find_active_task(&tx, id)?.ok_or_else(|| task_not_found(id))?;
        let now_text = format_timestamp(now_utc());
        tx.execute(
            "UPDATE tasks
             SET deleted_at = ?1, updated_at = ?1
             WHERE id = ?2 AND deleted_at IS NULL",
            params![now_text, id.to_string()],
        )?;
        // One subtask level: deleting a parent keeps its active subtasks as
        // top-level project tasks instead of hiding or deleting their history.
        tx.execute(
            "UPDATE tasks SET parent_task_id = NULL, updated_at = ?1
             WHERE parent_task_id = ?2 AND deleted_at IS NULL",
            params![now_text, id.to_string()],
        )?;
        // Dependencies involving removed tasks disappear with them.
        tx.execute(
            "UPDATE project_dependencies SET deleted_at = ?1, updated_at = ?1
             WHERE deleted_at IS NULL
               AND (predecessor_task_id = ?2 OR successor_task_id = ?2)",
            params![now_text, id.to_string()],
        )?;
        if let Some(parent_id) = task.parent_task_id {
            sync_parent_completion(&tx, parent_id, &now_text)?;
        }
        if let Some(project_id) = task.project_id {
            super::project_repo::sync_project_parent_dates(&tx, project_id, &now_text)?;
        }
        tx.commit()?;
        Ok(())
    }

    /// Undo a soft delete by clearing `deleted_at` and bumping `updated_at`.
    ///
    /// Returns the restored task. Calling this for an already-active task is
    /// harmless: its timestamp is refreshed and it is returned as-is.
    pub fn restore_task(&mut self, id: Uuid) -> Result<Task, CoreError> {
        let tx = self.conn.transaction()?;
        let sql = format!("SELECT {TASK_COLUMNS} FROM tasks WHERE id = ?1");
        let row = tx
            .query_row(&sql, params![id.to_string()], TaskRow::from_row)
            .optional()?
            .ok_or_else(|| task_not_found(id))?;
        let task = row.into_task()?;

        let now = now_utc();
        let now_text = format_timestamp(now);
        tx.execute(
            "UPDATE tasks SET deleted_at = NULL, updated_at = ?1 WHERE id = ?2",
            params![now_text, id.to_string()],
        )?;
        if let Some(parent_id) = task.parent_task_id {
            sync_parent_completion(&tx, parent_id, &now_text)?;
        }
        if let Some(project_id) = task.project_id {
            super::project_repo::sync_project_parent_dates(&tx, project_id, &now_text)?;
        }
        tx.commit()?;

        Ok(Task {
            updated_at: now,
            ..task
        })
    }

    /// All active tasks whose `task_date` falls in `year`, ordered by date
    /// then creation order. Used by year-overview exports (M3.8).
    pub fn list_year_tasks(&self, year: i32) -> Result<Vec<Task>, CoreError> {
        if !(1..=9999).contains(&year) {
            return Err(CoreError::Validation(format!(
                "Year {year} is outside the supported range 1-9999."
            )));
        }
        let start = format!("{year:04}-01-01");
        let end = format!("{year:04}-12-31");
        let sql = format!(
            "SELECT {TASK_COLUMNS}
             FROM tasks
             WHERE task_date >= ?1 AND task_date <= ?2 AND deleted_at IS NULL
             ORDER BY task_date ASC, created_at ASC, id ASC"
        );
        let mut statement = self.conn.prepare(&sql)?;
        let rows = statement.query_map(params![start, end], TaskRow::from_row)?;
        let mut tasks = Vec::new();
        for row in rows {
            tasks.push(row?.into_task()?);
        }
        Ok(tasks)
    }

    /// Heatmap data for one calendar year.
    ///
    /// Returns one [`DaySummary`] for every day in `year` that has at least one
    /// completed, non-deleted task, ordered by date. Days with no completions
    /// are omitted (the UI fills them with level 0), which keeps the payload
    /// small. `completed` counts tasks by their `task_date` (the day they
    /// belong to), not by when they were checked off.
    ///
    /// `heat_level` is **relative to the busiest day in this year** with the
    /// low-volume floor documented in [`crate::heatmap`]. The peak is computed
    /// before mapping, so the busiest day is always level 4 and earlier lower
    /// days lighten as a new peak is reached.
    pub fn list_day_summaries(&self, year: i32) -> Result<Vec<DaySummary>, CoreError> {
        if !(1..=9999).contains(&year) {
            return Err(CoreError::Validation(format!(
                "Year {year} is outside the supported range 1-9999."
            )));
        }

        let start = format!("{year:04}-01-01");
        let end = format!("{year:04}-12-31");

        // COUNT(*) ignores NULLs for the completed_at filter already applied in
        // WHERE, so every returned count is at least 1.
        let mut statement = self.conn.prepare(
            "SELECT task_date, COUNT(*) AS completed
             FROM tasks
             WHERE deleted_at IS NULL
                AND completed_at IS NOT NULL
                AND task_date >= ?1
                AND task_date <= ?2
             GROUP BY task_date
             ORDER BY task_date ASC",
        )?;
        let rows = statement.query_map(params![start, end], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, u32>(1)?))
        })?;

        // First pass parses dates, then we know the year's busiest day.
        let mut counts: Vec<(NaiveDate, u32)> = Vec::new();
        for row in rows {
            let (date_text, completed) = row?;
            counts.push((parse_stored_date(&date_text)?, completed));
        }
        let year_peak = counts
            .iter()
            .map(|(_, completed)| *completed)
            .max()
            .unwrap_or(0);

        Ok(counts
            .into_iter()
            .map(|(date, completed)| DaySummary::from_completed(date, completed, year_peak))
            .collect())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::heatmap::MAX_HEAT_LEVEL;

    fn in_memory_database() -> Database {
        Database::open_in_memory().expect("open in-memory database")
    }

    fn day(year: i32, month: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(year, month, day).expect("valid test date")
    }

    fn summary_for(database: &Database, year: i32, date: NaiveDate) -> Option<DaySummary> {
        database
            .list_day_summaries(year)
            .expect("read summaries")
            .into_iter()
            .find(|summary| summary.date == date)
    }

    #[test]
    fn create_task_trims_title_and_starts_open() {
        let mut database = in_memory_database();

        let task = database
            .create_task("  Ship the daily loop  ", "", day(2026, 12, 18))
            .expect("create task");

        assert_eq!(task.title, "Ship the daily loop");
        assert_eq!(task.notes, "");
        assert_eq!(task.task_date, day(2026, 12, 18));
        assert_eq!(task.completed_at, None);
        assert_eq!(task.created_at, task.updated_at);
        assert_eq!(
            task.id.get_version_num(),
            7,
            "new tasks use time-ordered UUIDv7 IDs"
        );
    }

    #[test]
    fn create_task_rejects_blank_and_overlong_titles() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);

        for bad_title in ["", "   ", "\t\n"] {
            let error = database
                .create_task(bad_title, "", date)
                .expect_err("blank title must fail");
            assert!(matches!(error, CoreError::Validation(_)));
        }

        let error = database
            .create_task(&"a".repeat(201), "", date)
            .expect_err("201 characters must fail");
        assert!(matches!(error, CoreError::Validation(_)));

        let at_limit = database
            .create_task(&"a".repeat(200), "", date)
            .expect("200 characters is allowed");
        assert_eq!(at_limit.title.chars().count(), 200);
    }

    #[test]
    fn create_task_validates_and_stores_optional_notes() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);

        let with_notes = database
            .create_task("Plan tomorrow", "One small thing first.", date)
            .expect("create with notes");
        assert_eq!(with_notes.notes, "One small thing first.");

        let too_long = "n".repeat(4001);
        let error = database
            .create_task("Too much detail", &too_long, date)
            .expect_err("notes over the limit must fail");
        assert!(matches!(error, CoreError::Validation(_)));
    }

    #[test]
    fn list_tasks_returns_active_tasks_for_one_day_in_stable_order() {
        let mut database = in_memory_database();
        let today = day(2026, 12, 18);
        let tomorrow = day(2026, 12, 19);

        let first = database.create_task("First", "", today).expect("first");
        let second = database.create_task("Second", "", today).expect("second");
        database
            .create_task("Tomorrow's", "", tomorrow)
            .expect("other day");

        let listed = database.list_tasks(today).expect("list tasks");
        assert_eq!(
            listed.iter().map(|task| &task.title).collect::<Vec<_>>(),
            vec!["First", "Second"]
        );

        // Completing the first task must not reorder the list.
        database.toggle_task(first.id).expect("complete first");
        let after_toggle = database.list_tasks(today).expect("list after toggle");
        assert_eq!(
            after_toggle.iter().map(|task| task.id).collect::<Vec<_>>(),
            vec![first.id, second.id]
        );

        // Deleting removes the task from the day's list.
        database.delete_task(second.id).expect("delete second");
        let after_delete = database.list_tasks(today).expect("list after delete");
        assert_eq!(after_delete.len(), 1);
        assert_eq!(after_delete[0].id, first.id);
    }

    #[test]
    fn toggling_walks_heat_levels_from_one_to_six_completed_tasks() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);

        let tasks: Vec<Task> = (1..=6)
            .map(|index| {
                database
                    .create_task(&format!("Task {index}"), "", date)
                    .expect("create task")
            })
            .collect();

        // No completed tasks yet: the day is omitted from summaries.
        assert_eq!(summary_for(&database, 2026, date), None);

        let expected_after_toggles = [
            (1usize, 1u32, 1u8),
            (2, 2, 2),
            (4, 4, 3),
            (6, 6, MAX_HEAT_LEVEL),
        ];

        let mut toggled = 0usize;
        for (wanted_toggles, wanted_completed, wanted_level) in expected_after_toggles {
            while toggled < wanted_toggles {
                let updated = database
                    .toggle_task(tasks[toggled].id)
                    .expect("toggle task on");
                assert!(updated.completed_at.is_some());
                toggled += 1;
            }

            let summary = summary_for(&database, 2026, date).expect("day should appear");
            assert_eq!(summary.completed, wanted_completed);
            assert_eq!(summary.heat_level, wanted_level);
        }

        // Reopening the sixth task drops the count to 5 and level back to 3.
        let reopened = database.toggle_task(tasks[5].id).expect("toggle task off");
        assert_eq!(reopened.completed_at, None);
        let summary = summary_for(&database, 2026, date).expect("day still active");
        assert_eq!(summary.completed, 5);
        assert_eq!(summary.heat_level, 3);
    }

    #[test]
    fn toggling_a_missing_task_returns_not_found() {
        let mut database = in_memory_database();

        let error = database
            .toggle_task(Uuid::now_v7())
            .expect_err("unknown task must fail");
        assert!(matches!(error, CoreError::NotFound { entity: "task", .. }));
    }

    #[test]
    fn updating_a_title_preserves_notes_completion_date_and_waiting_on() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);
        let task = database
            .create_task("Old title", "Keep these notes", date)
            .expect("create task");
        let task = database
            .update_task(task.id, "Old title", None, Some("  Alex  "))
            .expect("set waiting on");
        assert_eq!(task.waiting_on, "Alex");
        let completed = database.toggle_task(task.id).expect("complete task");

        let renamed = database
            .update_task(task.id, "  New title  ", None, None)
            .expect("rename task");
        assert_eq!(renamed.title, "New title");
        assert_eq!(renamed.notes, "Keep these notes");
        assert_eq!(renamed.waiting_on, "Alex");
        assert_eq!(renamed.completed_at, completed.completed_at);
        assert_eq!(renamed.task_date, date);
        assert_eq!(renamed.created_at, task.created_at);
        assert_eq!(renamed.id, task.id);

        let with_new_notes = database
            .update_task(task.id, "New title", Some("Fresh notes"), None)
            .expect("update notes");
        assert_eq!(with_new_notes.notes, "Fresh notes");
        assert_eq!(with_new_notes.waiting_on, "Alex");

        let cleared = database
            .update_task(task.id, "New title", None, Some("   "))
            .expect("clear waiting on");
        assert_eq!(cleared.waiting_on, "");

        let listed = database.list_tasks(date).expect("list tasks");
        assert_eq!(listed[0].title, "New title");
        assert_eq!(listed[0].notes, "Fresh notes");
        assert_eq!(listed[0].waiting_on, "");
    }

    #[test]
    fn updating_rejects_blank_titles_and_missing_tasks() {
        let mut database = in_memory_database();
        let task = database
            .create_task("Original", "", day(2026, 12, 18))
            .expect("create task");

        let blank = database
            .update_task(task.id, "   ", None, None)
            .expect_err("blank title must fail");
        assert!(matches!(blank, CoreError::Validation(_)));

        let missing = database
            .update_task(Uuid::now_v7(), "Anything", None, None)
            .expect_err("missing task must fail");
        assert!(matches!(missing, CoreError::NotFound { .. }));

        let too_long = "x".repeat(121);
        let invalid = database
            .update_task(task.id, "Original", None, Some(&too_long))
            .expect_err("overlong waiting on must fail");
        assert!(matches!(invalid, CoreError::Validation(_)));
    }

    #[test]
    fn deleting_is_soft_and_restoring_brings_the_task_back() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);
        let task = database
            .create_task("Undo me", "with notes", date)
            .expect("create task");
        database.toggle_task(task.id).expect("complete task");

        database.delete_task(task.id).expect("delete task");
        assert!(database.list_tasks(date).expect("list tasks").is_empty());
        assert_eq!(
            summary_for(&database, 2026, date),
            None,
            "deleted tasks must not count toward the heatmap"
        );

        // The row is still present as a tombstone (future sync needs it).
        let deleted_at: Option<String> = database
            .connection()
            .query_row(
                "SELECT deleted_at FROM tasks WHERE id = ?1",
                params![task.id.to_string()],
                |row| row.get(0),
            )
            .expect("read tombstone");
        assert!(deleted_at.is_some());

        let restored = database.restore_task(task.id).expect("restore task");
        assert_eq!(restored.title, "Undo me");
        assert_eq!(restored.notes, "with notes");
        assert!(restored.completed_at.is_some(), "completion survives undo");
        assert_eq!(
            summary_for(&database, 2026, date)
                .expect("day counts again")
                .completed,
            1
        );
        assert_eq!(database.list_tasks(date).expect("list tasks").len(), 1);
    }

    #[test]
    fn deleting_or_restoring_a_missing_task_returns_not_found() {
        let mut database = in_memory_database();
        let missing = Uuid::now_v7();

        let delete_error = database.delete_task(missing).expect_err("delete must fail");
        assert!(matches!(delete_error, CoreError::NotFound { .. }));

        let restore_error = database
            .restore_task(missing)
            .expect_err("restore must fail");
        assert!(matches!(restore_error, CoreError::NotFound { .. }));
    }

    #[test]
    fn deleting_twice_returns_not_found_the_second_time() {
        let mut database = in_memory_database();
        let task = database
            .create_task("Once", "", day(2026, 12, 18))
            .expect("create task");

        database.delete_task(task.id).expect("first delete");
        let second = database
            .delete_task(task.id)
            .expect_err("second delete fails");
        assert!(matches!(second, CoreError::NotFound { .. }));
    }

    #[test]
    fn day_summaries_group_by_owning_day_and_ignore_other_years() {
        let mut database = in_memory_database();
        let dec_17 = day(2026, 12, 17);
        let dec_18 = day(2026, 12, 18);
        let dec_19 = day(2026, 12, 19);
        let next_year = day(2027, 1, 1);

        let a = database.create_task("A", "", dec_17).expect("A");
        let b = database.create_task("B", "", dec_17).expect("B");
        let _open = database
            .create_task("Still open", "", dec_18)
            .expect("open");
        let c = database.create_task("C", "", dec_19).expect("C");
        let d = database.create_task("Next year", "", next_year).expect("D");

        database.toggle_task(a.id).expect("complete A");
        database.toggle_task(b.id).expect("complete B");
        database.toggle_task(c.id).expect("complete C");
        database.toggle_task(d.id).expect("complete D");

        let summaries = database.list_day_summaries(2026).expect("summaries");
        assert_eq!(summaries.len(), 2, "open day and other years are omitted");
        assert_eq!(summaries[0].date, dec_17);
        assert_eq!(summaries[0].completed, 2);
        assert_eq!(summaries[0].heat_level, 2);
        assert_eq!(summaries[1].date, dec_19);
        assert_eq!(summaries[1].completed, 1);
        assert_eq!(summaries[1].heat_level, 1);
    }

    #[test]
    fn day_summaries_reject_nonsense_years() {
        let database = in_memory_database();

        for invalid in [0, -1, 10_000] {
            let error = database
                .list_day_summaries(invalid)
                .expect_err("invalid year must fail");
            assert!(matches!(error, CoreError::Validation(_)));
        }
    }

    #[test]
    fn corrupted_stored_dates_surface_as_corrupt_data() {
        let mut database = in_memory_database();
        let task = database
            .create_task("Valid row", "", day(2026, 12, 18))
            .expect("create task");
        database.toggle_task(task.id).expect("complete task");

        // Simulate a hand-edited row: the CHECK only validates the text shape,
        // so '2026-02-30' gets in (it falls textually inside 2026) but cannot be parsed as a real date.
        database
            .connection()
            .execute(
                "UPDATE tasks SET task_date = '2026-02-30' WHERE id = ?1",
                params![task.id.to_string()],
            )
            .expect("inject corrupt date");

        let error = database
            .list_day_summaries(2026)
            .expect_err("corrupt row must be reported");
        assert!(matches!(error, CoreError::CorruptData(_)));
    }

    #[test]
    fn transfer_task_moves_one_off_dates_and_rejects_routine_occurrences() {
        let mut database = in_memory_database();
        let task = database
            .create_task("Overdue task", "keep note", day(2026, 12, 18))
            .expect("create task");
        database.toggle_task(task.id).expect("complete task");

        let moved = database
            .transfer_task(task.id, day(2026, 12, 20))
            .expect("move task");
        assert_eq!(moved.task_date, day(2026, 12, 20));
        assert_eq!(moved.notes, "keep note");
        assert!(moved.completed_at.is_some());
        assert!(moved.updated_at >= task.updated_at);
        assert!(database
            .list_tasks(day(2026, 12, 18))
            .expect("old date")
            .is_empty());
        assert_eq!(
            database
                .list_tasks(day(2026, 12, 20))
                .expect("new date")
                .len(),
            1
        );
        // Same-date transfer is a harmless no-op.
        let same = database
            .transfer_task(task.id, day(2026, 12, 20))
            .expect("same date");
        assert_eq!(same.task_date, day(2026, 12, 20));
        // Heatmap completion follows the task's new date.
        let summaries = database.list_day_summaries(2026).expect("summaries");
        assert_eq!(summaries.len(), 1);
        assert_eq!(summaries[0].completed, 1);

        // Routine occurrences remain owned by their schedule.
        database
            .create_routine("Daily", day(2026, 12, 20))
            .expect("routine");
        let occurrence = database
            .list_day_tasks(day(2026, 12, 20))
            .expect("tasks")
            .into_iter()
            .find(|item| item.routine_id.is_some())
            .expect("routine occurrence");
        let error = database
            .transfer_task(occurrence.id, day(2026, 12, 21))
            .expect_err("routine move must fail");
        assert!(matches!(error, CoreError::Validation(_)));

        assert!(matches!(
            database.transfer_task(Uuid::now_v7(), day(2026, 12, 20)),
            Err(CoreError::NotFound { .. })
        ));
    }

    #[test]
    fn tasks_survive_closing_and_reopening_a_database_file() {
        // A real file (unlike in-memory) proves persistence across app restarts.
        let path =
            std::env::temp_dir().join(format!("ularis-core-persistence-{}.db", Uuid::now_v7()));
        let date = day(2026, 12, 18);

        let (task_id, created_at) = {
            let mut database = Database::open(&path).expect("open file database");
            let task = database
                .create_task("Survive restart", "note", date)
                .expect("create task");
            database.toggle_task(task.id).expect("complete task");
            (task.id, task.created_at)
        };

        {
            let reopened = Database::open(&path).expect("reopen file database");
            let tasks = reopened.list_tasks(date).expect("list after reopen");
            assert_eq!(tasks.len(), 1);
            assert_eq!(tasks[0].id, task_id);
            assert_eq!(tasks[0].title, "Survive restart");
            assert_eq!(tasks[0].created_at, created_at);
            assert!(tasks[0].completed_at.is_some());

            let summaries = reopened.list_day_summaries(2026).expect("summaries");
            assert_eq!(summaries.len(), 1);
            assert_eq!(summaries[0].completed, 1);
        }

        // Windows may briefly hold the file after closing; removal is best-effort.
        let _ = std::fs::remove_file(&path);
    }
}
