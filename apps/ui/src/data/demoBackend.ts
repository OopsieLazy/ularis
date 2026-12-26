/**
 * In-memory backend used ONLY when the UI runs in a plain browser tab
 * (`npm run dev:ui` / `?demo=1`) before/without a hosted server, and in UI
 * tests. Production browser builds talk to the self-hosted server through
 * `httpBackend.ts`; the Tauri window always uses real SQLite through IPC.
 *
 * It mirrors the core's observable behaviour (title validation, task soft
 * delete + restore, daily note clear/revive, routine occurrence generation,
 * archiving, and consistency stats) so the interface can be exercised end to
 * end, but nothing is written to disk. The header shows a "Demo · not saved"
 * badge whenever this backend is active.
 */
import { levelForCompleted } from '../features/heatmap/heatmap';
import { sortTasks } from '../features/tasks/sortTasks';
import {
  ALL_WEEKDAYS,
  isRoutineScheduled,
  nextTimestamp,
  routineHeatmapData,
  toDayNote,
  toRoutine,
  validateDayNoteBody,
  validateNotes,
  validateRoutineEndDate,
  validateTitle,
  validateWaitingOn,
} from './backendHelpers';
import { BackendError } from './errors';
import {
  buildProjectDetail,
  buildProjectSummary,
  enforceProjectSchedule,
  normalizeNonWorkingDates,
  normalizeProjectTaskDates,
  normalizeWorkWeekdays,
  parseDependencyType,
  projectCalendar,
  refreshParentCompletion,
  refreshProjectParentDates,
  toggleProjectAware,
  validateCostCents,
  validateCurrency,
  validateAssignee,
  validateLagDays,
  validateProjectTitle,
  wouldCreateCycle,
} from './projectHelpers';
import type {
  AddProjectDependencyInput,
  CreateProjectTaskInput,
  CreateRoutineInput,
  CreateTaskInput,
  DependencyType,
  UpdateProjectSettingsInput,
  DayNote,
  DaySummary,
  Project,
  ProjectDependency,
  ProjectDetail,
  ProjectSummary,
  RenameRoutineInput,
  Routine,
  RoutineHeatmap,
  Task,
  TaskBackend,
  UpdateProjectTaskInput,
  UpdateRoutineScheduleInput,
  UpdateTaskInput,
  YearExport,
} from './types';

interface DemoNoteRow {
  date: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
}

interface DemoProjectRow {
  id: string;
  title: string;
  workWeekdays: number[];
  nonWorkingDates: string[];
  currency: string;
  baselineSavedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
}

interface DemoDependencyRow {
  id: string;
  projectId: string;
  predecessorTaskId: string;
  successorTaskId: string;
  dependencyType: DependencyType;
  lagDays: number;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
}

/** Internal demo routine row; mirrors the `routines` table shape. */
interface DemoRoutineRow {
  id: string;
  title: string;
  startDate: string;
  archivedOn: string | null;
  /** Optional inclusive last scheduled day (YYYY-MM-DD); null = ongoing. */
  endDate: string | null;
  /** ISO weekdays 1 = Monday … 7 = Sunday. */
  weekdays: number[];
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
}

/** ISO weekday (1 = Monday … 7 = Sunday) for a `YYYY-MM-DD` date. */
function normalizeWeekdays(raw: number[] | undefined): number[] {
  if (raw === undefined) {
    return [...ALL_WEEKDAYS];
  }
  if (raw.length === 0) {
    throw new BackendError(
      'validation',
      'Choose at least one weekday for the recurring task.',
    );
  }
  for (const day of raw) {
    if (!Number.isInteger(day) || day < 1 || day > 7) {
      throw new BackendError(
        'validation',
        'Weekdays must be between 1 (Monday) and 7 (Sunday).',
      );
    }
  }
  return [...new Set(raw)].sort((a, b) => a - b);
}

function cloneTask(task: Task): Task {
  return { ...task };
}

/** Generate a client-side id for an in-memory row. */
function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Create an empty, in-memory Ularis backend. */
export function createDemoBackend(): TaskBackend {
  const tasks = new Map<string, Task>();
  const deletedIds = new Set<string>();
  /** One note row per date, primary-key + soft-delete style. */
  const notes = new Map<string, DemoNoteRow>();
  /** Routine definitions by id. */
  const routines = new Map<string, DemoRoutineRow>();
  /** Project definitions and finish-to-start dependencies by id. */
  const projects = new Map<string, DemoProjectRow>();
  const dependencies = new Map<string, DemoDependencyRow>();

  function activeTasks(): Task[] {
    return [...tasks.values()].filter((task) => !deletedIds.has(task.id));
  }

  function findActiveProject(id: string): DemoProjectRow {
    const row = projects.get(id);
    if (!row || row.deleted) {
      throw new BackendError('notFound', 'That project no longer exists.');
    }
    return row;
  }

  function changeTask(task: Task): void {
    tasks.set(task.id, task);
  }

  function toProject(row: DemoProjectRow): Project {
    return {
      id: row.id,
      title: row.title,
      workWeekdays: [...row.workWeekdays],
      nonWorkingDates: [...row.nonWorkingDates],
      currency: row.currency,
      baselineSavedAt: row.baselineSavedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  function toDependency(row: DemoDependencyRow): ProjectDependency {
    return {
      id: row.id,
      projectId: row.projectId,
      predecessorTaskId: row.predecessorTaskId,
      successorTaskId: row.successorTaskId,
      dependencyType: row.dependencyType,
      lagDays: row.lagDays,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  function projectEdges(projectId: string): {
    predecessorTaskId: string;
    successorTaskId: string;
    dependencyType: DependencyType;
    lagDays: number;
  }[] {
    return [...dependencies.values()]
      .filter((row) => !row.deleted && row.projectId === projectId)
      .map((row) => ({
        predecessorTaskId: row.predecessorTaskId,
        successorTaskId: row.successorTaskId,
        dependencyType: row.dependencyType,
        lagDays: row.lagDays,
      }));
  }

  function projectTasks(projectId: string): Task[] {
    return activeTasks().filter((task) => task.projectId === projectId);
  }

  function calendarFor(projectId: string) {
    return projectCalendar(toProject(findActiveProject(projectId)));
  }

  /**
   * Insert today's open occurrence for every routine scheduled on `date`.
   * A partial unique index enforces this in SQLite; here we check ids directly.
   */
  function materializeRoutinesFor(date: string): void {
    const existingRoutineDays = new Set<string>();
    for (const task of tasks.values()) {
      if (task.routineId !== null && task.taskDate === date && !deletedIds.has(task.id)) {
        existingRoutineDays.add(task.routineId);
      }
    }

    for (const routine of routines.values()) {
      if (routine.deleted || !isRoutineScheduled(routine, date)) {
        continue;
      }
      if (existingRoutineDays.has(routine.id)) {
        continue;
      }
      const now = new Date().toISOString();
      const occurrence: Task = {
        id: makeId(),
        title: routine.title,
        notes: '',
        waitingOn: '',
        taskDate: date,
        completedAt: null,
        routineId: routine.id,
        projectId: null,
        parentTaskId: null,
        endDate: null,
        isMilestone: false,
        assignee: '',
        costCents: null,
        baselineStartDate: null,
        baselineEndDate: null,
        createdAt: now,
        updatedAt: now,
      };
      tasks.set(occurrence.id, occurrence);
    }
  }

  function findActiveTask(id: string): Task {
    const task = tasks.get(id);
    if (!task || deletedIds.has(id)) {
      throw new BackendError('notFound', 'That task no longer exists.');
    }
    return task;
  }

  function findRoutineRow(id: string): DemoRoutineRow {
    const routine = routines.get(id);
    if (!routine || routine.deleted) {
      throw new BackendError('notFound', 'That routine no longer exists.');
    }
    return routine;
  }

  function summariesFor(year: number): DaySummary[] {
    const prefix = `${String(year).padStart(4, '0')}-`;
    const completedByDay = new Map<string, number>();

    for (const task of tasks.values()) {
      if (deletedIds.has(task.id) || task.completedAt === null) {
        continue;
      }
      if (!task.taskDate.startsWith(prefix)) {
        continue;
      }
      completedByDay.set(task.taskDate, (completedByDay.get(task.taskDate) ?? 0) + 1);
    }

    // Adaptive scale: every day's level is relative to this year's peak day
    // (with the same low-volume floor as the core).
    const peak = Math.max(0, ...completedByDay.values());
    return [...completedByDay.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([date, completed]) => ({
        date,
        completed,
        heatLevel: levelForCompleted(completed, peak),
      }));
  }

  /** Mirror of core's `get_routine_heatmap` (shared offline formulas). */
  function computeRoutineHeatmap(
    row: DemoRoutineRow,
    year: number,
    today: string,
  ): RoutineHeatmap {
    const completedDates = new Set<string>();
    for (const task of tasks.values()) {
      if (
        task.routineId === row.id &&
        !deletedIds.has(task.id) &&
        task.completedAt !== null
      ) {
        completedDates.add(task.taskDate);
      }
    }
    const { days, stats } = routineHeatmapData(row, completedDates, year, today);
    return { routine: toRoutine(row), year, days, stats };
  }

  return {
    mode: 'demo',

    async listTasks(date: string): Promise<Task[]> {
      materializeRoutinesFor(date);
      const matching = [...tasks.values()].filter(
        (task) => task.taskDate === date && !deletedIds.has(task.id),
      );
      return sortTasks(matching).map(cloneTask);
    },

    async listDaySummaries(year: number): Promise<DaySummary[]> {
      return summariesFor(year);
    },

    async createTask(input: CreateTaskInput): Promise<Task> {
      const title = validateTitle(input.title);
      const notes = validateNotes(input.notes ?? '');
      const now = new Date().toISOString();
      const task: Task = {
        id: makeId(),
        title,
        notes,
        waitingOn: '',
        taskDate: input.taskDate,
        completedAt: null,
        routineId: null,
        projectId: null,
        parentTaskId: null,
        endDate: null,
        isMilestone: false,
        assignee: '',
        costCents: null,
        baselineStartDate: null,
        baselineEndDate: null,
        createdAt: now,
        updatedAt: now,
      };
      tasks.set(task.id, task);
      return cloneTask(task);
    },

    async updateTask(input: UpdateTaskInput): Promise<Task> {
      const existing = findActiveTask(input.id);
      const updated: Task = {
        ...existing,
        title: validateTitle(input.title),
        notes:
          input.notes === undefined ? existing.notes : validateNotes(input.notes),
        waitingOn:
          input.waitingOn === undefined
            ? existing.waitingOn
            : validateWaitingOn(input.waitingOn),
        updatedAt: nextTimestamp(existing.updatedAt),
      };
      tasks.set(existing.id, updated);
      return cloneTask(updated);
    },

    async toggleTask(id: string): Promise<Task> {
      const existing = findActiveTask(id);
      const now = nextTimestamp(existing.updatedAt);
      toggleProjectAware(activeTasks(), id, now);
      return cloneTask(existing);
    },

    async transferTask(input: { id: string; taskDate: string }): Promise<Task> {
      const existing = findActiveTask(input.id);
      if (existing.routineId !== null) {
        throw new BackendError(
          'validation',
          "Recurring task occurrences can't be moved to another day.",
        );
      }
      if ((existing.projectId ?? null) !== null) {
        throw new BackendError(
          'validation',
          'Project tasks are rescheduled in the Projects tab.',
        );
      }
      if (existing.taskDate === input.taskDate) {
        return cloneTask(existing);
      }
      const updated: Task = {
        ...existing,
        taskDate: input.taskDate,
        updatedAt: nextTimestamp(existing.updatedAt),
      };
      tasks.set(existing.id, updated);
      return cloneTask(updated);
    },

    async deleteTask(id: string): Promise<void> {
      const existing = findActiveTask(id);
      const now = nextTimestamp(existing.updatedAt);
      deletedIds.add(id);
      for (const child of activeTasks()) {
        if ((child.parentTaskId ?? null) === id) {
          changeTask({ ...child, parentTaskId: null, updatedAt: now });
        }
      }
      for (const dep of dependencies.values()) {
        if (
          !dep.deleted &&
          (dep.predecessorTaskId === id || dep.successorTaskId === id)
        ) {
          dependencies.set(dep.id, { ...dep, deleted: true, updatedAt: now });
        }
      }
      if ((existing.parentTaskId ?? null) !== null) {
        refreshParentCompletion(activeTasks(), existing.parentTaskId!, now);
      }
      if (existing.projectId) {
        refreshProjectParentDates(projectTasks(existing.projectId), now);
      }
    },

    async restoreTask(id: string): Promise<Task> {
      const existing = tasks.get(id);
      if (!existing) {
        throw new BackendError('notFound', 'That task no longer exists.');
      }
      deletedIds.delete(id);
      const now = nextTimestamp(existing.updatedAt);
      const updated: Task = { ...existing, updatedAt: now };
      tasks.set(id, updated);
      if ((updated.parentTaskId ?? null) !== null) {
        refreshParentCompletion(activeTasks(), updated.parentTaskId!, now);
      }
      if (existing.projectId) {
        refreshProjectParentDates(projectTasks(existing.projectId), now);
      }
      return cloneTask(updated);
    },

    async listProjects(): Promise<ProjectSummary[]> {
      const active = activeTasks();
      return [...projects.values()]
        .filter((row) => !row.deleted)
        .sort(
          (left, right) =>
            left.createdAt.localeCompare(right.createdAt) ||
            left.id.localeCompare(right.id),
        )
        .map((row) => buildProjectSummary(toProject(row), active));
    },

    async createProject(input: { title: string }): Promise<Project> {
      const title = validateProjectTitle(input.title);
      const now = new Date().toISOString();
      const row: DemoProjectRow = {
        id: makeId(),
        title,
        workWeekdays: [1, 2, 3, 4, 5, 6, 7],
        nonWorkingDates: [],
        currency: '',
        baselineSavedAt: null,
        createdAt: now,
        updatedAt: now,
        deleted: false,
      };
      projects.set(row.id, row);
      return toProject(row);
    },

    async renameProject(input: { id: string; title: string }): Promise<Project> {
      const row = findActiveProject(input.id);
      row.title = validateProjectTitle(input.title);
      row.updatedAt = nextTimestamp(row.updatedAt);
      return toProject(row);
    },

    async updateProjectSettings(input: UpdateProjectSettingsInput): Promise<Project> {
      const row = findActiveProject(input.id);
      const title =
        input.title === undefined ? row.title : validateProjectTitle(input.title);
      const workWeekdays =
        input.workWeekdays === undefined
          ? [...row.workWeekdays]
          : normalizeWorkWeekdays(input.workWeekdays);
      const nonWorkingDates =
        input.nonWorkingDates === undefined
          ? [...row.nonWorkingDates]
          : normalizeNonWorkingDates(input.nonWorkingDates);
      const currency =
        input.currency === undefined ? row.currency : validateCurrency(input.currency);
      const now = nextTimestamp(row.updatedAt);
      row.title = title;
      row.workWeekdays = workWeekdays;
      row.nonWorkingDates = nonWorkingDates;
      row.currency = currency;
      row.updatedAt = now;
      enforceProjectSchedule(
        projectTasks(row.id),
        projectEdges(row.id),
        now,
        projectCalendar(toProject(row)),
      );
      return toProject(row);
    },

    async saveProjectBaseline(id: string): Promise<ProjectDetail> {
      const row = findActiveProject(id);
      const now = nextTimestamp(row.updatedAt);
      for (const task of tasks.values()) {
        if (task.projectId === id) {
          changeTask({
            ...task,
            baselineStartDate: null,
            baselineEndDate: null,
          });
        }
      }
      for (const task of activeTasks()) {
        if (task.projectId === id) {
          const effectiveEnd = task.isMilestone
            ? task.taskDate
            : (task.endDate ?? task.taskDate);
          changeTask({
            ...task,
            baselineStartDate: task.taskDate,
            baselineEndDate: effectiveEnd,
            updatedAt: now,
          });
        }
      }
      row.baselineSavedAt = now;
      row.updatedAt = now;
      return this.getProjectDetail(id);
    },

    async clearProjectBaseline(id: string): Promise<ProjectDetail> {
      const row = findActiveProject(id);
      const now = nextTimestamp(row.updatedAt);
      for (const task of tasks.values()) {
        if (task.projectId === id) {
          changeTask({
            ...task,
            baselineStartDate: null,
            baselineEndDate: null,
            updatedAt: now,
          });
        }
      }
      row.baselineSavedAt = null;
      row.updatedAt = now;
      return this.getProjectDetail(id);
    },

    async deleteProject(id: string): Promise<void> {
      const row = findActiveProject(id);
      const now = nextTimestamp(row.updatedAt);
      row.deleted = true;
      row.updatedAt = now;
      for (const task of activeTasks()) {
        if (task.projectId === id) {
          changeTask({
            ...task,
            projectId: null,
            parentTaskId: null,
            endDate: null,
            isMilestone: false,
            assignee: '',
            costCents: null,
            baselineStartDate: null,
            baselineEndDate: null,
            updatedAt: now,
          });
        }
      }
      for (const dep of dependencies.values()) {
        if (!dep.deleted && dep.projectId === id) {
          dependencies.set(dep.id, { ...dep, deleted: true, updatedAt: now });
        }
      }
    },

    async getProjectDetail(id: string): Promise<ProjectDetail> {
      const project = findActiveProject(id);
      const projectTaskList = projectTasks(id)
        .slice()
        .sort(
          (left, right) =>
            left.taskDate.localeCompare(right.taskDate) ||
            left.createdAt.localeCompare(right.createdAt) ||
            left.id.localeCompare(right.id),
        )
        .map(cloneTask);
      const dependencyList = [...dependencies.values()]
        .filter((dep) => !dep.deleted && dep.projectId === id)
        .sort(
          (left, right) =>
            left.createdAt.localeCompare(right.createdAt) ||
            left.id.localeCompare(right.id),
        )
        .map(toDependency);
      return buildProjectDetail(toProject(project), projectTaskList, dependencyList);
    },

    async createProjectTask(input: CreateProjectTaskInput): Promise<Task> {
      findActiveProject(input.projectId);
      const title = validateTitle(input.title);
      const endDate = normalizeProjectTaskDates(
        input.taskDate,
        input.endDate,
        input.isMilestone,
      );
      const assignee = validateAssignee(input.assignee ?? '');
      const costCents = validateCostCents(input.costCents ?? null);
      const isMilestone = Boolean(input.isMilestone);
      const parentTaskId = input.parentTaskId ?? null;
      if (parentTaskId !== null) {
        const parent = findActiveTask(parentTaskId);
        if (parent.projectId !== input.projectId) {
          throw new BackendError(
            'validation',
            'Parent task must belong to this project.',
          );
        }
        if ((parent.parentTaskId ?? null) !== null) {
          throw new BackendError('validation', 'Subtasks can only be one level deep.');
        }
        if (parent.isMilestone) {
          throw new BackendError('validation', "Milestones can't have subtasks.");
        }
      }
      const now = new Date().toISOString();
      const task: Task = {
        id: makeId(),
        title,
        notes: '',
        waitingOn: '',
        taskDate: input.taskDate,
        completedAt: null,
        routineId: null,
        projectId: input.projectId,
        parentTaskId,
        endDate,
        isMilestone,
        assignee,
        costCents,
        baselineStartDate: null,
        baselineEndDate: null,
        createdAt: now,
        updatedAt: now,
      };
      tasks.set(task.id, task);
      if (parentTaskId !== null) {
        refreshParentCompletion(activeTasks(), parentTaskId, now);
        refreshProjectParentDates(projectTasks(input.projectId), now);
      }
      return cloneTask(task);
    },

    async updateProjectTask(input: UpdateProjectTaskInput): Promise<Task> {
      findActiveProject(input.projectId);
      const task = findActiveTask(input.id);
      if (task.projectId !== input.projectId) {
        throw new BackendError('notFound', 'That task no longer exists.');
      }
      if (task.routineId !== null) {
        throw new BackendError(
          'validation',
          "Recurring task occurrences can't be edited as project tasks.",
        );
      }
      const hasChildren = activeTasks().some((row) => row.parentTaskId === task.id);
      if (Boolean(input.isMilestone) && hasChildren) {
        throw new BackendError('validation', "Milestones can't have subtasks.");
      }
      const title = validateTitle(input.title);
      const endDate = normalizeProjectTaskDates(
        input.taskDate,
        input.endDate,
        input.isMilestone,
      );
      const assignee = validateAssignee(input.assignee ?? '');
      const costCents = validateCostCents(input.costCents ?? null);
      const now = nextTimestamp(task.updatedAt);
      const updated: Task = {
        ...task,
        title,
        taskDate: hasChildren ? task.taskDate : input.taskDate,
        endDate: hasChildren ? task.endDate : endDate,
        isMilestone: Boolean(input.isMilestone),
        assignee,
        costCents,
        updatedAt: now,
      };
      tasks.set(task.id, updated);
      enforceProjectSchedule(
        projectTasks(input.projectId),
        projectEdges(input.projectId),
        now,
        calendarFor(input.projectId),
      );
      return cloneTask(tasks.get(task.id)!);
    },

    async addProjectDependency(
      input: AddProjectDependencyInput,
    ): Promise<ProjectDependency> {
      findActiveProject(input.projectId);
      if (input.predecessorTaskId === input.successorTaskId) {
        throw new BackendError('validation', "A task can't depend on itself.");
      }
      const predecessor = findActiveTask(input.predecessorTaskId);
      const successor = findActiveTask(input.successorTaskId);
      if (
        predecessor.projectId !== input.projectId ||
        successor.projectId !== input.projectId
      ) {
        throw new BackendError(
          'validation',
          'Both tasks must belong to this project.',
        );
      }
      if (
        activeTasks().some(
          (row) =>
            row.parentTaskId === predecessor.id || row.parentTaskId === successor.id,
        )
      ) {
        throw new BackendError(
          'validation',
          'Dependencies can only connect leaf tasks; edit subtasks instead.',
        );
      }
      const dependencyType = parseDependencyType(input.dependencyType);
      const lagDays = validateLagDays(input.lagDays);
      const edges = projectEdges(input.projectId);
      if (
        edges.some(
          (dep) =>
            dep.predecessorTaskId === input.predecessorTaskId &&
            dep.successorTaskId === input.successorTaskId,
        )
      ) {
        throw new BackendError('validation', 'That dependency already exists.');
      }
      if (
        wouldCreateCycle(edges, input.predecessorTaskId, input.successorTaskId)
      ) {
        throw new BackendError(
          'validation',
          'That dependency would create a cycle.',
        );
      }
      const now = new Date().toISOString();
      const row: DemoDependencyRow = {
        id: makeId(),
        projectId: input.projectId,
        predecessorTaskId: input.predecessorTaskId,
        successorTaskId: input.successorTaskId,
        dependencyType,
        lagDays,
        createdAt: now,
        updatedAt: now,
        deleted: false,
      };
      dependencies.set(row.id, row);
      enforceProjectSchedule(
        projectTasks(input.projectId),
        [
          ...edges,
          {
            predecessorTaskId: row.predecessorTaskId,
            successorTaskId: row.successorTaskId,
            dependencyType: row.dependencyType,
            lagDays: row.lagDays,
          },
        ],
        now,
        calendarFor(input.projectId),
      );
      return toDependency(row);
    },

    async removeProjectDependency(input: {
      id: string;
      projectId: string;
    }): Promise<void> {
      const row = dependencies.get(input.id);
      if (!row || row.deleted || row.projectId !== input.projectId) {
        throw new BackendError('notFound', 'That dependency no longer exists.');
      }
      row.deleted = true;
      row.updatedAt = new Date().toISOString();
    },

    async getDayNote(date: string): Promise<DayNote | null> {
      const row = notes.get(date);
      if (!row || row.deleted) {
        return null;
      }
      return toDayNote(row);
    },

    async saveDayNote(date: string, body: string): Promise<DayNote | null> {
      validateDayNoteBody(body);

      const existing = notes.get(date);
      const now = nextTimestamp(existing?.updatedAt);

      // Empty/whitespace-only body = clear: wipe text, keep tombstone row.
      if (body.trim() === '') {
        if (existing && !existing.deleted) {
          notes.set(date, {
            ...existing,
            body: '',
            updatedAt: now,
            deleted: true,
          });
        }
        return null;
      }

      // Upsert: keep created_at on edit/revive, matching core's ON CONFLICT.
      const row: DemoNoteRow = {
        date,
        body,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        deleted: false,
      };
      notes.set(date, row);
      return toDayNote(row);
    },

    async listRoutineHeatmaps(input: {
      year: number;
      today: string;
    }): Promise<RoutineHeatmap[]> {
      const rows = [...routines.values()]
        .filter((routine) => !routine.deleted)
        .sort((left, right) => {
          const leftArchived = left.archivedOn === null ? 0 : 1;
          const rightArchived = right.archivedOn === null ? 0 : 1;
          return (
            leftArchived - rightArchived ||
            left.createdAt.localeCompare(right.createdAt) ||
            left.id.localeCompare(right.id)
          );
        });
      return rows.map((row) => computeRoutineHeatmap(row, input.year, input.today));
    },

    async createRoutine(input: CreateRoutineInput): Promise<Routine> {
      const title = validateTitle(input.title);
      const weekdays = normalizeWeekdays(input.weekdays);
      const endDate = validateRoutineEndDate(
        input.startDate,
        weekdays,
        input.endDate,
      );
      const now = new Date().toISOString();
      const row: DemoRoutineRow = {
        id: makeId(),
        title,
        startDate: input.startDate,
        archivedOn: null,
        endDate,
        weekdays,
        createdAt: now,
        updatedAt: now,
        deleted: false,
      };
      routines.set(row.id, row);
      materializeRoutinesFor(row.startDate);
      return toRoutine(row);
    },

    async renameRoutine(input: RenameRoutineInput): Promise<Routine> {
      const row = findRoutineRow(input.id);
      const title = validateTitle(input.title);
      const now = nextTimestamp(row.updatedAt);
      row.title = title;
      row.updatedAt = now;
      for (const [taskId, task] of tasks.entries()) {
        if (task.routineId === row.id && !deletedIds.has(taskId)) {
          tasks.set(taskId, { ...task, title, updatedAt: now });
        }
      }
      return toRoutine(row);
    },

    async archiveRoutine(input: { id: string; onDate: string }): Promise<Routine> {
      const row = findRoutineRow(input.id);
      if (row.archivedOn !== null) {
        return toRoutine(row);
      }
      if (input.onDate < row.startDate) {
        throw new BackendError(
          'validation',
          "Archive date cannot be before the routine's start date.",
        );
      }
      const now = nextTimestamp(row.updatedAt);
      row.archivedOn = input.onDate;
      row.updatedAt = now;
      // Stop today's/future open occurrences; completed history stays.
      for (const [taskId, task] of tasks.entries()) {
        if (
          task.routineId === row.id &&
          task.taskDate >= input.onDate &&
          task.completedAt === null &&
          !deletedIds.has(taskId)
        ) {
          deletedIds.add(taskId);
        }
      }
      return toRoutine(row);
    },

    async updateRoutineSchedule(
      input: UpdateRoutineScheduleInput,
    ): Promise<Routine> {
      const row = findRoutineRow(input.id);
      if (row.archivedOn !== null) {
        throw new BackendError(
          'validation',
          'Archived recurring tasks cannot be rescheduled.',
        );
      }
      if (row.endDate !== null && input.today > row.endDate) {
        throw new BackendError(
          'validation',
          'Ended recurring tasks cannot be rescheduled.',
        );
      }
      const weekdays = normalizeWeekdays(input.weekdays);
      const now = nextTimestamp(row.updatedAt);
      row.weekdays = weekdays;
      row.updatedAt = now;
      // Mirror core: drop open occurrences the new schedule no longer
      // includes, then materialize today if it is due.
      for (const [taskId, task] of tasks.entries()) {
        if (
          task.routineId === row.id &&
          task.completedAt === null &&
          !deletedIds.has(taskId) &&
          !isRoutineScheduled(row, task.taskDate)
        ) {
          deletedIds.add(taskId);
        }
      }
      materializeRoutinesFor(input.today);
      return toRoutine(row);
    },

    async getYearExport(year: number): Promise<YearExport> {
      const prefix = `${String(year).padStart(4, '0')}-`;
      const yearTasks = [...tasks.values()]
        .filter((task) => !deletedIds.has(task.id) && task.taskDate.startsWith(prefix))
        .sort(
          (left, right) =>
            left.taskDate.localeCompare(right.taskDate) ||
            left.createdAt.localeCompare(right.createdAt) ||
            left.id.localeCompare(right.id),
        )
        .map(cloneTask);
      const yearNotes = [...notes.values()]
        .filter((note) => !note.deleted && note.date.startsWith(prefix))
        .sort((left, right) => left.date.localeCompare(right.date))
        .map(toDayNote);
      return { year, tasks: yearTasks, notes: yearNotes };
    },

    async exportBackup(): Promise<unknown> {
      throw new BackendError(
        'validation',
        'Backup is available in the desktop app and hosted server.',
      );
    },

    async importBackup(): Promise<unknown> {
      throw new BackendError(
        'validation',
        'Backup is available in the desktop app and hosted server.',
      );
    },

    async getBackupStatus(): Promise<null> {
      return null;
    },

    async resolveDayTag(): Promise<null> {
      return null;
    },

    // A browser tab cannot resize itself; the panel simply opens in place.
    async setTaskPanelOpen(): Promise<void> {},
  };
}
