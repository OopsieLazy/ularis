//! Sync snapshot export + deterministic merge engine (ADR 0014).
//!
//! Both the desktop app and the hosted server call these methods, so conflict
//! resolution can never drift between shells:
//! - Export returns every row including soft-deleted tombstones.
//! - Merge takes the union of existing + incoming rows and picks the
//!   greater row under the derived ordering (`updated_at` first, then a
//!   deterministic tiebreak on the remaining fields). That ordering is total
//!   and symmetric, so `merge(A, B) == merge(B, A)`.
//! - Routine-linked tasks avoid duplicate materialized occurrences across
//!   devices: active occurrences with the same `(routine_id, task_date)` but
//!   different ids collapse to the greater row; the winner id propagates.
//! - Notes conflict by date; tasks/routines conflict by id (with the routine
//!   occurrence rule above). The merged union is written atomically.

use std::collections::HashMap;

use chrono::NaiveDate;
use rusqlite::{params, Connection, Row};
use uuid::Uuid;

use crate::domain::project::{
    default_work_weekdays, normalize_non_working_dates, normalize_work_weekdays,
};
use crate::domain::sync::{
    SyncDayTag, SyncNote, SyncProject, SyncProjectDependency, SyncRoutine, SyncSnapshot, SyncTask,
    SYNC_SCHEMA_VERSION,
};
use crate::domain::{
    validate_routine_schedule, weekdays_from_mask, weekdays_to_mask, DependencyType,
};
use crate::error::CoreError;
use crate::validation::{
    validate_assignee, validate_cost_cents, validate_currency, validate_day_note_body,
    validate_day_tag_label, validate_lag_days, validate_notes, validate_project_title,
    validate_title, validate_waiting_on,
};

use super::codec::{format_date, format_timestamp, parse_stored_date, parse_stored_timestamp};
use super::Database;

fn parse_uuid(value: &str, label: &str) -> Result<Uuid, CoreError> {
    Uuid::parse_str(value).map_err(|_| CoreError::CorruptData(format!("invalid {label} '{value}'")))
}

fn parse_routine_id(value: Option<String>) -> Result<Option<Uuid>, CoreError> {
    value
        .as_deref()
        .map(|raw| parse_uuid(raw, "routine id"))
        .transpose()
}

fn load_tasks(conn: &Connection) -> Result<Vec<SyncTask>, CoreError> {
    let mut statement = conn.prepare(
        "SELECT id, title, notes, task_date, completed_at, created_at, updated_at, deleted_at,
                routine_id, waiting_on, project_id, parent_task_id, end_date, is_milestone,
                assignee, cost_cents, baseline_start_date, baseline_end_date
         FROM tasks ORDER BY id ASC",
    )?;
    let mut rows = statement.query([])?;
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        out.push(sync_task_from_row(row)?);
    }
    Ok(out)
}

fn parse_optional_uuid(value: Option<String>, label: &str) -> Result<Option<Uuid>, CoreError> {
    value
        .as_deref()
        .map(|raw| parse_uuid(raw, label))
        .transpose()
}

fn sync_task_from_row(row: &Row<'_>) -> Result<SyncTask, CoreError> {
    let id = parse_uuid(&row.get::<_, String>(0)?, "task id")?;
    let title: String = row.get(1)?;
    let notes: String = row.get(2)?;
    let task_date = parse_stored_date(&row.get::<_, String>(3)?)?;
    let completed_at = row
        .get::<_, Option<String>>(4)?
        .as_deref()
        .map(|value| parse_stored_timestamp(value, "completed_at"))
        .transpose()?;
    let created_at = parse_stored_timestamp(&row.get::<_, String>(5)?, "created_at")?;
    let updated_at = parse_stored_timestamp(&row.get::<_, String>(6)?, "updated_at")?;
    let deleted_at = row
        .get::<_, Option<String>>(7)?
        .as_deref()
        .map(|value| parse_stored_timestamp(value, "deleted_at"))
        .transpose()?;
    let routine_id = parse_routine_id(row.get::<_, Option<String>>(8)?)?;
    let waiting_on: String = row.get(9)?;
    let project_id = parse_optional_uuid(row.get::<_, Option<String>>(10)?, "project id")?;
    let parent_task_id = parse_optional_uuid(row.get::<_, Option<String>>(11)?, "parent task id")?;
    let end_date = row
        .get::<_, Option<String>>(12)?
        .as_deref()
        .map(parse_stored_date)
        .transpose()?;
    let is_milestone_raw: i64 = row.get(13)?;
    let is_milestone = match is_milestone_raw {
        0 => false,
        1 => true,
        other => {
            return Err(CoreError::CorruptData(format!(
                "invalid is_milestone value {other}"
            )))
        }
    };
    let assignee: String = row.get(14)?;
    let cost_cents: Option<i64> = row.get(15)?;
    let baseline_start_date = row
        .get::<_, Option<String>>(16)?
        .as_deref()
        .map(parse_stored_date)
        .transpose()?;
    let baseline_end_date = row
        .get::<_, Option<String>>(17)?
        .as_deref()
        .map(parse_stored_date)
        .transpose()?;
    Ok(SyncTask {
        updated_at,
        created_at,
        deleted_at,
        task_date,
        completed_at,
        id,
        routine_id,
        title,
        notes,
        waiting_on,
        project_id,
        parent_task_id,
        end_date,
        is_milestone,
        assignee,
        cost_cents,
        baseline_start_date,
        baseline_end_date,
    })
}

fn load_notes(conn: &Connection) -> Result<Vec<SyncNote>, CoreError> {
    let mut statement = conn.prepare(
        "SELECT date, body, created_at, updated_at, deleted_at FROM day_notes ORDER BY date ASC",
    )?;
    let mut rows = statement.query([])?;
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        out.push(SyncNote {
            updated_at: parse_stored_timestamp(&row.get::<_, String>(3)?, "updated_at")?,
            created_at: parse_stored_timestamp(&row.get::<_, String>(2)?, "created_at")?,
            deleted_at: row
                .get::<_, Option<String>>(4)?
                .as_deref()
                .map(|value| parse_stored_timestamp(value, "deleted_at"))
                .transpose()?,
            date: parse_stored_date(&row.get::<_, String>(0)?)?,
            body: row.get(1)?,
        });
    }
    Ok(out)
}

fn load_routines(conn: &Connection) -> Result<Vec<SyncRoutine>, CoreError> {
    let mut statement = conn.prepare(
        "SELECT id, title, start_date, archived_on, weekdays_mask, created_at, updated_at,
                deleted_at, end_date
         FROM routines ORDER BY id ASC",
    )?;
    let mut rows = statement.query([])?;
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        let mask = row.get::<_, i64>(4)?;
        let mask = u8::try_from(mask)
            .map_err(|_| CoreError::CorruptData(format!("invalid routine weekdays mask {mask}")))?;
        out.push(SyncRoutine {
            updated_at: parse_stored_timestamp(&row.get::<_, String>(6)?, "updated_at")?,
            created_at: parse_stored_timestamp(&row.get::<_, String>(5)?, "created_at")?,
            deleted_at: row
                .get::<_, Option<String>>(7)?
                .as_deref()
                .map(|value| parse_stored_timestamp(value, "deleted_at"))
                .transpose()?,
            id: parse_uuid(&row.get::<_, String>(0)?, "routine id")?,
            title: row.get(1)?,
            start_date: parse_stored_date(&row.get::<_, String>(2)?)?,
            archived_on: row
                .get::<_, Option<String>>(3)?
                .as_deref()
                .map(parse_stored_date)
                .transpose()?,
            end_date: row
                .get::<_, Option<String>>(8)?
                .as_deref()
                .map(parse_stored_date)
                .transpose()?,
            weekdays: weekdays_from_mask(mask)?,
        });
    }
    Ok(out)
}

fn load_day_tags(conn: &Connection) -> Result<Vec<SyncDayTag>, CoreError> {
    let mut statement = conn.prepare(
        "SELECT id, label, assigned_date, created_at, updated_at, deleted_at
         FROM day_tags ORDER BY id ASC",
    )?;
    let mut rows = statement.query([])?;
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        out.push(SyncDayTag {
            updated_at: parse_stored_timestamp(&row.get::<_, String>(4)?, "updated_at")?,
            created_at: parse_stored_timestamp(&row.get::<_, String>(3)?, "created_at")?,
            deleted_at: row
                .get::<_, Option<String>>(5)?
                .as_deref()
                .map(|value| parse_stored_timestamp(value, "deleted_at"))
                .transpose()?,
            id: parse_uuid(&row.get::<_, String>(0)?, "day tag id")?,
            label: row.get(1)?,
            assigned_date: row
                .get::<_, Option<String>>(2)?
                .as_deref()
                .map(parse_stored_date)
                .transpose()?,
        });
    }
    Ok(out)
}

fn load_projects(conn: &Connection) -> Result<Vec<SyncProject>, CoreError> {
    let mut statement = conn.prepare(
        "SELECT id, title, work_weekdays_mask, non_working_dates, currency, baseline_saved_at,
                created_at, updated_at, deleted_at
         FROM projects ORDER BY id ASC",
    )?;
    let mut rows = statement.query([])?;
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        let mask_raw: i64 = row.get(2)?;
        let mask = u8::try_from(mask_raw).map_err(|_| {
            CoreError::CorruptData(format!("invalid project work weekdays mask {mask_raw}"))
        })?;
        let non_working_json: String = row.get(3)?;
        let non_working_dates: Vec<NaiveDate> = serde_json::from_str(&non_working_json)
            .map_err(|_| CoreError::CorruptData("invalid project non-working dates".to_owned()))?;
        let baseline_saved_at = row
            .get::<_, Option<String>>(5)?
            .as_deref()
            .map(|value| parse_stored_timestamp(value, "baseline_saved_at"))
            .transpose()?;
        out.push(SyncProject {
            updated_at: parse_stored_timestamp(&row.get::<_, String>(7)?, "updated_at")?,
            created_at: parse_stored_timestamp(&row.get::<_, String>(6)?, "created_at")?,
            deleted_at: row
                .get::<_, Option<String>>(8)?
                .as_deref()
                .map(|value| parse_stored_timestamp(value, "deleted_at"))
                .transpose()?,
            id: parse_uuid(&row.get::<_, String>(0)?, "project id")?,
            title: row.get(1)?,
            work_weekdays: crate::domain::project::project_weekdays_from_mask(mask)?,
            non_working_dates,
            currency: row.get(4)?,
            baseline_saved_at,
        });
    }
    Ok(out)
}

fn load_project_dependencies(conn: &Connection) -> Result<Vec<SyncProjectDependency>, CoreError> {
    let mut statement = conn.prepare(
        "SELECT id, project_id, predecessor_task_id, successor_task_id, dependency_type,
                lag_days, created_at, updated_at, deleted_at
         FROM project_dependencies ORDER BY id ASC",
    )?;
    let mut rows = statement.query([])?;
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        let dependency_type_raw: String = row.get(4)?;
        let lag_raw: i64 = row.get(5)?;
        out.push(SyncProjectDependency {
            updated_at: parse_stored_timestamp(&row.get::<_, String>(7)?, "updated_at")?,
            created_at: parse_stored_timestamp(&row.get::<_, String>(6)?, "created_at")?,
            deleted_at: row
                .get::<_, Option<String>>(8)?
                .as_deref()
                .map(|value| parse_stored_timestamp(value, "deleted_at"))
                .transpose()?,
            id: parse_uuid(&row.get::<_, String>(0)?, "dependency id")?,
            project_id: parse_uuid(&row.get::<_, String>(1)?, "dependency project id")?,
            predecessor_task_id: parse_uuid(
                &row.get::<_, String>(2)?,
                "dependency predecessor task id",
            )?,
            successor_task_id: parse_uuid(
                &row.get::<_, String>(3)?,
                "dependency successor task id",
            )?,
            dependency_type: DependencyType::from_db(&dependency_type_raw)?,
            lag_days: i32::try_from(lag_raw)
                .map_err(|_| CoreError::CorruptData(format!("invalid dependency lag {lag_raw}")))?,
        });
    }
    Ok(out)
}

fn load_snapshot(conn: &Connection) -> Result<SyncSnapshot, CoreError> {
    Ok(SyncSnapshot::current(
        load_tasks(conn)?,
        load_notes(conn)?,
        load_routines(conn)?,
        load_day_tags(conn)?,
        load_projects(conn)?,
        load_project_dependencies(conn)?,
    ))
}

/// Validate and normalize untrusted incoming rows before merging.
fn sanitize_incoming(snapshot: &SyncSnapshot) -> Result<SyncSnapshot, CoreError> {
    let mut tasks = Vec::with_capacity(snapshot.tasks.len());
    for row in &snapshot.tasks {
        let title = validate_title(&row.title)?;
        let notes = validate_notes(&row.notes)?;
        let waiting_on = validate_waiting_on(&row.waiting_on)?;
        let assignee = validate_assignee(&row.assignee)?;
        let cost_cents = validate_cost_cents(row.cost_cents)?;
        if row.parent_task_id.is_some() && row.project_id.is_none() {
            return Err(CoreError::Validation(
                "Subtasks must belong to a project.".to_owned(),
            ));
        }
        if row.parent_task_id == Some(row.id) {
            return Err(CoreError::Validation(
                "A task cannot be its own parent.".to_owned(),
            ));
        }
        if row.project_id.is_none()
            && (row.end_date.is_some()
                || row.is_milestone
                || row.parent_task_id.is_some()
                || !assignee.is_empty()
                || cost_cents.is_some()
                || row.baseline_start_date.is_some()
                || row.baseline_end_date.is_some())
        {
            return Err(CoreError::Validation(
                "Only project tasks can have a parent, date range, milestone, assignee, cost, or baseline metadata.".to_owned(),
            ));
        }
        if row.end_date.is_some() && row.is_milestone {
            return Err(CoreError::Validation(
                "Milestones use a single date; endDate must be null.".to_owned(),
            ));
        }
        if row.end_date.is_some_and(|end| end < row.task_date) {
            return Err(CoreError::Validation(
                "End date cannot be before the start date.".to_owned(),
            ));
        }
        match (row.baseline_start_date, row.baseline_end_date) {
            (None, None) => {}
            (Some(start), Some(end)) if end >= start => {}
            (Some(_), Some(_)) => {
                return Err(CoreError::Validation(
                    "Baseline end date cannot be before the baseline start date.".to_owned(),
                ));
            }
            _ => {
                return Err(CoreError::Validation(
                    "Baseline start and end dates must both be set or both be empty.".to_owned(),
                ));
            }
        }
        if row.project_id.is_some() && row.routine_id.is_some() {
            return Err(CoreError::Validation(
                "Project tasks cannot be routine occurrences.".to_owned(),
            ));
        }
        tasks.push(SyncTask {
            title,
            notes,
            waiting_on,
            assignee,
            cost_cents,
            ..row.clone()
        });
    }
    let mut notes = Vec::with_capacity(snapshot.notes.len());
    for row in &snapshot.notes {
        let body = validate_day_note_body(&row.body)?;
        if row.deleted_at.is_none() && body.trim().is_empty() {
            return Err(CoreError::Validation(
                "An active daily note cannot be empty; clear it with an empty body.".to_owned(),
            ));
        }
        notes.push(SyncNote {
            body: if row.deleted_at.is_some() {
                String::new()
            } else {
                body
            },
            ..row.clone()
        });
    }
    let mut routines = Vec::with_capacity(snapshot.routines.len());
    for row in &snapshot.routines {
        let title = validate_title(&row.title)?;
        let mask = validate_routine_schedule(row.start_date, &row.weekdays, row.end_date)?;
        routines.push(SyncRoutine {
            title,
            weekdays: weekdays_from_mask(mask)?,
            ..row.clone()
        });
    }
    let mut day_tags = Vec::with_capacity(snapshot.day_tags.len());
    for row in &snapshot.day_tags {
        day_tags.push(SyncDayTag {
            label: validate_day_tag_label(&row.label)?,
            ..row.clone()
        });
    }
    let mut projects = Vec::with_capacity(snapshot.projects.len());
    for row in &snapshot.projects {
        projects.push(SyncProject {
            title: validate_project_title(&row.title)?,
            work_weekdays: normalize_work_weekdays(&row.work_weekdays)?,
            non_working_dates: normalize_non_working_dates(&row.non_working_dates)?,
            currency: validate_currency(&row.currency)?,
            ..row.clone()
        });
    }
    let mut project_dependencies = Vec::with_capacity(snapshot.project_dependencies.len());
    for row in &snapshot.project_dependencies {
        if row.predecessor_task_id == row.successor_task_id {
            return Err(CoreError::Validation(
                "A task can't depend on itself.".to_owned(),
            ));
        }
        project_dependencies.push(SyncProjectDependency {
            lag_days: validate_lag_days(row.lag_days)?,
            ..row.clone()
        });
    }
    Ok(SyncSnapshot::current(
        tasks,
        notes,
        routines,
        day_tags,
        projects,
        project_dependencies,
    ))
}

/// Pure symmetric merge of two snapshots (existing + incoming).
pub fn merge_snapshots(existing: &SyncSnapshot, incoming: &SyncSnapshot) -> SyncSnapshot {
    let mut routines: HashMap<Uuid, SyncRoutine> = HashMap::new();
    for row in existing.routines.iter().chain(incoming.routines.iter()) {
        routines
            .entry(row.id)
            .and_modify(|current| {
                if row > current {
                    *current = row.clone();
                }
            })
            .or_insert_with(|| row.clone());
    }

    let mut notes: HashMap<NaiveDate, SyncNote> = HashMap::new();
    for row in existing.notes.iter().chain(incoming.notes.iter()) {
        notes
            .entry(row.date)
            .and_modify(|current| {
                if row > current {
                    *current = row.clone();
                }
            })
            .or_insert_with(|| row.clone());
    }

    // First merge by id; this also lets a same-id tombstone beat an older
    // active row.
    let mut tasks_by_id: HashMap<Uuid, SyncTask> = HashMap::new();
    for row in existing.tasks.iter().chain(incoming.tasks.iter()) {
        tasks_by_id
            .entry(row.id)
            .and_modify(|current| {
                if row > current {
                    *current = row.clone();
                }
            })
            .or_insert_with(|| row.clone());
    }

    // Then collapse active routine occurrences that different devices
    // materialized with different ids for the same routine/day.
    let mut occurrence_winners: HashMap<(Uuid, NaiveDate), SyncTask> = HashMap::new();
    let mut final_tasks: HashMap<Uuid, SyncTask> = HashMap::new();
    for task in tasks_by_id.into_values() {
        if let (Some(routine_id), None) = (task.routine_id, task.deleted_at) {
            let key = (routine_id, task.task_date);
            match occurrence_winners.get(&key) {
                Some(current) if *current >= task => {}
                Some(_) => {
                    occurrence_winners.insert(key, task);
                }
                None => {
                    occurrence_winners.insert(key, task);
                }
            }
        } else {
            final_tasks.insert(task.id, task);
        }
    }
    for (_, task) in occurrence_winners {
        final_tasks.insert(task.id, task);
    }

    let mut day_tags: HashMap<Uuid, SyncDayTag> = HashMap::new();
    for row in existing.day_tags.iter().chain(incoming.day_tags.iter()) {
        day_tags
            .entry(row.id)
            .and_modify(|current| {
                if row > current {
                    *current = row.clone();
                }
            })
            .or_insert_with(|| row.clone());
    }

    let mut projects: HashMap<Uuid, SyncProject> = HashMap::new();
    for row in existing.projects.iter().chain(incoming.projects.iter()) {
        projects
            .entry(row.id)
            .and_modify(|current| {
                if row > current {
                    *current = row.clone();
                }
            })
            .or_insert_with(|| row.clone());
    }

    // Merge dependencies by id, then collapse active duplicates created for the
    // same project/edge with different ids (keep the greatest row).
    let mut deps_by_id: HashMap<Uuid, SyncProjectDependency> = HashMap::new();
    for row in existing
        .project_dependencies
        .iter()
        .chain(incoming.project_dependencies.iter())
    {
        deps_by_id
            .entry(row.id)
            .and_modify(|current| {
                if row > current {
                    *current = row.clone();
                }
            })
            .or_insert_with(|| row.clone());
    }
    let mut active_edge_winners: HashMap<(Uuid, Uuid, Uuid), SyncProjectDependency> =
        HashMap::new();
    let mut final_deps: HashMap<Uuid, SyncProjectDependency> = HashMap::new();
    for dep in deps_by_id.into_values() {
        if dep.deleted_at.is_none() {
            let key = (
                dep.project_id,
                dep.predecessor_task_id,
                dep.successor_task_id,
            );
            match active_edge_winners.get(&key) {
                Some(current) if *current >= dep => {}
                Some(_) => {
                    active_edge_winners.insert(key, dep);
                }
                None => {
                    active_edge_winners.insert(key, dep);
                }
            }
        } else {
            final_deps.insert(dep.id, dep);
        }
    }
    for (_, dep) in active_edge_winners {
        final_deps.insert(dep.id, dep);
    }

    SyncSnapshot::current(
        final_tasks.into_values().collect(),
        notes.into_values().collect(),
        routines.into_values().collect(),
        day_tags.into_values().collect(),
        projects.into_values().collect(),
        final_deps.into_values().collect(),
    )
    .sorted()
}

fn format_opt_timestamp(value: Option<chrono::DateTime<chrono::Utc>>) -> Option<String> {
    value.map(format_timestamp)
}

fn replace_snapshot(conn: &mut Connection, snapshot: &SyncSnapshot) -> Result<(), CoreError> {
    let tx = conn.transaction()?;
    tx.execute("DELETE FROM tasks", [])?;
    tx.execute("DELETE FROM day_notes", [])?;
    tx.execute("DELETE FROM routines", [])?;
    tx.execute("DELETE FROM day_tags", [])?;
    tx.execute("DELETE FROM project_dependencies", [])?;
    tx.execute("DELETE FROM projects", [])?;
    for project in &snapshot.projects {
        let mask = weekdays_to_mask(&project.work_weekdays)?;
        let non_working = serde_json::to_string(&project.non_working_dates)
            .map_err(|_| CoreError::Validation("Invalid project non-working dates.".to_owned()))?;
        tx.execute(
            "INSERT INTO projects
                (id, title, work_weekdays_mask, non_working_dates, currency, baseline_saved_at,
                 created_at, updated_at, deleted_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                project.id.to_string(),
                project.title,
                i64::from(mask),
                non_working,
                project.currency,
                format_opt_timestamp(project.baseline_saved_at),
                format_timestamp(project.created_at),
                format_timestamp(project.updated_at),
                format_opt_timestamp(project.deleted_at),
            ],
        )?;
    }
    for dep in &snapshot.project_dependencies {
        tx.execute(
            "INSERT INTO project_dependencies
                (id, project_id, predecessor_task_id, successor_task_id, dependency_type,
                 lag_days, created_at, updated_at, deleted_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                dep.id.to_string(),
                dep.project_id.to_string(),
                dep.predecessor_task_id.to_string(),
                dep.successor_task_id.to_string(),
                dep.dependency_type.as_str(),
                dep.lag_days,
                format_timestamp(dep.created_at),
                format_timestamp(dep.updated_at),
                format_opt_timestamp(dep.deleted_at),
            ],
        )?;
    }
    for tag in &snapshot.day_tags {
        tx.execute(
            "INSERT INTO day_tags (id, label, assigned_date, created_at, updated_at, deleted_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                tag.id.to_string(),
                tag.label,
                tag.assigned_date.map(format_date),
                format_timestamp(tag.created_at),
                format_timestamp(tag.updated_at),
                format_opt_timestamp(tag.deleted_at),
            ],
        )?;
    }
    for routine in &snapshot.routines {
        let mask = weekdays_to_mask(&routine.weekdays)?;
        tx.execute(
            "INSERT INTO routines
                (id, title, start_date, archived_on, weekdays_mask, created_at, updated_at,
                 deleted_at, end_date)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                routine.id.to_string(),
                routine.title,
                format_date(routine.start_date),
                routine.archived_on.map(format_date),
                i64::from(mask),
                format_timestamp(routine.created_at),
                format_timestamp(routine.updated_at),
                format_opt_timestamp(routine.deleted_at),
                routine.end_date.map(format_date),
            ],
        )?;
    }
    for note in &snapshot.notes {
        tx.execute(
            "INSERT INTO day_notes (date, body, created_at, updated_at, deleted_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![
                format_date(note.date),
                note.body,
                format_timestamp(note.created_at),
                format_timestamp(note.updated_at),
                format_opt_timestamp(note.deleted_at),
            ],
        )?;
    }
    for task in &snapshot.tasks {
        tx.execute(
            "INSERT INTO tasks
                (id, title, notes, task_date, completed_at, created_at, updated_at, deleted_at,
                 routine_id, waiting_on, project_id, parent_task_id, end_date, is_milestone,
                 assignee, cost_cents, baseline_start_date, baseline_end_date)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16,
                     ?17, ?18)",
            params![
                task.id.to_string(),
                task.title,
                task.notes,
                format_date(task.task_date),
                format_opt_timestamp(task.completed_at),
                format_timestamp(task.created_at),
                format_timestamp(task.updated_at),
                format_opt_timestamp(task.deleted_at),
                task.routine_id.map(|id| id.to_string()),
                task.waiting_on,
                task.project_id.map(|id| id.to_string()),
                task.parent_task_id.map(|id| id.to_string()),
                task.end_date.map(format_date),
                i64::from(task.is_milestone),
                task.assignee,
                task.cost_cents,
                task.baseline_start_date.map(format_date),
                task.baseline_end_date.map(format_date),
            ],
        )?;
    }
    tx.commit()?;
    Ok(())
}

impl Database {
    /// Export every task/note/routine row (including tombstones) for sync.
    pub fn export_sync_snapshot(&self) -> Result<SyncSnapshot, CoreError> {
        Ok(load_snapshot(&self.conn)?.sorted())
    }

    /// Convert a supported snapshot version to the current wire schema.
    ///
    /// - v4 predates `waiting_on`, routine `end_date`, and project fields:
    ///   waitingOn defaults to empty, routines stay ongoing, and tasks have no
    ///   project/parent/range/milestone data.
    /// - v5 predates routine `end_date` and project fields.
    /// - v6 predates projects/dependencies and task project fields.
    /// - v7 predates working calendars, dependency types/lag, baselines,
    ///   assignees, and costs (ADR 0028).
    ///
    /// Older or future versions are rejected before any row is touched.
    fn upgrade_supported_sync_schema(incoming: &SyncSnapshot) -> Result<SyncSnapshot, CoreError> {
        let version = incoming.schema_version;
        if version == SYNC_SCHEMA_VERSION {
            return Ok(incoming.clone());
        }
        if !(4..SYNC_SCHEMA_VERSION).contains(&version) {
            return Err(CoreError::Validation(format!(
                "Unsupported sync schema version {version} (this app supports {SYNC_SCHEMA_VERSION} and can upgrade 4, 5, 6, and 7). Update Ularis on both devices."
            )));
        }
        let mut upgraded = incoming.clone();
        upgraded.schema_version = SYNC_SCHEMA_VERSION;
        if version == 4 {
            for task in &mut upgraded.tasks {
                task.waiting_on = String::new();
            }
        }
        if version <= 5 {
            for routine in &mut upgraded.routines {
                routine.end_date = None;
            }
        }
        for project in &mut upgraded.projects {
            project.work_weekdays = default_work_weekdays();
            project.non_working_dates.clear();
            project.currency = String::new();
            project.baseline_saved_at = None;
        }
        for dependency in &mut upgraded.project_dependencies {
            dependency.dependency_type = DependencyType::Fs;
            dependency.lag_days = 0;
        }
        for task in &mut upgraded.tasks {
            task.assignee = String::new();
            task.cost_cents = None;
            task.baseline_start_date = None;
            task.baseline_end_date = None;
        }
        if version <= 6 {
            for task in &mut upgraded.tasks {
                task.project_id = None;
                task.parent_task_id = None;
                task.end_date = None;
                task.is_milestone = false;
            }
            upgraded.projects.clear();
            upgraded.project_dependencies.clear();
        }
        Ok(upgraded)
    }

    /// Merge an incoming snapshot with the local database using deterministic
    /// last-write-wins rules and return the resulting canonical snapshot.
    pub fn merge_sync_snapshot(
        &mut self,
        incoming: &SyncSnapshot,
    ) -> Result<SyncSnapshot, CoreError> {
        let incoming = Self::upgrade_supported_sync_schema(incoming)?;
        let incoming = sanitize_incoming(&incoming)?;
        let existing = load_snapshot(&self.conn)?;
        let merged = merge_snapshots(&existing, &incoming);
        replace_snapshot(&mut self.conn, &merged)?;
        Ok(merged)
    }

    /// Replace all local rows with a validated backup snapshot (exact restore).
    ///
    /// Used by the portable JSON backup import in desktop and server modes.
    /// Every incoming row is validated first; an invalid or mismatched backup
    /// leaves the existing database untouched.
    pub fn restore_sync_snapshot(
        &mut self,
        incoming: &SyncSnapshot,
    ) -> Result<SyncSnapshot, CoreError> {
        let incoming = Self::upgrade_supported_sync_schema(incoming)?;
        let restored = sanitize_incoming(&incoming)?.sorted();
        replace_snapshot(&mut self.conn, &restored)?;
        Ok(restored)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::{SyncNote, SyncRoutine, SyncTask};
    use chrono::{DateTime, TimeZone, Utc};
    use std::time::Duration;

    fn ts(ms: i64) -> DateTime<Utc> {
        Utc.timestamp_millis_opt(ms)
            .single()
            .expect("valid timestamp")
    }

    fn day(y: i32, m: u32, d: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, d).expect("valid date")
    }

    fn snapshot_with_task(id: Uuid, title: &str, updated_ms: i64) -> SyncSnapshot {
        SyncSnapshot::current(
            vec![SyncTask {
                updated_at: ts(updated_ms),
                created_at: ts(1000),
                deleted_at: None,
                task_date: day(2026, 12, 20),
                completed_at: None,
                id,
                routine_id: None,
                title: title.to_owned(),
                notes: String::new(),
                waiting_on: String::new(),
                project_id: None,
                parent_task_id: None,
                end_date: None,
                is_milestone: false,
                assignee: String::new(),
                cost_cents: None,
                baseline_start_date: None,
                baseline_end_date: None,
            }],
            vec![],
            vec![],
            vec![],
            vec![],
            vec![],
        )
    }

    fn empty_db() -> Database {
        Database::open_in_memory().expect("memory db")
    }

    #[test]
    fn merge_is_symmetric_idempotent_and_lww_by_updated_at() {
        let id = Uuid::now_v7();
        let older = snapshot_with_task(id, "Old title", 2000);
        let mut newer = snapshot_with_task(id, "New title", 3000);
        newer.tasks[0].waiting_on = "Alex".to_owned();
        let ab = merge_snapshots(&older, &newer);
        let ba = merge_snapshots(&newer, &older);
        assert_eq!(ab, ba, "merge must be symmetric");
        assert_eq!(ab.tasks[0].title, "New title");
        assert_eq!(ab.tasks[0].waiting_on, "Alex");
        assert_eq!(merge_snapshots(&ab, &ab), ab, "idempotent");

        // Equal timestamps use deterministic field tiebreak.
        let tie_low = snapshot_with_task(id, "Alpha", 3000);
        let tie_high = snapshot_with_task(id, "Zeta", 3000);
        assert_eq!(merge_snapshots(&tie_low, &tie_high).tasks[0].title, "Zeta");
        assert_eq!(merge_snapshots(&tie_high, &tie_low).tasks[0].title, "Zeta");
    }

    #[test]
    fn merge_collapses_routine_occurrences_materialized_with_different_ids() {
        let routine_id = Uuid::now_v7();
        let first = snapshot_with_task(Uuid::now_v7(), "Gym", 1000);
        let mut first = first;
        let mut a = first.tasks.remove(0);
        a.routine_id = Some(routine_id);
        a.completed_at = None;
        a.updated_at = ts(4000);
        let mut b = a.clone();
        b.id = Uuid::now_v7();
        b.completed_at = Some(ts(4500));
        b.updated_at = ts(5000);

        let snap_a = SyncSnapshot::current(
            vec![a],
            vec![],
            vec![SyncRoutine {
                updated_at: ts(1000),
                created_at: ts(1000),
                deleted_at: None,
                id: routine_id,
                title: "Gym".into(),
                start_date: day(2026, 12, 1),
                archived_on: None,
                end_date: None,
                weekdays: vec![1, 3, 5],
            }],
            vec![],
            vec![],
            vec![],
        );
        let snap_b = SyncSnapshot::current(vec![b.clone()], vec![], vec![], vec![], vec![], vec![]);
        let merged = merge_snapshots(&snap_a, &snap_b);
        assert_eq!(merged.tasks.len(), 1);
        assert_eq!(merged.tasks[0].id, b.id);
        assert!(merged.tasks[0].completed_at.is_some());
        assert_eq!(merged.routines[0].weekdays, vec![1, 3, 5]);
    }

    #[test]
    fn merge_syncs_day_tags_assignments_and_tombstones() {
        let mut device_a = empty_db();
        let mut device_b = empty_db();
        let tag = device_a
            .create_day_tag("Week tag", Some(day(2026, 12, 20)))
            .expect("tag");
        let snap_a = device_a.export_sync_snapshot().expect("a snapshot");
        device_b.merge_sync_snapshot(&snap_a).expect("b merge");
        assert_eq!(
            device_b
                .get_day_tag(tag.id)
                .expect("get")
                .expect("tag on b")
                .assigned_date,
            Some(day(2026, 12, 20))
        );

        // Device B reassigns to another day; older device A snapshot must not win.
        // Sleep past the millisecond timestamp truncation so this update is
        // strictly newer instead of relying on the equal-timestamp tiebreak.
        std::thread::sleep(Duration::from_millis(3));
        device_b
            .update_day_tag(tag.id, Some("Next day"), Some(Some(day(2026, 12, 21))))
            .expect("b update");
        let snap_b = device_b.export_sync_snapshot().expect("b snapshot");
        device_a.merge_sync_snapshot(&snap_a).expect("a old merge");
        device_a.merge_sync_snapshot(&snap_b).expect("a new merge");
        let merged = device_a.get_day_tag(tag.id).expect("get").expect("tag");
        assert_eq!(merged.assigned_date, Some(day(2026, 12, 21)));
        assert_eq!(merged.label, "Next day");

        // Tombstone propagates and removes the active tag on the other device.
        device_b.delete_day_tag(tag.id).expect("b delete");
        let deleted = device_b.export_sync_snapshot().expect("b deleted");
        device_a.merge_sync_snapshot(&deleted).expect("a tombstone");
        assert!(device_a.get_day_tag(tag.id).expect("get").is_none());
    }

    #[test]
    fn merge_propagates_tombstones_and_rejects_invalid_rows_atomically() {
        let mut db = empty_db();
        let task = db
            .create_task("Keep me", "notes", day(2026, 12, 20))
            .expect("task");
        db.save_day_note(day(2026, 12, 20), "Day note")
            .expect("note");

        let mut exported = db.export_sync_snapshot().expect("export");
        exported.tasks.clear();
        exported.notes.clear();
        exported.routines.clear();
        // Send older snapshot: local newer state should survive.
        let merged = db.merge_sync_snapshot(&exported).expect("merge");
        assert_eq!(merged.tasks.len(), 1);
        assert_eq!(merged.tasks[0].title, "Keep me");

        // Newer tombstone from another device wins and is persisted.
        let mut incoming = db.export_sync_snapshot().expect("export");
        incoming.tasks[0].deleted_at = Some(ts(9_999_999_999_999));
        incoming.tasks[0].updated_at = ts(9_999_999_999_999);
        incoming.notes[0].deleted_at = Some(ts(9_999_999_999_999));
        incoming.notes[0].updated_at = ts(9_999_999_999_999);
        incoming.notes[0].body = String::new();
        let merged = db.merge_sync_snapshot(&incoming).expect("merge tombstone");
        assert!(merged.tasks[0].deleted_at.is_some());
        assert!(merged.notes[0].deleted_at.is_some());
        // Active task/note queries see them gone.
        assert!(db.list_tasks(day(2026, 12, 20)).expect("tasks").is_empty());
        assert!(db.get_day_note(day(2026, 12, 20)).expect("note").is_none());
        assert_eq!(task.id, merged.tasks[0].id);

        // Invalid title is rejected without touching stored data.
        let before = db.export_sync_snapshot().expect("before");
        let mut invalid = before.clone();
        invalid.tasks[0].title = "   ".into();
        assert!(matches!(
            db.merge_sync_snapshot(&invalid),
            Err(CoreError::Validation(_))
        ));
        assert_eq!(db.export_sync_snapshot().expect("after"), before);

        // Active empty note is rejected too.
        let mut invalid_note = SyncSnapshot::current(
            vec![],
            vec![SyncNote {
                updated_at: ts(1000),
                created_at: ts(1000),
                deleted_at: None,
                date: day(2026, 12, 21),
                body: "  ".into(),
            }],
            vec![],
            vec![],
            vec![],
            vec![],
        );
        assert!(db.merge_sync_snapshot(&invalid_note).is_err());
        invalid_note.notes[0].deleted_at = Some(ts(2000));
        assert!(db.merge_sync_snapshot(&invalid_note).is_ok());

        // A mismatched schema version is rejected without touching stored data.
        let mut wrong_version = db.export_sync_snapshot().expect("current snapshot");
        wrong_version.schema_version = SYNC_SCHEMA_VERSION + 1;
        let before_mismatch = db.export_sync_snapshot().expect("before mismatch");
        let mismatch = db
            .merge_sync_snapshot(&wrong_version)
            .expect_err("schema mismatch must fail");
        assert!(matches!(mismatch, CoreError::Validation(_)));
        assert_eq!(
            db.export_sync_snapshot().expect("after mismatch"),
            before_mismatch
        );
    }

    #[test]
    fn restore_sync_snapshot_replaces_database_exactly_and_rejects_invalid() {
        let mut source = empty_db();
        source
            .create_task("Backup task", "Backup notes", day(2026, 12, 20))
            .expect("source task");
        source
            .save_day_note(day(2026, 12, 20), "Backup daily note")
            .expect("source note");
        source
            .create_routine("Backup routine", day(2026, 12, 20))
            .expect("source routine");
        let tag = source
            .create_day_tag("Backup tag", Some(day(2026, 12, 20)))
            .expect("source tag");
        let snapshot = source.export_sync_snapshot().expect("source snapshot");
        assert_eq!(snapshot.tasks.len(), 2, "one task + one routine occurrence");
        assert_eq!(snapshot.routines.len(), 1);
        assert_eq!(snapshot.day_tags.len(), 1);

        let mut target = empty_db();
        target
            .create_task("Old target task", "", day(2026, 12, 21))
            .expect("old task");
        target
            .save_day_note(day(2026, 12, 21), "Old note")
            .expect("old note");

        let restored = target
            .restore_sync_snapshot(&snapshot)
            .expect("restore snapshot");
        assert_eq!(restored, snapshot);
        assert_eq!(
            target.export_sync_snapshot().expect("target export"),
            snapshot
        );
        assert!(target
            .list_tasks(day(2026, 12, 21))
            .expect("old day")
            .is_empty());
        assert_eq!(
            target
                .get_day_note(day(2026, 12, 20))
                .expect("restored note")
                .expect("note exists")
                .body,
            "Backup daily note"
        );
        assert!(target
            .get_day_note(day(2026, 12, 21))
            .expect("old note")
            .is_none());
        assert_eq!(
            target
                .get_day_tag(tag.id)
                .expect("restored tag")
                .expect("tag exists")
                .assigned_date,
            Some(day(2026, 12, 20))
        );

        // Invalid rows and mismatched schemas fail atomically.
        let before = target.export_sync_snapshot().expect("before invalid");
        let mut invalid = snapshot.clone();
        invalid.tasks[0].title = "   ".into();
        assert!(matches!(
            target.restore_sync_snapshot(&invalid),
            Err(CoreError::Validation(_))
        ));
        assert_eq!(
            target.export_sync_snapshot().expect("after invalid"),
            before
        );
        let mut wrong_version = snapshot.clone();
        wrong_version.schema_version = SYNC_SCHEMA_VERSION + 1;
        assert!(matches!(
            target.restore_sync_snapshot(&wrong_version),
            Err(CoreError::Validation(_))
        ));
        assert_eq!(
            target.export_sync_snapshot().expect("after mismatch"),
            before
        );

        // Restoring an empty snapshot wipes every row (including the routine).
        let empty = SyncSnapshot::current(vec![], vec![], vec![], vec![], vec![], vec![]);
        target
            .restore_sync_snapshot(&empty)
            .expect("restore empty snapshot");
        assert_eq!(target.export_sync_snapshot().expect("empty export"), empty);
        assert!(target
            .list_tasks(day(2026, 12, 20))
            .expect("wiped")
            .is_empty());
        assert_eq!(target.get_day_tag(tag.id).expect("wiped tag"), None);
    }
}
