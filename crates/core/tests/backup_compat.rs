//! Backup/sync schema compatibility fixture tests.
//!
//! `fixtures/backup-v4.json` .. `backup-v7.json` are checked-in snapshots in
//! the portable backup format used by manual JSON backups, automatic rolling
//! backups, and `/api/v1/sync`. When `SYNC_SCHEMA_VERSION` changes, follow
//! `docs/backup-compatibility.md`: keep old fixtures and add an explicit
//! conversion/upgrade test instead of silently dropping backups.

use chrono::NaiveDate;
use ularis_core::{Database, SyncSnapshot, SYNC_SCHEMA_VERSION};

const V4_FIXTURE: &str = include_str!("fixtures/backup-v4.json");
const V5_FIXTURE: &str = include_str!("fixtures/backup-v5.json");
const V6_FIXTURE: &str = include_str!("fixtures/backup-v6.json");
const V7_FIXTURE: &str = include_str!("fixtures/backup-v7.json");

fn day(year: i32, month: u32, day: u32) -> NaiveDate {
    NaiveDate::from_ymd_opt(year, month, day).expect("valid fixture date")
}

fn clear_project_task_fields(snapshot: &mut SyncSnapshot) {
    for task in &mut snapshot.tasks {
        task.project_id = None;
        task.parent_task_id = None;
        task.end_date = None;
        task.is_milestone = false;
    }
    snapshot.projects.clear();
    snapshot.project_dependencies.clear();
}

#[test]
fn v4_backup_fixture_upgrades_and_restores_exactly() {
    let fixture: SyncSnapshot =
        serde_json::from_str(V4_FIXTURE).expect("fixture must be valid SyncSnapshot JSON");
    assert_eq!(fixture.schema_version, 4);
    assert_eq!(
        SYNC_SCHEMA_VERSION, 7,
        "SYNC_SCHEMA_VERSION changed: add explicit old-backup conversion/upgrade coverage and update the compatibility policy first"
    );

    let mut expected = fixture.clone();
    expected.schema_version = 7;
    for task in &mut expected.tasks {
        task.waiting_on = String::new();
    }
    for routine in &mut expected.routines {
        routine.end_date = None;
    }
    clear_project_task_fields(&mut expected);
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
    assert!(restored.projects.is_empty());
    assert_eq!(
        database.export_sync_snapshot().expect("export restored"),
        expected
    );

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

    let mut expected = fixture.clone();
    expected.schema_version = SYNC_SCHEMA_VERSION;
    for routine in &mut expected.routines {
        routine.end_date = None;
    }
    clear_project_task_fields(&mut expected);
    let expected = expected.sorted();

    let mut database = Database::open_in_memory().expect("open in-memory database");
    let restored = database
        .restore_sync_snapshot(&fixture)
        .expect("restore v5 fixture");
    assert_eq!(restored, expected);
    assert_eq!(restored.schema_version, 7);
    assert_eq!(
        database.export_sync_snapshot().expect("export restored"),
        expected
    );
    let tasks = database
        .list_tasks(day(2026, 12, 20))
        .expect("list fixture day");
    assert_eq!(tasks[0].waiting_on, "Alex");
}

#[test]
fn v6_backup_fixture_upgrades_and_restores_exactly() {
    let fixture: SyncSnapshot =
        serde_json::from_str(V6_FIXTURE).expect("fixture must be valid SyncSnapshot JSON");
    assert_eq!(fixture.schema_version, 6);

    let mut expected = fixture.clone();
    expected.schema_version = SYNC_SCHEMA_VERSION;
    clear_project_task_fields(&mut expected);
    let expected = expected.sorted();
    assert_eq!(
        expected
            .routines
            .iter()
            .find(|routine| routine.title == "Fixture routine")
            .expect("fixture routine")
            .end_date,
        Some(day(2026, 12, 21))
    );

    let mut database = Database::open_in_memory().expect("open in-memory database");
    let restored = database
        .restore_sync_snapshot(&fixture)
        .expect("restore v6 fixture");
    assert_eq!(restored, expected);
    assert_eq!(restored.schema_version, 7);
    assert!(restored.projects.is_empty());
    assert!(restored.tasks.iter().all(|task| task.project_id.is_none()));
    assert_eq!(
        database.export_sync_snapshot().expect("export restored"),
        expected
    );
    assert_eq!(
        database
            .list_day_tasks(day(2026, 12, 21))
            .expect("finite routine day")
            .len(),
        1
    );
}

#[test]
fn v7_backup_fixture_parses_and_restores_exactly() {
    let fixture: SyncSnapshot =
        serde_json::from_str(V7_FIXTURE).expect("fixture must be valid SyncSnapshot JSON");
    assert_eq!(fixture.schema_version, SYNC_SCHEMA_VERSION);
    assert_eq!(fixture.schema_version, 7);
    assert_eq!(fixture.projects.len(), 2);
    assert_eq!(fixture.project_dependencies.len(), 2);

    let expected = fixture.clone().sorted();
    let mut database = Database::open_in_memory().expect("open in-memory database");
    let restored = database
        .restore_sync_snapshot(&fixture)
        .expect("restore v7 fixture");
    assert_eq!(restored, expected);
    assert_eq!(
        database.export_sync_snapshot().expect("export restored"),
        expected
    );

    let summaries = database.list_projects().expect("projects");
    let summary = summaries
        .iter()
        .find(|summary| summary.project.title == "Fixture project")
        .expect("active project");
    assert_eq!(summary.task_count, 2, "top-level task + milestone");
    assert_eq!(summary.start_date, Some(day(2026, 12, 15)));
    assert_eq!(summary.end_date, Some(day(2026, 12, 20)));
    let detail = database
        .get_project_detail(summary.project.id)
        .expect("detail");
    assert_eq!(detail.tasks.len(), 3);
    assert_eq!(detail.dependencies.len(), 1);
    let milestone = detail
        .tasks
        .iter()
        .find(|task| task.title == "Fixture milestone")
        .expect("milestone");
    assert!(milestone.is_milestone && milestone.end_date.is_none());
    let subtask = detail
        .tasks
        .iter()
        .find(|task| task.title == "Fixture subtask")
        .expect("subtask");
    assert_eq!(subtask.parent_task_id, Some(day_id(401)));
    assert!(subtask.completed_at.is_some());
}

fn day_id(suffix: u64) -> uuid::Uuid {
    uuid::Uuid::parse_str(&format!("0193a5b0-0000-7000-8000-{suffix:012}")).expect("fixture uuid")
}

#[test]
fn v7_fixture_covers_active_and_tombstone_rows_for_every_table() {
    let fixture: SyncSnapshot =
        serde_json::from_str(V7_FIXTURE).expect("fixture must be valid SyncSnapshot JSON");
    assert!(fixture.tasks.iter().any(|row| row.deleted_at.is_none()));
    assert!(fixture.tasks.iter().any(|row| row.deleted_at.is_some()));
    assert!(fixture.tasks.iter().any(|row| row.project_id.is_some()));
    assert!(fixture.tasks.iter().any(|row| row.parent_task_id.is_some()));
    assert!(fixture.tasks.iter().any(|row| row.is_milestone));
    assert!(fixture.tasks.iter().any(|row| row.end_date.is_some()));
    assert!(fixture.notes.iter().any(|row| row.deleted_at.is_none()));
    assert!(fixture.notes.iter().any(|row| row.deleted_at.is_some()));
    assert!(fixture.routines.iter().any(|row| row.deleted_at.is_none()));
    assert!(fixture.routines.iter().any(|row| row.deleted_at.is_some()));
    assert!(fixture.day_tags.iter().any(|row| row.deleted_at.is_none()));
    assert!(fixture.day_tags.iter().any(|row| row.deleted_at.is_some()));
    assert!(fixture.projects.iter().any(|row| row.deleted_at.is_none()));
    assert!(fixture.projects.iter().any(|row| row.deleted_at.is_some()));
    assert!(fixture
        .project_dependencies
        .iter()
        .any(|row| row.deleted_at.is_none()));
    assert!(fixture
        .project_dependencies
        .iter()
        .any(|row| row.deleted_at.is_some()));
}

#[test]
fn merge_accepts_v4_v5_v6_and_rejects_unsupported_versions_atomically() {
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
    assert!(merged.tasks.iter().all(|task| task.project_id.is_none()));
    assert!(merged.projects.is_empty());
    assert!(merged.tasks.iter().any(|task| task.id == existing.id));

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

    let v6: SyncSnapshot =
        serde_json::from_str(V6_FIXTURE).expect("fixture must be valid SyncSnapshot JSON");
    let merged_v6 = database
        .merge_sync_snapshot(&v6)
        .expect("merge v6 snapshot");
    assert_eq!(merged_v6.schema_version, SYNC_SCHEMA_VERSION);
    assert!(merged_v6.projects.is_empty());
    assert!(merged_v6
        .routines
        .iter()
        .any(|routine| routine.end_date == Some(day(2026, 12, 21))));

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

#[test]
fn project_sync_merges_projects_tasks_and_dependencies_with_tombstones() {
    let mut device_a = Database::open_in_memory().expect("device a");
    let mut device_b = Database::open_in_memory().expect("device b");
    let project = device_a.create_project("Sync launch").expect("project");
    let first = device_a
        .create_project_task(
            project.id,
            "Plan",
            day(2026, 12, 20),
            Some(day(2026, 12, 22)),
            false,
            None,
        )
        .expect("first");
    let second = device_a
        .create_project_task(project.id, "Ship", day(2026, 12, 24), None, true, None)
        .expect("second");
    device_a
        .add_project_dependency(project.id, first.id, second.id)
        .expect("dependency");
    let snapshot = device_a.export_sync_snapshot().expect("snapshot");
    device_b.merge_sync_snapshot(&snapshot).expect("merge a->b");

    let detail_b = device_b.get_project_detail(project.id).expect("detail b");
    assert_eq!(detail_b.tasks.len(), 2);
    assert_eq!(detail_b.dependencies.len(), 1);
    assert!(
        detail_b
            .tasks
            .iter()
            .find(|task| task.id == second.id)
            .expect("milestone")
            .is_milestone
    );

    device_b
        .update_project_task(
            first.id,
            "Plan v2",
            day(2026, 12, 21),
            Some(day(2026, 12, 23)),
            false,
        )
        .expect("move first");
    let snapshot_b = device_b.export_sync_snapshot().expect("snapshot b");
    device_a
        .merge_sync_snapshot(&snapshot_b)
        .expect("merge b->a");
    let detail_a = device_a.get_project_detail(project.id).expect("detail a");
    assert_eq!(
        detail_a
            .tasks
            .iter()
            .find(|task| task.id == first.id)
            .expect("first")
            .title,
        "Plan v2"
    );
    // B's date move pushed the milestone forward (Dec 24).
    assert_eq!(
        detail_a
            .tasks
            .iter()
            .find(|task| task.id == second.id)
            .expect("second")
            .task_date,
        day(2026, 12, 24)
    );

    // Two devices adding the same edge with different ids before syncing
    // collapse to one active dependency on merge.
    let mut left = Database::open_in_memory().expect("left");
    let mut right = Database::open_in_memory().expect("right");
    let sync_project = left.create_project("Edge merge").expect("project");
    let pred = left
        .create_project_task(
            sync_project.id,
            "Pred",
            day(2026, 12, 20),
            None,
            false,
            None,
        )
        .expect("pred");
    let succ = left
        .create_project_task(
            sync_project.id,
            "Succ",
            day(2026, 12, 21),
            None,
            false,
            None,
        )
        .expect("succ");
    let base = left.export_sync_snapshot().expect("base");
    right.merge_sync_snapshot(&base).expect("base -> right");
    left.add_project_dependency(sync_project.id, pred.id, succ.id)
        .expect("left edge");
    right
        .add_project_dependency(sync_project.id, pred.id, succ.id)
        .expect("right edge");
    let merged = right
        .merge_sync_snapshot(&left.export_sync_snapshot().expect("left snapshot"))
        .expect("merge edges");
    assert_eq!(
        merged
            .project_dependencies
            .iter()
            .filter(|dep| dep.deleted_at.is_none())
            .count(),
        1
    );
}
