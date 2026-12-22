//! Backup/sync schema compatibility fixture test.
//!
//! `fixtures/backup-v4.json` is a checked-in snapshot in the portable backup
//! format used by manual JSON backups, automatic rolling backups, and
//! `/api/v1/sync`. When `SYNC_SCHEMA_VERSION` changes, follow
//! `docs/backup-compatibility.md`: keep this fixture and add an explicit
//! conversion/upgrade test instead of silently dropping old backups.

use chrono::NaiveDate;
use ularis_core::{Database, SyncSnapshot, SYNC_SCHEMA_VERSION};

const V4_FIXTURE: &str = include_str!("fixtures/backup-v4.json");

fn day(year: i32, month: u32, day: u32) -> NaiveDate {
    NaiveDate::from_ymd_opt(year, month, day).expect("valid fixture date")
}

#[test]
fn v4_backup_fixture_parses_and_restores_exactly() {
    let fixture: SyncSnapshot =
        serde_json::from_str(V4_FIXTURE).expect("fixture must be valid SyncSnapshot JSON");
    assert_eq!(fixture.schema_version, 4);

    // When this fails after a schema bump, do not just update the number:
    // add a v4 -> vN conversion path and test it per docs/backup-compatibility.md.
    assert_eq!(
        SYNC_SCHEMA_VERSION, 4,
        "SYNC_SCHEMA_VERSION changed: add explicit old-backup conversion/upgrade coverage and update the compatibility policy first"
    );

    let expected = fixture.clone().sorted();
    let mut database = Database::open_in_memory().expect("open in-memory database");
    let restored = database
        .restore_sync_snapshot(&fixture)
        .expect("restore v4 fixture");
    assert_eq!(restored, expected);
    assert_eq!(
        database.export_sync_snapshot().expect("export restored"),
        expected
    );

    // Active rows are queryable through normal repository methods.
    let tasks = database
        .list_tasks(day(2026, 12, 20))
        .expect("list fixture day");
    assert_eq!(tasks.len(), 1);
    assert_eq!(tasks[0].title, "Backup fixture task");
    assert_eq!(tasks[0].notes, "Line one\nLine two");
    assert!(tasks[0].completed_at.is_some());
    assert_eq!(
        database
            .list_tasks(day(2026, 12, 19))
            .expect("deleted day")
            .len(),
        0
    );
    assert_eq!(
        database
            .get_day_note(day(2026, 12, 20))
            .expect("get active note")
            .expect("active note exists")
            .body,
        "Fixture daily note\nwith two lines"
    );
    assert!(database
        .get_day_note(day(2026, 12, 18))
        .expect("get deleted note")
        .is_none());
}

#[test]
fn v4_fixture_covers_active_and_tombstone_rows_for_every_table() {
    let fixture: SyncSnapshot =
        serde_json::from_str(V4_FIXTURE).expect("fixture must be valid SyncSnapshot JSON");

    assert!(fixture.tasks.iter().any(|row| row.deleted_at.is_none()));
    assert!(fixture.tasks.iter().any(|row| row.deleted_at.is_some()));
    assert!(fixture.tasks.iter().any(|row| row.routine_id.is_some()));
    assert!(fixture.notes.iter().any(|row| row.deleted_at.is_none()));
    assert!(fixture.notes.iter().any(|row| row.deleted_at.is_some()));
    assert!(fixture.routines.iter().any(|row| row.deleted_at.is_none()));
    assert!(fixture.day_tags.iter().any(|row| row.deleted_at.is_none()));
    assert!(fixture.day_tags.iter().any(|row| row.deleted_at.is_some()));
}
