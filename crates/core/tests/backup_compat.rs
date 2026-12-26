//! Backup/sync schema compatibility fixture tests.
//!
//! `fixtures/backup-v4.json`, `fixtures/backup-v5.json`, and
//! `fixtures/backup-v6.json` are checked-in snapshots in the portable backup
//! format used by manual JSON backups, automatic rolling backups, and
//! `/api/v1/sync`. When `SYNC_SCHEMA_VERSION` changes, follow
//! `docs/backup-compatibility.md`: keep old fixtures and add an explicit
//! conversion/upgrade test instead of silently dropping backups.

use chrono::NaiveDate;
use ularis_core::{Database, SyncSnapshot, SYNC_SCHEMA_VERSION};

const V4_FIXTURE: &str = include_str!("fixtures/backup-v4.json");
const V5_FIXTURE: &str = include_str!("fixtures/backup-v5.json");
const V6_FIXTURE: &str = include_str!("fixtures/backup-v6.json");

fn day(year: i32, month: u32, day: u32) -> NaiveDate {
    NaiveDate::from_ymd_opt(year, month, day).expect("valid fixture date")
}

#[test]
fn v4_backup_fixture_upgrades_and_restores_exactly() {
    let fixture: SyncSnapshot =
        serde_json::from_str(V4_FIXTURE).expect("fixture must be valid SyncSnapshot JSON");
    assert_eq!(fixture.schema_version, 4);
    assert_eq!(
        SYNC_SCHEMA_VERSION, 6,
        "SYNC_SCHEMA_VERSION changed: add explicit old-backup conversion/upgrade coverage and update the compatibility policy first"
    );

    // v4 predates waitingOn and routine end dates: every task gains an empty
    // waiting-on field and every routine stays ongoing.
    let mut expected = fixture.clone();
    expected.schema_version = 6;
    for task in &mut expected.tasks {
        task.waiting_on = String::new();
    }
    for routine in &mut expected.routines {
        routine.end_date = None;
    }
    let expected = expected.sorted();

    let mut database = Database::open_in_memory().expect("open in-memory database");
    let restored = database
        .restore_sync_snapshot(&fixture)
        .expect("restore v4 fixture");
    assert_eq!(restored, expected);
    assert_eq!(restored.schema_version, SYNC_SCHEMA_VERSION);
    assert!(restored.tasks.iter().all(|task| task.waiting_on.is_empty()));
    assert!(restored
        .routines
        .iter()
        .all(|routine| routine.end_date.is_none()));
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
    assert_eq!(tasks[0].waiting_on, "");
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
fn v5_backup_fixture_upgrades_and_restores_exactly() {
    let fixture: SyncSnapshot =
        serde_json::from_str(V5_FIXTURE).expect("fixture must be valid SyncSnapshot JSON");
    assert_eq!(fixture.schema_version, 5);

    // v5 already has waitingOn but predates routine end dates.
    let mut expected = fixture.clone();
    expected.schema_version = SYNC_SCHEMA_VERSION;
    for routine in &mut expected.routines {
        routine.end_date = None;
    }
    let expected = expected.sorted();

    let mut database = Database::open_in_memory().expect("open in-memory database");
    let restored = database
        .restore_sync_snapshot(&fixture)
        .expect("restore v5 fixture");
    assert_eq!(restored, expected);
    assert_eq!(restored.schema_version, 6);
    assert!(restored
        .routines
        .iter()
        .all(|routine| routine.end_date.is_none()));
    assert_eq!(
        database.export_sync_snapshot().expect("export restored"),
        expected
    );

    let tasks = database
        .list_tasks(day(2026, 12, 20))
        .expect("list fixture day");
    assert_eq!(tasks.len(), 1);
    assert_eq!(tasks[0].waiting_on, "Alex");
    assert!(tasks[0].completed_at.is_some());
    assert_eq!(
        database
            .list_tasks(day(2026, 12, 21))
            .expect("list routine day")
            .first()
            .expect("routine occurrence")
            .waiting_on,
        ""
    );
}

#[test]
fn v6_backup_fixture_parses_and_restores_exactly() {
    let fixture: SyncSnapshot =
        serde_json::from_str(V6_FIXTURE).expect("fixture must be valid SyncSnapshot JSON");
    assert_eq!(fixture.schema_version, SYNC_SCHEMA_VERSION);
    assert_eq!(fixture.schema_version, 6);

    let expected = fixture.clone().sorted();
    let mut database = Database::open_in_memory().expect("open in-memory database");
    let restored = database
        .restore_sync_snapshot(&fixture)
        .expect("restore v6 fixture");
    assert_eq!(restored, expected);
    assert_eq!(
        database.export_sync_snapshot().expect("export restored"),
        expected
    );

    let routines = database.list_routines().expect("routines");
    let active = routines
        .iter()
        .find(|routine| routine.title == "Fixture routine")
        .expect("active routine");
    assert_eq!(active.end_date, Some(day(2026, 12, 21)));
    assert_eq!(active.weekdays, vec![1, 3, 5]);
    assert_eq!(
        database
            .list_day_tasks(day(2026, 12, 21))
            .expect("finite routine day")
            .len(),
        1
    );
    assert!(database
        .list_day_tasks(day(2026, 12, 22))
        .expect("after routine end")
        .is_empty());
    assert_eq!(
        database
            .list_tasks(day(2026, 12, 20))
            .expect("list fixture day")[0]
            .waiting_on,
        "Alex"
    );
}

#[test]
fn v6_fixture_covers_active_and_tombstone_rows_for_every_table() {
    let fixture: SyncSnapshot =
        serde_json::from_str(V6_FIXTURE).expect("fixture must be valid SyncSnapshot JSON");

    assert!(fixture.tasks.iter().any(|row| row.deleted_at.is_none()));
    assert!(fixture.tasks.iter().any(|row| row.deleted_at.is_some()));
    assert!(fixture.tasks.iter().any(|row| row.routine_id.is_some()));
    assert!(fixture.tasks.iter().any(|row| !row.waiting_on.is_empty()));
    assert!(fixture
        .tasks
        .iter()
        .any(|row| row.deleted_at.is_some() && !row.waiting_on.is_empty()));
    assert!(fixture.notes.iter().any(|row| row.deleted_at.is_none()));
    assert!(fixture.notes.iter().any(|row| row.deleted_at.is_some()));
    assert!(fixture.routines.iter().any(|row| row.deleted_at.is_none()));
    assert!(fixture.routines.iter().any(|row| row.deleted_at.is_some()));
    assert!(fixture.routines.iter().any(|row| row.end_date.is_some()));
    assert!(fixture.day_tags.iter().any(|row| row.deleted_at.is_none()));
    assert!(fixture.day_tags.iter().any(|row| row.deleted_at.is_some()));
}

#[test]
fn merge_accepts_v4_and_v5_and_rejects_unsupported_versions_atomically() {
    let mut database = Database::open_in_memory().expect("open in-memory database");
    let existing = database
        .create_task("Local task", "keep", day(2026, 12, 20))
        .expect("create task");

    let v4: SyncSnapshot =
        serde_json::from_str(V4_FIXTURE).expect("fixture must be valid SyncSnapshot JSON");
    let merged = database
        .merge_sync_snapshot(&v4)
        .expect("merge v4 snapshot");
    assert_eq!(merged.schema_version, SYNC_SCHEMA_VERSION);
    assert!(merged.tasks.iter().all(|task| task.waiting_on.is_empty()));
    assert!(merged
        .routines
        .iter()
        .all(|routine| routine.end_date.is_none()));
    // Union kept the local row and added the fixture rows.
    assert!(merged.tasks.iter().any(|task| task.id == existing.id));
    assert!(merged
        .tasks
        .iter()
        .any(|task| task.title == "Backup fixture task"));

    let v5: SyncSnapshot =
        serde_json::from_str(V5_FIXTURE).expect("fixture must be valid SyncSnapshot JSON");
    let merged_v5 = database
        .merge_sync_snapshot(&v5)
        .expect("merge v5 snapshot");
    assert_eq!(merged_v5.schema_version, SYNC_SCHEMA_VERSION);
    assert!(merged_v5
        .routines
        .iter()
        .all(|routine| routine.end_date.is_none()));

    let before = database.export_sync_snapshot().expect("before invalid");
    let mut too_old = v4.clone();
    too_old.schema_version = 3;
    let error = database
        .merge_sync_snapshot(&too_old)
        .expect_err("v3 must be rejected");
    assert!(matches!(error, ularis_core::CoreError::Validation(_)));
    let mut too_new = v4.clone();
    too_new.schema_version = SYNC_SCHEMA_VERSION + 1;
    assert!(database.merge_sync_snapshot(&too_new).is_err());
    assert_eq!(
        database.export_sync_snapshot().expect("after invalid"),
        before
    );
}
