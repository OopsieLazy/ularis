//! Physical day tag storage (ADR 0015): opaque unique IDs mapped to a day.
//!
//! All tag CRUD lives here so desktop/server keep identical validation, UUIDv7
//! IDs, UTC timestamp rules, and tombstone behavior. Labels are optional
//! printable names; `assigned_date` is the calendar day opened when the tag is
//! scanned (or `None` when unassigned). Deletes are soft for sync.

use chrono::NaiveDate;
use rusqlite::{params, Connection, OptionalExtension, Row};
use uuid::Uuid;

use crate::domain::DayTag;
use crate::error::CoreError;
use crate::validation::validate_day_tag_label;

use super::codec::{
    format_date, format_timestamp, now_utc, parse_stored_date, parse_stored_timestamp,
};
use super::Database;

const TAG_COLUMNS: &str = "id, label, assigned_date, created_at, updated_at, deleted_at";

struct TagRow {
    id: String,
    label: String,
    assigned_date: Option<String>,
    created_at: String,
    updated_at: String,
    deleted_at: Option<String>,
}

impl TagRow {
    fn from_row(row: &Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            id: row.get(0)?,
            label: row.get(1)?,
            assigned_date: row.get(2)?,
            created_at: row.get(3)?,
            updated_at: row.get(4)?,
            deleted_at: row.get(5)?,
        })
    }

    fn into_tag(self) -> Result<DayTag, CoreError> {
        let id = Uuid::parse_str(&self.id)
            .map_err(|_| CoreError::CorruptData(format!("invalid day tag id '{}'", self.id)))?;
        Ok(DayTag {
            id,
            label: self.label,
            assigned_date: self
                .assigned_date
                .as_deref()
                .map(parse_stored_date)
                .transpose()?,
            created_at: parse_stored_timestamp(&self.created_at, "created_at")?,
            updated_at: parse_stored_timestamp(&self.updated_at, "updated_at")?,
            deleted_at: self
                .deleted_at
                .as_deref()
                .map(|value| parse_stored_timestamp(value, "deleted_at"))
                .transpose()?,
        })
    }
}

fn tag_not_found(id: Uuid) -> CoreError {
    CoreError::NotFound {
        entity: "day tag",
        id: id.to_string(),
    }
}

fn load_active_tag(conn: &Connection, id: Uuid) -> Result<Option<DayTag>, CoreError> {
    let sql = format!("SELECT {TAG_COLUMNS} FROM day_tags WHERE id = ?1 AND deleted_at IS NULL");
    let row = conn
        .query_row(&sql, params![id.to_string()], TagRow::from_row)
        .optional()?;
    row.map(TagRow::into_tag).transpose()
}

impl Database {
    /// Register a new physical tag with a fresh opaque UUIDv7 ID. Labels are
    /// trimmed/validated (0–80 chars); an optional day can be assigned now.
    pub fn create_day_tag(
        &mut self,
        label: &str,
        assigned_date: Option<NaiveDate>,
    ) -> Result<DayTag, CoreError> {
        let label = validate_day_tag_label(label)?;
        let id = Uuid::now_v7();
        let now = now_utc();
        let tag = DayTag {
            id,
            label,
            assigned_date,
            created_at: now,
            updated_at: now,
            deleted_at: None,
        };
        self.conn.execute(
            "INSERT INTO day_tags (id, label, assigned_date, created_at, updated_at, deleted_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                tag.id.to_string(),
                tag.label,
                tag.assigned_date.map(format_date),
                format_timestamp(tag.created_at),
                format_timestamp(tag.updated_at),
                Option::<String>::None,
            ],
        )?;
        Ok(tag)
    }

    /// List active physical tags for provisioning/assignment UI.
    pub fn list_day_tags(&self) -> Result<Vec<DayTag>, CoreError> {
        let sql = format!(
            "SELECT {TAG_COLUMNS} FROM day_tags
             WHERE deleted_at IS NULL
             ORDER BY label COLLATE NOCASE ASC, created_at ASC, id ASC"
        );
        let mut statement = self.conn.prepare(&sql)?;
        let mut rows = statement.query([])?;
        let mut tags = Vec::new();
        while let Some(row) = rows.next()? {
            tags.push(TagRow::from_row(row)?.into_tag()?);
        }
        Ok(tags)
    }

    /// Look up an active tag by opaque ID (used when QR/NFC scan opens the app).
    pub fn get_day_tag(&self, id: Uuid) -> Result<Option<DayTag>, CoreError> {
        load_active_tag(&self.conn, id)
    }

    /// Rename and/or reassign an active tag. `label: None` keeps the current
    /// label; `assigned_date: Some(None)` clears its day, `Some(Some(date))`
    /// assigns a day, and `None` keeps the current assignment.
    pub fn update_day_tag(
        &mut self,
        id: Uuid,
        label: Option<&str>,
        assigned_date: Option<Option<NaiveDate>>,
    ) -> Result<DayTag, CoreError> {
        let existing = load_active_tag(&self.conn, id)?.ok_or_else(|| tag_not_found(id))?;
        let next_label = match label {
            Some(raw) => validate_day_tag_label(raw)?,
            None => existing.label,
        };
        let next_date = assigned_date.unwrap_or(existing.assigned_date);
        let now = now_utc();
        let tag = DayTag {
            id,
            label: next_label,
            assigned_date: next_date,
            created_at: existing.created_at,
            updated_at: now,
            deleted_at: None,
        };
        self.conn.execute(
            "UPDATE day_tags
             SET label = ?1, assigned_date = ?2, updated_at = ?3
             WHERE id = ?4 AND deleted_at IS NULL",
            params![
                tag.label,
                tag.assigned_date.map(format_date),
                format_timestamp(tag.updated_at),
                tag.id.to_string(),
            ],
        )?;
        Ok(tag)
    }

    /// Retire a physical tag (soft delete so sync propagates the removal).
    pub fn delete_day_tag(&mut self, id: Uuid) -> Result<(), CoreError> {
        load_active_tag(&self.conn, id)?.ok_or_else(|| tag_not_found(id))?;
        let now = now_utc();
        self.conn.execute(
            "UPDATE day_tags
             SET deleted_at = ?1, updated_at = ?2
             WHERE id = ?3 AND deleted_at IS NULL",
            params![format_timestamp(now), format_timestamp(now), id.to_string(),],
        )?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(y: i32, m: u32, d: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, d).expect("valid date")
    }

    #[test]
    fn tag_create_assign_resolve_rename_and_soft_delete() {
        let mut db = Database::open_in_memory().expect("memory db");
        let created = db.create_day_tag("  Week 1  ", None).expect("create tag");
        assert_eq!(created.label, "Week 1");
        assert_eq!(created.assigned_date, None);
        assert_eq!(
            db.get_day_tag(created.id).expect("get").expect("tag").id,
            created.id
        );

        let assigned = db
            .update_day_tag(created.id, None, Some(Some(day(2026, 12, 20))))
            .expect("assign");
        assert_eq!(assigned.assigned_date, Some(day(2026, 12, 20)));
        assert_eq!(assigned.label, "Week 1");
        assert!(assigned.updated_at >= assigned.created_at);

        let renamed = db
            .update_day_tag(created.id, Some("Sunday"), None)
            .expect("rename");
        assert_eq!(renamed.label, "Sunday");
        assert_eq!(renamed.assigned_date, Some(day(2026, 12, 20)));
        assert_eq!(db.list_day_tags().expect("list").len(), 1);

        let cleared = db
            .update_day_tag(created.id, None, Some(None))
            .expect("unassign");
        assert_eq!(cleared.assigned_date, None);

        db.delete_day_tag(created.id).expect("delete");
        assert!(db.get_day_tag(created.id).expect("get deleted").is_none());
        assert!(db.list_day_tags().expect("list deleted").is_empty());
        assert!(matches!(
            db.update_day_tag(created.id, Some("x"), None),
            Err(CoreError::NotFound { .. })
        ));
    }

    #[test]
    fn tag_label_validation_and_unknown_id() {
        let mut db = Database::open_in_memory().expect("memory db");
        assert!(db.create_day_tag(&"x".repeat(81), None).is_err());
        assert!(db.create_day_tag("bad\nlabel", None).is_err());
        let missing = Uuid::now_v7();
        assert!(db.get_day_tag(missing).expect("get").is_none());
        assert!(db.delete_day_tag(missing).is_err());
    }
}
