//! Year-export snapshot: combines active tasks and daily notes for one year in
//! chronological order. Shared by desktop IPC and the hosted HTTP API (M3.8).

use super::Database;
use crate::domain::YearExport;
use crate::error::CoreError;

impl Database {
    /// Active tasks and daily notes for `year` (Jan 1 → Dec 31), each ordered
    /// chronologically. Soft-deleted tasks/notes are omitted, matching the
    /// rest of the app. Read-only and side-effect free (does not materialize
    /// routine occurrences for unopened days).
    pub fn get_year_export(&self, year: i32) -> Result<YearExport, CoreError> {
        if !(1..=9999).contains(&year) {
            return Err(CoreError::Validation(format!(
                "Year {year} is outside the supported range 1-9999."
            )));
        }
        Ok(YearExport {
            year,
            tasks: self.list_year_tasks(year)?,
            notes: self.list_year_notes(year)?,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDate;

    fn day(year: i32, month: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(year, month, day).expect("valid date")
    }

    #[test]
    fn year_export_collects_active_tasks_and_notes_in_chronological_order() {
        let mut db = Database::open_in_memory().expect("open memory db");
        let dec17 = day(2026, 12, 17);
        let dec18 = day(2026, 12, 18);
        let next_year = day(2027, 1, 1);

        let a = db.create_task("A", "note a", dec18).expect("task a");
        let b = db.create_task("B", "", dec17).expect("task b");
        let _other = db.create_task("Next year", "", next_year).expect("task");
        let gone = db.create_task("Gone", "", dec18).expect("task gone");
        db.toggle_task(a.id).expect("complete a");
        db.delete_task(gone.id).expect("delete gone");

        db.save_day_note(dec18, "Today note").expect("save note");
        db.save_day_note(dec17, "  ").expect("clear note");
        db.save_day_note(next_year, "Next year note")
            .expect("next note");

        let snapshot = db.get_year_export(2026).expect("year export");
        assert_eq!(snapshot.year, 2026);
        assert_eq!(
            snapshot.tasks.iter().map(|t| t.id).collect::<Vec<_>>(),
            vec![b.id, a.id],
            "ordered by date then creation"
        );
        assert!(snapshot.tasks[1].completed_at.is_some());
        assert_eq!(snapshot.notes.len(), 1);
        assert_eq!(snapshot.notes[0].date, dec18);
        assert_eq!(snapshot.notes[0].body, "Today note");

        assert!(db.list_year_tasks(2026).expect("tasks").len() == 2);
        assert!(db.list_year_notes(2026).expect("notes").len() == 1);
        assert!(db.get_year_export(0).is_err());
    }

    #[test]
    fn year_export_rejects_corrupt_stored_dates() {
        let mut db = Database::open_in_memory().expect("open memory db");
        let task = db
            .create_task("Corrupt", "", day(2026, 12, 18))
            .expect("task");
        db.connection()
            .execute(
                "UPDATE tasks SET task_date = '2026-02-30' WHERE id = ?1",
                rusqlite::params![task.id.to_string()],
            )
            .expect("inject corrupt date");
        let error = db.get_year_export(2026).expect_err("must fail");
        assert!(matches!(error, CoreError::CorruptData(_)));
    }
}
