/**
 * Pure project/timeline rules shared by the in-memory demo and browser-local
 * backends (both lazy-loaded). Mirrors ularis-core's project_repo rules:
 * one-level subtasks, parent completion roll-up, finish-to-start dependency
 * date pushing with cycle prevention, and project summary roll-ups.
 */
import type { Project, ProjectDependency, ProjectSummary, Task } from './types';
import { BackendError } from './errors';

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
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const check = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === (month ?? 1) - 1 &&
    check.getUTCDate() === day
  );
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

function nextDay(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + 1));
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${String(
    date.getUTCMonth() + 1,
  ).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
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

/**
 * Push successor dates forward minimally so every dependency is
 * finish-to-start. Returns the list of tasks whose dates changed (mutated in
 * place). Tasks left in an unexpected cycle are untouched.
 */
export function enforceProjectSchedule<T extends ScheduleTask>(
  tasks: T[],
  dependencies: readonly ScheduleDependency[],
  now: string,
): T[] {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const edges = dependencies.filter(
    (dep) =>
      dep.predecessorTaskId !== dep.successorTaskId &&
      byId.has(dep.predecessorTaskId) &&
      byId.has(dep.successorTaskId),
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
    let minStart: string | null = null;
    for (const dep of edges) {
      if (dep.successorTaskId !== id) {
        continue;
      }
      const pred = byId.get(dep.predecessorTaskId);
      if (!pred) {
        continue;
      }
      const candidate = nextDay(effectiveEndDate(pred));
      if (minStart === null || candidate > minStart) {
        minStart = candidate;
      }
    }
    if (minStart === null || task.taskDate >= minStart) {
      continue;
    }
    const parse = (value: string) => {
      const [y, m, d] = value.split('-').map(Number);
      return Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1);
    };
    const deltaDays = Math.round((parse(minStart) - parse(task.taskDate)) / 86_400_000);
    const newEnd =
      task.isMilestone || (task.endDate ?? null) === null
        ? null
        : (() => {
            const shifted = new Date(parse(task.endDate!) + deltaDays * 86_400_000);
            return `${String(shifted.getUTCFullYear()).padStart(4, '0')}-${String(
              shifted.getUTCMonth() + 1,
            ).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`;
          })();
    task.taskDate = minStart;
    task.endDate = newEnd;
    task.updatedAt = now;
    changed.push(task as T);
  }
  return changed;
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
