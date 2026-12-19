//! Daily note storage: read one day's note and save/clear it with autosave-safe
//! semantics.
//!
//! Design rules:
//! - **One active note per local date.** `day_notes.date` is the primary key.
//! - **Clearing is a soft delete.** A note whose body is empty or only
//!   whitespace is removed from normal reads by setting `deleted_at`, wiping
//!   `body`, and bumping `updated_at`. The tombstone row stays for future sync.
//! - **Saving is an UPSERT.** It inserts a new row or updates the existing one
//!   (reviving a tombstone if the day's note was previously cleared) in a
//!   single transaction. `created_at` survives edits, so a day's note keeps a
//!   stable row identity.
//! - **Bodies are validated in core** (`validate_day_note_body`, 10,000 char
//!   limit) so the desktop app and the future HTTP API enforce the same rule.
//!   Non-empty notes are stored exactly as written (line breaks and leading
//!   spaces preserved).

use chrono::NaiveDate;
use rusqlite::{params, Connection, OptionalExtension, Row};

use crate::domain::DayNote;
use crate::error::CoreError;
use crate::validation::validate_day_note_body;

use super::codec::{
    format_date, format_timestamp, now_utc, parse_stored_date, parse_stored_timestamp,
};
use super::Database;

/// Columns selected whenever a full active `DayNote` is loaded.
const NOTE_COLUMNS: &str = "date, body, created_at, updated_at";

/// Raw SQLite text columns for one `day_notes` row.
struct DayNoteRow {
    date: String,
    body: String,
    created_at: String,
    updated_at: String,
}

impl DayNoteRow {
    fn from_row(row: &Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            date: row.get(0)?,
            body: row.get(1)?,
            created_at: row.get(2)?,
            updated_at: row.get(3)?,
        })
    }

    fn into_note(self) -> Result<DayNote, CoreError> {
        let date = parse_stored_date(&self.date)?;
        let created_at = parse_stored_timestamp(&self.created_at, "created_at")?;
        let updated_at = parse_stored_timestamp(&self.updated_at, "updated_at")?;
        Ok(DayNote {
            date,
            body: self.body,
            created_at,
            updated_at,
        })
    }
}

/// Load the active (not soft-deleted) note for a date, if one exists.
fn find_active_note(conn: &Connection, date: NaiveDate) -> Result<Option<DayNote>, CoreError> {
    let sql =
        format!("SELECT {NOTE_COLUMNS} FROM day_notes WHERE date = ?1 AND deleted_at IS NULL");
    let row = conn
        .query_row(&sql, params![format_date(date)], DayNoteRow::from_row)
        .optional()?;
    row.map(DayNoteRow::into_note).transpose()
}

impl Database {
    /// Fetch the active daily note for `date`, or `None` when the day has no
    /// note (never written, or previously cleared).
    pub fn get_day_note(&self, date: NaiveDate) -> Result<Option<DayNote>, CoreError> {
        find_active_note(&self.conn, date)
    }

    /// All active daily notes whose date falls in `year`, ordered by date.
    /// Used by year-overview exports (M3.8).
    pub fn list_year_notes(&self, year: i32) -> Result<Vec<DayNote>, CoreError> {
        if !(1..=9999).contains(&year) {
            return Err(CoreError::Validation(format!(
                "Year {year} is outside the supported range 1-9999."
            )));
        }
        let start = format!("{year:04}-01-01");
        let end = format!("{year:04}-12-31");
        let sql = format!(
            "SELECT {NOTE_COLUMNS}
             FROM day_notes
             WHERE date >= ?1 AND date <= ?2 AND deleted_at IS NULL
             ORDER BY date ASC"
        );
        let mut statement = self.conn.prepare(&sql)?;
        let rows = statement.query_map(params![start, end], DayNoteRow::from_row)?;
        let mut notes = Vec::new();
        for row in rows {
            notes.push(row?.into_note()?);
        }
        Ok(notes)
    }

    /// Save a daily note for `date`, returning the stored note.
    ///
    /// - Empty or whitespace-only `body` **clears** the day's note, wipes its
    ///   text, soft-deletes the row, and returns `Ok(None)`.
    /// - Any other body is stored exactly as written and returned. Saving over
    ///   an existing note updates `body`/`updated_at` and keeps `created_at`;
    ///   saving after a clear revives the same row.
    /// - Bodies longer than `DAY_NOTE_MAX_CHARS` (10,000 characters) fail with
    ///   `CoreError::Validation` before the database is touched.
    ///
    /// Both the clear and the upsert run in a transaction so a failure cannot
    /// leave a half-updated note.
    pub fn save_day_note(
        &mut self,
        date: NaiveDate,
        body: &str,
    ) -> Result<Option<DayNote>, CoreError> {
        let body = validate_day_note_body(body)?;
        let date_text = format_date(date);

        if body.trim().is_empty() {
            let tx = self.conn.transaction()?;
            let now_text = format_timestamp(now_utc());

            // Clearing a never-saved day affects zero rows and is a harmless
            // no-op. Existing notes keep a tombstone (for future sync) but the
            // user's text is wiped rather than lingering in the file.
            tx.execute(
                "UPDATE day_notes
                 SET body = '', deleted_at = ?1, updated_at = ?1
                 WHERE date = ?2 AND deleted_at IS NULL",
                params![now_text, date_text],
            )?;
            tx.commit()?;
            return Ok(None);
        }

        let tx = self.conn.transaction()?;
        let now_text = format_timestamp(now_utc());

        // One statement handles both "first note for this day" and "edit /
        // revive an existing row": whichever row ends up stored is returned
        // directly via RETURNING, so there is no read-then-write race.
        let sql = format!(
            "INSERT INTO day_notes (date, body, created_at, updated_at, deleted_at)
             VALUES (?1, ?2, ?3, ?3, NULL)
             ON CONFLICT(date) DO UPDATE SET
                 body = excluded.body,
                 updated_at = excluded.updated_at,
                 deleted_at = NULL
             RETURNING {NOTE_COLUMNS}"
        );
        let row = tx.query_row(
            &sql,
            params![date_text, body, now_text],
            DayNoteRow::from_row,
        )?;
        let note = row.into_note()?;
        tx.commit()?;

        Ok(Some(note))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::validation::DAY_NOTE_MAX_CHARS;
    use std::time::Duration;
    use uuid::Uuid;

    fn in_memory_database() -> Database {
        Database::open_in_memory().expect("open in-memory database")
    }

    fn day(year: i32, month: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(year, month, day).expect("valid test date")
    }

    #[test]
    fn missing_note_returns_none() {
        let database = in_memory_database();
        assert_eq!(
            database.get_day_note(day(2026, 12, 18)).expect("read note"),
            None
        );
    }

    #[test]
    fn saving_creates_a_note_with_consistent_timestamps() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);

        let saved = database
            .save_day_note(date, "Steady beats perfect.")
            .expect("save note")
            .expect("a non-empty body returns a note");

        assert_eq!(saved.date, date);
        assert_eq!(saved.body, "Steady beats perfect.");
        assert_eq!(saved.created_at, saved.updated_at);
        assert_eq!(
            database.get_day_note(date).expect("read note"),
            Some(saved),
            "what save returns must equal what a later read returns"
        );
    }

    #[test]
    fn non_empty_notes_preserve_formatting_and_unicode() {
        let mut database = in_memory_database();
        let body = "  First line\n\nSecond line — with an em dash ✅  ";

        let saved = database
            .save_day_note(day(2026, 12, 18), body)
            .expect("save note")
            .expect("note is returned");

        assert_eq!(saved.body, body);
    }

    #[test]
    fn editing_updates_body_and_keeps_created_at() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);
        let original = database
            .save_day_note(date, "First draft")
            .expect("save")
            .expect("note");

        // Sleep past a millisecond so updated_at can be compared meaningfully.
        std::thread::sleep(Duration::from_millis(3));
        let edited = database
            .save_day_note(date, "Second draft")
            .expect("edit")
            .expect("note");

        assert_eq!(edited.body, "Second draft");
        assert_eq!(edited.created_at, original.created_at);
        assert!(edited.updated_at > original.updated_at);
        assert_eq!(database.get_day_note(date).expect("read"), Some(edited));
    }

    #[test]
    fn clearing_soft_deletes_the_row_and_wipes_the_text() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);
        database
            .save_day_note(date, "Temporary thought")
            .expect("save");

        let cleared = database.save_day_note(date, "").expect("clear note");
        assert_eq!(cleared, None);
        assert_eq!(database.get_day_note(date).expect("read"), None);

        // The tombstone row survives for future sync, but the text is gone.
        let (body, deleted_at): (String, Option<String>) = database
            .connection()
            .query_row(
                "SELECT body, deleted_at FROM day_notes WHERE date = ?1",
                params![format_date(date)],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .expect("read tombstone");
        assert_eq!(body, "");
        assert!(deleted_at.is_some());

        // Clearing again is an idempotent no-op.
        assert_eq!(database.save_day_note(date, "").expect("clear again"), None);
    }

    #[test]
    fn whitespace_only_bodies_clear_the_note() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);
        database.save_day_note(date, "Real note").expect("save");

        assert_eq!(
            database.save_day_note(date, "  \n\t  ").expect("clear"),
            None
        );
        assert_eq!(database.get_day_note(date).expect("read"), None);
    }

    #[test]
    fn clearing_a_day_without_a_note_is_a_noop() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);

        assert_eq!(database.save_day_note(date, "   ").expect("clear"), None);

        let row_count: i64 = database
            .connection()
            .query_row("SELECT COUNT(*) FROM day_notes", [], |row| row.get(0))
            .expect("count rows");
        assert_eq!(row_count, 0, "clearing nothing must not create a tombstone");
    }

    #[test]
    fn saving_after_a_clear_revives_the_same_row() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);
        let first = database
            .save_day_note(date, "Before")
            .expect("save")
            .expect("note");
        database.save_day_note(date, "").expect("clear");

        std::thread::sleep(Duration::from_millis(3));
        let revived = database
            .save_day_note(date, "After")
            .expect("revive")
            .expect("note");

        assert_eq!(revived.date, date);
        assert_eq!(revived.body, "After");
        assert_eq!(revived.created_at, first.created_at);
        assert!(revived.updated_at > first.updated_at);

        let row_count: i64 = database
            .connection()
            .query_row("SELECT COUNT(*) FROM day_notes", [], |row| row.get(0))
            .expect("count rows");
        assert_eq!(
            row_count, 1,
            "one date must never accumulate duplicate rows"
        );
        assert_eq!(database.get_day_note(date).expect("read"), Some(revived));
    }

    #[test]
    fn notes_are_scoped_by_local_date() {
        let mut database = in_memory_database();
        let dec_17 = day(2026, 12, 17);
        let dec_18 = day(2026, 12, 18);

        database
            .save_day_note(dec_17, "Yesterday")
            .expect("save 17");
        database.save_day_note(dec_18, "Today").expect("save 18");

        assert_eq!(
            database
                .get_day_note(dec_17)
                .expect("read 17")
                .map(|note| note.body),
            Some("Yesterday".to_owned())
        );
        assert_eq!(
            database
                .get_day_note(dec_18)
                .expect("read 18")
                .map(|note| note.body),
            Some("Today".to_owned())
        );

        database.save_day_note(dec_17, "").expect("clear 17");
        assert_eq!(database.get_day_note(dec_17).expect("read 17"), None);
        assert!(database.get_day_note(dec_18).expect("read 18").is_some());
    }

    #[test]
    fn overlong_notes_are_rejected_without_changing_the_existing_note() {
        let mut database = in_memory_database();
        let date = day(2026, 12, 18);
        database.save_day_note(date, "Keep me").expect("save");

        let at_limit = "a".repeat(DAY_NOTE_MAX_CHARS);
        let saved = database
            .save_day_note(date, &at_limit)
            .expect("10,000 chars is allowed")
            .expect("note");
        assert_eq!(saved.body.chars().count(), DAY_NOTE_MAX_CHARS);

        let too_long = "a".repeat(DAY_NOTE_MAX_CHARS + 1);
        let error = database
            .save_day_note(date, &too_long)
            .expect_err("10,001 chars must fail");
        assert!(matches!(error, CoreError::Validation(_)));

        // A rejected save must not modify what was already stored.
        assert_eq!(
            database
                .get_day_note(date)
                .expect("read")
                .map(|note| note.body),
            Some(at_limit)
        );
    }

    #[test]
    fn notes_persist_across_closing_and_reopening_a_database_file() {
        let path = std::env::temp_dir().join(format!(
            "tabular-core-note-persistence-{}.db",
            Uuid::now_v7()
        ));
        let date = day(2026, 12, 18);

        {
            let mut database = Database::open(&path).expect("open file database");
            database
                .save_day_note(date, "Survives restart")
                .expect("save note");
        }

        {
            let reopened = Database::open(&path).expect("reopen file database");
            let note = reopened
                .get_day_note(date)
                .expect("read note")
                .expect("note exists");
            assert_eq!(note.body, "Survives restart");
        }

        // Windows may briefly hold the file after closing; removal is best-effort.
        let _ = std::fs::remove_file(&path);
    }
}
