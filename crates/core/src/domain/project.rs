//! Projects, one-level subtasks, milestones, dependencies, working calendars,
//! baselines, and lightweight resource metadata (ADR 0027 + ADR 0028).
//!
//! A project groups ordinary task rows (`tasks.project_id`) so a larger goal
//! can be split into tasks and subtasks (`parent_task_id`, one level only) and
//! shown on a focused timeline. Project tasks remain normal tasks for Today,
//! day details, exports, backup, and sync.
//!
//! Dates are inclusive calendar dates. Scheduling shifts successors forward in
//! minimal working-day steps using the project's working weekdays and explicit
//! non-working dates. Dependency types follow the conventional FS/SS/FF/SF
//! abbreviations (finish-to-start, start-to-start, finish-to-finish,
//! start-to-finish) with a non-negative working-day lag. Critical path and
//! float are derived read-only values for the UI.

use std::collections::{BTreeSet, HashMap, HashSet};

use chrono::{DateTime, Days, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::domain::routine::{mask_contains_date, weekdays_to_mask, ALL_WEEKDAYS};
use crate::domain::Task;
use crate::error::CoreError;
use crate::validation::{
    validate_cost_cents, validate_lag_days, validate_project_title, PROJECT_NON_WORKING_DATES_MAX,
};

/// Default working weekdays: every day, so existing projects keep their dates.
pub fn default_work_weekdays() -> Vec<u8> {
    ALL_WEEKDAYS.to_vec()
}

/// Validate project working weekdays and return sorted unique ISO weekdays.
pub fn normalize_work_weekdays(raw: &[u8]) -> Result<Vec<u8>, CoreError> {
    if raw.is_empty() {
        return Err(CoreError::Validation(
            "Choose at least one working day for the project.".to_owned(),
        ));
    }
    for &day in raw {
        if !(1..=7).contains(&day) {
            return Err(CoreError::Validation(
                "Working weekdays must be between 1 (Monday) and 7 (Sunday).".to_owned(),
            ));
        }
    }
    let set: BTreeSet<u8> = raw.iter().copied().collect();
    Ok(set.into_iter().collect())
}

/// Convert a stored project working-weekday mask to sorted ISO weekdays.
pub fn project_weekdays_from_mask(mask: u8) -> Result<Vec<u8>, CoreError> {
    if !(1..=127).contains(&mask) {
        return Err(CoreError::CorruptData(format!(
            "invalid project work weekdays mask {mask}"
        )));
    }
    Ok((1..=7).filter(|day| mask & (1 << (day - 1)) != 0).collect())
}

/// Validate project non-working dates (sorted, deduplicated, bounded).
pub fn normalize_non_working_dates(raw: &[NaiveDate]) -> Result<Vec<NaiveDate>, CoreError> {
    let set: BTreeSet<NaiveDate> = raw.iter().copied().collect();
    if set.len() > PROJECT_NON_WORKING_DATES_MAX {
        return Err(CoreError::Validation(format!(
            "A project can have at most {PROJECT_NON_WORKING_DATES_MAX} non-working dates."
        )));
    }
    Ok(set.into_iter().collect())
}

/// Working-day calendar for one project. Every scheduling rule uses this so
/// dependency shifting and critical path agree across desktop, server, and
/// lazy browser backends.
#[derive(Debug, Clone)]
pub struct WorkCalendar {
    mask: u8,
    non_working: BTreeSet<NaiveDate>,
}

fn date_range_error() -> CoreError {
    CoreError::Validation("The schedule date is outside the supported calendar range.".to_owned())
}

impl WorkCalendar {
    pub fn new(weekdays: &[u8], non_working_dates: &[NaiveDate]) -> Result<Self, CoreError> {
        let normalized = normalize_work_weekdays(weekdays)?;
        let mask = weekdays_to_mask(&normalized)?;
        Ok(Self {
            mask,
            non_working: non_working_dates.iter().copied().collect(),
        })
    }

    pub fn mask(&self) -> u8 {
        self.mask
    }

    pub fn is_working_day(&self, date: NaiveDate) -> bool {
        mask_contains_date(self.mask, date) && !self.non_working.contains(&date)
    }

    /// First working day on or after `date`.
    pub fn on_or_after(&self, date: NaiveDate) -> Option<NaiveDate> {
        let mut cursor = date;
        // At most the excluded dates + one full week can be skipped; 500
        // exclusions is the validation cap, with headroom for safety.
        for _ in 0..(self.non_working.len() + 8) {
            if self.is_working_day(cursor) {
                return Some(cursor);
            }
            cursor = cursor.succ_opt()?;
        }
        None
    }

    /// Last working day on or before `date`.
    pub fn on_or_before(&self, date: NaiveDate) -> Option<NaiveDate> {
        let mut cursor = date;
        for _ in 0..(self.non_working.len() + 8) {
            if self.is_working_day(cursor) {
                return Some(cursor);
            }
            cursor = cursor.pred_opt()?;
        }
        None
    }

    /// First working day strictly after `date`.
    pub fn next_after(&self, date: NaiveDate) -> Option<NaiveDate> {
        self.on_or_after(date.succ_opt()?)
    }

    /// Last working day strictly before `date`.
    pub fn prev_before(&self, date: NaiveDate) -> Option<NaiveDate> {
        self.on_or_before(date.pred_opt()?)
    }

    /// Starting from the first working day on/after `date`, move forward
    /// `days` working days (0 keeps that first working day).
    pub fn advance(&self, date: NaiveDate, days: u32) -> Option<NaiveDate> {
        let mut cursor = self.on_or_after(date)?;
        for _ in 0..days {
            cursor = self.next_after(cursor)?;
        }
        Some(cursor)
    }

    /// Starting from the last working day on/before `date`, move backward
    /// `days` working days (0 keeps that first working day).
    pub fn retreat(&self, date: NaiveDate, days: u32) -> Option<NaiveDate> {
        let mut cursor = self.on_or_before(date)?;
        for _ in 0..days {
            cursor = self.prev_before(cursor)?;
        }
        Some(cursor)
    }

    /// Inclusive count of working days in `[start, end]`.
    pub fn working_days_inclusive(&self, start: NaiveDate, end: NaiveDate) -> i64 {
        if end < start {
            return 0;
        }
        let total_days = (end - start).num_days() + 1;
        let full_weeks = total_days / 7;
        let rem = total_days % 7;
        let mut count = full_weeks * i64::from(self.mask.count_ones());
        for offset in 0..rem {
            if let Some(day) = start.checked_add_days(Days::new((full_weeks * 7 + offset) as u64)) {
                if mask_contains_date(self.mask, day) {
                    count += 1;
                }
            }
        }
        for date in self.non_working.range(start..=end) {
            if mask_contains_date(self.mask, *date) {
                count = (count - 1).max(0);
            }
        }
        count
    }

    /// Working days in `(start, end]`.
    pub fn working_days_between_exclusive(&self, start: NaiveDate, end: NaiveDate) -> i64 {
        if end <= start {
            return 0;
        }
        let inclusive = self.working_days_inclusive(start, end);
        if self.is_working_day(start) {
            (inclusive - 1).max(0)
        } else {
            inclusive
        }
    }

    fn duration_working_days(&self, task: &Task) -> u32 {
        self.working_days_inclusive(task.task_date, task.effective_end_date())
            .max(1) as u32
    }

    fn effective_end_for_start(
        &self,
        task: &Task,
        start: NaiveDate,
        duration: u32,
    ) -> Result<NaiveDate, CoreError> {
        if task.is_milestone || task.end_date.is_none() {
            Ok(start)
        } else {
            self.advance(start, duration.saturating_sub(1))
                .ok_or_else(date_range_error)
        }
    }
}

/// A named container for a larger task split into one subtask level.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    /// Client-generated UUIDv7, stable across offline use and sync.
    pub id: Uuid,
    /// Trimmed project name, 1–200 characters.
    pub title: String,
    /// Working ISO weekdays (1 = Monday … 7 = Sunday), sorted and unique.
    /// All seven days is the default so existing projects keep their dates.
    #[serde(default = "default_work_weekdays")]
    pub work_weekdays: Vec<u8>,
    /// Explicit non-working dates (excluded from shifts and critical path).
    #[serde(default)]
    pub non_working_dates: Vec<NaiveDate>,
    /// Optional plain currency label such as `$` or `USD` (empty when unused).
    #[serde(default)]
    pub currency: String,
    /// UTC timestamp when the current baseline was saved, if any.
    #[serde(default)]
    pub baseline_saved_at: Option<DateTime<Utc>>,
    /// Row creation time in UTC.
    pub created_at: DateTime<Utc>,
    /// Last modification time in UTC.
    pub updated_at: DateTime<Utc>,
}

impl Project {
    /// Build the working-day calendar for this project.
    pub fn work_calendar(&self) -> Result<WorkCalendar, CoreError> {
        WorkCalendar::new(&self.work_weekdays, &self.non_working_dates)
    }
}

/// Dependency relation between a predecessor and a successor task.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, Default,
)]
pub enum DependencyType {
    /// Predecessor must finish before successor starts (default).
    #[default]
    #[serde(rename = "FS")]
    Fs,
    /// Predecessor must start before successor starts.
    #[serde(rename = "SS")]
    Ss,
    /// Predecessor must finish before successor finishes.
    #[serde(rename = "FF")]
    Ff,
    /// Predecessor must start before successor finishes.
    #[serde(rename = "SF")]
    Sf,
}

impl DependencyType {
    pub const ALL: [Self; 4] = [Self::Fs, Self::Ss, Self::Ff, Self::Sf];

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Fs => "FS",
            Self::Ss => "SS",
            Self::Ff => "FF",
            Self::Sf => "SF",
        }
    }

    /// Parse a UI/API/DB dependency type string.
    pub fn parse(raw: &str) -> Result<Self, CoreError> {
        match raw.trim().to_ascii_uppercase().as_str() {
            "FS" => Ok(Self::Fs),
            "SS" => Ok(Self::Ss),
            "FF" => Ok(Self::Ff),
            "SF" => Ok(Self::Sf),
            _ => Err(CoreError::Validation(
                "Dependency type must be FS, SS, FF, or SF.".to_owned(),
            )),
        }
    }

    pub fn from_db(raw: &str) -> Result<Self, CoreError> {
        Self::parse(raw)
            .map_err(|_| CoreError::CorruptData(format!("invalid project dependency type '{raw}'")))
    }
}

/// Compact project card data computed from active project tasks.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSummary {
    /// The project definition itself.
    pub project: Project,
    /// Active top-level tasks (subtasks are counted via their parent).
    pub task_count: u32,
    /// Completed top-level tasks (parent completion rolls up from children).
    pub completed_count: u32,
    /// Earliest start date across all active project tasks, if any.
    pub start_date: Option<NaiveDate>,
    /// Latest inclusive end date across all active project tasks, if any.
    pub end_date: Option<NaiveDate>,
}

/// One dependency edge with a type and non-negative working-day lag.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectDependency {
    /// Client-generated UUIDv7.
    pub id: Uuid,
    /// Owning project.
    pub project_id: Uuid,
    /// Predecessor task constraining the successor.
    pub predecessor_task_id: Uuid,
    /// Task constrained by the predecessor relation.
    pub successor_task_id: Uuid,
    /// FS/SS/FF/SF relation (defaults to FS for older data).
    #[serde(default)]
    pub dependency_type: DependencyType,
    /// Extra working-day delay after the relation boundary (0 = none).
    #[serde(default)]
    pub lag_days: i32,
    /// Row creation time in UTC.
    pub created_at: DateTime<Utc>,
    /// Last modification time in UTC.
    pub updated_at: DateTime<Utc>,
}

impl ProjectDependency {
    /// Earliest date the successor may start from this dependency, if this is
    /// a start-based relation (FS/SS).
    pub fn required_start_boundary(
        &self,
        predecessor: &Task,
        calendar: &WorkCalendar,
    ) -> Result<Option<NaiveDate>, CoreError> {
        let lag = u32::try_from(self.lag_days).map_err(|_| {
            CoreError::Validation("Dependency lag must be zero or greater.".to_owned())
        })?;
        let boundary = match self.dependency_type {
            DependencyType::Fs => {
                let after = calendar
                    .next_after(predecessor.effective_end_date())
                    .ok_or_else(date_range_error)?;
                calendar.advance(after, lag)
            }
            DependencyType::Ss => calendar.advance(predecessor.task_date, lag),
            DependencyType::Ff | DependencyType::Sf => None,
        };
        Ok(match self.dependency_type {
            DependencyType::Fs | DependencyType::Ss => Some(boundary.ok_or_else(date_range_error)?),
            DependencyType::Ff | DependencyType::Sf => None,
        })
    }

    /// Earliest date the successor may finish from this dependency, if this is
    /// a finish-based relation (FF/SF).
    pub fn required_end_boundary(
        &self,
        predecessor: &Task,
        calendar: &WorkCalendar,
    ) -> Result<Option<NaiveDate>, CoreError> {
        let lag = u32::try_from(self.lag_days).map_err(|_| {
            CoreError::Validation("Dependency lag must be zero or greater.".to_owned())
        })?;
        let boundary = match self.dependency_type {
            DependencyType::Ff => calendar.advance(predecessor.effective_end_date(), lag),
            DependencyType::Sf => calendar.advance(predecessor.task_date, lag),
            DependencyType::Fs | DependencyType::Ss => None,
        };
        Ok(match self.dependency_type {
            DependencyType::Ff | DependencyType::Sf => Some(boundary.ok_or_else(date_range_error)?),
            DependencyType::Fs | DependencyType::Ss => None,
        })
    }
}

/// Everything needed to render one project workspace/timeline.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectDetail {
    /// The project definition.
    pub project: Project,
    /// Active tasks and subtasks in the project.
    pub tasks: Vec<crate::domain::Task>,
    /// Active dependencies in the project.
    pub dependencies: Vec<ProjectDependency>,
    /// Zero-float leaf tasks on the critical path (derived, not stored).
    #[serde(default)]
    pub critical_task_ids: Vec<Uuid>,
    /// Tight dependency edges along the critical path (derived, not stored).
    #[serde(default)]
    pub critical_dependency_ids: Vec<Uuid>,
}

/// Compute the forward-moving schedule dates for one task given incoming
/// dependencies. Returns `Ok(None)` when the current dates already satisfy all
/// constraints; otherwise returns the minimal shifted start/end pair.
pub(crate) fn required_task_dates(
    task: &Task,
    incoming: &[ProjectDependency],
    by_id: &HashMap<Uuid, Task>,
    calendar: &WorkCalendar,
) -> Result<Option<(NaiveDate, Option<NaiveDate>)>, CoreError> {
    let mut start_bound: Option<NaiveDate> = None;
    let mut end_bound: Option<NaiveDate> = None;
    for dep in incoming {
        if dep.successor_task_id != task.id {
            continue;
        }
        let Some(predecessor) = by_id.get(&dep.predecessor_task_id) else {
            continue;
        };
        if let Some(bound) = dep.required_start_boundary(predecessor, calendar)? {
            start_bound = Some(match start_bound {
                Some(current) => current.max(bound),
                None => bound,
            });
        }
        if let Some(bound) = dep.required_end_boundary(predecessor, calendar)? {
            end_bound = Some(match end_bound {
                Some(current) => current.max(bound),
                None => bound,
            });
        }
    }
    if start_bound.is_none() && end_bound.is_none() {
        return Ok(None);
    }
    let current_start = task.task_date;
    let current_end = task.effective_end_date();
    let start_violation = start_bound.is_some_and(|min| current_start < min);
    let end_violation = end_bound.is_some_and(|req| current_end < req);
    if !start_violation && !end_violation {
        return Ok(None);
    }

    let duration = calendar.duration_working_days(task);
    let mut new_start = current_start;
    if let Some(min) = start_bound {
        if new_start < min {
            new_start = min;
        }
    }
    if !calendar.is_working_day(new_start) {
        new_start = calendar
            .on_or_after(new_start)
            .ok_or_else(date_range_error)?;
    }
    let mut candidate_end = calendar.effective_end_for_start(task, new_start, duration)?;
    if let Some(req_end) = end_bound {
        if candidate_end < req_end {
            let shift = calendar
                .working_days_between_exclusive(candidate_end, req_end)
                .max(0) as u32;
            new_start = calendar
                .advance(new_start, shift)
                .ok_or_else(date_range_error)?;
            candidate_end = calendar.effective_end_for_start(task, new_start, duration)?;
        }
    }
    let new_end = if task.is_milestone || task.end_date.is_none() {
        None
    } else {
        Some(candidate_end)
    };
    if new_start == current_start && new_end == task.end_date {
        return Ok(None);
    }
    Ok(Some((new_start, new_end)))
}

/// Critical path output for a project detail.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct CriticalPath {
    pub task_ids: Vec<Uuid>,
    pub dependency_ids: Vec<Uuid>,
}

/// Compute critical leaf tasks and tight critical dependencies using the
/// project's working calendar. Parent rows are derived summaries and are not
/// part of the CPM graph; dependencies touching them are ignored.
pub fn compute_critical_path(
    project: &Project,
    tasks: &[Task],
    dependencies: &[ProjectDependency],
) -> Result<CriticalPath, CoreError> {
    let calendar = project.work_calendar()?;
    let parent_ids: HashSet<Uuid> = tasks
        .iter()
        .filter_map(|task| task.parent_task_id)
        .collect();
    let leaf_tasks: Vec<&Task> = tasks
        .iter()
        .filter(|task| !parent_ids.contains(&task.id))
        .collect();
    if leaf_tasks.is_empty() {
        return Ok(CriticalPath::default());
    }
    let leaf_ids: HashSet<Uuid> = leaf_tasks.iter().map(|task| task.id).collect();
    let leaf_deps: Vec<ProjectDependency> = dependencies
        .iter()
        .filter(|dep| {
            dep.predecessor_task_id != dep.successor_task_id
                && leaf_ids.contains(&dep.predecessor_task_id)
                && leaf_ids.contains(&dep.successor_task_id)
        })
        .cloned()
        .collect();

    // Topological order of the leaf dependency graph.
    let mut indegree: HashMap<Uuid, usize> = leaf_ids.iter().map(|id| (*id, 0)).collect();
    for dep in &leaf_deps {
        if let Some(count) = indegree.get_mut(&dep.successor_task_id) {
            *count += 1;
        }
    }
    let mut ready: BTreeSet<Uuid> = indegree
        .iter()
        .filter(|(_, count)| **count == 0)
        .map(|(id, _)| *id)
        .collect();
    let mut order = Vec::with_capacity(leaf_ids.len());
    while let Some(node) = ready.iter().next().copied() {
        ready.remove(&node);
        order.push(node);
        for dep in &leaf_deps {
            if dep.predecessor_task_id == node {
                if let Some(count) = indegree.get_mut(&dep.successor_task_id) {
                    *count = count.saturating_sub(1);
                    if *count == 0 {
                        ready.insert(dep.successor_task_id);
                    }
                }
            }
        }
    }
    if order.len() != leaf_ids.len() {
        // Corrupt/cyclic data is ignored by critical path computation.
        return Ok(CriticalPath::default());
    }

    // Early pass: start from stored dates and enforce dependency boundaries
    // forward in topological order (same solver as schedule normalization).
    let mut early: HashMap<Uuid, Task> = leaf_tasks.iter().map(|t| (t.id, (*t).clone())).collect();
    for id in &order {
        let Some(task) = early.get(id).cloned() else {
            continue;
        };
        if let Some((new_start, new_end)) =
            required_task_dates(&task, &leaf_deps, &early, &calendar)?
        {
            let mut updated = task;
            updated.task_date = new_start;
            updated.end_date = new_end;
            early.insert(*id, updated);
        }
    }

    let project_end = early
        .values()
        .map(Task::effective_end_date)
        .max()
        .ok_or_else(|| CoreError::Validation("Project has no tasks.".to_owned()))?;
    let mut latest_start: HashMap<Uuid, NaiveDate> = HashMap::new();
    let mut latest_finish: HashMap<Uuid, NaiveDate> = HashMap::new();
    for id in order.iter().rev() {
        let Some(task) = early.get(id) else {
            continue;
        };
        let duration = calendar.duration_working_days(task);
        let mut lf_bound = project_end;
        let mut ls_bound: Option<NaiveDate> = None;
        for dep in &leaf_deps {
            if dep.predecessor_task_id != *id {
                continue;
            }
            let Some(succ_ls) = latest_start.get(&dep.successor_task_id).copied() else {
                continue;
            };
            let Some(succ_lf) = latest_finish.get(&dep.successor_task_id).copied() else {
                continue;
            };
            let lag = u32::try_from(dep.lag_days).map_err(|_| {
                CoreError::Validation("Dependency lag must be zero or greater.".to_owned())
            })?;
            match dep.dependency_type {
                DependencyType::Fs => {
                    let boundary = calendar
                        .retreat(succ_ls, lag)
                        .ok_or_else(date_range_error)?;
                    let latest_end = calendar
                        .prev_before(boundary)
                        .ok_or_else(date_range_error)?;
                    lf_bound = lf_bound.min(latest_end);
                }
                DependencyType::Ss => {
                    let boundary = calendar
                        .retreat(succ_ls, lag)
                        .ok_or_else(date_range_error)?;
                    ls_bound = Some(match ls_bound {
                        Some(current) => current.min(boundary),
                        None => boundary,
                    });
                }
                DependencyType::Ff => {
                    let boundary = calendar
                        .retreat(succ_lf, lag)
                        .ok_or_else(date_range_error)?;
                    lf_bound = lf_bound.min(boundary);
                }
                DependencyType::Sf => {
                    let boundary = calendar
                        .retreat(succ_lf, lag)
                        .ok_or_else(date_range_error)?;
                    ls_bound = Some(match ls_bound {
                        Some(current) => current.min(boundary),
                        None => boundary,
                    });
                }
            }
        }
        let ls_from_lf = calendar
            .retreat(lf_bound, duration.saturating_sub(1))
            .ok_or_else(date_range_error)?;
        let ls = match ls_bound {
            Some(bound) => ls_from_lf.min(bound),
            None => ls_from_lf,
        };
        let lf = calendar
            .advance(ls, duration.saturating_sub(1))
            .ok_or_else(date_range_error)?;
        latest_start.insert(*id, ls);
        latest_finish.insert(*id, lf);
    }

    let mut critical_tasks = Vec::new();
    let mut float_by_task: HashMap<Uuid, i64> = HashMap::new();
    for id in &order {
        let Some(task) = early.get(id) else {
            continue;
        };
        let Some(ls) = latest_start.get(id).copied() else {
            continue;
        };
        let total_float = if ls >= task.task_date {
            calendar.working_days_inclusive(task.task_date, ls) - 1
        } else {
            -(calendar.working_days_inclusive(ls, task.task_date) - 1)
        };
        float_by_task.insert(*id, total_float);
        if total_float <= 0 {
            critical_tasks.push(*id);
        }
    }
    let critical_set: HashSet<Uuid> = critical_tasks.iter().copied().collect();
    let mut critical_deps = Vec::new();
    for dep in &leaf_deps {
        if !critical_set.contains(&dep.predecessor_task_id)
            || !critical_set.contains(&dep.successor_task_id)
        {
            continue;
        }
        let Some(pred) = early.get(&dep.predecessor_task_id) else {
            continue;
        };
        let Some(succ) = early.get(&dep.successor_task_id) else {
            continue;
        };
        let tight = if let Some(bound) = dep.required_start_boundary(pred, &calendar)? {
            succ.task_date == bound
        } else if let Some(bound) = dep.required_end_boundary(pred, &calendar)? {
            succ.effective_end_date() == bound
        } else {
            false
        };
        if tight {
            critical_deps.push(dep.id);
        }
    }
    critical_tasks.sort();
    critical_deps.sort();
    Ok(CriticalPath {
        task_ids: critical_tasks,
        dependency_ids: critical_deps,
    })
}

/// Validate and normalize a project name (same 1–200 char rule as tasks).
pub fn normalize_project_title(raw: &str) -> Result<String, CoreError> {
    validate_project_title(raw)
}

/// Re-export used by sync validation so callers share one cost/lag rule.
pub fn validate_project_task_metadata(
    assignee: &str,
    cost_cents: Option<i64>,
    baseline_start_date: Option<NaiveDate>,
    baseline_end_date: Option<NaiveDate>,
    lag_days: i32,
) -> Result<(), CoreError> {
    crate::validation::validate_assignee(assignee)?;
    validate_cost_cents(cost_cents)?;
    validate_lag_days(lag_days)?;
    match (baseline_start_date, baseline_end_date) {
        (None, None) => Ok(()),
        (Some(start), Some(end)) if end >= start => Ok(()),
        (Some(_), Some(_)) => Err(CoreError::Validation(
            "Baseline end date cannot be before the baseline start date.".to_owned(),
        )),
        _ => Err(CoreError::Validation(
            "Baseline start and end dates must both be set or both be empty.".to_owned(),
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::ProjectDetail;

    fn day(year: i32, month: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(year, month, day).expect("valid test date")
    }

    #[test]
    fn project_json_uses_camel_case_and_optional_dates() {
        let created_at = DateTime::parse_from_rfc3339("2026-12-25T08:00:00Z")
            .expect("timestamp")
            .with_timezone(&Utc);
        let summary = ProjectSummary {
            project: Project {
                id: Uuid::parse_str("0193a5b0-0000-7000-8000-000000000001").expect("uuid"),
                title: "Launch".to_owned(),
                work_weekdays: vec![1, 2, 3, 4, 5],
                non_working_dates: vec![day(2026, 12, 25)],
                currency: "USD".to_owned(),
                baseline_saved_at: Some(created_at),
                created_at,
                updated_at: created_at,
            },
            task_count: 2,
            completed_count: 1,
            start_date: Some(day(2026, 12, 20)),
            end_date: None,
        };
        let json = serde_json::to_value(&summary).expect("serialise summary");
        assert_eq!(json["project"]["title"], "Launch");
        assert_eq!(
            json["project"]["workWeekdays"],
            serde_json::json!([1, 2, 3, 4, 5])
        );
        assert_eq!(
            json["project"]["nonWorkingDates"],
            serde_json::json!(["2026-12-25"])
        );
        assert_eq!(json["project"]["currency"], "USD");
        assert!(json["project"]["baselineSavedAt"].is_string());
        assert_eq!(json["taskCount"], 2);
        assert_eq!(json["completedCount"], 1);
        assert_eq!(json["startDate"], "2026-12-20");
        assert_eq!(json["endDate"], serde_json::Value::Null);
        let detail = ProjectDetail {
            project: summary.project,
            tasks: vec![],
            dependencies: vec![],
            critical_task_ids: vec![],
            critical_dependency_ids: vec![],
        };
        assert_eq!(
            serde_json::to_value(detail).expect("detail json")["criticalTaskIds"],
            serde_json::json!([])
        );
    }

    #[test]
    fn work_calendar_skips_weekends_and_non_working_dates() {
        let calendar = WorkCalendar::new(&[1, 2, 3, 4, 5], &[day(2026, 12, 25)]).expect("cal");
        // Fri Dec 25 2026 is excluded; next working day is Mon Dec 28.
        assert!(!calendar.is_working_day(day(2026, 12, 25)));
        assert_eq!(
            calendar.next_after(day(2026, 12, 24)),
            Some(day(2026, 12, 28))
        );
        assert_eq!(
            calendar.advance(day(2026, 12, 24), 1),
            Some(day(2026, 12, 28))
        );
        assert_eq!(
            calendar.advance(day(2026, 12, 24), 2),
            Some(day(2026, 12, 29))
        );
        assert_eq!(
            calendar.retreat(day(2026, 12, 28), 1),
            Some(day(2026, 12, 24))
        );
        assert_eq!(
            calendar.working_days_inclusive(day(2026, 12, 21), day(2026, 12, 27)),
            4
        );
        assert_eq!(
            calendar.working_days_between_exclusive(day(2026, 12, 21), day(2026, 12, 28)),
            4
        );
        assert!(WorkCalendar::new(&[], &[]).is_err());
        assert!(WorkCalendar::new(&[0], &[]).is_err());
    }
}
