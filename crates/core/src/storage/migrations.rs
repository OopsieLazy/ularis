//! Forward-only schema migrations.
//!
//! SQLite's built-in `user_version` pragma records how many migrations have
//! been applied. To add a migration:
//! 1. Create `crates/core/migrations/000N_short_name.sql`.
//! 2. Append a `Migration` entry below with the next version number.
//! 3. Never edit a released migration; add a new one instead.
//!
//! Each migration runs inside a transaction together with the version bump, so
//! a failure leaves the database exactly as it was before that migration.

use rusqlite::Connection;

use crate::error::CoreError;

struct Migration {
    /// Monotonically increasing number; also the resulting `user_version`.
    version: u32,
    /// Short description used in error messages.
    name: &'static str,
    /// SQL file embedded into the binary at compile time.
    sql: &'static str,
}

const MIGRATIONS: &[Migration] = &[
    Migration {
        version: 1,
        name: "initial_schema",
        sql: include_str!("../../migrations/0001_initial_schema.sql"),
    },
    Migration {
        version: 2,
        name: "routines_and_task_links",
        sql: include_str!("../../migrations/0002_routines_and_task_links.sql"),
    },
    Migration {
        version: 3,
        name: "routine_weekdays",
        sql: include_str!("../../migrations/0003_routine_weekdays.sql"),
    },
    Migration {
        version: 4,
        name: "day_tags",
        sql: include_str!("../../migrations/0004_day_tags.sql"),
    },
    Migration {
        version: 5,
        name: "task_waiting_on",
        sql: include_str!("../../migrations/0005_task_waiting_on.sql"),
    },
    Migration {
        version: 6,
        name: "routine_end_date",
        sql: include_str!("../../migrations/0006_routine_end_date.sql"),
    },
    Migration {
        version: 7,
        name: "projects_and_timeline",
        sql: include_str!("../../migrations/0007_projects_and_timeline.sql"),
    },
    Migration {
        version: 8,
        name: "project_scheduling",
        sql: include_str!("../../migrations/0008_project_scheduling.sql"),
    },
];

/// Highest schema version understood by this build.
pub(crate) fn latest_version() -> u32 {
    MIGRATIONS.last().map_or(0, |migration| migration.version)
}

/// Apply every migration newer than the database's current `user_version`.
///
/// Returns `UnsupportedSchema` instead of touching a database that was created
/// by a newer version of Ularis. That can happen if someone downgrades the
/// app; refusing is safer than misreading new columns.
pub(crate) fn migrate(conn: &mut Connection) -> Result<(), CoreError> {
    let current: u32 = conn.pragma_query_value(None, "user_version", |row| row.get(0))?;
    let latest = latest_version();

    if current > latest {
        return Err(CoreError::UnsupportedSchema {
            found: current,
            supported: latest,
        });
    }

    for migration in MIGRATIONS.iter().filter(|m| m.version > current) {
        let tx = conn.transaction()?;

        tx.execute_batch(migration.sql)
            .map_err(|source| CoreError::Migration {
                name: migration.name,
                version: migration.version,
                source,
            })?;

        // The pragma does not accept a bound parameter, so rusqlite formats
        // the integer directly. `version` is a trusted compile-time constant.
        tx.pragma_update(None, "user_version", migration.version)?;
        tx.commit()?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn migrated_connection() -> Connection {
        let mut conn = Connection::open_in_memory().expect("open in-memory database");
        migrate(&mut conn).expect("apply migrations");
        conn
    }

    #[test]
    fn fresh_database_gets_all_migrations_and_both_tables() {
        let conn = migrated_connection();

        let version: u32 = conn
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .expect("read schema version");
        assert_eq!(version, latest_version());
        assert_eq!(version, 8, "update this assertion when adding a migration");

        let mut stmt = conn
            .prepare(
                "SELECT name FROM sqlite_master
                 WHERE type = 'table' AND name IN ('tasks', 'day_notes', 'routines', 'day_tags', 'projects', 'project_dependencies')
                 ORDER BY name",
            )
            .expect("prepare table query");
        let tables: Vec<String> = stmt
            .query_map([], |row| row.get(0))
            .expect("query tables")
            .map(|row| row.expect("read table name"))
            .collect();

        assert_eq!(
            tables,
            vec![
                "day_notes".to_owned(),
                "day_tags".to_owned(),
                "project_dependencies".to_owned(),
                "projects".to_owned(),
                "routines".to_owned(),
                "tasks".to_owned()
            ]
        );
    }

    #[test]
    fn running_migrations_twice_changes_nothing() {
        let mut conn = migrated_connection();

        migrate(&mut conn).expect("second run should be a no-op");

        let version: u32 = conn
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .expect("read schema version");
        assert_eq!(version, latest_version());
    }

    #[test]
    fn database_from_a_newer_build_is_rejected() {
        let mut conn = Connection::open_in_memory().expect("open in-memory database");
        conn.pragma_update(None, "user_version", 999)
            .expect("simulate a future schema");

        let error = migrate(&mut conn).expect_err("must refuse a newer schema");

        assert!(matches!(
            error,
            CoreError::UnsupportedSchema { found: 999, .. }
        ));
    }

    #[test]
    fn upgrading_a_v6_database_adds_project_schema_without_losing_tasks() {
        let mut conn = Connection::open_in_memory().expect("open in-memory database");
        for migration in MIGRATIONS.iter().filter(|m| m.version <= 6) {
            conn.execute_batch(migration.sql)
                .expect("apply old migration");
            conn.pragma_update(None, "user_version", migration.version)
                .expect("record old schema version");
        }
        conn.execute(
            "INSERT INTO tasks (id, title, task_date, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?4)",
            rusqlite::params![
                "0193a5b0-0000-7000-8000-000000000030",
                "Before projects",
                "2026-12-20",
                "2026-12-20T08:00:00Z",
            ],
        )
        .expect("insert v6 task");

        migrate(&mut conn).expect("apply v7 migration");
        let version: u32 = conn
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .expect("read schema version");
        assert_eq!(version, latest_version());
        let (title, project_id, parent_task_id, end_date, milestone): (
            String,
            Option<String>,
            Option<String>,
            Option<String>,
            i64,
        ) = conn
            .query_row(
                "SELECT title, project_id, parent_task_id, end_date, is_milestone
                 FROM tasks WHERE id = ?1",
                rusqlite::params!["0193a5b0-0000-7000-8000-000000000030"],
                |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get(3)?,
                        row.get(4)?,
                    ))
                },
            )
            .expect("read upgraded task");
        assert_eq!(title, "Before projects");
        assert_eq!(project_id, None);
        assert_eq!(parent_task_id, None);
        assert_eq!(end_date, None);
        assert_eq!(milestone, 0);
        let projects_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM projects", [], |row| row.get(0))
            .expect("count projects");
        assert_eq!(projects_count, 0);
    }

    #[test]
    fn upgrading_a_v7_database_adds_v1_scheduling_defaults_without_losing_rows() {
        let mut conn = Connection::open_in_memory().expect("open in-memory database");
        for migration in MIGRATIONS.iter().filter(|m| m.version <= 7) {
            conn.execute_batch(migration.sql)
                .expect("apply old migration");
            conn.pragma_update(None, "user_version", migration.version)
                .expect("record old schema version");
        }
        conn.execute(
            "INSERT INTO projects (id, title, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?3)",
            rusqlite::params![
                "0193a5b0-0000-7000-8000-0000000000a1",
                "Before v1",
                "2026-12-25T08:00:00Z",
            ],
        )
        .expect("insert v7 project");
        conn.execute(
            "INSERT INTO tasks (id, title, task_date, created_at, updated_at, project_id)
             VALUES (?1, ?2, ?3, ?4, ?4, ?5)",
            rusqlite::params![
                "0193a5b0-0000-7000-8000-0000000000b1",
                "Before v1 task",
                "2026-12-25",
                "2026-12-25T08:00:00Z",
                "0193a5b0-0000-7000-8000-0000000000a1",
            ],
        )
        .expect("insert v7 task");

        migrate(&mut conn).expect("apply v8 migration");
        let (mask, non_working, currency, baseline): (i64, String, String, Option<String>) = conn
            .query_row(
                "SELECT work_weekdays_mask, non_working_dates, currency, baseline_saved_at
                 FROM projects WHERE id = ?1",
                rusqlite::params!["0193a5b0-0000-7000-8000-0000000000a1"],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
            )
            .expect("read upgraded project");
        assert_eq!(mask, 127);
        assert_eq!(non_working, "[]");
        assert_eq!(currency, "");
        assert_eq!(baseline, None);
        let (assignee, cost, baseline_start, baseline_end): (
            String,
            Option<i64>,
            Option<String>,
            Option<String>,
        ) = conn
            .query_row(
                "SELECT assignee, cost_cents, baseline_start_date, baseline_end_date
                 FROM tasks WHERE id = ?1",
                rusqlite::params!["0193a5b0-0000-7000-8000-0000000000b1"],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
            )
            .expect("read upgraded task");
        assert_eq!(assignee, "");
        assert_eq!(cost, None);
        assert_eq!(baseline_start, None);
        assert_eq!(baseline_end, None);
    }

    #[test]
    fn schema_rejects_blank_task_titles() {
        let conn = migrated_connection();

        let result = conn.execute(
            "INSERT INTO tasks (id, title, task_date, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![
                "0193a5b0-0000-7000-8000-000000000002",
                "   ",
                "2026-12-18",
                "2026-12-18T08:00:00Z",
                "2026-12-18T08:00:00Z",
            ],
        );

        assert!(result.is_err(), "a whitespace-only title must be rejected");
    }

    #[test]
    fn upgrading_a_v4_database_adds_empty_waiting_on_without_losing_rows() {
        let mut conn = Connection::open_in_memory().expect("open in-memory database");
        for migration in MIGRATIONS.iter().filter(|m| m.version <= 4) {
            conn.execute_batch(migration.sql)
                .expect("apply old migration");
            conn.pragma_update(None, "user_version", migration.version)
                .expect("record old schema version");
        }
        conn.execute(
            "INSERT INTO tasks (id, title, notes, task_date, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            rusqlite::params![
                "0193a5b0-0000-7000-8000-000000000010",
                "Before waiting on",
                "keep notes",
                "2026-12-18",
                "2026-12-18T08:00:00Z",
                "2026-12-18T08:00:00Z",
            ],
        )
        .expect("insert v4 task");

        migrate(&mut conn).expect("apply v5+ migrations");
        let version: u32 = conn
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .expect("read schema version");
        assert_eq!(version, latest_version());
        let (title, waiting_on): (String, String) = conn
            .query_row(
                "SELECT title, waiting_on FROM tasks WHERE id = ?1",
                rusqlite::params!["0193a5b0-0000-7000-8000-000000000010"],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .expect("read upgraded row");
        assert_eq!(title, "Before waiting on");
        assert_eq!(waiting_on, "");
    }

    #[test]
    fn upgrading_a_v5_database_adds_null_routine_end_dates_without_losing_rows() {
        let mut conn = Connection::open_in_memory().expect("open in-memory database");
        for migration in MIGRATIONS.iter().filter(|m| m.version <= 5) {
            conn.execute_batch(migration.sql)
                .expect("apply old migration");
            conn.pragma_update(None, "user_version", migration.version)
                .expect("record old schema version");
        }
        conn.execute(
            "INSERT INTO routines (id, title, start_date, archived_on, created_at, updated_at)
             VALUES (?1, ?2, ?3, NULL, ?4, ?5)",
            rusqlite::params![
                "0193a5b0-0000-7000-8000-000000000020",
                "Ongoing routine",
                "2026-12-01",
                "2026-12-01T08:00:00Z",
                "2026-12-01T08:00:00Z",
            ],
        )
        .expect("insert v5 routine");

        migrate(&mut conn).expect("apply v6 migration");
        let version: u32 = conn
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .expect("read schema version");
        assert_eq!(version, latest_version());
        let (title, end_date): (String, Option<String>) = conn
            .query_row(
                "SELECT title, end_date FROM routines WHERE id = ?1",
                rusqlite::params!["0193a5b0-0000-7000-8000-000000000020"],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .expect("read upgraded routine");
        assert_eq!(title, "Ongoing routine");
        assert_eq!(end_date, None);
    }

    #[test]
    fn schema_accepts_a_valid_task() {
        let conn = migrated_connection();

        conn.execute(
            "INSERT INTO tasks (id, title, notes, task_date, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            rusqlite::params![
                "0193a5b0-0000-7000-8000-000000000003",
                "Ship the skeleton",
                "Small, tested first commit.",
                "2026-12-18",
                "2026-12-18T08:00:00Z",
                "2026-12-18T08:00:00Z",
            ],
        )
        .expect("valid task should be inserted");
    }
}
