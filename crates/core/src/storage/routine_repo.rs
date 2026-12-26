//! Routine storage: daily recurring task definitions, automatic per-day
//! occurrence creation, archiving, and per-routine consistency heatmaps.
//!
//! Key ideas:
//! - **Occurrences are ordinary tasks.** `materialize_routine_tasks(date)`
//!   lazily inserts one open `tasks` row per active routine scheduled that day
//!   (linked by `tasks.routine_id`). Completing a routine is therefore just
//!   `toggle_task` / `delete_task` / `restore_task` — no second task system.
//! - **Idempotent materialisation.** A partial unique index on
//!   `(routine_id, task_date)` for active rows plus `INSERT OR IGNORE` means
//!   listing the same day twice never duplicates occurrences.
//! - **Archiving stops the schedule.** Setting `archived_on = on_date` makes
//!   every date from `on_date` onward unscheduled and soft-deletes that
//!   routine's still-open occurrences from `on_date` onward. Completed history
//!   stays untouched. Archiving is permanent so unarchiving can never turn a
//!   gap into retroactive "missed" days.
//! - **Stats are computed here, not in the UI.** `get_routine_heatmap` returns
//!   every day of the requested year with `scheduled`/`completed` flags plus
//!   all-time consistency numbers as of the caller's local `today`. Every shell
//!   and the HTTP API therefore agree on what a streak or percentage means.

use std::collections::BTreeSet;

use chrono::{Days, NaiveDate};
use rusqlite::{params, Connection, OptionalExtension, Row};
use uuid::Uuid;

use crate::domain::{
    mask_contains_date, validate_routine_schedule, weekdays_from_mask, weekdays_to_mask, Routine,
    RoutineDay, RoutineHeatmap, RoutineStats, ALL_WEEKDAYS,
};
use crate::error::CoreError;
use crate::validation::validate_title;

use super::codec::{
    format_date, format_timestamp, now_utc, parse_stored_date, parse_stored_timestamp,
};
use super::Database;

const ROUTINE_COLUMNS: &str = "id, title, start_date, archived_on, weekdays_mask, created_at, \
     updated_at, end_date";

struct RoutineRow {
    id: String,
    title: String,
    start_date: String,
    archived_on: Option<String>,
    weekdays_mask: i64,
    created_at: String,
    updated_at: String,
    end_date: Option<String>,
}

impl RoutineRow {
    fn from_row(row: &Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            id: row.get(0)?,
            title: row.get(1)?,
            start_date: row.get(2)?,
            archived_on: row.get(3)?,
            weekdays_mask: row.get(4)?,
            created_at: row.get(5)?,
            updated_at: row.get(6)?,
            end_date: row.get(7)?,
        })
    }

    fn into_routine(self) -> Result<Routine, CoreError> {
        let id = Uuid::parse_str(&self.id)
            .map_err(|_| CoreError::CorruptData(format!("invalid routine id '{}'", self.id)))?;
        let start_date = parse_stored_date(&self.start_date)?;
        let archived_on = self
            .archived_on
            .as_deref()
            .map(parse_stored_date)
            .transpose()?;
        let end_date = self
            .end_date
            .as_deref()
            .map(parse_stored_date)
            .transpose()?;
        let mask = u8::try_from(self.weekdays_mask).map_err(|_| {
            CoreError::CorruptData(format!(
                "invalid routine weekdays mask {}",
                self.weekdays_mask
            ))
        })?;
        let weekdays = weekdays_from_mask(mask)?;
        let created_at = parse_stored_timestamp(&self.created_at, "created_at")?;
        let updated_at = parse_stored_timestamp(&self.updated_at, "updated_at")?;
        Ok(Routine {
            id,
            title: self.title,
            start_date,
            archived_on,
            end_date,
            weekdays,
            created_at,
            updated_at,
        })
    }
}

fn routine_not_found(id: Uuid) -> CoreError {
    CoreError::NotFound {
        entity: "routine",
        id: id.to_string(),
    }
}

/// Fetch one non-deleted routine (active or archived).
fn find_routine(conn: &Connection, id: Uuid) -> Result<Option<Routine>, CoreError> {
    let sql =
        format!("SELECT {ROUTINE_COLUMNS} FROM routines WHERE id = ?1 AND deleted_at IS NULL");
    let row = conn
        .query_row(&sql, params![id.to_string()], RoutineRow::from_row)
        .optional()?;
    row.map(RoutineRow::into_routine).transpose()
}

/// Insert today's open occurrence for every routine scheduled on `date`.
/// Returns how many new rows were actually created. Runs inside the caller's
/// connection/transaction; `INSERT OR IGNORE` makes repeats harmless.
fn materialize_on(conn: &Connection, date: NaiveDate) -> Result<usize, CoreError> {
    let date_text = format_date(date);
    let mut statement = conn.prepare(
        "SELECT id, title, weekdays_mask
         FROM routines
         WHERE deleted_at IS NULL
           AND start_date <= ?1
           AND (end_date IS NULL OR ?1 <= end_date)
           AND (archived_on IS NULL OR ?1 < archived_on)
         ORDER BY created_at ASC, id ASC",
    )?;

    let routines: Vec<(String, String, i64)> = statement
        .query_map(params![date_text], |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    drop(statement);

    let now = format_timestamp(now_utc());
    let mut created = 0usize;
    for (routine_id, title, mask) in routines {
        let mask = u8::try_from(mask)
            .map_err(|_| CoreError::CorruptData(format!("invalid routine weekdays mask {mask}")))?;
        if !mask_contains_date(mask, date) {
            continue;
        }
        let changed = conn.execute(
            "INSERT OR IGNORE INTO tasks
                (id, title, notes, task_date, completed_at, created_at, updated_at, deleted_at,
                 routine_id)
             VALUES (?1, ?2, '', ?3, NULL, ?4, ?4, NULL, ?5)",
            params![
                Uuid::now_v7().to_string(),
                title,
                date_text,
                now,
                routine_id,
            ],
        )?;
        created += changed;
    }
    Ok(created)
}

/// Previous selected weekday strictly before `date` (looks back at most 7 days).
fn previous_scheduled_day(mask: u8, date: NaiveDate) -> Option<NaiveDate> {
    (1..=7u64)
        .filter_map(|days| date.checked_sub_days(Days::new(days)))
        .find(|candidate| mask_contains_date(mask, *candidate))
}

/// Latest selected weekday on or before `date`.
fn last_scheduled_day_on_or_before(mask: u8, date: NaiveDate) -> Option<NaiveDate> {
    if mask_contains_date(mask, date) {
        Some(date)
    } else {
        previous_scheduled_day(mask, date)
    }
}

/// Count selected weekdays in the inclusive range `start..=end`.
fn scheduled_days_between(mask: u8, start: NaiveDate, end: NaiveDate) -> u32 {
    if end < start {
        return 0;
    }
    let total = (end.signed_duration_since(start).num_days() + 1) as u64;
    let full_weeks = total / 7;
    let remainder = total % 7;
    let mut count = full_weeks * u64::from(mask.count_ones());
    let Some(mut cursor) = start.checked_add_days(Days::new(full_weeks * 7)) else {
        return count as u32;
    };
    for _ in 0..remainder {
        if mask_contains_date(mask, cursor) {
            count += 1;
        }
        match cursor.succ_opt() {
            Some(next) => cursor = next,
            None => break,
        }
    }
    count as u32
}

impl Database {
    /// Create a daily recurring task starting on `start_date`.
    ///
    /// The title follows the same trimmed 1–200 character rule as ordinary task
    /// titles. The first scheduled day's occurrence is created immediately, so a
    /// routine created for today shows up in today's task list at once.
    pub fn create_routine(
        &mut self,
        title: &str,
        start_date: NaiveDate,
    ) -> Result<Routine, CoreError> {
        self.create_routine_with_weekdays(title, start_date, &ALL_WEEKDAYS)
    }

    /// Create a recurring task starting on `start_date` and scheduled on the
    /// selected ISO weekdays (1 = Monday … 7 = Sunday).
    ///
    /// `start_date` still defines the earliest day in the span; if it falls on
    /// an unselected weekday, the first occurrence is created on the next
    /// matching scheduled day instead.
    pub fn create_routine_with_weekdays(
        &mut self,
        title: &str,
        start_date: NaiveDate,
        weekdays: &[u8],
    ) -> Result<Routine, CoreError> {
        self.create_routine_with_schedule(title, start_date, weekdays, None)
    }

    /// Create a recurring task with selected ISO weekdays and an optional
    /// inclusive end date. Existing ongoing routines use `end_date = None`.
    pub fn create_routine_with_schedule(
        &mut self,
        title: &str,
        start_date: NaiveDate,
        weekdays: &[u8],
        end_date: Option<NaiveDate>,
    ) -> Result<Routine, CoreError> {
        let title = validate_title(title)?;
        let mask = validate_routine_schedule(start_date, weekdays, end_date)?;
        let now = now_utc();
        let now_text = format_timestamp(now);
        let routine = Routine {
            id: Uuid::now_v7(),
            title,
            start_date,
            archived_on: None,
            end_date,
            weekdays: weekdays_from_mask(mask)?,
            created_at: now,
            updated_at: now,
        };

        let tx = self.conn.transaction()?;
        tx.execute(
            "INSERT INTO routines
                (id, title, start_date, archived_on, weekdays_mask, created_at, updated_at,
                 deleted_at, end_date)
             VALUES (?1, ?2, ?3, NULL, ?4, ?5, ?5, NULL, ?6)",
            params![
                routine.id.to_string(),
                routine.title,
                format_date(start_date),
                i64::from(mask),
                now_text,
                end_date.map(format_date),
            ],
        )?;
        materialize_on(&tx, start_date)?;
        tx.commit()?;

        Ok(routine)
    }

    /// Rename a routine and update the title shown on every non-deleted
    /// occurrence (including completed history), so the consistency board and
    /// past day details never show a stale name.
    pub fn rename_routine(&mut self, id: Uuid, title: &str) -> Result<Routine, CoreError> {
        let title = validate_title(title)?;
        let now = now_utc();
        let now_text = format_timestamp(now);

        let tx = self.conn.transaction()?;
        let changed = tx.execute(
            "UPDATE routines
             SET title = ?1, updated_at = ?2
             WHERE id = ?3 AND deleted_at IS NULL",
            params![title, now_text, id.to_string()],
        )?;
        if changed == 0 {
            return Err(routine_not_found(id));
        }
        tx.execute(
            "UPDATE tasks
             SET title = ?1, updated_at = ?2
             WHERE routine_id = ?3 AND deleted_at IS NULL",
            params![title, now_text, id.to_string()],
        )?;
        let updated = find_routine(&tx, id)?.ok_or_else(|| routine_not_found(id))?;
        tx.commit()?;
        Ok(updated)
    }

    /// Replace a routine's weekday schedule. The new weekdays define the
    /// schedule for its whole span, so past consistency stats are recalculated
    /// from the same mask; completed occurrences remain as history rows.
    ///
    /// Archived routines cannot be rescheduled. To keep day lists honest, open
    /// (not completed) occurrences on days the new schedule no longer includes
    /// are soft-deleted; completed occurrences stay as history. When the new
    /// schedule includes `today`, its open occurrence is materialized.
    pub fn set_routine_weekdays(
        &mut self,
        id: Uuid,
        weekdays: &[u8],
        today: NaiveDate,
    ) -> Result<Routine, CoreError> {
        let mask = weekdays_to_mask(weekdays)?;
        let now_text = format_timestamp(now_utc());
        let tx = self.conn.transaction()?;
        let routine = find_routine(&tx, id)?.ok_or_else(|| routine_not_found(id))?;
        if routine.archived_on.is_some() {
            return Err(CoreError::Validation(
                "Archived recurring tasks cannot be rescheduled.".to_owned(),
            ));
        }
        if routine.end_date.is_some_and(|end| today > end) {
            return Err(CoreError::Validation(
                "Ended recurring tasks cannot be rescheduled.".to_owned(),
            ));
        }

        tx.execute(
            "UPDATE routines
             SET weekdays_mask = ?1, updated_at = ?2
             WHERE id = ?3 AND deleted_at IS NULL",
            params![i64::from(mask), now_text, id.to_string()],
        )?;

        let mut stale_ids: Vec<String> = Vec::new();
        {
            let mut statement = tx.prepare(
                "SELECT id, task_date
                 FROM tasks
                 WHERE routine_id = ?1
                   AND deleted_at IS NULL
                   AND completed_at IS NULL",
            )?;
            let rows = statement.query_map(params![id.to_string()], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })?;
            for row in rows {
                let (task_id, task_date) = row?;
                let date = parse_stored_date(&task_date)?;
                let beyond_end = routine.end_date.is_some_and(|end| date > end);
                if beyond_end || !mask_contains_date(mask, date) {
                    stale_ids.push(task_id);
                }
            }
        }
        for task_id in stale_ids {
            tx.execute(
                "UPDATE tasks SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
                params![now_text, task_id],
            )?;
        }

        // If today is newly scheduled, make sure its open occurrence exists.
        materialize_on(&tx, today)?;

        let updated = find_routine(&tx, id)?.ok_or_else(|| routine_not_found(id))?;
        tx.commit()?;
        Ok(updated)
    }

    /// Stop a routine from `on_date` onward (permanent).
    ///
    /// Rejects dates before the routine's start. Already-archived routines are
    /// returned unchanged (idempotent). Open occurrences on/after `on_date` are
    /// soft-deleted; completed occurrences remain as history. Because
    /// `archived_on` excludes its own date, archiving today means today is no
    /// longer scheduled and no longer drags down consistency.
    pub fn archive_routine(&mut self, id: Uuid, on_date: NaiveDate) -> Result<Routine, CoreError> {
        let tx = self.conn.transaction()?;
        let routine = find_routine(&tx, id)?.ok_or_else(|| routine_not_found(id))?;

        if routine.archived_on.is_some() {
            tx.commit()?;
            return Ok(routine);
        }
        if on_date < routine.start_date {
            return Err(CoreError::Validation(
                "Archive date cannot be before the routine's start date.".to_owned(),
            ));
        }

        let now_text = format_timestamp(now_utc());
        tx.execute(
            "UPDATE routines
             SET archived_on = ?1, updated_at = ?2
             WHERE id = ?3 AND deleted_at IS NULL",
            params![format_date(on_date), now_text, id.to_string()],
        )?;
        tx.execute(
            "UPDATE tasks
             SET deleted_at = ?1, updated_at = ?1
             WHERE routine_id = ?2
               AND task_date >= ?3
               AND completed_at IS NULL
               AND deleted_at IS NULL",
            params![now_text, id.to_string(), format_date(on_date)],
        )?;
        let updated = find_routine(&tx, id)?.ok_or_else(|| routine_not_found(id))?;
        tx.commit()?;
        Ok(updated)
    }

    /// All non-deleted routines, active first, then by creation order.
    pub fn list_routines(&self) -> Result<Vec<Routine>, CoreError> {
        let sql = format!(
            "SELECT {ROUTINE_COLUMNS}
             FROM routines
             WHERE deleted_at IS NULL
             ORDER BY CASE WHEN archived_on IS NULL THEN 0 ELSE 1 END,
                      created_at ASC, id ASC"
        );
        let mut statement = self.conn.prepare(&sql)?;
        let rows = statement.query_map([], RoutineRow::from_row)?;
        let mut routines = Vec::new();
        for row in rows {
            routines.push(row?.into_routine()?);
        }
        Ok(routines)
    }

    /// Create any missing occurrences for routines scheduled on `date`.
    /// Returns the number of rows inserted (0 when everything already exists).
    pub fn materialize_routine_tasks(&mut self, date: NaiveDate) -> Result<usize, CoreError> {
        let tx = self.conn.transaction()?;
        let created = materialize_on(&tx, date)?;
        tx.commit()?;
        Ok(created)
    }

    /// Shell-facing day list: ensure today's routine occurrences exist, then
    /// return every active task for `date` (routines + one-off tasks) in the
    /// usual stable order. The HTTP API and desktop commands both call this.
    pub fn list_day_tasks(
        &mut self,
        date: NaiveDate,
    ) -> Result<Vec<crate::domain::Task>, CoreError> {
        self.materialize_routine_tasks(date)?;
        self.list_tasks(date)
    }

    /// Consistency heatmap + all-time stats for one routine.
    ///
    /// `year` selects which calendar year to return in `days`; `today` is the
    /// caller's local date and anchors the rolling 30-day window and current
    /// streak. Completed occurrences from any year still count toward best
    /// streak and the all-time percentage.
    pub fn get_routine_heatmap(
        &self,
        id: Uuid,
        year: i32,
        today: NaiveDate,
    ) -> Result<RoutineHeatmap, CoreError> {
        if !(1..=9999).contains(&year) {
            return Err(CoreError::Validation(format!(
                "Year {year} is outside the supported range 1-9999."
            )));
        }

        let routine = find_routine(&self.conn, id)?.ok_or_else(|| routine_not_found(id))?;

        // All completed dates for this routine (tombstoned rows are ignored;
        // a soft-deleted occurrence is not a completion).
        let mut completed_set = BTreeSet::new();
        {
            let mut statement = self.conn.prepare(
                "SELECT task_date
                 FROM tasks
                 WHERE routine_id = ?1
                   AND deleted_at IS NULL
                   AND completed_at IS NOT NULL",
            )?;
            let rows =
                statement.query_map(params![id.to_string()], |row| row.get::<_, String>(0))?;
            for row in rows {
                completed_set.insert(parse_stored_date(&row?)?);
            }
        }

        let start = routine.start_date;
        let archive = routine.archived_on;
        let mask = weekdays_to_mask(&routine.weekdays)?;
        // Last scheduled day: yesterday if archived, otherwise today, clipped
        // to an optional inclusive end date for finite routines.
        let cutoff = match archive {
            Some(archived_on) => today.min(archived_on.pred_opt().unwrap_or(archived_on)),
            None => today,
        };
        let cutoff = match routine.end_date {
            Some(end_date) => cutoff.min(end_date),
            None => cutoff,
        };
        let scheduled_days = scheduled_days_between(mask, start, cutoff);

        let completed_days = if scheduled_days == 0 {
            0
        } else {
            completed_set
                .range(start..=cutoff)
                .filter(|date| mask_contains_date(mask, **date))
                .count() as u32
        };

        let consistency_percent = if scheduled_days == 0 {
            0
        } else {
            let numerator = completed_days as u64 * 100 + scheduled_days as u64 / 2;
            (numerator / scheduled_days as u64) as u8
        };

        // Current streak: archived routines have no "current" run. For active
        // routines, today gets grace — if today is scheduled and not finished
        // yet, the run ending on the previous scheduled day still counts; once
        // today is completed it extends by one. Unscheduled days are skipped, so
        // a Mon/Wed/Fri routine's streak counts scheduled occurrences.
        let mut current_streak = 0u32;
        let routine_active =
            archive.is_none() && routine.end_date.is_none_or(|end_date| today <= end_date);
        if routine_active && scheduled_days > 0 {
            if let Some(last_scheduled) = last_scheduled_day_on_or_before(mask, cutoff) {
                let mut cursor =
                    if last_scheduled == cutoff && !completed_set.contains(&last_scheduled) {
                        previous_scheduled_day(mask, last_scheduled)
                    } else {
                        Some(last_scheduled)
                    };
                while let Some(day) = cursor {
                    if day < start || !completed_set.contains(&day) {
                        break;
                    }
                    current_streak += 1;
                    cursor = previous_scheduled_day(mask, day);
                }
            }
        }

        // Best streak: longest run of consecutive scheduled occurrences (the
        // previous scheduled date must be the immediately preceding completion).
        let mut best_streak = 0u32;
        let mut run = 0u32;
        let mut previous: Option<NaiveDate> = None;
        if scheduled_days > 0 {
            for date in completed_set.range(start..=cutoff) {
                if !mask_contains_date(mask, *date) {
                    continue;
                }
                let consecutive =
                    previous.is_some_and(|prev| previous_scheduled_day(mask, *date) == Some(prev));
                run = if consecutive { run + 1 } else { 1 };
                best_streak = best_streak.max(run);
                previous = Some(*date);
            }
        }

        // Rolling 30-day window ending today, clipped to the scheduled span.
        let window_start = today.checked_sub_days(Days::new(29)).unwrap_or(today);
        let window_end = cutoff.min(today);
        let effective_start = window_start.max(start);
        let (last30_scheduled_days, last30_completed_days) =
            if scheduled_days > 0 && window_end >= effective_start {
                (
                    scheduled_days_between(mask, effective_start, window_end),
                    completed_set
                        .range(effective_start..=window_end)
                        .filter(|date| mask_contains_date(mask, **date))
                        .count() as u32,
                )
            } else {
                (0, 0)
            };

        // Every calendar day of the requested year, Jan 1 → Dec 31.
        let mut days = Vec::with_capacity(366);
        let mut cursor = NaiveDate::from_ymd_opt(year, 1, 1).ok_or_else(|| {
            CoreError::Validation(format!(
                "Year {year} is outside the supported range 1-9999."
            ))
        })?;
        let year_end = NaiveDate::from_ymd_opt(year, 12, 31).ok_or_else(|| {
            CoreError::Validation(format!(
                "Year {year} is outside the supported range 1-9999."
            ))
        })?;
        while cursor <= year_end {
            days.push(RoutineDay {
                date: cursor,
                scheduled: routine.is_scheduled_on(cursor),
                completed: completed_set.contains(&cursor) && mask_contains_date(mask, cursor),
            });
            match cursor.succ_opt() {
                Some(next) => cursor = next,
                None => break,
            }
        }

        Ok(RoutineHeatmap {
            routine,
            year,
            days,
            stats: RoutineStats {
                scheduled_days,
                completed_days,
                consistency_percent,
                current_streak,
                best_streak,
                last30_scheduled_days,
                last30_completed_days,
            },
        })
    }

    /// Consistency heatmaps for every non-deleted routine (active first) in
    /// `year`, as of `today`. One call powers the whole consistency board.
    pub fn list_routine_heatmaps(
        &self,
        year: i32,
        today: NaiveDate,
    ) -> Result<Vec<RoutineHeatmap>, CoreError> {
        let routines = self.list_routines()?;
        let mut heatmaps = Vec::with_capacity(routines.len());
        for routine in routines {
            heatmaps.push(self.get_routine_heatmap(routine.id, year, today)?);
        }
        Ok(heatmaps)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn in_memory_database() -> Database {
        Database::open_in_memory().expect("open in-memory database")
    }

    fn day(year: i32, month: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(year, month, day).expect("valid test date")
    }

    #[test]
    fn creating_a_routine_materializes_its_first_occurrence() {
        let mut database = in_memory_database();
        let start = day(2026, 12, 18);

        let routine = database
            .create_routine("  Exercise  ", start)
            .expect("create routine");

        assert_eq!(routine.title, "Exercise");
        assert_eq!(routine.start_date, start);
        assert_eq!(routine.archived_on, None);
        assert_eq!(routine.id.get_version_num(), 7);

        let tasks = database.list_tasks(start).expect("raw task list");
        assert_eq!(tasks.len(), 1);
        assert_eq!(tasks[0].title, "Exercise");
        assert_eq!(tasks[0].routine_id, Some(routine.id));
        assert_eq!(tasks[0].completed_at, None);
    }

    #[test]
    fn routine_titles_share_the_task_title_validation() {
        let mut database = in_memory_database();
        assert!(matches!(
            database.create_routine("   ", day(2026, 12, 18)),
            Err(CoreError::Validation(_))
        ));
        assert!(matches!(
            database.create_routine(&"x".repeat(201), day(2026, 12, 18)),
            Err(CoreError::Validation(_))
        ));
    }

    #[test]
    fn materializing_is_idempotent_and_lists_together_with_one_off_tasks() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);
        let routine = database.create_routine("Read", date).expect("routine");
        database.create_task("One-off", "", date).expect("one-off");

        // First list already materialised today; calling again must not duplicate.
        assert_eq!(database.materialize_routine_tasks(date).expect("1st"), 0);
        assert_eq!(database.materialize_routine_tasks(date).expect("2nd"), 0);

        let tasks = database.list_day_tasks(date).expect("day tasks");
        assert_eq!(tasks.len(), 2);
        assert!(tasks
            .iter()
            .any(|task| task.title == "One-off" && task.routine_id.is_none()));
        assert!(tasks
            .iter()
            .any(|task| task.title == "Read" && task.routine_id == Some(routine.id)));

        // A later day gets its own occurrence, not a copy of the first.
        let next_day = day(2026, 12, 19);
        let next_tasks = database.list_day_tasks(next_day).expect("next day");
        assert_eq!(next_tasks.len(), 1);
        assert!(next_tasks[0].id != tasks[1].id);
    }

    #[test]
    fn routines_starting_in_the_future_do_not_materialize_early() {
        let mut database = in_memory_database();
        let today = day(2026, 12, 18);
        let future_start = day(2026, 12, 25);
        let routine = database
            .create_routine("Stretch", future_start)
            .expect("routine");
        // create_routine materializes its own start date only.
        assert!(database.list_tasks(today).expect("today").is_empty());
        assert_eq!(database.materialize_routine_tasks(today).expect("noop"), 0);
        let before = database
            .get_routine_heatmap(routine.id, 2026, today)
            .expect("heatmap");
        assert_eq!(before.stats.scheduled_days, 0);
        assert_eq!(before.stats.completed_days, 0);
        assert_eq!(before.stats.consistency_percent, 0);
        assert_eq!(before.stats.current_streak, 0);
    }

    #[test]
    fn consistency_stats_track_rates_streaks_and_the_last_30_days() {
        let mut database = in_memory_database();
        let start = day(2026, 12, 1);
        let today = day(2026, 12, 10);
        let routine = database.create_routine("Exercise", start).expect("routine");

        // Complete Dec 1, 2, 3, then skip 4, complete 5, skip 6, complete 7, 8, 9.
        // Today (Dec 10) stays open: the current streak should still be 3 (7–9).
        for date in [1, 2, 3, 5, 7, 8, 9] {
            let d = day(2026, 12, date);
            let tasks = database.list_day_tasks(d).expect("day tasks");
            let occurrence = tasks
                .iter()
                .find(|task| task.routine_id == Some(routine.id))
                .expect("occurrence");
            database.toggle_task(occurrence.id).expect("complete");
        }

        let heatmap = database
            .get_routine_heatmap(routine.id, 2026, today)
            .expect("heatmap");
        let stats = heatmap.stats;
        assert_eq!(stats.scheduled_days, 10);
        assert_eq!(stats.completed_days, 7);
        assert_eq!(stats.consistency_percent, 70);
        assert_eq!(stats.best_streak, 3);
        assert_eq!(stats.current_streak, 3, "today gets grace until completed");
        assert_eq!(stats.last30_scheduled_days, 10);
        assert_eq!(stats.last30_completed_days, 7);

        // Completing today extends the run to 4.
        let today_tasks = database.list_day_tasks(today).expect("today tasks");
        let today_occurrence = today_tasks
            .iter()
            .find(|task| task.routine_id == Some(routine.id))
            .expect("today occurrence");
        database
            .toggle_task(today_occurrence.id)
            .expect("complete today");
        let updated = database
            .get_routine_heatmap(routine.id, 2026, today)
            .expect("heatmap");
        assert_eq!(updated.stats.current_streak, 4);
        assert_eq!(updated.stats.best_streak, 4);
        assert_eq!(updated.stats.completed_days, 8);
        assert_eq!(updated.stats.consistency_percent, 80);

        // The year grid marks scheduled vs completed days; days before start
        // and future days are not completed.
        assert_eq!(heatmap.days.len(), 365);
        let dec1 = heatmap
            .days
            .iter()
            .find(|d| d.date == day(2026, 12, 1))
            .unwrap();
        assert!(dec1.scheduled && dec1.completed);
        let dec4 = heatmap
            .days
            .iter()
            .find(|d| d.date == day(2026, 12, 4))
            .unwrap();
        assert!(dec4.scheduled && !dec4.completed);
        let dec11 = heatmap
            .days
            .iter()
            .find(|d| d.date == day(2026, 12, 11))
            .unwrap();
        assert!(
            dec11.scheduled && !dec11.completed,
            "future active day is scheduled"
        );
        let nov30 = heatmap
            .days
            .iter()
            .find(|d| d.date == day(2026, 11, 30))
            .unwrap();
        assert!(!nov30.scheduled && !nov30.completed);
    }

    #[test]
    fn a_missed_today_breaks_the_streak_while_an_unfinished_today_does_not() {
        let mut database = in_memory_database();
        let start = day(2026, 12, 18);
        let routine = database.create_routine("Walk", start).expect("routine");

        // Today not completed yet → grace keeps current streak at 0.
        let day1 = database
            .get_routine_heatmap(routine.id, 2026, start)
            .expect("heatmap");
        assert_eq!(day1.stats.current_streak, 0);

        // Complete today; next day (not completed yet) still reports streak 1.
        let tasks = database.list_day_tasks(start).expect("tasks");
        database.toggle_task(tasks[0].id).expect("toggle");
        let next_day = day(2026, 12, 19);
        let day2 = database
            .get_routine_heatmap(routine.id, 2026, next_day)
            .expect("heatmap");
        assert_eq!(day2.stats.current_streak, 1);
        assert_eq!(day2.stats.scheduled_days, 2);
        assert_eq!(day2.stats.completed_days, 1);
        assert_eq!(day2.stats.consistency_percent, 50);
    }

    #[test]
    fn archiving_stops_today_and_future_occurrences_but_keeps_history() {
        let mut database = in_memory_database();
        let start = day(2026, 12, 16);
        let routine = database.create_routine("Journal", start).expect("routine");

        // Complete Dec 16 and 17 but leave today (Dec 18) open.
        for date in [16, 17] {
            let d = day(2026, 12, date);
            let occurrence = database
                .list_day_tasks(d)
                .expect("tasks")
                .into_iter()
                .find(|task| task.routine_id == Some(routine.id))
                .expect("occurrence");
            database.toggle_task(occurrence.id).expect("complete");
        }
        let today = day(2026, 12, 18);
        let open_today = database
            .list_day_tasks(today)
            .expect("today")
            .into_iter()
            .find(|task| task.routine_id == Some(routine.id))
            .expect("today occurrence");

        let archived = database
            .archive_routine(routine.id, today)
            .expect("archive");
        assert_eq!(archived.archived_on, Some(today));

        // Today's open occurrence is soft-deleted; completed history remains.
        assert!(database
            .list_tasks(today)
            .expect("today raw")
            .iter()
            .all(|task| task.id != open_today.id));
        assert_eq!(database.list_tasks(day(2026, 12, 17)).expect("17").len(), 1);
        assert!(database.list_tasks(day(2026, 12, 16)).expect("16")[0]
            .completed_at
            .is_some());

        // Re-materialising today/future creates nothing new.
        assert_eq!(database.materialize_routine_tasks(today).expect("today"), 0);
        assert_eq!(
            database
                .materialize_routine_tasks(day(2026, 12, 20))
                .expect("future"),
            0
        );

        let heatmap = database
            .get_routine_heatmap(routine.id, 2026, day(2026, 12, 25))
            .expect("heatmap");
        assert_eq!(
            heatmap.stats.scheduled_days, 2,
            "only Dec 16–17 were scheduled"
        );
        assert_eq!(heatmap.stats.completed_days, 2);
        assert_eq!(heatmap.stats.consistency_percent, 100);
        assert_eq!(
            heatmap.stats.current_streak, 0,
            "archived has no current streak"
        );
        assert_eq!(heatmap.stats.best_streak, 2);
        let dec18 = heatmap
            .days
            .iter()
            .find(|d| d.date == today)
            .expect("Dec 18");
        assert!(!dec18.scheduled && !dec18.completed);

        // The archived routine still appears in listings, after active ones.
        let all = database.list_routines().expect("routines");
        assert_eq!(all.len(), 1);
        assert_eq!(all[0].archived_on, Some(today));
    }

    #[test]
    fn archiving_twice_is_idempotent_and_rejects_dates_before_the_start() {
        let mut database = in_memory_database();
        let start = day(2026, 12, 18);
        let routine = database.create_routine("Stretch", start).expect("routine");

        let too_early = database
            .archive_routine(routine.id, day(2026, 12, 17))
            .expect_err("before start must fail");
        assert!(matches!(too_early, CoreError::Validation(_)));

        let first = database
            .archive_routine(routine.id, day(2026, 12, 20))
            .expect("archive");
        assert_eq!(first.archived_on, Some(day(2026, 12, 20)));

        let second = database
            .archive_routine(routine.id, day(2026, 12, 21))
            .expect("idempotent");
        assert_eq!(second.archived_on, first.archived_on);
        assert_eq!(second.updated_at, first.updated_at);
    }

    #[test]
    fn renaming_updates_the_routine_and_every_non_deleted_occurrence() {
        let mut database = in_memory_database();
        let start = day(2026, 12, 18);
        let routine = database.create_routine("Old name", start).expect("routine");
        let next_day = day(2026, 12, 19);
        database
            .materialize_routine_tasks(next_day)
            .expect("materialize");

        let renamed = database
            .rename_routine(routine.id, "  New name  ")
            .expect("rename");
        assert_eq!(renamed.title, "New name");
        assert_eq!(renamed.id, routine.id);
        assert_eq!(renamed.created_at, routine.created_at);

        let today_tasks = database.list_tasks(start).expect("today");
        let next_tasks = database.list_tasks(next_day).expect("next day");
        assert_eq!(today_tasks[0].title, "New name");
        assert_eq!(next_tasks[0].title, "New name");

        assert!(matches!(
            database.rename_routine(routine.id, "   "),
            Err(CoreError::Validation(_))
        ));
        assert!(matches!(
            database.rename_routine(Uuid::now_v7(), "Ghost"),
            Err(CoreError::NotFound {
                entity: "routine",
                ..
            })
        ));
    }

    #[test]
    fn a_second_routine_cannot_steal_an_existing_occurrence() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);
        let first = database.create_routine("First", date).expect("first");
        let second = database.create_routine("Second", date).expect("second");

        let tasks = database.list_day_tasks(date).expect("tasks");
        assert_eq!(tasks.len(), 2);
        assert_eq!(
            tasks
                .iter()
                .filter(|task| task.routine_id == Some(first.id))
                .count(),
            1
        );
        assert_eq!(
            tasks
                .iter()
                .filter(|task| task.routine_id == Some(second.id))
                .count(),
            1
        );
    }

    #[test]
    fn list_heatmaps_returns_active_first_then_archived_routines() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);
        let old = database
            .create_routine("Old", day(2026, 12, 1))
            .expect("old");
        let active = database.create_routine("Active", date).expect("active");
        database.archive_routine(old.id, date).expect("archive old");

        let heatmaps = database
            .list_routine_heatmaps(2026, date)
            .expect("heatmaps");
        assert_eq!(heatmaps.len(), 2);
        assert_eq!(heatmaps[0].routine.id, active.id);
        assert_eq!(heatmaps[1].routine.id, old.id);
        assert_eq!(heatmaps[0].year, 2026);
        assert_eq!(heatmaps[0].days.len(), 365);
    }

    #[test]
    fn routine_heatmap_days_cover_leap_years() {
        let mut database = in_memory_database();
        let date = day(2028, 2, 29);
        let routine = database.create_routine("Leap", date).expect("routine");
        let heatmap = database
            .get_routine_heatmap(routine.id, 2028, date)
            .expect("heatmap");
        assert_eq!(heatmap.days.len(), 366);
        assert_eq!(heatmap.days[59].date, date);
        assert!(heatmap.days[59].scheduled);
    }

    #[test]
    fn weekday_routines_materialize_and_score_only_on_selected_days() {
        let mut database = in_memory_database();
        // 2026-12-14 is a Monday; select Mon/Wed/Fri.
        let monday = day(2026, 12, 14);
        let routine = database
            .create_routine_with_weekdays("Gym", monday, &[5, 1, 3])
            .expect("weekday routine");
        assert_eq!(routine.weekdays, vec![1, 3, 5]);

        // Create materializes Monday only; Tuesday is unscheduled.
        assert_eq!(database.list_day_tasks(monday).expect("monday").len(), 1);
        assert!(database
            .list_day_tasks(day(2026, 12, 15))
            .expect("tuesday")
            .is_empty());

        // Complete Monday and Wednesday; leave Friday (today) open.
        for date in [monday, day(2026, 12, 16)] {
            let tasks = database.list_day_tasks(date).expect("scheduled day");
            assert_eq!(tasks.len(), 1);
            database.toggle_task(tasks[0].id).expect("complete");
        }
        let friday = day(2026, 12, 18);
        let friday_tasks = database.list_day_tasks(friday).expect("friday");
        assert_eq!(friday_tasks.len(), 1);

        let heatmap = database
            .get_routine_heatmap(routine.id, 2026, friday)
            .expect("heatmap");
        assert_eq!(heatmap.stats.scheduled_days, 3, "Mon, Wed, Fri only");
        assert_eq!(heatmap.stats.completed_days, 2);
        assert_eq!(heatmap.stats.consistency_percent, 67);
        assert_eq!(heatmap.stats.current_streak, 2, "today (Fri) gets grace");
        assert_eq!(heatmap.stats.best_streak, 2);
        assert_eq!(heatmap.stats.last30_scheduled_days, 3);
        assert_eq!(heatmap.stats.last30_completed_days, 2);

        let dec14 = heatmap
            .days
            .iter()
            .find(|d| d.date == monday)
            .expect("Dec 14");
        assert!(dec14.scheduled && dec14.completed);
        let dec15 = heatmap
            .days
            .iter()
            .find(|d| d.date == day(2026, 12, 15))
            .expect("Dec 15");
        assert!(!dec15.scheduled && !dec15.completed);
        let dec18 = heatmap
            .days
            .iter()
            .find(|d| d.date == friday)
            .expect("Dec 18");
        assert!(dec18.scheduled && !dec18.completed);

        // Completing Friday extends the consecutive scheduled streak to 3.
        database
            .toggle_task(friday_tasks[0].id)
            .expect("complete friday");
        let done = database
            .get_routine_heatmap(routine.id, 2026, friday)
            .expect("heatmap");
        assert_eq!(done.stats.current_streak, 3);
        assert_eq!(done.stats.best_streak, 3);
    }

    #[test]
    fn rescheduling_replaces_weekdays_and_syncs_today_occurrences() {
        let mut database = in_memory_database();
        // 2026-12-14 is a Monday; start Monday-only.
        let monday = day(2026, 12, 14);
        let tuesday = day(2026, 12, 15);
        let routine = database
            .create_routine_with_weekdays("Gym", monday, &[1])
            .expect("routine");
        let monday_tasks = database.list_day_tasks(monday).expect("monday");
        database
            .toggle_task(monday_tasks[0].id)
            .expect("complete monday");
        assert!(database
            .list_day_tasks(tuesday)
            .expect("tuesday")
            .is_empty());

        // Moving the schedule to Tuesdays materializes today's occurrence.
        let moved = database
            .set_routine_weekdays(routine.id, &[2], tuesday)
            .expect("reschedule");
        assert_eq!(moved.weekdays, vec![2]);
        let tuesday_tasks = database.list_day_tasks(tuesday).expect("tuesday");
        assert_eq!(tuesday_tasks.len(), 1);
        assert_eq!(tuesday_tasks[0].routine_id, Some(routine.id));
        assert_eq!(tuesday_tasks[0].completed_at, None);
        let heatmap = database
            .get_routine_heatmap(routine.id, 2026, tuesday)
            .expect("heatmap");
        assert_eq!(heatmap.stats.scheduled_days, 1, "Tuesday only");
        assert_eq!(heatmap.stats.completed_days, 0);

        // Daily -> Wednesday on Tuesday: today's open copy is removed.
        let daily = database
            .create_routine_with_weekdays("Read", monday, &ALL_WEEKDAYS)
            .expect("daily");
        let open_today = database
            .list_day_tasks(tuesday)
            .expect("tuesday")
            .into_iter()
            .find(|task| task.routine_id == Some(daily.id))
            .expect("open occurrence");
        database
            .set_routine_weekdays(daily.id, &[3], tuesday)
            .expect("reschedule daily");
        assert!(database
            .list_day_tasks(tuesday)
            .expect("tuesday after")
            .iter()
            .all(|task| task.id != open_today.id));
        assert!(database
            .list_day_tasks(monday)
            .expect("monday after")
            .iter()
            .all(|task| task.routine_id != Some(daily.id)));
        let wednesday_tasks = database
            .list_day_tasks(day(2026, 12, 16))
            .expect("wednesday");
        assert!(wednesday_tasks
            .iter()
            .any(|task| task.routine_id == Some(daily.id)));
    }

    #[test]
    fn rescheduling_validates_weekdays_and_rejects_archived_routines() {
        let mut database = in_memory_database();
        let monday = day(2026, 12, 14);
        let routine = database.create_routine("Stretch", monday).expect("routine");

        for invalid in [&[][..], &[0][..], &[8][..]] {
            assert!(matches!(
                database.set_routine_weekdays(routine.id, invalid, monday),
                Err(CoreError::Validation(_))
            ));
        }
        assert!(matches!(
            database.set_routine_weekdays(Uuid::now_v7(), &[1], monday),
            Err(CoreError::NotFound { .. })
        ));

        database
            .archive_routine(routine.id, monday)
            .expect("archive");
        assert!(matches!(
            database.set_routine_weekdays(routine.id, &[2], monday),
            Err(CoreError::Validation(_))
        ));
    }

    #[test]
    fn weekday_routine_rejects_empty_or_out_of_range_days() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 14);
        assert!(matches!(
            database.create_routine_with_weekdays("Bad", date, &[]),
            Err(CoreError::Validation(_))
        ));
        assert!(matches!(
            database.create_routine_with_weekdays("Bad", date, &[0]),
            Err(CoreError::Validation(_))
        ));
        assert!(matches!(
            database.create_routine_with_weekdays("Bad", date, &[8]),
            Err(CoreError::Validation(_))
        ));
    }

    #[test]
    fn finite_routine_materializes_only_through_end_date_and_keeps_stats() {
        let mut database = in_memory_database();
        let start = day(2026, 12, 18);
        let end = day(2026, 12, 24);
        let routine = database
            .create_routine_with_schedule("Record a video", start, &ALL_WEEKDAYS, Some(end))
            .expect("finite routine");
        assert_eq!(routine.end_date, Some(end));

        // Complete each of the seven inclusive days.
        let mut last = start;
        for offset in 0..7u64 {
            let date = start
                .checked_add_days(Days::new(offset))
                .expect("date in range");
            let occurrence = database
                .list_day_tasks(date)
                .expect("day tasks")
                .into_iter()
                .find(|task| task.routine_id == Some(routine.id))
                .expect("occurrence");
            database.toggle_task(occurrence.id).expect("complete");
            last = date;
        }
        assert_eq!(last, end);

        // The day after the end date creates nothing new.
        let after = day(2026, 12, 25);
        assert_eq!(database.materialize_routine_tasks(after).expect("noop"), 0);
        assert!(database.list_tasks(after).expect("after").is_empty());

        let heatmap = database
            .get_routine_heatmap(routine.id, 2026, after)
            .expect("heatmap");
        assert_eq!(heatmap.stats.scheduled_days, 7);
        assert_eq!(heatmap.stats.completed_days, 7);
        assert_eq!(heatmap.stats.consistency_percent, 100);
        assert_eq!(
            heatmap.stats.current_streak, 0,
            "ended routines have no current streak"
        );
        assert_eq!(heatmap.stats.best_streak, 7);
        let dec24 = heatmap
            .days
            .iter()
            .find(|day| day.date == end)
            .expect("Dec 24");
        assert!(dec24.scheduled && dec24.completed);
        let dec25 = heatmap
            .days
            .iter()
            .find(|day| day.date == after)
            .expect("Dec 25");
        assert!(!dec25.scheduled && !dec25.completed);

        // On the end date itself the routine is still active and keeps its run.
        let on_end = database
            .get_routine_heatmap(routine.id, 2026, end)
            .expect("heatmap on end");
        assert_eq!(on_end.stats.current_streak, 7);
        assert_eq!(on_end.stats.scheduled_days, 7);
    }

    #[test]
    fn finite_routine_respects_weekdays_and_validates_its_window() {
        let mut database = in_memory_database();
        // 2026-12-14 is Monday; Mon/Wed/Fri through Sunday = 3 occurrences.
        let monday = day(2026, 12, 14);
        let sunday = day(2026, 12, 20);
        let routine = database
            .create_routine_with_schedule("Gym", monday, &[1, 3, 5], Some(sunday))
            .expect("finite weekday routine");
        assert_eq!(routine.end_date, Some(sunday));
        assert_eq!(routine.weekdays, vec![1, 3, 5]);
        for date in [monday, day(2026, 12, 16), day(2026, 12, 18)] {
            assert_eq!(database.list_day_tasks(date).expect("scheduled").len(), 1);
        }
        for date in [day(2026, 12, 15), day(2026, 12, 19), day(2026, 12, 20)] {
            assert!(database.list_day_tasks(date).expect("off").is_empty());
        }
        assert_eq!(
            database
                .materialize_routine_tasks(day(2026, 12, 21))
                .expect("after"),
            0
        );
        let heatmap = database
            .get_routine_heatmap(routine.id, 2026, day(2026, 12, 21))
            .expect("heatmap");
        assert_eq!(heatmap.stats.scheduled_days, 3);
        assert_eq!(heatmap.stats.current_streak, 0);

        // End before start is rejected.
        assert!(matches!(
            database.create_routine_with_schedule(
                "Bad",
                monday,
                &ALL_WEEKDAYS,
                Some(day(2026, 12, 13))
            ),
            Err(CoreError::Validation(_))
        ));
        // A window with none of the selected weekdays is rejected.
        assert!(matches!(
            database.create_routine_with_schedule("Bad", monday, &[3], Some(day(2026, 12, 15))),
            Err(CoreError::Validation(_))
        ));
        // Ended routines cannot be rescheduled once today is past their end.
        assert!(matches!(
            database.set_routine_weekdays(routine.id, &[1], day(2026, 12, 21)),
            Err(CoreError::Validation(_))
        ));
    }
}
