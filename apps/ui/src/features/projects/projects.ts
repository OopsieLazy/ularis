/**
 * Pure project/timeline helpers (lazy Projects chunk, ADR 0027 + ADR 0028).
 *
 * Task hierarchy is one subtask level; parent progress rolls up from direct
 * children. Timeline geometry uses inclusive calendar-day bars, original
 * typed dependency arrows, baseline bars, and critical-path markers. Date math
 * uses UTC parts so local timezone/DST changes never shift a day.
 */
import type { DependencyType, ProjectDependency, Task } from '../../data/types';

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
export const DEPENDENCY_TYPE_LABELS: Record<DependencyType, string> = {
  FS: 'Finish-to-start',
  SS: 'Start-to-start',
  FF: 'Finish-to-finish',
  SF: 'Start-to-finish',
};

function parseIsoUtc(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year ?? 0, (month ?? 1) - 1, day ?? 1);
  return date.getTime();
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

export function formatBaselineRange(task: Task): string | null {
  if (!task.baselineStartDate || !task.baselineEndDate) {
    return null;
  }
  if (task.baselineStartDate === task.baselineEndDate) {
    return formatProjectDate(task.baselineStartDate);
  }
  return `${formatProjectDate(task.baselineStartDate)} – ${formatProjectDate(task.baselineEndDate)}`;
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

export function formatCostCents(
  cents: number | null,
  currency: string,
): string {
  if (cents === null) {
    return '';
  }
  const amount = (cents / 100).toFixed(2);
  const label = currency.trim();
  return label ? `${label} ${amount}` : amount;
}

export function costInputFromCents(cents: number | null): string {
  if (cents === null) {
    return '';
  }
  return (cents / 100).toFixed(2).replace(/\.?0+$/, '');
}

/** Parse a plain non-negative flat cost input (up to 2 decimal places). */
export function parseCostInputCents(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) {
    throw new Error('Cost must be a non-negative number with up to 2 decimals.');
  }
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? '').padEnd(2, '0'));
  const cents = whole * 100 + fraction;
  if (!Number.isSafeInteger(cents) || cents > 1_000_000_000_000) {
    throw new Error('Cost is too large.');
  }
  return cents;
}

export function weekdaysLabel(weekdays: readonly number[]): string {
  if (weekdays.length === 7) {
    return 'Every day';
  }
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  if (weekdays.length === 5 && weekdays.every((day) => day <= 5)) {
    return 'Mon–Fri';
  }
  return weekdays.map((day) => names[day - 1] ?? '?').join(', ');
}

export function dependencyTypeLabel(type: DependencyType): string {
  return DEPENDENCY_TYPE_LABELS[type];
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
  barStartX: number;
  barEndX: number;
  centerX: number;
  startX: number;
  endX: number;
  percent: number;
  complete: boolean;
  done: number;
  total: number;
  critical: boolean;
  baseline: { x: number; width: number } | null;
}

export interface TimelineDependencyGeometry {
  id: string;
  label: string;
  description: string;
  path: string;
  critical: boolean;
  dependencyType: DependencyType;
  lagDays: number;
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
  dependencies: TimelineDependencyGeometry[];
  todayX: number | null;
  todayInRange: boolean;
}

export interface TimelineOptions {
  criticalTaskIds?: readonly string[];
  criticalDependencyIds?: readonly string[];
}

/** Build SVG geometry for the focused project timeline. */
export function buildTimelineGeometry(
  tasks: readonly Task[],
  dependencies: readonly ProjectDependency[],
  todayIso: string,
  zoom: TimelineZoom,
  options: TimelineOptions = {},
): TimelineGeometry | null {
  if (tasks.length === 0) {
    return null;
  }
  const ordered = orderProjectTasks(tasks);
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const criticalTasks = new Set(options.criticalTaskIds ?? []);
  const criticalDeps = new Set(options.criticalDependencyIds ?? []);
  let minDate = tasks[0]!.taskDate;
  let maxDate = effectiveTaskEnd(tasks[0]!);
  for (const task of tasks) {
    if (task.taskDate < minDate) {
      minDate = task.taskDate;
    }
    if (task.baselineStartDate && task.baselineStartDate < minDate) {
      minDate = task.baselineStartDate;
    }
    const end = effectiveTaskEnd(task);
    if (end > maxDate) {
      maxDate = end;
    }
    if (task.baselineEndDate && task.baselineEndDate > maxDate) {
      maxDate = task.baselineEndDate;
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
    const baseline =
      row.task.baselineStartDate && row.task.baselineEndDate
        ? {
            x: daysBetweenIso(startIso, row.task.baselineStartDate) * dayWidth,
            width: Math.max(
              (daysBetweenIso(row.task.baselineStartDate, row.task.baselineEndDate) + 1) *
                dayWidth,
              dayWidth,
            ),
          }
        : null;
    return {
      task: row.task,
      depth: row.depth,
      y,
      barX,
      barWidth,
      barStartX: isMilestone ? centerX : barX,
      barEndX: isMilestone ? centerX : barX + barWidth,
      centerX,
      startX: isMilestone ? centerX - 5 : barX,
      endX: isMilestone ? centerX + 5 : barX + barWidth,
      percent: progress.percent,
      complete: progress.complete,
      done: progress.done,
      total: progress.total,
      critical: criticalTasks.has(row.task.id),
      baseline,
    };
  });

  const rowById = new Map(rows.map((row) => [row.task.id, row]));
  const arrows: TimelineDependencyGeometry[] = [];
  for (const dep of dependencies) {
    if (!taskById.has(dep.predecessorTaskId) || !taskById.has(dep.successorTaskId)) {
      continue;
    }
    const pred = rowById.get(dep.predecessorTaskId);
    const succ = rowById.get(dep.successorTaskId);
    if (!pred || !succ) {
      continue;
    }
    const dependencyType = dep.dependencyType ?? 'FS';
    const lagDays = dep.lagDays ?? 0;
    const predFinish = dependencyType === 'FS' || dependencyType === 'FF';
    const succFinish = dependencyType === 'FF' || dependencyType === 'SF';
    const x1 = predFinish ? pred.barEndX : pred.barStartX;
    const y1 = pred.y + rowHeight / 2;
    const x2 = succFinish ? succ.barEndX : succ.barStartX;
    const y2 = succ.y + rowHeight / 2;
    const elbow = x2 > x1 + 14 ? x1 + 12 : Math.max(x1, x2) + 12;
    const approach = x2 >= x1 + 14 ? x2 - 4 : x2 + 4;
    const typeLabel = DEPENDENCY_TYPE_LABELS[dependencyType];
    const lagText = lagDays > 0 ? ` +${lagDays}d lag` : '';
    arrows.push({
      id: dep.id,
      label: `${pred.task.title} → ${succ.task.title}`,
      description: `${typeLabel}${lagText}: ${pred.task.title} → ${succ.task.title}`,
      path: `M ${x1.toFixed(1)} ${y1.toFixed(1)} H ${elbow.toFixed(1)} V ${y2.toFixed(1)} H ${approach.toFixed(1)}`,
      critical: criticalDeps.has(dep.id),
      dependencyType,
      lagDays,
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
