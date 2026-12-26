/**
 * Pure project/timeline rules shared by the in-memory demo and browser-local
 * backends (both lazy-loaded). Mirrors ularis-core's project_repo rules:
 * one-level subtasks, parent completion/date roll-up, working-day calendars,
 * typed dependencies with lag and cycle prevention, baselines, and lightweight
 * assignee/cost metadata. Critical path is derived read-only for both
 * backends so their ProjectDetail payloads match core.
 */
import type {
  DependencyType,
  Project,
  ProjectDependency,
  ProjectDetail,
  ProjectSummary,
  Task,
} from './types';
import { BackendError } from './errors';

const ALL_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const MAX_NON_WORKING_DATES = 500;
const MAX_COST_CENTS = 1_000_000_000_000;
const MAX_LAG_DAYS = 3650;

export interface ProjectCalendar {
  workWeekdays: readonly number[];
  nonWorkingDates: readonly string[];
}

export interface ScheduleTask {
  id: string;
  taskDate: string;
  endDate?: string | null;
  isMilestone?: boolean;
  updatedAt: string;
}

export interface ScheduleDependency {
  predecessorTaskId: string;
  successorTaskId: string;
  dependencyType?: DependencyType;
  lagDays?: number;
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const check = new Date(0);
  check.setUTCHours(0, 0, 0, 0);
  check.setUTCFullYear(year ?? 0, (month ?? 1) - 1, day ?? 1);
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === (month ?? 1) - 1 &&
    check.getUTCDate() === day
  );
}

function requireIsoDate(value: string, label: string): string {
  if (!isValidIsoDate(value)) {
    throw new BackendError('validation', `${label} must be a YYYY-MM-DD date.`);
  }
  return value;
}

function dayMs(value: string): number {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year ?? 0, (month ?? 1) - 1, day ?? 1);
  return date.getTime();
}

function isoFromMs(ms: number): string {
  const date = new Date(ms);
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${String(
    date.getUTCMonth() + 1,
  ).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function addCalendarDays(iso: string, delta: number): string {
  return isoFromMs(dayMs(iso) + delta * 86_400_000);
}

export function isoWeekday(iso: string): number {
  const jsDay = new Date(dayMs(iso)).getUTCDay();
  return jsDay === 0 ? 7 : jsDay;
}

export function validateProjectTitle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new BackendError('validation', 'Project name cannot be empty.');
  }
  if ([...trimmed].length > 200) {
    throw new BackendError(
      'validation',
      'Project name must be 200 characters or fewer.',
    );
  }
  return trimmed;
}

function hasControlCharacter(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function validateAssignee(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim();
  if ([...trimmed].length > 80) {
    throw new BackendError('validation', 'Assignee must be 80 characters or fewer.');
  }
  if (hasControlCharacter(trimmed)) {
    throw new BackendError('validation', 'Assignee cannot contain control characters.');
  }
  return trimmed;
}

export function validateCurrency(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim();
  if ([...trimmed].length > 12) {
    throw new BackendError('validation', 'Currency label must be 12 characters or fewer.');
  }
  if (hasControlCharacter(trimmed)) {
    throw new BackendError('validation', 'Currency label cannot contain control characters.');
  }
  return trimmed;
}

export function validateCostCents(
  raw: number | null | undefined,
): number | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  if (
    !Number.isInteger(raw) ||
    raw < 0 ||
    raw > MAX_COST_CENTS
  ) {
    throw new BackendError(
      'validation',
      `Cost must be between 0 and ${MAX_COST_CENTS} cents.`,
    );
  }
  return raw;
}

export function validateLagDays(raw: number | null | undefined): number {
  const value = raw ?? 0;
  if (!Number.isInteger(value) || value < 0 || value > MAX_LAG_DAYS) {
    throw new BackendError(
      'validation',
      `Dependency lag must be between 0 and ${MAX_LAG_DAYS} working days.`,
    );
  }
  return value;
}

export function parseDependencyType(
  raw: string | null | undefined,
): DependencyType {
  const value = (raw ?? 'FS').trim().toUpperCase();
  if (value === 'FS' || value === 'SS' || value === 'FF' || value === 'SF') {
    return value;
  }
  throw new BackendError(
    'validation',
    'Dependency type must be FS, SS, FF, or SF.',
  );
}

export function normalizeWorkWeekdays(raw: number[] | null | undefined): number[] {
  const values = raw ?? [...ALL_WEEKDAYS];
  if (values.length === 0) {
    throw new BackendError(
      'validation',
      'Choose at least one working day for the project.',
    );
  }
  for (const day of values) {
    if (!Number.isInteger(day) || day < 1 || day > 7) {
      throw new BackendError(
        'validation',
        'Working weekdays must be between 1 (Monday) and 7 (Sunday).',
      );
    }
  }
  return [...new Set(values)].sort((a, b) => a - b);
}

export function normalizeNonWorkingDates(
  raw: readonly string[] | null | undefined,
): string[] {
  const values = [...new Set(raw ?? [])];
  if (values.length > MAX_NON_WORKING_DATES) {
    throw new BackendError(
      'validation',
      `A project can have at most ${MAX_NON_WORKING_DATES} non-working dates.`,
    );
  }
  for (const date of values) {
    requireIsoDate(date, 'Non-working date');
  }
  return values.sort();
}

export function normalizeProjectTaskDates(
  taskDate: string,
  endDate: string | null | undefined,
  isMilestone: boolean | undefined,
): string | null {
  if (!isValidIsoDate(taskDate)) {
    throw new BackendError('validation', 'Task date must be a YYYY-MM-DD date.');
  }
  const milestone = Boolean(isMilestone);
  const end = endDate ?? null;
  if (end !== null && end !== '' && !isValidIsoDate(end)) {
    throw new BackendError('validation', 'End date must be a YYYY-MM-DD date.');
  }
  const normalizedEnd = end === '' ? null : end;
  if (milestone) {
    if (normalizedEnd !== null) {
      throw new BackendError(
        'validation',
        'Milestones use a single date; leave the end date empty.',
      );
    }
    return null;
  }
  if (normalizedEnd !== null && normalizedEnd < taskDate) {
    throw new BackendError(
      'validation',
      'End date cannot be before the start date.',
    );
  }
  return normalizedEnd;
}

export function effectiveEndDate(task: {
  taskDate: string;
  endDate?: string | null;
  isMilestone?: boolean;
}): string {
  if (task.isMilestone) {
    return task.taskDate;
  }
  return task.endDate ?? task.taskDate;
}

export function projectCalendar(project: Pick<Project, 'workWeekdays' | 'nonWorkingDates'>): ProjectCalendar {
  return {
    workWeekdays: normalizeWorkWeekdays(project.workWeekdays),
    nonWorkingDates: normalizeNonWorkingDates(project.nonWorkingDates),
  };
}

export function isWorkingDay(iso: string, calendar: ProjectCalendar): boolean {
  return (
    calendar.workWeekdays.includes(isoWeekday(iso)) &&
    !calendar.nonWorkingDates.includes(iso)
  );
}

export function nextWorkingOnOrAfter(
  iso: string,
  calendar: ProjectCalendar,
): string {
  let cursor = requireIsoDate(iso, 'Date');
  for (let i = 0; i < calendar.nonWorkingDates.length + 8; i += 1) {
    if (isWorkingDay(cursor, calendar)) {
      return cursor;
    }
    cursor = addCalendarDays(cursor, 1);
  }
  throw new BackendError('validation', 'The schedule date is outside the supported calendar range.');
}

export function nextWorkingAfter(iso: string, calendar: ProjectCalendar): string {
  return nextWorkingOnOrAfter(addCalendarDays(iso, 1), calendar);
}

export function prevWorkingOnOrBefore(
  iso: string,
  calendar: ProjectCalendar,
): string {
  let cursor = requireIsoDate(iso, 'Date');
  for (let i = 0; i < calendar.nonWorkingDates.length + 8; i += 1) {
    if (isWorkingDay(cursor, calendar)) {
      return cursor;
    }
    cursor = addCalendarDays(cursor, -1);
  }
  throw new BackendError('validation', 'The schedule date is outside the supported calendar range.');
}

export function prevWorkingBefore(iso: string, calendar: ProjectCalendar): string {
  return prevWorkingOnOrBefore(addCalendarDays(iso, -1), calendar);
}

export function advanceWorkingDays(
  iso: string,
  days: number,
  calendar: ProjectCalendar,
): string {
  if (!Number.isInteger(days) || days < 0) {
    throw new BackendError('validation', 'Working-day offset must be zero or greater.');
  }
  let cursor = nextWorkingOnOrAfter(iso, calendar);
  for (let i = 0; i < days; i += 1) {
    cursor = nextWorkingAfter(cursor, calendar);
  }
  return cursor;
}

export function retreatWorkingDays(
  iso: string,
  days: number,
  calendar: ProjectCalendar,
): string {
  if (!Number.isInteger(days) || days < 0) {
    throw new BackendError('validation', 'Working-day offset must be zero or greater.');
  }
  let cursor = prevWorkingOnOrBefore(iso, calendar);
  for (let i = 0; i < days; i += 1) {
    cursor = prevWorkingBefore(cursor, calendar);
  }
  return cursor;
}

export function workingDaysInclusive(
  start: string,
  end: string,
  calendar: ProjectCalendar,
): number {
  if (end < start) {
    return 0;
  }
  const totalDays =
    Math.round((dayMs(end) - dayMs(start)) / 86_400_000) + 1;
  const fullWeeks = Math.floor(totalDays / 7);
  const remainder = totalDays % 7;
  let count = fullWeeks * calendar.workWeekdays.length;
  for (let offset = 0; offset < remainder; offset += 1) {
    const day = addCalendarDays(start, fullWeeks * 7 + offset);
    if (calendar.workWeekdays.includes(isoWeekday(day))) {
      count += 1;
    }
  }
  for (const date of calendar.nonWorkingDates) {
    if (date >= start && date <= end && calendar.workWeekdays.includes(isoWeekday(date))) {
      count = Math.max(0, count - 1);
    }
  }
  return count;
}

export function workingDaysBetweenExclusive(
  start: string,
  end: string,
  calendar: ProjectCalendar,
): number {
  if (end <= start) {
    return 0;
  }
  const inclusive = workingDaysInclusive(start, end, calendar);
  return isWorkingDay(start, calendar) ? Math.max(0, inclusive - 1) : inclusive;
}

function durationWorkingDays(task: ScheduleTask, calendar: ProjectCalendar): number {
  return Math.max(
    1,
    workingDaysInclusive(task.taskDate, effectiveEndDate(task), calendar),
  );
}

function effectiveEndForStart(
  task: ScheduleTask,
  start: string,
  duration: number,
  calendar: ProjectCalendar,
): string {
  if (task.isMilestone || (task.endDate ?? null) === null) {
    return start;
  }
  return advanceWorkingDays(start, Math.max(0, duration - 1), calendar);
}

function requiredStartBoundary(
  dep: ScheduleDependency,
  predecessor: ScheduleTask,
  calendar: ProjectCalendar,
): string | null {
  const type = dep.dependencyType ?? 'FS';
  const lag = validateLagDays(dep.lagDays);
  if (type === 'FS') {
    return advanceWorkingDays(
      nextWorkingAfter(effectiveEndDate(predecessor), calendar),
      lag,
      calendar,
    );
  }
  if (type === 'SS') {
    return advanceWorkingDays(predecessor.taskDate, lag, calendar);
  }
  return null;
}

function requiredEndBoundary(
  dep: ScheduleDependency,
  predecessor: ScheduleTask,
  calendar: ProjectCalendar,
): string | null {
  const type = dep.dependencyType ?? 'FS';
  const lag = validateLagDays(dep.lagDays);
  if (type === 'FF') {
    return advanceWorkingDays(effectiveEndDate(predecessor), lag, calendar);
  }
  if (type === 'SF') {
    return advanceWorkingDays(predecessor.taskDate, lag, calendar);
  }
  return null;
}

/** Minimal forward shift for one task given its incoming dependencies. */
export function requiredTaskDates<T extends ScheduleTask>(
  task: T,
  incoming: readonly ScheduleDependency[],
  byId: ReadonlyMap<string, T>,
  calendar: ProjectCalendar,
): { taskDate: string; endDate: string | null } | null {
  let startBound: string | null = null;
  let endBound: string | null = null;
  for (const dep of incoming) {
    if (dep.successorTaskId !== task.id) {
      continue;
    }
    const predecessor = byId.get(dep.predecessorTaskId);
    if (!predecessor) {
      continue;
    }
    const start = requiredStartBoundary(dep, predecessor, calendar);
    if (start !== null && (startBound === null || start > startBound)) {
      startBound = start;
    }
    const end = requiredEndBoundary(dep, predecessor, calendar);
    if (end !== null && (endBound === null || end > endBound)) {
      endBound = end;
    }
  }
  if (startBound === null && endBound === null) {
    return null;
  }
  const currentStart = task.taskDate;
  const currentEnd = effectiveEndDate(task);
  const startViolation = startBound !== null && currentStart < startBound;
  const endViolation = endBound !== null && currentEnd < endBound;
  if (!startViolation && !endViolation) {
    return null;
  }
  const duration = durationWorkingDays(task, calendar);
  let newStart = currentStart;
  if (startBound !== null && newStart < startBound) {
    newStart = startBound;
  }
  if (!isWorkingDay(newStart, calendar)) {
    newStart = nextWorkingOnOrAfter(newStart, calendar);
  }
  let candidateEnd = effectiveEndForStart(task, newStart, duration, calendar);
  if (endBound !== null && candidateEnd < endBound) {
    const shift = workingDaysBetweenExclusive(candidateEnd, endBound, calendar);
    newStart = advanceWorkingDays(newStart, shift, calendar);
    candidateEnd = effectiveEndForStart(task, newStart, duration, calendar);
  }
  const newEnd =
    task.isMilestone || (task.endDate ?? null) === null ? null : candidateEnd;
  if (newStart === currentStart && newEnd === (task.endDate ?? null)) {
    return null;
  }
  return { taskDate: newStart, endDate: newEnd };
}

export function wouldCreateCycle(
  dependencies: readonly ScheduleDependency[],
  predecessorTaskId: string,
  successorTaskId: string,
): boolean {
  const stack = [successorTaskId];
  const seen = new Set<string>();
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (node === predecessorTaskId) {
      return true;
    }
    if (seen.has(node)) {
      continue;
    }
    seen.add(node);
    for (const dep of dependencies) {
      if (dep.predecessorTaskId === node) {
        stack.push(dep.successorTaskId);
      }
    }
  }
  return false;
}

/** Keep parent task summary dates spanning their active direct children. */
export function refreshProjectParentDates<T extends Task>(
  activeTasks: T[],
  now: string,
): T[] {
  const changed: T[] = [];
  const parents = new Map<string, T[]>();
  for (const task of activeTasks) {
    if (task.parentTaskId) {
      const children = parents.get(task.parentTaskId) ?? [];
      children.push(task);
      parents.set(task.parentTaskId, children);
    }
  }
  for (const [parentId, children] of parents) {
    const parent = activeTasks.find((task) => task.id === parentId);
    if (!parent || children.length === 0) {
      continue;
    }
    const start = [...children].map((child) => child.taskDate).sort()[0]!;
    const end = [...children]
      .map((child) => effectiveEndDate(child))
      .sort()
      .at(-1)!;
    const derivedEnd = end > start ? end : null;
    if (parent.taskDate !== start || (parent.endDate ?? null) !== derivedEnd) {
      parent.taskDate = start;
      parent.endDate = derivedEnd;
      parent.updatedAt = now;
      changed.push(parent);
    }
  }
  return changed;
}

/**
 * Push successor dates forward minimally so every dependency is satisfied on
 * the project working calendar. Parent dates are re-derived before/after.
 * Returns the tasks whose dates changed (mutated in place). Tasks left in an
 * unexpected cycle are untouched.
 */
export function enforceProjectSchedule<T extends ScheduleTask>(
  tasks: T[],
  dependencies: readonly ScheduleDependency[],
  now: string,
  calendar: ProjectCalendar = {
    workWeekdays: [...ALL_WEEKDAYS],
    nonWorkingDates: [],
  },
): T[] {
  const taskList = tasks as unknown as Task[];
  refreshProjectParentDates(taskList, now);
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const parentIds = new Set(
    taskList
      .map((task) => task.parentTaskId)
      .filter((id): id is string => Boolean(id)),
  );
  const edges = dependencies.filter(
    (dep) =>
      dep.predecessorTaskId !== dep.successorTaskId &&
      byId.has(dep.predecessorTaskId) &&
      byId.has(dep.successorTaskId) &&
      !parentIds.has(dep.predecessorTaskId) &&
      !parentIds.has(dep.successorTaskId),
  );
  if (edges.length === 0) {
    return [];
  }
  const indegree = new Map<string, number>();
  for (const task of tasks) {
    indegree.set(task.id, 0);
  }
  for (const dep of edges) {
    indegree.set(dep.successorTaskId, (indegree.get(dep.successorTaskId) ?? 0) + 1);
  }
  const ready = [...indegree.entries()]
    .filter(([, count]) => count === 0)
    .map(([id]) => id)
    .sort();
  const order: string[] = [];
  while (ready.length > 0) {
    const node = ready.shift()!;
    order.push(node);
    for (const dep of edges) {
      if (dep.predecessorTaskId !== node) {
        continue;
      }
      const next = (indegree.get(dep.successorTaskId) ?? 0) - 1;
      indegree.set(dep.successorTaskId, next);
      if (next === 0) {
        ready.push(dep.successorTaskId);
        ready.sort();
      }
    }
  }
  const changed: T[] = [];
  for (const id of order) {
    const task = byId.get(id);
    if (!task) {
      continue;
    }
    const next = requiredTaskDates(task, edges, byId, calendar);
    if (!next) {
      continue;
    }
    task.taskDate = next.taskDate;
    task.endDate = next.endDate;
    task.updatedAt = now;
    changed.push(task as T);
  }
  refreshProjectParentDates(taskList, now);
  return changed;
}

/** Compute critical leaf tasks and tight critical dependencies. */
export function computeCriticalPath(
  project: Project,
  tasks: readonly Task[],
  dependencies: readonly ProjectDependency[],
): { criticalTaskIds: string[]; criticalDependencyIds: string[] } {
  const calendar = projectCalendar(project);
  const parentIds = new Set(
    tasks
      .map((task) => task.parentTaskId ?? null)
      .filter((id): id is string => id !== null),
  );
  const leafTasks = tasks.filter((task) => !parentIds.has(task.id));
  if (leafTasks.length === 0) {
    return { criticalTaskIds: [], criticalDependencyIds: [] };
  }
  const leafIds = new Set(leafTasks.map((task) => task.id));
  const leafDeps = dependencies.filter(
    (dep) =>
      dep.predecessorTaskId !== dep.successorTaskId &&
      leafIds.has(dep.predecessorTaskId) &&
      leafIds.has(dep.successorTaskId),
  );
  const indegree = new Map<string, number>();
  for (const id of leafIds) {
    indegree.set(id, 0);
  }
  for (const dep of leafDeps) {
    indegree.set(dep.successorTaskId, (indegree.get(dep.successorTaskId) ?? 0) + 1);
  }
  const ready = [...indegree.entries()]
    .filter(([, count]) => count === 0)
    .map(([id]) => id)
    .sort();
  const order: string[] = [];
  while (ready.length > 0) {
    const node = ready.shift()!;
    order.push(node);
    for (const dep of leafDeps) {
      if (dep.predecessorTaskId === node) {
        const next = (indegree.get(dep.successorTaskId) ?? 0) - 1;
        indegree.set(dep.successorTaskId, next);
        if (next === 0) {
          ready.push(dep.successorTaskId);
          ready.sort();
        }
      }
    }
  }
  if (order.length !== leafIds.size) {
    return { criticalTaskIds: [], criticalDependencyIds: [] };
  }
  const early = new Map<string, Task>(leafTasks.map((task) => [task.id, { ...task }]));
  for (const id of order) {
    const task = early.get(id);
    if (!task) {
      continue;
    }
    const next = requiredTaskDates(task, leafDeps, early, calendar);
    if (next) {
      task.taskDate = next.taskDate;
      task.endDate = next.endDate;
    }
  }
  const projectEnd = [...early.values()]
    .map((task) => effectiveEndDate(task))
    .sort()
    .at(-1)!;
  const latestStart = new Map<string, string>();
  const latestFinish = new Map<string, string>();
  for (const id of [...order].reverse()) {
    const task = early.get(id);
    if (!task) {
      continue;
    }
    const duration = durationWorkingDays(task, calendar);
    let lfBound = projectEnd;
    let lsBound: string | null = null;
    for (const dep of leafDeps) {
      if (dep.predecessorTaskId !== id) {
        continue;
      }
      const succLs = latestStart.get(dep.successorTaskId);
      const succLf = latestFinish.get(dep.successorTaskId);
      if (succLs === undefined || succLf === undefined) {
        continue;
      }
      const type = dep.dependencyType ?? 'FS';
      const lag = validateLagDays(dep.lagDays);
      if (type === 'FS') {
        const boundary = retreatWorkingDays(succLs, lag, calendar);
        const latestEnd = prevWorkingBefore(boundary, calendar);
        if (latestEnd < lfBound) lfBound = latestEnd;
      } else if (type === 'SS') {
        const boundary = retreatWorkingDays(succLs, lag, calendar);
        if (lsBound === null || boundary < lsBound) lsBound = boundary;
      } else if (type === 'FF') {
        const boundary = retreatWorkingDays(succLf, lag, calendar);
        if (boundary < lfBound) lfBound = boundary;
      } else {
        const boundary = retreatWorkingDays(succLf, lag, calendar);
        if (lsBound === null || boundary < lsBound) lsBound = boundary;
      }
    }
    const lsFromLf = retreatWorkingDays(lfBound, Math.max(0, duration - 1), calendar);
    const ls = lsBound !== null && lsBound < lsFromLf ? lsBound : lsFromLf;
    const lf = advanceWorkingDays(ls, Math.max(0, duration - 1), calendar);
    latestStart.set(id, ls);
    latestFinish.set(id, lf);
  }
  const criticalTaskIds: string[] = [];
  for (const id of order) {
    const task = early.get(id);
    const ls = latestStart.get(id);
    if (!task || ls === undefined) {
      continue;
    }
    const totalFloat =
      ls >= task.taskDate
        ? workingDaysInclusive(task.taskDate, ls, calendar) - 1
        : -(workingDaysInclusive(ls, task.taskDate, calendar) - 1);
    if (totalFloat <= 0) {
      criticalTaskIds.push(id);
    }
  }
  const criticalSet = new Set(criticalTaskIds);
  const criticalDependencyIds: string[] = [];
  for (const dep of leafDeps) {
    if (
      !criticalSet.has(dep.predecessorTaskId) ||
      !criticalSet.has(dep.successorTaskId)
    ) {
      continue;
    }
    const pred = early.get(dep.predecessorTaskId);
    const succ = early.get(dep.successorTaskId);
    if (!pred || !succ) {
      continue;
    }
    const startBound = requiredStartBoundary(dep, pred, calendar);
    const endBound =
      startBound === null ? requiredEndBoundary(dep, pred, calendar) : null;
    const tight =
      startBound !== null
        ? succ.taskDate === startBound
        : endBound !== null && effectiveEndDate(succ) === endBound;
    if (tight) {
      criticalDependencyIds.push(dep.id);
    }
  }
  return {
    criticalTaskIds: criticalTaskIds.sort(),
    criticalDependencyIds: criticalDependencyIds.sort(),
  };
}

export function buildProjectDetail(
  project: Project,
  tasks: Task[],
  dependencies: ProjectDependency[],
): ProjectDetail {
  const critical = computeCriticalPath(project, tasks, dependencies);
  return {
    project,
    tasks,
    dependencies,
    criticalTaskIds: critical.criticalTaskIds,
    criticalDependencyIds: critical.criticalDependencyIds,
  };
}

export function buildProjectSummary(
  project: Project,
  activeTasks: readonly Task[],
): ProjectSummary {
  const projectTasks = activeTasks.filter((task) => task.projectId === project.id);
  const topLevel = projectTasks.filter((task) => !task.parentTaskId);
  let startDate: string | null = null;
  let endDate: string | null = null;
  for (const task of projectTasks) {
    if (startDate === null || task.taskDate < startDate) {
      startDate = task.taskDate;
    }
    const end = effectiveEndDate(task);
    if (endDate === null || end > endDate) {
      endDate = end;
    }
  }
  return {
    project,
    taskCount: topLevel.length,
    completedCount: topLevel.filter((task) => task.completedAt !== null).length,
    startDate,
    endDate,
  };
}

export function projectDependency(
  row: ProjectDependency,
): ProjectDependency {
  return { ...row };
}

/** Keep a parent's completedAt synced with its active direct children. */
export function refreshParentCompletion(
  activeTasks: Task[],
  parentId: string,
  now: string,
): void {
  const children = activeTasks.filter((task) => task.parentTaskId === parentId);
  if (children.length === 0) {
    return;
  }
  const parent = activeTasks.find((task) => task.id === parentId);
  if (!parent) {
    return;
  }
  const allDone = children.every((child) => child.completedAt !== null);
  if (allDone && parent.completedAt === null) {
    parent.completedAt = now;
    parent.updatedAt = now;
  } else if (!allDone && parent.completedAt !== null) {
    parent.completedAt = null;
    parent.updatedAt = now;
  }
}

/** Toggle a task with parent/subtask completion roll-up rules. */
export function toggleProjectAware(
  activeTasks: Task[],
  id: string,
  now: string,
): Task {
  const existing = activeTasks.find((task) => task.id === id);
  if (!existing) {
    throw new BackendError('notFound', 'That task no longer exists.');
  }
  const children = activeTasks.filter((task) => task.parentTaskId === id);
  if (children.length > 0) {
    const target = existing.completedAt === null ? now : null;
    for (const child of children) {
      child.completedAt = target;
      child.updatedAt = now;
    }
    existing.completedAt = target;
    existing.updatedAt = now;
    return { ...existing };
  }
  existing.completedAt = existing.completedAt === null ? now : null;
  existing.updatedAt = now;
  if (existing.parentTaskId) {
    refreshParentCompletion(activeTasks, existing.parentTaskId, now);
  }
  return { ...existing };
}
