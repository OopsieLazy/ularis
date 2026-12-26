//! Project storage: projects, one-level subtask tasks, milestones, and simple
//! finish-to-start dependencies (ADR 0027).
//!
//! Project tasks are ordinary rows in `tasks` with `project_id` set, so Today,
//! day details, heatmap summaries, exports, backups, and sync all keep working.
//! A task may have at most one parent (`parent_task_id`) and subtasks cannot
//! themselves have subtasks. Parent completion rolls up from direct children.
//! Finish-to-start dependencies push successors forward minimally when a
//! predecessor moves or a new link is added; cycles are rejected.

use std::collections::{BTreeSet, HashMap};

use chrono::{Days, NaiveDate};
use rusqlite::{params, Connection, OptionalExtension, Row};
use uuid::Uuid;

use crate::domain::{Project, ProjectDependency, ProjectDetail, ProjectSummary, Task};
use crate::error::CoreError;
use crate::validation::{validate_project_title, validate_title};

use super::codec::{format_date, format_timestamp, now_utc, parse_stored_timestamp};
use super::task_repo::{
    find_active_task, sync_parent_after_child_change, task_not_found, TaskRow, TASK_COLUMNS,
};
use super::Database;

const PROJECT_COLUMNS: &str = "id, title, created_at, updated_at";

struct ProjectRow {
    id: String,
    title: String,
    created_at: String,
    updated_at: String,
}

impl ProjectRow {
    fn from_row(row: &Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            id: row.get(0)?,
            title: row.get(1)?,
            created_at: row.get(2)?,
            updated_at: row.get(3)?,
        })
    }

    fn into_project(self) -> Result<Project, CoreError> {
        let id = Uuid::parse_str(&self.id)
            .map_err(|_| CoreError::CorruptData(format!("invalid project id '{}'", self.id)))?;
        Ok(Project {
            id,
            title: self.title,
            created_at: parse_stored_timestamp(&self.created_at, "created_at")?,
            updated_at: parse_stored_timestamp(&self.updated_at, "updated_at")?,
        })
    }
}

fn project_not_found(id: Uuid) -> CoreError {
    CoreError::NotFound {
        entity: "project",
        id: id.to_string(),
    }
}

fn dependency_not_found(id: Uuid) -> CoreError {
    CoreError::NotFound {
        entity: "project dependency",
        id: id.to_string(),
    }
}

fn find_project(conn: &Connection, id: Uuid) -> Result<Option<Project>, CoreError> {
    let sql =
        format!("SELECT {PROJECT_COLUMNS} FROM projects WHERE id = ?1 AND deleted_at IS NULL");
    let row = conn
        .query_row(&sql, params![id.to_string()], ProjectRow::from_row)
        .optional()?;
    row.map(ProjectRow::into_project).transpose()
}

fn load_project_tasks(conn: &Connection, project_id: Uuid) -> Result<Vec<Task>, CoreError> {
    let sql = format!(
        "SELECT {TASK_COLUMNS}
         FROM tasks
         WHERE project_id = ?1 AND deleted_at IS NULL
         ORDER BY task_date ASC, created_at ASC, id ASC"
    );
    let mut statement = conn.prepare(&sql)?;
    let rows = statement.query_map(params![project_id.to_string()], TaskRow::from_row)?;
    let mut tasks = Vec::new();
    for row in rows {
        tasks.push(row?.into_task()?);
    }
    Ok(tasks)
}

fn load_project_dependencies(
    conn: &Connection,
    project_id: Uuid,
) -> Result<Vec<ProjectDependency>, CoreError> {
    let mut statement = conn.prepare(
        "SELECT id, project_id, predecessor_task_id, successor_task_id, created_at, updated_at
         FROM project_dependencies
         WHERE project_id = ?1 AND deleted_at IS NULL
         ORDER BY created_at ASC, id ASC",
    )?;
    let rows = statement.query_map(params![project_id.to_string()], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
            row.get::<_, String>(3)?,
            row.get::<_, String>(4)?,
            row.get::<_, String>(5)?,
        ))
    })?;
    let mut out = Vec::new();
    for row in rows {
        let (id, project_id, predecessor, successor, created_at, updated_at) = row?;
        out.push(ProjectDependency {
            id: Uuid::parse_str(&id)
                .map_err(|_| CoreError::CorruptData(format!("invalid dependency id '{id}'")))?,
            project_id: Uuid::parse_str(&project_id).map_err(|_| {
                CoreError::CorruptData(format!("invalid dependency project id '{project_id}'"))
            })?,
            predecessor_task_id: Uuid::parse_str(&predecessor).map_err(|_| {
                CoreError::CorruptData(format!("invalid predecessor task id '{predecessor}'"))
            })?,
            successor_task_id: Uuid::parse_str(&successor).map_err(|_| {
                CoreError::CorruptData(format!("invalid successor task id '{successor}'"))
            })?,
            created_at: parse_stored_timestamp(&created_at, "created_at")?,
            updated_at: parse_stored_timestamp(&updated_at, "updated_at")?,
        });
    }
    Ok(out)
}

fn normalize_task_dates(
    task_date: NaiveDate,
    end_date: Option<NaiveDate>,
    is_milestone: bool,
) -> Result<Option<NaiveDate>, CoreError> {
    if is_milestone {
        if end_date.is_some() {
            return Err(CoreError::Validation(
                "Milestones use a single date; leave the end date empty.".to_owned(),
            ));
        }
        return Ok(None);
    }
    if let Some(end) = end_date {
        if end < task_date {
            return Err(CoreError::Validation(
                "End date cannot be before the start date.".to_owned(),
            ));
        }
        return Ok(Some(end));
    }
    Ok(None)
}

/// True when `target` is reachable from `start` through existing edges.
fn reaches(edges: &[(Uuid, Uuid)], start: Uuid, target: Uuid) -> bool {
    let mut stack = vec![start];
    let mut seen = BTreeSet::new();
    while let Some(node) = stack.pop() {
        if node == target {
            return true;
        }
        if !seen.insert(node) {
            continue;
        }
        for (pred, succ) in edges {
            if *pred == node {
                stack.push(*succ);
            }
        }
    }
    false
}

/// Push tasks forward minimally so every active dependency is finish-to-start:
/// `successor.task_date >= predecessor.effective_end_date + 1`. Only later
/// dates move; durations are preserved for multi-day bars. Nodes in an
/// unexpected cycle are left untouched so corrupt sync data cannot loop.
fn enforce_project_schedule(
    conn: &Connection,
    project_id: Uuid,
    now_text: &str,
) -> Result<(), CoreError> {
    let tasks = load_project_tasks(conn, project_id)?;
    if tasks.is_empty() {
        return Ok(());
    }
    let dependencies = load_project_dependencies(conn, project_id)?;
    let mut by_id: HashMap<Uuid, Task> = tasks.into_iter().map(|task| (task.id, task)).collect();
    let mut edges: Vec<(Uuid, Uuid)> = Vec::new();
    for dep in &dependencies {
        if dep.predecessor_task_id != dep.successor_task_id
            && by_id.contains_key(&dep.predecessor_task_id)
            && by_id.contains_key(&dep.successor_task_id)
        {
            edges.push((dep.predecessor_task_id, dep.successor_task_id));
        }
    }
    if edges.is_empty() {
        return Ok(());
    }

    let mut indegree: HashMap<Uuid, usize> = by_id.keys().map(|id| (*id, 0usize)).collect();
    for (_, succ) in &edges {
        if let Some(count) = indegree.get_mut(succ) {
            *count += 1;
        }
    }
    let mut ready: BTreeSet<Uuid> = indegree
        .iter()
        .filter(|(_, count)| **count == 0)
        .map(|(id, _)| *id)
        .collect();
    let mut order = Vec::with_capacity(by_id.len());
    while let Some(node) = ready.iter().next().copied() {
        ready.remove(&node);
        order.push(node);
        for (pred, succ) in &edges {
            if *pred == node {
                if let Some(count) = indegree.get_mut(succ) {
                    *count = count.saturating_sub(1);
                    if *count == 0 {
                        ready.insert(*succ);
                    }
                }
            }
        }
    }

    let mut changed: Vec<(Uuid, NaiveDate, Option<NaiveDate>)> = Vec::new();
    for node in order {
        let mut min_start: Option<NaiveDate> = None;
        for (pred, succ) in &edges {
            if *succ != node {
                continue;
            }
            let Some(pred_task) = by_id.get(pred) else {
                continue;
            };
            let Some(next_day) = pred_task
                .effective_end_date()
                .checked_add_days(Days::new(1))
            else {
                continue;
            };
            min_start = Some(match min_start {
                Some(current) => current.max(next_day),
                None => next_day,
            });
        }
        let Some(min_start) = min_start else {
            continue;
        };
        let Some(task) = by_id.get(&node) else {
            continue;
        };
        if task.task_date >= min_start {
            continue;
        }
        let delta = (min_start - task.task_date).num_days().max(0);
        let new_start = min_start;
        let new_end = if task.is_milestone {
            None
        } else {
            task.end_date
                .and_then(|end| end.checked_add_days(Days::new(delta as u64)))
        };
        let mut updated = task.clone();
        updated.task_date = new_start;
        updated.end_date = new_end;
        by_id.insert(node, updated);
        changed.push((node, new_start, new_end));
    }

    for (id, task_date, end_date) in changed {
        conn.execute(
            "UPDATE tasks
             SET task_date = ?1, end_date = ?2, updated_at = ?3
             WHERE id = ?4 AND deleted_at IS NULL",
            params![
                format_date(task_date),
                end_date.map(format_date),
                now_text,
                id.to_string(),
            ],
        )?;
    }
    Ok(())
}

impl Database {
    /// Create an empty project.
    pub fn create_project(&mut self, title: &str) -> Result<Project, CoreError> {
        let title = validate_project_title(title)?;
        let now = now_utc();
        let project = Project {
            id: Uuid::now_v7(),
            title,
            created_at: now,
            updated_at: now,
        };
        let now_text = format_timestamp(now);
        self.conn.execute(
            "INSERT INTO projects (id, title, created_at, updated_at, deleted_at)
             VALUES (?1, ?2, ?3, ?3, NULL)",
            params![project.id.to_string(), project.title, now_text],
        )?;
        Ok(project)
    }

    /// Rename a project without changing its tasks/timeline.
    pub fn rename_project(&mut self, id: Uuid, title: &str) -> Result<Project, CoreError> {
        let title = validate_project_title(title)?;
        let now = now_utc();
        let now_text = format_timestamp(now);
        let changed = self.conn.execute(
            "UPDATE projects SET title = ?1, updated_at = ?2
             WHERE id = ?3 AND deleted_at IS NULL",
            params![title, now_text, id.to_string()],
        )?;
        if changed == 0 {
            return Err(project_not_found(id));
        }
        let mut project = find_project(&self.conn, id)?.ok_or_else(|| project_not_found(id))?;
        project.updated_at = now;
        Ok(project)
    }

    /// Soft-delete a project; its active tasks remain as ordinary tasks and
    /// their project/parent/range fields are cleared so no orphans remain.
    pub fn delete_project(&mut self, id: Uuid) -> Result<(), CoreError> {
        let tx = self.conn.transaction()?;
        let project = find_project(&tx, id)?.ok_or_else(|| project_not_found(id))?;
        let now_text = format_timestamp(now_utc());
        tx.execute(
            "UPDATE projects SET deleted_at = ?1, updated_at = ?1
             WHERE id = ?2 AND deleted_at IS NULL",
            params![now_text, project.id.to_string()],
        )?;
        tx.execute(
            "UPDATE tasks
             SET project_id = NULL, parent_task_id = NULL, end_date = NULL,
                 is_milestone = 0, updated_at = ?1
             WHERE project_id = ?2 AND deleted_at IS NULL",
            params![now_text, id.to_string()],
        )?;
        tx.execute(
            "UPDATE project_dependencies SET deleted_at = ?1, updated_at = ?1
             WHERE project_id = ?2 AND deleted_at IS NULL",
            params![now_text, id.to_string()],
        )?;
        tx.commit()?;
        Ok(())
    }

    /// Project cards with roll-up counts (top-level tasks) and date spans.
    pub fn list_projects(&self) -> Result<Vec<ProjectSummary>, CoreError> {
        let mut statement = self.conn.prepare(
            "SELECT id, title, created_at, updated_at
             FROM projects
             WHERE deleted_at IS NULL
             ORDER BY created_at ASC, id ASC",
        )?;
        let rows = statement.query_map([], ProjectRow::from_row)?;
        let mut projects = Vec::new();
        for row in rows {
            projects.push(row?.into_project()?);
        }
        let mut summaries = Vec::with_capacity(projects.len());
        for project in projects {
            let tasks = load_project_tasks(&self.conn, project.id)?;
            let top_level: Vec<&Task> = tasks
                .iter()
                .filter(|task| task.parent_task_id.is_none())
                .collect();
            let task_count = top_level.len() as u32;
            let completed_count = top_level
                .iter()
                .filter(|task| task.completed_at.is_some())
                .count() as u32;
            let start_date = tasks.iter().map(|task| task.task_date).min();
            let end_date = tasks.iter().map(Task::effective_end_date).max();
            summaries.push(ProjectSummary {
                project,
                task_count,
                completed_count,
                start_date,
                end_date,
            });
        }
        Ok(summaries)
    }

    /// One project's active tasks (ordered by start date) and dependencies.
    pub fn get_project_detail(&self, id: Uuid) -> Result<ProjectDetail, CoreError> {
        let project = find_project(&self.conn, id)?.ok_or_else(|| project_not_found(id))?;
        Ok(ProjectDetail {
            tasks: load_project_tasks(&self.conn, id)?,
            dependencies: load_project_dependencies(&self.conn, id)?,
            project,
        })
    }

    /// Create an open project task or one-level subtask. Milestones use only
    /// `task_date`; ordinary tasks may span `task_date..=end_date`.
    #[allow(clippy::too_many_arguments)]
    pub fn create_project_task(
        &mut self,
        project_id: Uuid,
        title: &str,
        task_date: NaiveDate,
        end_date: Option<NaiveDate>,
        is_milestone: bool,
        parent_task_id: Option<Uuid>,
    ) -> Result<Task, CoreError> {
        let title = validate_title(title)?;
        let end_date = normalize_task_dates(task_date, end_date, is_milestone)?;
        let tx = self.conn.transaction()?;
        find_project(&tx, project_id)?.ok_or_else(|| project_not_found(project_id))?;

        if let Some(parent_id) = parent_task_id {
            let parent =
                find_active_task(&tx, parent_id)?.ok_or_else(|| task_not_found(parent_id))?;
            if parent.project_id != Some(project_id) {
                return Err(CoreError::Validation(
                    "Parent task must belong to this project.".to_owned(),
                ));
            }
            if parent.parent_task_id.is_some() {
                return Err(CoreError::Validation(
                    "Subtasks can only be one level deep.".to_owned(),
                ));
            }
            if parent.is_milestone {
                return Err(CoreError::Validation(
                    "Milestones can't have subtasks.".to_owned(),
                ));
            }
        }

        let now = now_utc();
        let now_text = format_timestamp(now);
        let task = Task {
            id: Uuid::now_v7(),
            title,
            notes: String::new(),
            waiting_on: String::new(),
            task_date,
            completed_at: None,
            routine_id: None,
            project_id: Some(project_id),
            parent_task_id,
            end_date,
            is_milestone,
            created_at: now,
            updated_at: now,
        };
        tx.execute(
            "INSERT INTO tasks
                (id, title, notes, task_date, completed_at, created_at, updated_at, deleted_at,
                 routine_id, waiting_on, project_id, parent_task_id, end_date, is_milestone)
             VALUES (?1, ?2, '', ?3, NULL, ?4, ?4, NULL, NULL, '', ?5, ?6, ?7, ?8)",
            params![
                task.id.to_string(),
                task.title,
                format_date(task.task_date),
                now_text,
                project_id.to_string(),
                parent_task_id.map(|id| id.to_string()),
                task.end_date.map(format_date),
                i64::from(task.is_milestone),
            ],
        )?;
        if let Some(parent_id) = parent_task_id {
            sync_parent_after_child_change(&tx, parent_id, &now_text)?;
        }
        tx.commit()?;
        Ok(task)
    }

    /// Edit a project task's title, dates, and milestone flag. Dependency
    /// constraints are applied afterward (the saved task may shift forward).
    pub fn update_project_task(
        &mut self,
        id: Uuid,
        title: &str,
        task_date: NaiveDate,
        end_date: Option<NaiveDate>,
        is_milestone: bool,
    ) -> Result<Task, CoreError> {
        let title = validate_title(title)?;
        let end_date = normalize_task_dates(task_date, end_date, is_milestone)?;
        let tx = self.conn.transaction()?;
        let task = find_active_task(&tx, id)?.ok_or_else(|| task_not_found(id))?;
        let project_id = task.project_id.ok_or_else(|| {
            CoreError::Validation("Only project tasks can be edited here.".to_owned())
        })?;
        if task.routine_id.is_some() {
            return Err(CoreError::Validation(
                "Recurring task occurrences can't be edited as project tasks.".to_owned(),
            ));
        }
        if is_milestone {
            let has_children: bool = tx.query_row(
                "SELECT EXISTS(
                    SELECT 1 FROM tasks WHERE parent_task_id = ?1 AND deleted_at IS NULL
                 )",
                params![id.to_string()],
                |row| row.get(0),
            )?;
            if has_children {
                return Err(CoreError::Validation(
                    "Milestones can't have subtasks.".to_owned(),
                ));
            }
        }
        let now_text = format_timestamp(now_utc());
        tx.execute(
            "UPDATE tasks
             SET title = ?1, task_date = ?2, end_date = ?3, is_milestone = ?4, updated_at = ?5
             WHERE id = ?6 AND deleted_at IS NULL",
            params![
                title,
                format_date(task_date),
                end_date.map(format_date),
                i64::from(is_milestone),
                now_text,
                id.to_string(),
            ],
        )?;
        enforce_project_schedule(&tx, project_id, &now_text)?;
        let updated = find_active_task(&tx, id)?.ok_or_else(|| task_not_found(id))?;
        tx.commit()?;
        Ok(updated)
    }

    /// Add a finish-to-start dependency (rejects duplicates and cycles), then
    /// push the successor forward if it starts before the predecessor ends.
    pub fn add_project_dependency(
        &mut self,
        project_id: Uuid,
        predecessor_task_id: Uuid,
        successor_task_id: Uuid,
    ) -> Result<ProjectDependency, CoreError> {
        if predecessor_task_id == successor_task_id {
            return Err(CoreError::Validation(
                "A task can't depend on itself.".to_owned(),
            ));
        }
        let tx = self.conn.transaction()?;
        find_project(&tx, project_id)?.ok_or_else(|| project_not_found(project_id))?;
        let predecessor = find_active_task(&tx, predecessor_task_id)?
            .ok_or_else(|| task_not_found(predecessor_task_id))?;
        let successor = find_active_task(&tx, successor_task_id)?
            .ok_or_else(|| task_not_found(successor_task_id))?;
        if predecessor.project_id != Some(project_id) || successor.project_id != Some(project_id) {
            return Err(CoreError::Validation(
                "Both tasks must belong to this project.".to_owned(),
            ));
        }
        let existing = load_project_dependencies(&tx, project_id)?;
        if existing.iter().any(|dep| {
            dep.predecessor_task_id == predecessor_task_id
                && dep.successor_task_id == successor_task_id
        }) {
            return Err(CoreError::Validation(
                "That dependency already exists.".to_owned(),
            ));
        }
        let edges: Vec<(Uuid, Uuid)> = existing
            .iter()
            .map(|dep| (dep.predecessor_task_id, dep.successor_task_id))
            .collect();
        if reaches(&edges, successor_task_id, predecessor_task_id) {
            return Err(CoreError::Validation(
                "That dependency would create a cycle.".to_owned(),
            ));
        }

        let now = now_utc();
        let now_text = format_timestamp(now);
        let dependency = ProjectDependency {
            id: Uuid::now_v7(),
            project_id,
            predecessor_task_id,
            successor_task_id,
            created_at: now,
            updated_at: now,
        };
        tx.execute(
            "INSERT INTO project_dependencies
                (id, project_id, predecessor_task_id, successor_task_id, created_at, updated_at,
                 deleted_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?5, NULL)",
            params![
                dependency.id.to_string(),
                project_id.to_string(),
                predecessor_task_id.to_string(),
                successor_task_id.to_string(),
                now_text,
            ],
        )?;
        enforce_project_schedule(&tx, project_id, &now_text)?;
        tx.commit()?;
        Ok(dependency)
    }

    /// Remove one finish-to-start dependency (does not move task dates back).
    pub fn remove_project_dependency(&mut self, id: Uuid) -> Result<(), CoreError> {
        let now_text = format_timestamp(now_utc());
        let changed = self.conn.execute(
            "UPDATE project_dependencies SET deleted_at = ?1, updated_at = ?1
             WHERE id = ?2 AND deleted_at IS NULL",
            params![now_text, id.to_string()],
        )?;
        if changed == 0 {
            return Err(dependency_not_found(id));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::ProjectDetail;

    fn day(year: i32, month: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(year, month, day).expect("valid test date")
    }

    fn in_memory() -> Database {
        Database::open_in_memory().expect("open memory db")
    }

    fn find_task(detail: &ProjectDetail, id: Uuid) -> &Task {
        detail
            .tasks
            .iter()
            .find(|task| task.id == id)
            .expect("task in detail")
    }

    #[test]
    fn project_crud_subtasks_milestones_and_summary_rollup() {
        let mut db = in_memory();
        let project = db.create_project("  Launch  ").expect("project");
        assert_eq!(project.title, "Launch");
        let renamed = db.rename_project(project.id, "Launch v2").expect("rename");
        assert_eq!(renamed.title, "Launch v2");

        let parent = db
            .create_project_task(
                project.id,
                "Build",
                day(2026, 12, 20),
                Some(day(2026, 12, 22)),
                false,
                None,
            )
            .expect("parent");
        let subtask_a = db
            .create_project_task(
                project.id,
                "Draft",
                day(2026, 12, 20),
                None,
                false,
                Some(parent.id),
            )
            .expect("subtask a");
        let subtask_b = db
            .create_project_task(
                project.id,
                "Review",
                day(2026, 12, 21),
                None,
                false,
                Some(parent.id),
            )
            .expect("subtask b");
        let milestone = db
            .create_project_task(project.id, "Ship", day(2026, 12, 24), None, true, None)
            .expect("milestone");
        assert!(milestone.is_milestone);
        assert!(milestone.end_date.is_none());

        // Project tasks remain ordinary day tasks on their start date.
        assert_eq!(db.list_tasks(day(2026, 12, 20)).expect("day").len(), 2);

        // One subtask level only.
        assert!(matches!(
            db.create_project_task(
                project.id,
                "Too deep",
                day(2026, 12, 21),
                None,
                false,
                Some(subtask_a.id),
            ),
            Err(CoreError::Validation(_))
        ));

        let detail = db.get_project_detail(project.id).expect("detail");
        assert_eq!(detail.tasks.len(), 4);
        let summary = db.list_projects().expect("list").remove(0);
        assert_eq!(summary.task_count, 2, "two top-level tasks");
        assert_eq!(summary.completed_count, 0);
        assert_eq!(summary.start_date, Some(day(2026, 12, 20)));
        assert_eq!(summary.end_date, Some(day(2026, 12, 24)));

        // Completing all direct subtasks rolls the parent up to complete.
        db.toggle_task(subtask_a.id).expect("done a");
        assert!(
            find_task(&db.get_project_detail(project.id).expect("d"), parent.id)
                .completed_at
                .is_none()
        );
        db.toggle_task(subtask_b.id).expect("done b");
        assert!(
            find_task(&db.get_project_detail(project.id).expect("d"), parent.id)
                .completed_at
                .is_some()
        );
        let summary = db.list_projects().expect("list").remove(0);
        assert_eq!(summary.completed_count, 1);

        // Reopening one subtask reopens the parent; toggling the parent then
        // completes every direct subtask together.
        db.toggle_task(subtask_a.id).expect("reopen a");
        assert!(
            find_task(&db.get_project_detail(project.id).expect("d"), parent.id)
                .completed_at
                .is_none()
        );
        db.toggle_task(parent.id).expect("complete parent");
        let detail = db.get_project_detail(project.id).expect("detail");
        assert!(find_task(&detail, subtask_a.id).completed_at.is_some());
        assert!(find_task(&detail, subtask_b.id).completed_at.is_some());
        assert!(find_task(&detail, parent.id).completed_at.is_some());

        // Deleting a parent keeps active subtasks as top-level tasks.
        let another_parent = db
            .create_project_task(project.id, "Another", day(2026, 12, 22), None, false, None)
            .expect("another parent");
        let kept = db
            .create_project_task(
                project.id,
                "Kept child",
                day(2026, 12, 22),
                None,
                false,
                Some(another_parent.id),
            )
            .expect("child");
        db.delete_task(another_parent.id).expect("delete parent");
        let detail = db.get_project_detail(project.id).expect("detail");
        let kept_task = find_task(&detail, kept.id);
        assert!(kept_task.parent_task_id.is_none());
        assert!(kept_task.project_id == Some(project.id));

        // Deleting the project detaches surviving tasks as ordinary tasks.
        db.delete_project(project.id).expect("delete project");
        assert!(db.list_projects().expect("list").is_empty());
        assert!(db.get_project_detail(project.id).is_err());
        let detached = db.list_tasks(day(2026, 12, 20)).expect("day");
        assert!(detached.iter().all(|task| task.project_id.is_none()
            && task.parent_task_id.is_none()
            && task.end_date.is_none()
            && !task.is_milestone));
    }

    #[test]
    fn project_task_validation_rejects_bad_dates_and_shapes() {
        let mut db = in_memory();
        let project = db.create_project("Validation").expect("project");
        let other = db.create_project("Other").expect("other project");
        let other_task = db
            .create_project_task(other.id, "Elsewhere", day(2026, 12, 20), None, false, None)
            .expect("other task");
        assert!(matches!(
            db.create_project_task(project.id, " ", day(2026, 12, 20), None, false, None),
            Err(CoreError::Validation(_))
        ));
        assert!(matches!(
            db.create_project_task(
                project.id,
                "Bad dates",
                day(2026, 12, 20),
                Some(day(2026, 12, 19)),
                false,
                None,
            ),
            Err(CoreError::Validation(_))
        ));
        assert!(matches!(
            db.create_project_task(
                project.id,
                "Bad milestone",
                day(2026, 12, 20),
                Some(day(2026, 12, 20)),
                true,
                None,
            ),
            Err(CoreError::Validation(_))
        ));
        assert!(matches!(
            db.create_project_task(
                project.id,
                "Cross project parent",
                day(2026, 12, 20),
                None,
                false,
                Some(other_task.id),
            ),
            Err(CoreError::Validation(_))
        ));
        assert!(matches!(
            db.create_project_task(
                project.id,
                "Missing parent",
                day(2026, 12, 20),
                None,
                false,
                Some(Uuid::now_v7()),
            ),
            Err(CoreError::NotFound { entity: "task", .. })
        ));
        let ordinary = db
            .create_task("Normal", "", day(2026, 12, 20))
            .expect("ordinary");
        assert!(matches!(
            db.update_project_task(ordinary.id, "Normal", day(2026, 12, 21), None, false),
            Err(CoreError::Validation(_))
        ));
        assert!(matches!(
            db.transfer_task(other_task.id, day(2026, 12, 21)),
            Err(CoreError::Validation(_))
        ));
    }

    #[test]
    fn dependencies_shift_successors_and_reject_cycles_and_duplicates() {
        let mut db = in_memory();
        let project = db.create_project("Plan").expect("project");
        let a = db
            .create_project_task(
                project.id,
                "A",
                day(2026, 12, 20),
                Some(day(2026, 12, 22)),
                false,
                None,
            )
            .expect("a");
        let b = db
            .create_project_task(project.id, "B", day(2026, 12, 20), None, false, None)
            .expect("b");
        let c = db
            .create_project_task(
                project.id,
                "C",
                day(2026, 12, 21),
                Some(day(2026, 12, 21)),
                false,
                None,
            )
            .expect("c");

        let ab = db
            .add_project_dependency(project.id, a.id, b.id)
            .expect("a -> b");
        // B shifts to Dec 23 (day after A's inclusive end Dec 22).
        let detail = db.get_project_detail(project.id).expect("detail");
        assert_eq!(find_task(&detail, b.id).task_date, day(2026, 12, 23));
        assert!(find_task(&detail, b.id).end_date.is_none());

        // Duplicate rejected.
        assert!(matches!(
            db.add_project_dependency(project.id, a.id, b.id),
            Err(CoreError::Validation(_))
        ));
        // Cycle rejected: b -> a would close a loop through a -> b.
        assert!(matches!(
            db.add_project_dependency(project.id, b.id, a.id),
            Err(CoreError::Validation(_))
        ));
        // Self dependency rejected; cross-project/missing tasks rejected.
        assert!(matches!(
            db.add_project_dependency(project.id, a.id, a.id),
            Err(CoreError::Validation(_))
        ));
        assert!(matches!(
            db.add_project_dependency(project.id, a.id, Uuid::now_v7()),
            Err(CoreError::NotFound { entity: "task", .. })
        ));

        // b -> c shifts C to Dec 24, then updating A moves the whole chain.
        db.add_project_dependency(project.id, b.id, c.id)
            .expect("b -> c");
        let detail = db.get_project_detail(project.id).expect("detail");
        assert_eq!(find_task(&detail, c.id).task_date, day(2026, 12, 24));
        db.update_project_task(a.id, "A", day(2026, 12, 25), Some(day(2026, 12, 27)), false)
            .expect("move A");
        let detail = db.get_project_detail(project.id).expect("detail");
        assert_eq!(find_task(&detail, b.id).task_date, day(2026, 12, 28));
        assert_eq!(find_task(&detail, c.id).task_date, day(2026, 12, 29));

        // A multi-day successor keeps its duration when pushed.
        let d = db
            .create_project_task(
                project.id,
                "D",
                day(2026, 12, 20),
                Some(day(2026, 12, 22)),
                false,
                None,
            )
            .expect("d");
        db.add_project_dependency(project.id, a.id, d.id)
            .expect("a -> d");
        let detail = db.get_project_detail(project.id).expect("detail");
        let d_task = find_task(&detail, d.id);
        assert_eq!(d_task.task_date, day(2026, 12, 28));
        assert_eq!(d_task.end_date, Some(day(2026, 12, 30)));

        // Removing a dependency works once and leaves dates alone.
        db.remove_project_dependency(ab.id).expect("remove");
        assert!(matches!(
            db.remove_project_dependency(ab.id),
            Err(CoreError::NotFound {
                entity: "project dependency",
                ..
            })
        ));
    }
}
