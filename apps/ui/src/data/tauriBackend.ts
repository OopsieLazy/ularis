/**
 * Desktop backend adapter: forwards each TaskBackend call to a Tauri command.
 *
 * The Rust side lives in `apps/desktop/src-tauri/src/lib.rs`. Argument names
 * are camelCase on the JS side because Tauri converts them to the commands'
 * snake_case parameters (for example `taskDate` → `task_date`).
 */
import { invoke } from '@tauri-apps/api/core';
import { BackendError, toBackendError } from './errors';
import type {
  AddProjectDependencyInput,
  BackupStatus,
  CreateProjectTaskInput,
  CreateRoutineInput,
  CreateTaskInput,
  DayNote,
  DayTag,
  Project,
  ProjectDependency,
  ProjectDetail,
  ProjectSummary,
  RenameRoutineInput,
  Routine,
  RoutineHeatmap,
  Task,
  TaskBackend,
  UpdateProjectSettingsInput,
  UpdateProjectTaskInput,
  UpdateRoutineScheduleInput,
  UpdateTaskInput,
  YearExport,
} from './types';

/**
 * True when the page is running inside the Tauri webview.
 *
 * Tauri injects `__TAURI_INTERNALS__` before any app script runs. Checking it
 * lets the same UI bundle choose real local storage on desktop and the
 * in-memory demo in a plain browser tab. The property is intentionally not
 * part of the public API, so the check is isolated to this one function.
 */
export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** Call one Tauri command and normalise any rejection into a BackendError. */
async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw toBackendError(error, 'Ularis could not complete that action. Please try again.');
  }
}

/** Create the desktop transport. Only call this inside Tauri. */
export function createTauriBackend(): TaskBackend {
  return {
    mode: 'local',

    listTasks: (date: string): Promise<Task[]> => call('list_tasks', { date }),

    listDaySummaries: (year: number) =>
      call('list_day_summaries', { year }),

    createTask: (input: CreateTaskInput): Promise<Task> =>
      call('create_task', {
        title: input.title,
        notes: input.notes ?? null,
        taskDate: input.taskDate,
      }),

    updateTask: (input: UpdateTaskInput): Promise<Task> =>
      call('update_task', {
        id: input.id,
        title: input.title,
        notes: input.notes ?? null,
        waitingOn: input.waitingOn ?? null,
      }),

    toggleTask: (id: string): Promise<Task> => call('toggle_task', { id }),

    transferTask: (input: { id: string; taskDate: string }): Promise<Task> =>
      call('transfer_task', { id: input.id, taskDate: input.taskDate }),

    deleteTask: (id: string): Promise<void> => call('delete_task', { id }),

    restoreTask: (id: string): Promise<Task> => call('restore_task', { id }),

    getDayNote: (date: string): Promise<DayNote | null> =>
      call('get_day_note', { date }),

    saveDayNote: (date: string, body: string): Promise<DayNote | null> =>
      call('save_day_note', { date, body }),

    listRoutineHeatmaps: (input: {
      year: number;
      today: string;
    }): Promise<RoutineHeatmap[]> =>
      call('list_routine_heatmaps', { year: input.year, today: input.today }),

    createRoutine: (input: CreateRoutineInput): Promise<Routine> =>
      call('create_routine', {
        title: input.title,
        startDate: input.startDate,
        ...(input.weekdays ? { weekdays: input.weekdays } : {}),
        ...(input.endDate ? { endDate: input.endDate } : {}),
      }),

    renameRoutine: (input: RenameRoutineInput): Promise<Routine> =>
      call('rename_routine', { id: input.id, title: input.title }),

    archiveRoutine: (input: { id: string; onDate: string }): Promise<Routine> =>
      call('archive_routine', { id: input.id, onDate: input.onDate }),

    updateRoutineSchedule: (
      input: UpdateRoutineScheduleInput,
    ): Promise<Routine> =>
      call('update_routine_schedule', {
        id: input.id,
        weekdays: input.weekdays,
        today: input.today,
      }),

    listProjects: (): Promise<ProjectSummary[]> => call('list_projects'),

    createProject: (input: { title: string }): Promise<Project> =>
      call('create_project', { title: input.title }),

    renameProject: (input: { id: string; title: string }): Promise<Project> =>
      call('rename_project', { id: input.id, title: input.title }),

    updateProjectSettings: (input: UpdateProjectSettingsInput): Promise<Project> =>
      call('update_project_settings', {
        id: input.id,
        title: input.title ?? null,
        workWeekdays: input.workWeekdays ?? null,
        nonWorkingDates: input.nonWorkingDates ?? null,
        currency: input.currency ?? null,
      }),

    saveProjectBaseline: (id: string): Promise<ProjectDetail> =>
      call('save_project_baseline', { id }),

    clearProjectBaseline: (id: string): Promise<ProjectDetail> =>
      call('clear_project_baseline', { id }),

    deleteProject: (id: string): Promise<void> => call('delete_project', { id }),

    getProjectDetail: (id: string): Promise<ProjectDetail> =>
      call('get_project_detail', { id }),

    createProjectTask: (input: CreateProjectTaskInput): Promise<Task> =>
      call('create_project_task', {
        projectId: input.projectId,
        title: input.title,
        taskDate: input.taskDate,
        endDate: input.endDate ?? null,
        isMilestone: input.isMilestone ?? false,
        parentTaskId: input.parentTaskId ?? null,
        assignee: input.assignee ?? '',
        costCents: input.costCents ?? null,
      }),

    updateProjectTask: (input: UpdateProjectTaskInput): Promise<Task> =>
      call('update_project_task', {
        id: input.id,
        title: input.title,
        taskDate: input.taskDate,
        endDate: input.endDate ?? null,
        isMilestone: input.isMilestone ?? false,
        assignee: input.assignee ?? '',
        costCents: input.costCents ?? null,
      }),

    addProjectDependency: (
      input: AddProjectDependencyInput,
    ): Promise<ProjectDependency> =>
      call('add_project_dependency', {
        projectId: input.projectId,
        predecessorTaskId: input.predecessorTaskId,
        successorTaskId: input.successorTaskId,
        dependencyType: input.dependencyType ?? 'FS',
        lagDays: input.lagDays ?? 0,
      }),

    removeProjectDependency: (input: { id: string; projectId: string }): Promise<void> =>
      call('remove_project_dependency', { id: input.id }),

    getYearExport: (year: number): Promise<YearExport> =>
      call('get_year_export', { year }),

    exportBackup: (): Promise<unknown> => call('export_backup'),

    importBackup: (snapshot: unknown): Promise<unknown> =>
      call('import_backup', { backup: snapshot }),

    getBackupStatus: (): Promise<BackupStatus | null> =>
      call<BackupStatus>('get_backup_status'),

    resolveDayTag: (id: string): Promise<DayTag | null> =>
      call('get_day_tag', { id }),

    setTaskPanelOpen: (open: boolean): Promise<void> =>
      call('set_task_panel_open', { open }),
  };
}

// Re-export for adapters/tests that want to throw the same error type.
export { BackendError };
