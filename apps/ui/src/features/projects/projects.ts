/**
 * Pure project/timeline helpers (lazy Projects chunk, ADR 0027).
 *
 * Task hierarchy is one subtask level; parent progress rolls up from direct
 * children. Timeline geometry uses inclusive calendar-day bars and simple
 * finish-to-start dependency arrows. Date math uses UTC parts so local
 * timezone/DST changes never shift a day.
 */
import type { ProjectDependency, Task } from '../../data/types';

const DAY_MS = 86_400_000;
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function parseIsoUtc(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  return Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1);
}

function fromUtcMs(ms: number): string {
  const date = new Date(ms);
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${String(
    date.getUTCMonth() + 1,
  ).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function addProjectDays(iso: string, delta: number): string {
  return fromUtcMs(parseIsoUtc(iso) + delta * DAY_MS);
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  return Math.round((parseIsoUtc(toIso) - parseIsoUtc(fromIso)) / DAY_MS);
}

export function formatProjectDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  const monthName = SHORT_MONTHS[(month ?? 1) - 1] ?? '';
  return `${monthName} ${day}, ${year}`;
}

export function effectiveTaskEnd(task: Task): string {
  if (task.isMilestone) {
    return task.taskDate;
  }
  return task.endDate ?? task.taskDate;
}

export function formatTaskDateRange(task: Task): string {
  if (task.isMilestone || !task.endDate || task.endDate === task.taskDate) {
    return formatProjectDate(task.taskDate);
  }
  return `${formatProjectDate(task.taskDate)} – ${formatProjectDate(task.endDate)}`;
}

export function formatProjectDateSpan(
  startDate: string | null,
  endDate: string | null,
): string {
  if (!startDate || !endDate) {
    return 'No dates yet';
  }
  if (startDate === endDate) {
    return formatProjectDate(startDate);
  }
  return `${formatProjectDate(startDate)} – ${formatProjectDate(endDate)}`;
}

export interface ProjectTaskRow {
  task: Task;
  children: Task[];
  depth: 0 | 1;
}

function sortBySchedule(left: Task, right: Task): number {
  return (
    left.taskDate.localeCompare(right.taskDate) ||
    left.createdAt.localeCompare(right.createdAt) ||
    left.id.localeCompare(right.id)
  );
}

/** Flatten active project tasks into tree order (parents then subtasks). */
export function orderProjectTasks(tasks: readonly Task[]): ProjectTaskRow[] {
  const activeIds = new Set(tasks.map((task) => task.id));
  const roots = tasks
    .filter(
      (task) =>
        !task.parentTaskId ||
        !activeIds.has(task.parentTaskId) ||
        task.parentTaskId === task.id,
    )
    .slice()
    .sort(sortBySchedule);
  const seen = new Set<string>();
  const rows: ProjectTaskRow[] = [];
  for (const root of roots) {
    if (seen.has(root.id)) {
      continue;
    }
    seen.add(root.id);
    const children = tasks
      .filter((task) => task.parentTaskId === root.id && task.id !== root.id)
      .slice()
      .sort(sortBySchedule);
    rows.push({ task: root, children, depth: 0 });
    for (const child of children) {
      if (seen.has(child.id)) {
        continue;
      }
      seen.add(child.id);
      rows.push({ task: child, children: [], depth: 1 });
    }
  }
  return rows;
}

export interface TaskProgress {
  hasChildren: boolean;
  done: number;
  total: number;
  percent: number;
  complete: boolean;
}

/** Direct children roll up a parent; leaf tasks use their own completion. */
export function taskProgress(task: Task, children: readonly Task[]): TaskProgress {
  const hasChildren = children.length > 0;
  const items = hasChildren ? children : [task];
  const total = items.length;
  const done = items.filter((item) => item.completedAt !== null).length;
  const percent = total === 0 ? 0 : Math.round((done * 100) / total);
  return {
    hasChildren,
    done,
    total,
    percent,
    complete: hasChildren ? done === total : task.completedAt !== null,
  };
}

export function projectProgress(summary: {
  taskCount: number;
  completedCount: number;
}): number {
  if (summary.taskCount === 0) {
    return 0;
  }
  return Math.round((summary.completedCount * 100) / summary.taskCount);
}

export type TimelineZoom = 'week' | 'month';

export interface TimelineRowGeometry {
  task: Task;
  depth: 0 | 1;
  y: number;
  barX: number;
  barWidth: number;
  centerX: number;
  startX: number;
  endX: number;
  percent: number;
  complete: boolean;
  done: number;
  total: number;
}

export interface TimelineGeometry {
  startIso: string;
  endIso: string;
  totalDays: number;
  dayWidth: number;
  rowHeight: number;
  headerHeight: number;
  width: number;
  height: number;
  rows: TimelineRowGeometry[];
  months: { key: string; label: string; x: number; width: number }[];
  gridLines: { x: number; major: boolean }[];
  dependencies: { id: string; label: string; path: string }[];
  todayX: number | null;
  todayInRange: boolean;
}

/** Build SVG geometry for the focused project timeline. */
export function buildTimelineGeometry(
  tasks: readonly Task[],
  dependencies: readonly ProjectDependency[],
  todayIso: string,
  zoom: TimelineZoom,
): TimelineGeometry | null {
  if (tasks.length === 0) {
    return null;
  }
  const ordered = orderProjectTasks(tasks);
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  let minDate = tasks[0]!.taskDate;
  let maxDate = effectiveTaskEnd(tasks[0]!);
  for (const task of tasks) {
    if (task.taskDate < minDate) {
      minDate = task.taskDate;
    }
    const end = effectiveTaskEnd(task);
    if (end > maxDate) {
      maxDate = end;
    }
  }
  const startIso = addProjectDays(minDate, -2);
  let endIso = addProjectDays(maxDate, 2);
  const minDays = zoom === 'week' ? 14 : 45;
  while (daysBetweenIso(startIso, endIso) + 1 < minDays) {
    endIso = addProjectDays(endIso, 1);
  }
  const totalDays = daysBetweenIso(startIso, endIso) + 1;
  const dayWidth = zoom === 'week' ? 24 : 9;
  const rowHeight = 30;
  const headerHeight = 34;
  const width = totalDays * dayWidth;
  const height = headerHeight + ordered.length * rowHeight + 6;

  const rows: TimelineRowGeometry[] = ordered.map((row, index) => {
    const progress = taskProgress(row.task, row.children);
    const startOffset = daysBetweenIso(startIso, row.task.taskDate);
    const durationDays =
      daysBetweenIso(row.task.taskDate, effectiveTaskEnd(row.task)) + 1;
    const barX = startOffset * dayWidth;
    const barWidth = Math.max(durationDays * dayWidth, dayWidth);
    const y = headerHeight + index * rowHeight;
    const centerX = barX + barWidth / 2;
    const isMilestone = Boolean(row.task.isMilestone);
    return {
      task: row.task,
      depth: row.depth,
      y,
      barX,
      barWidth,
      centerX,
      startX: isMilestone ? centerX - 5 : barX,
      endX: isMilestone ? centerX + 5 : barX + barWidth,
      percent: progress.percent,
      complete: progress.complete,
      done: progress.done,
      total: progress.total,
    };
  });

  const rowById = new Map(rows.map((row) => [row.task.id, row]));
  const arrows: { id: string; label: string; path: string }[] = [];
  for (const dep of dependencies) {
    if (!taskById.has(dep.predecessorTaskId) || !taskById.has(dep.successorTaskId)) {
      continue;
    }
    const pred = rowById.get(dep.predecessorTaskId);
    const succ = rowById.get(dep.successorTaskId);
    if (!pred || !succ) {
      continue;
    }
    const x1 = pred.endX;
    const y1 = pred.y + rowHeight / 2;
    const x2 = succ.startX;
    const y2 = succ.y + rowHeight / 2;
    const elbow = x2 > x1 + 14 ? x1 + 12 : Math.max(x1, x2) + 12;
    arrows.push({
      id: dep.id,
      label: `${pred.task.title} → ${succ.task.title}`,
      path: `M ${x1.toFixed(1)} ${y1.toFixed(1)} H ${elbow.toFixed(1)} V ${y2.toFixed(1)} H ${(x2 - 4).toFixed(1)}`,
    });
  }

  const months: { key: string; label: string; x: number; width: number }[] = [];
  const gridLines: { x: number; major: boolean }[] = [];
  const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;
  let cursor = monthStart(startIso);
  if (cursor < startIso) {
    const [year, month] = startIso.split('-').map(Number);
    const next = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1 + 1, 1));
    cursor = fromUtcMs(next.getTime());
  }
  let guard = 0;
  while (cursor <= endIso && guard < 240) {
    guard += 1;
    const [year, month] = cursor.split('-').map(Number);
    const next = fromUtcMs(Date.UTC(year ?? 0, (month ?? 1) - 1 + 1, 1));
    const segmentStart = cursor < startIso ? startIso : cursor;
    const segmentEnd = next > addProjectDays(endIso, 1) ? addProjectDays(endIso, 1) : next;
    const offset = daysBetweenIso(startIso, segmentStart);
    const segmentDays = Math.max(0, daysBetweenIso(segmentStart, segmentEnd));
    const monthName = SHORT_MONTHS[(month ?? 1) - 1] ?? '';
    const isFirst = months.length === 0;
    months.push({
      key: cursor.slice(0, 7),
      label:
        isFirst || (month ?? 1) === 1
          ? `${monthName} ${year}`
          : monthName,
      x: offset * dayWidth,
      width: segmentDays * dayWidth,
    });
    if (cursor > startIso) {
      gridLines.push({ x: offset * dayWidth, major: true });
    }
    cursor = next;
  }
  if (zoom === 'week') {
    const startUtc = new Date(parseIsoUtc(startIso));
    const jsDay = startUtc.getUTCDay();
    const daysToMonday = jsDay === 0 ? 6 : jsDay - 1;
    let weekCursor = addProjectDays(
      startIso,
      daysToMonday === 0 ? 7 : 7 - daysToMonday,
    );
    let weekGuard = 0;
    while (weekCursor <= endIso && weekGuard < 400) {
      weekGuard += 1;
      gridLines.push({
        x: daysBetweenIso(startIso, weekCursor) * dayWidth,
        major: false,
      });
      weekCursor = addProjectDays(weekCursor, 7);
    }
  }

  const todayInRange = todayIso >= startIso && todayIso <= endIso;
  const todayX = todayInRange
    ? daysBetweenIso(startIso, todayIso) * dayWidth + dayWidth / 2
    : null;

  return {
    startIso,
    endIso,
    totalDays,
    dayWidth,
    rowHeight,
    headerHeight,
    width,
    height,
    rows,
    months,
    gridLines,
    dependencies: arrows,
    todayX,
    todayInRange,
  };
}
