/**
 * ProjectsBoard — lazy Projects tab (ADR 0027): project cards, one-level
 * subtasks/milestones, keyboard-friendly editing, simple finish-to-start
 * dependencies, and a focused accessible SVG timeline with a table/list
 * alternative. All rules live in core; this component orchestrates TaskBackend
 * calls and renders calm feedback.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { toUserMessage } from '../../data/backend';
import type {
  DependencyType,
  Project,
  ProjectDetail,
  ProjectSummary,
  Task,
  TaskBackend,
} from '../../data/types';
import {
  addProjectDays,
  buildTimelineGeometry,
  costInputFromCents,
  daysBetweenIso,
  dependencyTypeLabel,
  effectiveTaskEnd,
  formatBaselineRange,
  formatCostCents,
  formatProjectDate,
  formatProjectDateSpan,
  formatTaskDateRange,
  orderProjectTasks,
  parseCostInputCents,
  projectProgress,
  taskProgress,
  weekdaysLabel,
  type ProjectTaskRow,
  type TimelineZoom,
} from './projects';

const WEEKDAY_OPTIONS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 7, label: 'Sun' },
] as const;

interface ProjectsBoardProps {
  backend: TaskBackend;
  todayIso: string;
  /** Refresh Today/day detail/heatmap after project tasks change. */
  onDataChanged: () => void | Promise<void>;
}

interface ProjectTaskRowProps {
  row: ProjectTaskRow;
  busy: boolean;
  currency: string;
  critical: boolean;
  onToggle: (task: Task) => Promise<void>;
  onSave: (
    task: Task,
    changes: {
      title: string;
      taskDate: string;
      endDate: string | null;
      isMilestone: boolean;
      assignee: string;
      costCents: number | null;
    },
  ) => Promise<boolean>;
  onDelete: (task: Task) => Promise<boolean>;
}

function ProjectTaskRowItem({
  row,
  busy,
  currency,
  critical,
  onToggle,
  onSave,
  onDelete,
}: ProjectTaskRowProps) {
  const { task, children, depth } = row;
  const hasChildren = children.length > 0;
  const progress = taskProgress(task, children);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editStart, setEditStart] = useState(task.taskDate);
  const [editEnd, setEditEnd] = useState(task.endDate ?? '');
  const [editMilestone, setEditMilestone] = useState(Boolean(task.isMilestone));
  const [editAssignee, setEditAssignee] = useState(task.assignee ?? '');
  const [editCost, setEditCost] = useState(costInputFromCents(task.costCents ?? null));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const editButtonRef = useRef<HTMLButtonElement | null>(null);
  const deleteButtonRef = useRef<HTMLButtonElement | null>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement | null>(null);
  const pendingFocusRef = useRef<'edit' | 'delete' | null>(null);

  useEffect(() => {
    if (confirmDelete) {
      cancelDeleteRef.current?.focus({ preventScroll: true });
      return;
    }
    if (pendingFocusRef.current === 'edit' && !editing) {
      pendingFocusRef.current = null;
      editButtonRef.current?.focus({ preventScroll: true });
    } else if (pendingFocusRef.current === 'delete' && !confirmDelete) {
      pendingFocusRef.current = null;
      deleteButtonRef.current?.focus({ preventScroll: true });
    }
  }, [confirmDelete, editing]);

  function startEditing() {
    setEditTitle(task.title);
    setEditStart(task.taskDate);
    setEditEnd(task.endDate ?? '');
    setEditMilestone(Boolean(task.isMilestone));
    setEditAssignee(task.assignee ?? '');
    setEditCost(costInputFromCents(task.costCents ?? null));
    setLocalError(null);
    setEditing(true);
  }

  function cancelEditing() {
    pendingFocusRef.current = 'edit';
    setEditing(false);
    setLocalError(null);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const title = editTitle.trim();
    if (!title) {
      setLocalError('Task title cannot be empty.');
      return;
    }
    if (!hasChildren && !editStart) {
      setLocalError('Choose a start date.');
      return;
    }
    let endDate: string | null;
    if (hasChildren) {
      endDate = task.endDate ?? null;
    } else {
      endDate = editMilestone ? null : editEnd.trim() || null;
      if (endDate !== null && endDate < editStart) {
        setLocalError('End date cannot be before the start date.');
        return;
      }
    }
    let costCents: number | null;
    try {
      costCents = parseCostInputCents(editCost);
    } catch (costError: unknown) {
      setLocalError(costError instanceof Error ? costError.message : 'Cost is not valid.');
      return;
    }
    setLocalError(null);
    const saved = await onSave(task, {
      title,
      taskDate: hasChildren ? task.taskDate : editStart,
      endDate,
      isMilestone: hasChildren ? Boolean(task.isMilestone) : editMilestone,
      assignee: editAssignee,
      costCents,
    });
    if (saved) {
      pendingFocusRef.current = 'edit';
      setEditing(false);
    }
  }

  function handleEditKeys(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditing();
    }
  }

  async function confirmDeleteTask() {
    if (busy) {
      return;
    }
    setConfirmDelete(false);
    await onDelete(task);
  }

  function cancelDeleteConfirm() {
    if (busy) {
      return;
    }
    pendingFocusRef.current = 'delete';
    setConfirmDelete(false);
  }

  if (editing) {
    return (
      <tr className="project-task-edit-row" data-depth={depth}>
        <td colSpan={5}>
          <form
            className="project-task-edit-form"
            onSubmit={handleSave}
            onKeyDown={handleEditKeys}
            aria-label={`Edit task "${task.title}"`}
          >
            <input
              type="text"
              className="project-input"
              value={editTitle}
              onChange={(event) => setEditTitle(event.target.value)}
              onFocus={(event) => event.currentTarget.select()}
              maxLength={200}
              autoFocus
              aria-label="Edit task title"
              placeholder="Task title"
            />
            <label className="project-inline-field">
              <span>Start</span>
              <input
                type="date"
                className="project-date-input"
                value={editStart}
                onChange={(event) => setEditStart(event.target.value)}
                aria-label="Edit task start date"
                required={!hasChildren}
                disabled={hasChildren}
              />
            </label>
            {!editMilestone && !hasChildren ? (
              <label className="project-inline-field">
                <span>End</span>
                <input
                  type="date"
                  className="project-date-input"
                  value={editEnd}
                  min={editStart}
                  onChange={(event) => setEditEnd(event.target.value)}
                  aria-label="Edit task end date"
                />
              </label>
            ) : null}
            <label className="project-check-label">
              <input
                type="checkbox"
                checked={editMilestone}
                onChange={(event) => {
                  setEditMilestone(event.target.checked);
                  if (event.target.checked) {
                    setEditEnd('');
                  }
                }}
                disabled={hasChildren}
                aria-label="Edit milestone"
              />
              <span>Milestone</span>
            </label>
            <label className="project-inline-field">
              <span>Assignee</span>
              <input
                type="text"
                className="project-input project-input--short"
                value={editAssignee}
                onChange={(event) => setEditAssignee(event.target.value)}
                maxLength={80}
                aria-label="Edit task assignee"
                placeholder="Optional"
              />
            </label>
            <label className="project-inline-field">
              <span>Cost</span>
              <input
                type="text"
                inputMode="decimal"
                className="project-input project-input--short"
                value={editCost}
                onChange={(event) => setEditCost(event.target.value)}
                aria-label="Edit task cost"
                placeholder="0.00"
              />
            </label>
            <button type="submit" className="project-primary" disabled={busy}>
              Save
            </button>
            <button
              type="button"
              className="project-secondary"
              onClick={cancelEditing}
              disabled={busy}
            >
              Cancel
            </button>
            {hasChildren ? (
              <p className="project-row-note">
                Parent dates and progress follow subtasks.
              </p>
            ) : null}
            {localError ? (
              <p className="project-row-error" role="alert">
                {localError}
              </p>
            ) : null}
          </form>
        </td>
      </tr>
    );
  }

  const baselineRange = formatBaselineRange(task);
  return (
    <tr
      className={`project-task-row${depth === 1 ? ' project-task-row--subtask' : ''}${progress.complete ? ' is-done' : ''}${critical ? ' is-critical' : ''}`}
      data-depth={depth}
    >
      <th scope="row" className="project-task-title-cell">
        <label className="project-task-check">
          <input
            type="checkbox"
            checked={task.completedAt !== null}
            onChange={() => {
              void onToggle(task);
            }}
            disabled={busy}
            aria-label={`Mark "${task.title}" as ${task.completedAt !== null ? 'not done' : 'done'}`}
          />
          <span className="project-task-name">{task.title}</span>
        </label>
        <span className="project-badge-row">
          {task.isMilestone ? (
            <span className="project-milestone-badge">Milestone</span>
          ) : null}
          {depth === 1 ? <span className="project-subtask-tag">Subtask</span> : null}
          {hasChildren ? <span className="project-summary-tag">Summary</span> : null}
          {critical ? <span className="project-critical-badge">Critical</span> : null}
        </span>
      </th>
      <td className="project-task-dates">
        <time dateTime={task.taskDate}>{formatTaskDateRange(task)}</time>
        {hasChildren ? <span className="project-derived-note">Follows subtasks</span> : null}
      </td>
      <td className="project-task-details">
        {task.assignee ? (
          <span className="project-detail-chip">Assignee: {task.assignee}</span>
        ) : null}
        {task.costCents !== null ? (
          <span className="project-detail-chip">
            Cost: {formatCostCents(task.costCents, currency)}
          </span>
        ) : null}
        {baselineRange ? (
          <span className="project-baseline-note">Baseline: {baselineRange}</span>
        ) : null}
        {!task.assignee && task.costCents === null && !baselineRange ? (
          <span className="project-detail-muted">?</span>
        ) : null}
      </td>
      <td className="project-task-status">
        {progress.hasChildren
          ? `${progress.done}/${progress.total} done (${progress.percent}%)`
          : task.completedAt !== null
            ? 'Done'
            : 'Open'}
      </td>
      <td className="project-task-actions">
        {confirmDelete ? (
          <span
            className="project-confirm"
            role="group"
            aria-label="Confirm delete task"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                cancelDeleteConfirm();
              }
            }}
          >
            <span>Delete?</span>
            <button
              type="button"
              className="project-danger"
              onClick={() => {
                void confirmDeleteTask();
              }}
              disabled={busy}
              aria-label={`Confirm delete "${task.title}"`}
            >
              Delete
            </button>
            <button
              ref={cancelDeleteRef}
              type="button"
              className="project-secondary"
              onClick={cancelDeleteConfirm}
              disabled={busy}
            >
              Cancel
            </button>
          </span>
        ) : (
          <span className="project-row-actions">
            <button
              ref={editButtonRef}
              type="button"
              className="project-row-action"
              onClick={startEditing}
              disabled={busy}
              aria-label={`Edit "${task.title}"`}
            >
              Edit
            </button>
            <button
              ref={deleteButtonRef}
              type="button"
              className="project-row-action"
              onClick={() => setConfirmDelete(true)}
              disabled={busy}
              aria-label={`Delete "${task.title}"`}
            >
              Delete
            </button>
          </span>
        )}
      </td>
    </tr>
  );
}

interface ProjectTimelineProps {
  detail: ProjectDetail;
  todayIso: string;
  zoom: TimelineZoom;
  busy: boolean;
  onRescheduleTask?: (
    task: Task,
    taskDate: string,
    endDate: string | null,
    isMilestone: boolean,
  ) => Promise<boolean>;
}

type DragMode = 'move' | 'resize-start' | 'resize-end';

interface TimelineDragState {
  taskId: string;
  mode: DragMode;
  startClientX: number;
  deltaDays: number;
}

function ProjectTimeline({
  detail,
  todayIso,
  zoom,
  busy,
  onRescheduleTask,
}: ProjectTimelineProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<TimelineDragState | null>(null);
  const [drag, setDrag] = useState<TimelineDragState | null>(null);
  const geometry = useMemo(
    () =>
      buildTimelineGeometry(detail.tasks, detail.dependencies, todayIso, zoom, {
        criticalTaskIds: detail.criticalTaskIds,
        criticalDependencyIds: detail.criticalDependencyIds,
      }),
    [detail.tasks, detail.dependencies, detail.criticalTaskIds, detail.criticalDependencyIds, todayIso, zoom],
  );
  useEffect(
    () => () => {
      dragRef.current = null;
    },
    [],
  );
  if (!geometry) {
    return <p className="project-empty-note">Add a task to see the timeline.</p>;
  }
  const parentIds = new Set(
    detail.tasks
      .map((task) => task.parentTaskId ?? null)
      .filter((id): id is string => id !== null),
  );
  const taskCount = detail.tasks.length;
  const milestoneCount = detail.tasks.filter((task) => task.isMilestone).length;
  const summary = `Timeline for ${detail.project.title}: ${taskCount} ${taskCount === 1 ? 'task' : 'tasks'}${milestoneCount > 0 ? `, ${milestoneCount} ${milestoneCount === 1 ? 'milestone' : 'milestones'}` : ''}, from ${formatProjectDate(geometry.startIso)} to ${formatProjectDate(geometry.endIso)}${detail.dependencies.length > 0 ? `, ${detail.dependencies.length} ${detail.dependencies.length === 1 ? 'dependency' : 'dependencies'}` : ''}${detail.criticalTaskIds.length > 0 ? ', critical path marked' : ''}${detail.project.baselineSavedAt ? ', baseline shown' : ''}. Drag bars to reschedule; edit the task table for keyboard access.`;

  function updateDrag(next: TimelineDragState | null): void {
    dragRef.current = next;
    setDrag(next);
  }

  function startDrag(
    event: ReactPointerEvent<SVGElement>,
    row: { task: Task },
    mode: DragMode,
  ): void {
    if (busy || !onRescheduleTask || event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    svgRef.current?.setPointerCapture?.(event.pointerId);
    updateDrag({
      taskId: row.task.id,
      mode,
      startClientX: event.clientX,
      deltaDays: 0,
    });
  }

  function draggedDates(
    task: Task,
    mode: DragMode,
    delta: number,
  ): { taskDate: string; endDate: string | null } {
    const oldEnd = effectiveTaskEnd(task);
    const originalEnd = task.endDate ?? null;
    if (mode === 'move') {
      return {
        taskDate: addProjectDays(task.taskDate, delta),
        endDate: originalEnd === null ? null : addProjectDays(originalEnd, delta),
      };
    }
    if (mode === 'resize-start') {
      let start = addProjectDays(task.taskDate, delta);
      if (start > oldEnd) {
        start = oldEnd;
      }
      const end =
        originalEnd === null ? (start < oldEnd ? oldEnd : null) : oldEnd;
      return { taskDate: start, endDate: end };
    }
    let end = addProjectDays(oldEnd, delta);
    if (end < task.taskDate) {
      end = task.taskDate;
    }
    return {
      taskDate: task.taskDate,
      endDate: end === task.taskDate ? null : end,
    };
  }

  function moveDrag(event: ReactPointerEvent<SVGSVGElement>): void {
    const current = dragRef.current;
    if (!current) {
      return;
    }
    const delta = Math.round(
      (event.clientX - current.startClientX) / geometry!.dayWidth,
    );
    if (delta !== current.deltaDays) {
      updateDrag({ ...current, deltaDays: delta });
    }
  }

  function finishDrag(event: ReactPointerEvent<SVGSVGElement>): void {
    const current = dragRef.current;
    if (!current) {
      return;
    }
    svgRef.current?.releasePointerCapture?.(event.pointerId);
    updateDrag(null);
    if (current.deltaDays === 0 || !onRescheduleTask) {
      return;
    }
    const row = geometry!.rows.find((item) => item.task.id === current.taskId);
    if (!row) {
      return;
    }
    const dates = draggedDates(row.task, current.mode, current.deltaDays);
    void onRescheduleTask(
      row.task,
      dates.taskDate,
      dates.endDate,
      Boolean(row.task.isMilestone),
    );
  }

  let dragPreview: { row: (typeof geometry.rows)[number]; x: number; width: number } | null = null;
  if (drag) {
    const row = geometry.rows.find((item) => item.task.id === drag.taskId);
    if (row) {
      const dates = draggedDates(row.task, drag.mode, drag.deltaDays);
      const end = row.task.isMilestone
        ? dates.taskDate
        : (dates.endDate ?? dates.taskDate);
      dragPreview = {
        row,
        x: daysBetweenIso(geometry.startIso, dates.taskDate) * geometry.dayWidth,
        width: Math.max(
          (daysBetweenIso(dates.taskDate, end) + 1) * geometry.dayWidth,
          geometry.dayWidth,
        ),
      };
    }
  }

  return (
    <div className="project-timeline-wrap">
      <div
        className="project-timeline-scroll"
        tabIndex={0}
        role="region"
        aria-label={`${detail.project.title} timeline (scroll horizontally)`}
        aria-describedby="project-timeline-hint"
      >
        <svg
          ref={svgRef}
          className={`project-timeline-svg${drag ? ' is-dragging' : ''}`}
          width={geometry.width}
          height={geometry.height}
          viewBox={`0 0 ${geometry.width} ${geometry.height}`}
          role="img"
          aria-label={summary}
          onPointerMove={moveDrag}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
        >
          <defs>
            <marker
              id="project-dependency-arrow"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 8 4 L 0 8 z" className="timeline-arrow-head" />
            </marker>
            <marker
              id="project-dependency-arrow-critical"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 8 4 L 0 8 z" className="timeline-arrow-head timeline-arrow-head--critical" />
            </marker>
          </defs>
          <rect
            x={0}
            y={0}
            width={geometry.width}
            height={geometry.headerHeight}
            className="timeline-header-bg"
          />
          {geometry.months.map((month) => (
            <text
              key={month.key}
              x={month.x + 5}
              y={21}
              className="timeline-month-label"
            >
              {month.label}
            </text>
          ))}
          {geometry.gridLines.map((line, index) => (
            <line
              key={`${line.x}-${index}`}
              x1={line.x}
              x2={line.x}
              y1={line.major ? 0 : geometry.headerHeight}
              y2={geometry.height}
              className={line.major ? 'timeline-grid-major' : 'timeline-grid-minor'}
            />
          ))}
          {geometry.rows.map((row) => {
            const yMid = row.y + geometry.rowHeight / 2;
            const isMilestone = Boolean(row.task.isMilestone);
            const isSummary = parentIds.has(row.task.id);
            const draggable = !isSummary && !busy && Boolean(onRescheduleTask);
            const baselineRange = formatBaselineRange(row.task);
            const tooltip = `${row.task.title} ? ${formatTaskDateRange(row.task)}${isMilestone ? ' (milestone)' : ''} ? ${row.done}/${row.total} done (${row.percent}%)${row.critical ? ' ? Critical path' : ''}${baselineRange ? ` ? Baseline ${baselineRange}` : ''}`;
            return (
              <g
                key={row.task.id}
                className={`timeline-row${row.depth === 1 ? ' timeline-row--subtask' : ''}${row.critical ? ' is-critical' : ''}${isSummary ? ' timeline-row--summary' : ''}`}
                data-depth={row.depth}
              >
                <title>{tooltip}</title>
                <line
                  x1={0}
                  x2={geometry.width}
                  y1={row.y + geometry.rowHeight}
                  y2={row.y + geometry.rowHeight}
                  className="timeline-row-line"
                />
                {row.baseline ? (
                  <rect
                    x={row.baseline.x}
                    y={row.y + 24}
                    width={Math.max(2, row.baseline.width)}
                    height={3}
                    rx={1}
                    className="timeline-baseline"
                  />
                ) : null}
                {isMilestone ? (
                  <polygon
                    points={`${row.centerX},${yMid - 6} ${row.centerX + 6},${yMid} ${row.centerX},${yMid + 6} ${row.centerX - 6},${yMid}`}
                    className={`timeline-milestone${row.critical ? ' is-critical' : ''}`}
                    data-complete={row.complete ? 'true' : 'false'}
                    onPointerDown={
                      draggable ? (event) => startDrag(event, row, 'move') : undefined
                    }
                  />
                ) : (
                  <>
                    <rect
                      x={row.barX + 1.5}
                      y={row.y + 7}
                      width={Math.max(2, row.barWidth - 3)}
                      height={16}
                      rx={4}
                      className={`timeline-bar-base${row.critical ? ' is-critical' : ''}`}
                      data-complete={row.complete ? 'true' : 'false'}
                      onPointerDown={
                        draggable ? (event) => startDrag(event, row, 'move') : undefined
                      }
                    />
                    {row.percent > 0 ? (
                      <rect
                        x={row.barX + 1.5}
                        y={row.y + 7}
                        width={Math.max(2, ((row.barWidth - 3) * row.percent) / 100)}
                        height={16}
                        rx={4}
                        className="timeline-bar-progress"
                      />
                    ) : null}
                    {draggable ? (
                      <>
                        <rect
                          x={row.barX}
                          y={row.y + 5}
                          width={Math.min(8, Math.max(4, row.barWidth / 2))}
                          height={20}
                          className="timeline-drag-handle timeline-drag-handle--start"
                          onPointerDown={(event) => startDrag(event, row, 'resize-start')}
                        />
                        <rect
                          x={row.barX + row.barWidth - Math.min(8, Math.max(4, row.barWidth / 2))}
                          y={row.y + 5}
                          width={Math.min(8, Math.max(4, row.barWidth / 2))}
                          height={20}
                          className="timeline-drag-handle timeline-drag-handle--end"
                          onPointerDown={(event) => startDrag(event, row, 'resize-end')}
                        />
                      </>
                    ) : null}
                  </>
                )}
              </g>
            );
          })}
          {dragPreview ? (
            <rect
              x={dragPreview.x}
              y={dragPreview.row.y + 5}
              width={dragPreview.width}
              height={20}
              rx={5}
              className="timeline-drag-preview"
            />
          ) : null}
          {geometry.dependencies.map((dep) => (
            <path
              key={dep.id}
              d={dep.path}
              className={`timeline-dependency${dep.critical ? ' is-critical' : ''}`}
              markerEnd={`url(#${dep.critical ? 'project-dependency-arrow-critical' : 'project-dependency-arrow'})`}
            >
              <title>{dep.description}</title>
            </path>
          ))}
          {geometry.todayX !== null ? (
            <g className="timeline-today">
              <line
                x1={geometry.todayX}
                x2={geometry.todayX}
                y1={0}
                y2={geometry.height}
              />
              <text x={geometry.todayX + 4} y={31}>
                Today
              </text>
            </g>
          ) : null}
        </svg>
      </div>
      <p className="sr-only" role="status">
        {drag && drag.deltaDays !== 0
          ? `Dragging ${drag.mode === 'move' ? 'task' : drag.mode === 'resize-start' ? 'start date' : 'end date'} by ${drag.deltaDays} days`
          : ''}
      </p>
      {!geometry.todayInRange ? (
        <p className="project-timeline-note">
          Today is outside this project&apos;s date range.
        </p>
      ) : null}
    </div>
  );
}

interface ProjectSettingsPanelProps {
  project: Project;
  busy: boolean;
  onSave: (settings: {
    workWeekdays: number[];
    nonWorkingDates: string[];
    currency: string;
  }) => Promise<boolean>;
}

function ProjectSettingsPanel({
  project,
  busy,
  onSave,
}: ProjectSettingsPanelProps) {
  const [weekdays, setWeekdays] = useState<number[]>([...project.workWeekdays]);
  const [nonWorking, setNonWorking] = useState<string[]>([
    ...project.nonWorkingDates,
  ]);
  const [currency, setCurrency] = useState(project.currency);
  const [newDate, setNewDate] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  function toggleWeekday(value: number) {
    setWeekdays((current) =>
      current.includes(value)
        ? current.filter((day) => day !== value)
        : [...current, value].sort((left, right) => left - right),
    );
  }

  function addNonWorkingDate() {
    if (!newDate) {
      return;
    }
    if (nonWorking.includes(newDate)) {
      setLocalError('That non-working date is already listed.');
      return;
    }
    setLocalError(null);
    setNonWorking((current) => [...current, newDate].sort());
    setNewDate('');
  }

  function removeNonWorkingDate(date: string) {
    setNonWorking((current) => current.filter((item) => item !== date));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    if (weekdays.length === 0) {
      setLocalError('Choose at least one working day for the project.');
      return;
    }
    setLocalError(null);
    await onSave({
      workWeekdays: [...weekdays].sort((left, right) => left - right),
      nonWorkingDates: [...nonWorking].sort(),
      currency,
    });
  }

  return (
    <section
      className="project-settings"
      aria-labelledby="project-settings-heading"
    >
      <div className="project-section-head">
        <h4 id="project-settings-heading">Schedule &amp; budget</h4>
        <p className="project-hint">
          Working days drive dependency shifts and the critical path. Existing
          dates never move earlier automatically.
        </p>
      </div>
      <form className="project-settings-form" onSubmit={handleSubmit}>
        <fieldset className="project-weekday-fieldset">
          <legend>Working days</legend>
          {WEEKDAY_OPTIONS.map((day) => (
            <label key={day.value} className="project-check-label">
              <input
                type="checkbox"
                checked={weekdays.includes(day.value)}
                onChange={() => toggleWeekday(day.value)}
                aria-label={`Working day ${day.label}`}
              />
              <span>{day.label}</span>
            </label>
          ))}
        </fieldset>
        <label className="project-inline-field">
          <span>Currency</span>
          <input
            type="text"
            className="project-input project-input--short"
            value={currency}
            onChange={(event) => setCurrency(event.target.value)}
            maxLength={12}
            aria-label="Project currency"
            placeholder="$ or USD"
          />
        </label>
        <div className="project-nonworking">
          <label className="project-inline-field">
            <span>Non-working date</span>
            <input
              type="date"
              className="project-date-input"
              value={newDate}
              onChange={(event) => setNewDate(event.target.value)}
              aria-label="Non-working date"
            />
          </label>
          <button
            type="button"
            className="project-secondary"
            onClick={addNonWorkingDate}
            disabled={!newDate || busy}
          >
            Add date
          </button>
          {nonWorking.length > 0 ? (
            <ul className="project-nonworking-list">
              {nonWorking.map((date) => (
                <li key={date} className="project-nonworking-item">
                  <span>{formatProjectDate(date)}</span>
                  <button
                    type="button"
                    className="project-row-action"
                    onClick={() => removeNonWorkingDate(date)}
                    disabled={busy}
                    aria-label={`Remove non-working date ${date}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <span className="project-hint">No extra non-working dates.</span>
          )}
        </div>
        <p className="project-baseline-meta">
          Working days: {weekdaysLabel(weekdays)} ·{' '}
          {project.baselineSavedAt
            ? `Baseline saved ${formatProjectDate(project.baselineSavedAt.slice(0, 10))}`
            : 'No baseline saved yet.'}
        </p>
        {localError ? (
          <p className="project-row-error" role="alert">
            {localError}
          </p>
        ) : null}
        <button
          type="submit"
          className="project-primary"
          disabled={busy || weekdays.length === 0}
        >
          Save settings
        </button>
      </form>
    </section>
  );
}

export default function ProjectsBoard({
  backend,
  todayIso,
  onDataChanged,
}: ProjectsBoardProps) {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [editingProject, setEditingProject] = useState(false);
  const [projectTitleDraft, setProjectTitleDraft] = useState('');
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskStart, setTaskStart] = useState(todayIso);
  const [taskEnd, setTaskEnd] = useState('');
  const [taskMilestone, setTaskMilestone] = useState(false);
  const [taskParent, setTaskParent] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskCost, setTaskCost] = useState('');
  const [zoom, setZoom] = useState<TimelineZoom>('week');
  const [predId, setPredId] = useState('');
  const [succId, setSuccId] = useState('');
  const [depType, setDepType] = useState<DependencyType>('FS');
  const [depLag, setDepLag] = useState('0');
  const projectTitleRef = useRef<HTMLHeadingElement | null>(null);
  const newProjectInputRef = useRef<HTMLInputElement | null>(null);
  const taskTitleInputRef = useRef<HTMLInputElement | null>(null);
  const deleteProjectCancelRef = useRef<HTMLButtonElement | null>(null);
  const pendingBoardFocusRef = useRef<'project-title' | 'new-project' | 'task-title' | null>(
    null,
  );

  // Move keyboard focus to a stable target after a row/form unmounts controls
  // (creating/deleting a project or deleting a task). The notice region also
  // announces the result, so screen readers hear what changed.
  useEffect(() => {
    const pending = pendingBoardFocusRef.current;
    if (!pending) {
      return;
    }
    if (pending === 'project-title' && detail?.project.id === selectedId) {
      pendingBoardFocusRef.current = null;
      projectTitleRef.current?.focus({ preventScroll: true });
    } else if (pending === 'new-project' && detail === null) {
      pendingBoardFocusRef.current = null;
      newProjectInputRef.current?.focus({ preventScroll: true });
    } else if (pending === 'task-title' && detail) {
      pendingBoardFocusRef.current = null;
      taskTitleInputRef.current?.focus({ preventScroll: true });
    }
  }, [detail, selectedId]);

  const loadProjects = useCallback(
    async (preferredId?: string | null) => {
      try {
        const list = await backend.listProjects();
        setProjects(list);
        setSelectedId((current) => {
          const wanted = preferredId === undefined ? current : preferredId;
          if (wanted && list.some((item) => item.project.id === wanted)) {
            return wanted;
          }
          return list[0]?.project.id ?? null;
        });
      } catch (loadError: unknown) {
        setProjects([]);
        setError(toUserMessage(loadError, 'Could not load projects.'));
      }
    },
    [backend],
  );

  const refreshDetail = useCallback(
    async (projectId: string | null) => {
      if (!projectId) {
        setDetail(null);
        return;
      }
      try {
        const next = await backend.getProjectDetail(projectId);
        setDetail(next);
      } catch (loadError: unknown) {
        setDetail(null);
        setError(toUserMessage(loadError, 'Could not load that project.'));
      }
    },
    [backend],
  );

  useEffect(() => {
    let cancelled = false;
    backend
      .listProjects()
      .then((list) => {
        if (cancelled) {
          return;
        }
        setProjects(list);
        setSelectedId((current) => {
          if (current && list.some((item) => item.project.id === current)) {
            return current;
          }
          return list[0]?.project.id ?? null;
        });
      })
      .catch((loadError: unknown) => {
        if (cancelled) {
          return;
        }
        setProjects([]);
        setError(toUserMessage(loadError, 'Could not load projects.'));
      });
    return () => {
      cancelled = true;
    };
  }, [backend]);

  useEffect(() => {
    if (!selectedId) {
      return;
    }
    let cancelled = false;
    backend
      .getProjectDetail(selectedId)
      .then((next) => {
        if (!cancelled) {
          setDetail(next);
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setDetail(null);
          setError(toUserMessage(loadError, 'Could not load that project.'));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [backend, selectedId]);

  useEffect(() => {
    if (confirmDeleteProject) {
      deleteProjectCancelRef.current?.focus({ preventScroll: true });
    }
  }, [confirmDeleteProject]);

  function resetProjectForms(startDate = todayIso) {
    setEditingProject(false);
    setConfirmDeleteProject(false);
    setTaskTitle('');
    setTaskStart(startDate);
    setTaskEnd('');
    setTaskMilestone(false);
    setTaskParent('');
    setTaskAssignee('');
    setTaskCost('');
    setPredId('');
    setSuccId('');
    setDepType('FS');
    setDepLag('0');
    setError(null);
  }

  function selectProject(projectId: string) {
    if (projectId === selectedId) {
      return;
    }
    resetProjectForms();
    setSelectedId(projectId);
  }

  async function refreshAll(projectId: string | null) {
    await loadProjects(projectId);
    await refreshDetail(projectId);
    await Promise.resolve(onDataChanged());
  }

  async function handleCreateProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = newProjectTitle.trim();
    if (!title || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const project = await backend.createProject({ title });
      setNewProjectTitle('');
      resetProjectForms();
      pendingBoardFocusRef.current = 'project-title';
      setSelectedId(project.id);
      await loadProjects(project.id);
      await refreshDetail(project.id);
      await Promise.resolve(onDataChanged());
      setNotice(`Project created: ${project.title}`);
    } catch (createError: unknown) {
      pendingBoardFocusRef.current = null;
      setError(toUserMessage(createError, 'Could not create that project.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProjectTitle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || busy) {
      return;
    }
    const title = projectTitleDraft.trim();
    if (!title) {
      setError('Project name cannot be empty.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await backend.renameProject({ id: detail.project.id, title });
      setEditingProject(false);
      await refreshAll(detail.project.id);
      setNotice(`Project renamed: ${title}`);
      projectTitleRef.current?.focus({ preventScroll: true });
    } catch (renameError: unknown) {
      setError(toUserMessage(renameError, 'Could not rename that project.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSettings(settings: {
    workWeekdays: number[];
    nonWorkingDates: string[];
    currency: string;
  }): Promise<boolean> {
    if (!detail || busy) {
      return false;
    }
    setBusy(true);
    setError(null);
    try {
      await backend.updateProjectSettings({
        id: detail.project.id,
        workWeekdays: settings.workWeekdays,
        nonWorkingDates: settings.nonWorkingDates,
        currency: settings.currency,
      });
      await refreshAll(detail.project.id);
      setNotice('Project settings saved.');
      return true;
    } catch (settingsError: unknown) {
      setError(
        toUserMessage(settingsError, 'Could not save those project settings.'),
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveBaseline() {
    if (!detail || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await backend.saveProjectBaseline(detail.project.id);
      await refreshAll(detail.project.id);
      setNotice('Baseline saved from the current task dates.');
    } catch (baselineError: unknown) {
      setError(toUserMessage(baselineError, 'Could not save the baseline.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleClearBaseline() {
    if (!detail || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await backend.clearProjectBaseline(detail.project.id);
      await refreshAll(detail.project.id);
      setNotice('Baseline cleared.');
    } catch (baselineError: unknown) {
      setError(toUserMessage(baselineError, 'Could not clear the baseline.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteProject() {
    if (!detail || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const deletedId = detail.project.id;
      await backend.deleteProject(deletedId);
      pendingBoardFocusRef.current = 'new-project';
      setDetail(null);
      resetProjectForms();
      setSelectedId(null);
      await loadProjects(null);
      await Promise.resolve(onDataChanged());
      setNotice('Project deleted. Its tasks are now ordinary tasks.');
    } catch (deleteError: unknown) {
      pendingBoardFocusRef.current = null;
      setError(toUserMessage(deleteError, 'Could not delete that project.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || busy) {
      return;
    }
    const title = taskTitle.trim();
    if (!title) {
      setError('Task title cannot be empty.');
      return;
    }
    if (!taskStart) {
      setError('Choose a start date.');
      return;
    }
    const endDate = taskMilestone ? null : taskEnd.trim() || null;
    if (endDate !== null && endDate < taskStart) {
      setError('End date cannot be before the start date.');
      return;
    }
    let costCents: number | null;
    try {
      costCents = parseCostInputCents(taskCost);
    } catch (costError: unknown) {
      setError(costError instanceof Error ? costError.message : 'Cost is not valid.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await backend.createProjectTask({
        projectId: detail.project.id,
        title,
        taskDate: taskStart,
        ...(endDate ? { endDate } : {}),
        ...(taskMilestone ? { isMilestone: true } : {}),
        ...(taskParent ? { parentTaskId: taskParent } : {}),
        assignee: taskAssignee,
        costCents,
      });
      setTaskTitle('');
      setTaskEnd('');
      setTaskMilestone(false);
      setTaskParent('');
      setTaskAssignee('');
      setTaskCost('');
      await refreshAll(detail.project.id);
      setNotice(`Task added: ${title}`);
    } catch (addError: unknown) {
      setError(toUserMessage(addError, 'Could not add that task.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(task: Task) {
    if (!detail || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await backend.toggleTask(task.id);
      await refreshAll(detail.project.id);
      setNotice(`Task updated: ${task.title}`);
    } catch (toggleError: unknown) {
      setError(toUserMessage(toggleError, 'Could not update that task.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveTask(
    task: Task,
    changes: {
      title: string;
      taskDate: string;
      endDate: string | null;
      isMilestone: boolean;
      assignee: string;
      costCents: number | null;
    },
  ): Promise<boolean> {
    if (!detail || busy) {
      return false;
    }
    setBusy(true);
    setError(null);
    try {
      await backend.updateProjectTask({
        id: task.id,
        projectId: detail.project.id,
        title: changes.title,
        taskDate: changes.taskDate,
        endDate: changes.endDate,
        isMilestone: changes.isMilestone,
        assignee: changes.assignee,
        costCents: changes.costCents,
      });
      await refreshAll(detail.project.id);
      setNotice(`Task saved: ${changes.title}`);
      return true;
    } catch (saveError: unknown) {
      setError(toUserMessage(saveError, 'Could not save that task.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleRescheduleTask(
    task: Task,
    taskDate: string,
    endDate: string | null,
    isMilestone: boolean,
  ): Promise<boolean> {
    if (!detail || busy) {
      return false;
    }
    setBusy(true);
    setError(null);
    try {
      await backend.updateProjectTask({
        id: task.id,
        projectId: detail.project.id,
        title: task.title,
        taskDate,
        endDate,
        isMilestone,
        assignee: task.assignee,
        costCents: task.costCents,
      });
      await refreshAll(detail.project.id);
      setNotice(`Task rescheduled: ${task.title}`);
      return true;
    } catch (dragError: unknown) {
      setError(toUserMessage(dragError, 'Could not reschedule that task.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteTask(task: Task): Promise<boolean> {
    if (!detail || busy) {
      return false;
    }
    setBusy(true);
    setError(null);
    try {
      await backend.deleteTask(task.id);
      pendingBoardFocusRef.current = 'task-title';
      await refreshAll(detail.project.id);
      setNotice(`Task deleted: ${task.title}`);
      return true;
    } catch (deleteError: unknown) {
      pendingBoardFocusRef.current = null;
      setError(toUserMessage(deleteError, 'Could not delete that task.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleAddDependency(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || busy || !predId || !succId) {
      return;
    }
    if (predId === succId) {
      setError("A task can't depend on itself.");
      return;
    }
    const lagDays = Number(depLag);
    if (!Number.isInteger(lagDays) || lagDays < 0 || lagDays > 3650) {
      setError('Dependency lag must be a whole number between 0 and 3650 working days.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await backend.addProjectDependency({
        projectId: detail.project.id,
        predecessorTaskId: predId,
        successorTaskId: succId,
        dependencyType: depType,
        lagDays,
      });
      setPredId('');
      setSuccId('');
      setDepType('FS');
      setDepLag('0');
      await refreshAll(detail.project.id);
      setNotice(
        `Dependency added (${dependencyTypeLabel(depType)}${lagDays > 0 ? ` +${lagDays}d lag` : ''}). Later task dates moved forward if needed.`,
      );
    } catch (dependencyError: unknown) {
      setError(toUserMessage(dependencyError, 'Could not add that dependency.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveDependency(dependencyId: string) {
    if (!detail || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await backend.removeProjectDependency({
        id: dependencyId,
        projectId: detail.project.id,
      });
      await refreshAll(detail.project.id);
      setNotice('Dependency removed.');
    } catch (removeError: unknown) {
      setError(toUserMessage(removeError, 'Could not remove that dependency.'));
    } finally {
      setBusy(false);
    }
  }

  const orderedRows = useMemo(
    () => (detail ? orderProjectTasks(detail.tasks) : []),
    [detail],
  );
  const topLevelParents = useMemo(
    () =>
      orderedRows
        .filter((row) => row.depth === 0 && !row.task.isMilestone)
        .map((row) => row.task),
    [orderedRows],
  );
  const titleById = useMemo(
    () => new Map((detail?.tasks ?? []).map((task) => [task.id, task.title])),
    [detail],
  );
  const criticalTaskIds = useMemo(
    () => new Set(detail?.criticalTaskIds ?? []),
    [detail],
  );
  const criticalDependencyIds = useMemo(
    () => new Set(detail?.criticalDependencyIds ?? []),
    [detail],
  );
  const leafRows = useMemo(
    () => orderedRows.filter((row) => row.children.length === 0),
    [orderedRows],
  );
  const totalCostCents = useMemo(
    () =>
      (detail?.tasks ?? []).reduce(
        (sum, task) => sum + (task.costCents ?? 0),
        0,
      ),
    [detail],
  );
  const hasCosts = (detail?.tasks ?? []).some((task) => task.costCents !== null);

  return (
    <section className="projects-board" aria-labelledby="projects-heading">
      <header className="projects-toolbar">
        <div className="projects-heading">
          <h2 id="projects-heading">Projects</h2>
          <p>
            Split larger goals into tasks and subtasks, then see the work on a
            calm timeline. Project tasks still show up on their start day.
          </p>
        </div>
        <form className="project-add-form" onSubmit={handleCreateProject}>
          <input
            ref={newProjectInputRef}
            type="text"
            className="project-input"
            value={newProjectTitle}
            onChange={(event) => setNewProjectTitle(event.target.value)}
            placeholder="Add a project to plan…"
            aria-label="New project name"
            maxLength={200}
            autoComplete="off"
            spellCheck
          />
          <button
            type="submit"
            className="project-primary"
            disabled={!newProjectTitle.trim() || busy}
          >
            Add project
          </button>
        </form>
      </header>

      {error ? (
        <p className="project-error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="project-notice" role="status">
          {notice}
        </p>
      ) : null}

      {projects === null ? (
        <p className="board-loading" role="status">
          Loading projects…
        </p>
      ) : projects.length === 0 ? (
        <div className="board-empty">
          <strong>No projects yet.</strong>
          <span>
            Create one above to break a larger task into steps and see a simple
            timeline. Tasks stay normal tasks in Today and the heatmap.
          </span>
        </div>
      ) : (
        <div className="projects-layout">
          <nav className="project-list" aria-label="Projects">
            {projects.map((summary) => {
              const percent = projectProgress(summary);
              const selected = summary.project.id === selectedId;
              return (
                <button
                  key={summary.project.id}
                  type="button"
                  className={`project-card${selected ? ' is-selected' : ''}`}
                  aria-current={selected ? 'true' : undefined}
                  onClick={() => selectProject(summary.project.id)}
                >
                  <span className="project-card-title">{summary.project.title}</span>
                  <span className="project-card-meta">
                    {percent}% · {summary.completedCount}/{summary.taskCount}{' '}
                    {summary.taskCount === 1 ? 'task' : 'tasks'}
                  </span>
                  <span className="project-card-dates">
                    {formatProjectDateSpan(summary.startDate, summary.endDate)}
                  </span>
                  <span className="project-progress-track" aria-hidden="true">
                    <span
                      className="project-progress-fill"
                      style={{ width: `${percent}%` }}
                    />
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="project-workspace">
            {selectedId && detail?.project.id !== selectedId ? (
              <p className="board-loading" role="status">
                Loading project…
              </p>
            ) : detail ? (
              <>
                <header className="project-header">
                  <div className="project-heading">
                    {editingProject ? (
                      <form
                        className="project-rename-form"
                        onSubmit={handleSaveProjectTitle}
                      >
                        <input
                          type="text"
                          className="project-input"
                          value={projectTitleDraft}
                          onChange={(event) => setProjectTitleDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') {
                              event.preventDefault();
                              setEditingProject(false);
                            }
                          }}
                          maxLength={200}
                          autoFocus
                          aria-label="Edit project name"
                        />
                        <button
                          type="submit"
                          className="project-primary"
                          disabled={busy}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="project-secondary"
                          onClick={() => setEditingProject(false)}
                          disabled={busy}
                        >
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <h3 ref={projectTitleRef} tabIndex={-1} className="project-title">
                        {detail.project.title}
                      </h3>
                    )}
                    <p className="project-meta">
                      {detail.tasks.length}{' '}
                      {detail.tasks.length === 1 ? 'task' : 'tasks'} ·{' '}
                      {detail.dependencies.length}{' '}
                      {detail.dependencies.length === 1
                        ? 'dependency'
                        : 'dependencies'}
                      {hasCosts ? (
                        <>
                          {' '}· Total cost:{' '}
                          {formatCostCents(totalCostCents, detail.project.currency)}
                        </>
                      ) : null}
                      {detail.criticalTaskIds.length > 0 ? (
                        <>
                          {' '}· Critical path: {detail.criticalTaskIds.length}{' '}
                          {detail.criticalTaskIds.length === 1 ? 'task' : 'tasks'}
                        </>
                      ) : null}
                    </p>
                  </div>
                  {!editingProject && !confirmDeleteProject ? (
                    <div className="project-header-actions">
                      <button
                        type="button"
                        className="project-secondary"
                        onClick={() => {
                          void handleSaveBaseline();
                        }}
                        disabled={busy}
                        aria-label={`${detail.project.baselineSavedAt ? 'Update baseline' : 'Save baseline'} for "${detail.project.title}"`}
                      >
                        {detail.project.baselineSavedAt ? 'Update baseline' : 'Save baseline'}
                      </button>
                      {detail.project.baselineSavedAt ? (
                        <button
                          type="button"
                          className="project-secondary"
                          onClick={() => {
                            void handleClearBaseline();
                          }}
                          disabled={busy}
                          aria-label={`Clear baseline for "${detail.project.title}"`}
                        >
                          Clear baseline
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="project-secondary"
                        onClick={() => {
                          setProjectTitleDraft(detail.project.title);
                          setEditingProject(true);
                        }}
                        disabled={busy}
                        aria-label={`Rename project "${detail.project.title}"`}
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        className="project-secondary"
                        onClick={() => setConfirmDeleteProject(true)}
                        disabled={busy}
                        aria-label={`Delete project "${detail.project.title}"`}
                      >
                        Delete
                      </button>
                    </div>
                  ) : null}
                </header>

                {confirmDeleteProject ? (
                  <div
                    className="project-confirm project-confirm--project"
                    role="group"
                    aria-label="Confirm delete project"
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        event.preventDefault();
                        setConfirmDeleteProject(false);
                      }
                    }}
                  >
                    <span>
                      Delete this project? Its tasks stay as ordinary tasks.
                    </span>
                    <button
                      type="button"
                      className="project-danger"
                      onClick={() => {
                        void handleDeleteProject();
                      }}
                      disabled={busy}
                    >
                      Delete project
                    </button>
                    <button
                      ref={deleteProjectCancelRef}
                      type="button"
                      className="project-secondary"
                      onClick={() => setConfirmDeleteProject(false)}
                      disabled={busy}
                    >
                      Cancel
                    </button>
                  </div>
                ) : null}

                <ProjectSettingsPanel
                  key={detail.project.id}
                  project={detail.project}
                  busy={busy}
                  onSave={handleSaveSettings}
                />

                <form
                  className="project-task-add"
                  onSubmit={handleAddTask}
                  aria-label={`Add task to "${detail.project.title}"`}
                >
                  <input
                    ref={taskTitleInputRef}
                    type="text"
                    className="project-input"
                    value={taskTitle}
                    onChange={(event) => setTaskTitle(event.target.value)}
                    placeholder="Add a task or milestone…"
                    aria-label="New project task title"
                    maxLength={200}
                    autoComplete="off"
                  />
                  <label className="project-inline-field">
                    <span>Start</span>
                    <input
                      type="date"
                      className="project-date-input"
                      value={taskStart}
                      onChange={(event) => setTaskStart(event.target.value)}
                      aria-label="New task start date"
                      required
                    />
                  </label>
                  {!taskMilestone ? (
                    <label className="project-inline-field">
                      <span>End</span>
                      <input
                        type="date"
                        className="project-date-input"
                        value={taskEnd}
                        min={taskStart}
                        onChange={(event) => setTaskEnd(event.target.value)}
                        aria-label="New task end date"
                      />
                    </label>
                  ) : null}
                  <label className="project-check-label">
                    <input
                      type="checkbox"
                      checked={taskMilestone}
                      onChange={(event) => {
                        setTaskMilestone(event.target.checked);
                        if (event.target.checked) {
                          setTaskEnd('');
                        }
                      }}
                      aria-label="New task is a milestone"
                    />
                    <span>Milestone</span>
                  </label>
                  <label className="project-inline-field">
                    <span>Parent</span>
                    <select
                      className="project-select"
                      value={taskParent}
                      onChange={(event) => setTaskParent(event.target.value)}
                      aria-label="Parent task"
                      disabled={taskMilestone || topLevelParents.length === 0}
                    >
                      <option value="">None (top-level)</option>
                      {topLevelParents.map((parent) => (
                        <option key={parent.id} value={parent.id}>
                          {parent.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="project-inline-field">
                    <span>Assignee</span>
                    <input
                      type="text"
                      className="project-input project-input--short"
                      value={taskAssignee}
                      onChange={(event) => setTaskAssignee(event.target.value)}
                      aria-label="New task assignee"
                      maxLength={80}
                      placeholder="Optional"
                    />
                  </label>
                  <label className="project-inline-field">
                    <span>Cost</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      className="project-input project-input--short"
                      value={taskCost}
                      onChange={(event) => setTaskCost(event.target.value)}
                      aria-label="New task cost"
                      placeholder="0.00"
                    />
                  </label>
                  <button
                    type="submit"
                    className="project-primary"
                    disabled={!taskTitle.trim() || !taskStart || busy}
                  >
                    Add task
                  </button>
                </form>

                {orderedRows.length === 0 ? (
                  <div className="board-empty project-empty">
                    <strong>No tasks in this project yet.</strong>
                    <span>Add a task or milestone above to start the timeline.</span>
                  </div>
                ) : (
                  <div className="project-table-scroll">
                    <table className="project-task-table">
                      <caption className="project-table-caption">
                        Tasks and subtasks for {detail.project.title}
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Task</th>
                          <th scope="col">Dates</th>
                          <th scope="col">Details</th>
                          <th scope="col">Progress</th>
                          <th scope="col">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orderedRows.map((row) => (
                          <ProjectTaskRowItem
                            key={row.task.id}
                            row={row}
                            busy={busy}
                            currency={detail.project.currency}
                            critical={criticalTaskIds.has(row.task.id)}
                            onToggle={handleToggle}
                            onSave={handleSaveTask}
                            onDelete={handleDeleteTask}
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <section
                  className="project-timeline-section"
                  aria-labelledby="project-timeline-heading"
                >
                  <div className="project-section-head">
                    <h4 id="project-timeline-heading">Timeline</h4>
                    <div className="timeline-zoom" role="group" aria-label="Timeline zoom">
                      <button
                        type="button"
                        className="timeline-zoom-button"
                        aria-pressed={zoom === 'week'}
                        onClick={() => setZoom('week')}
                      >
                        Week
                      </button>
                      <button
                        type="button"
                        className="timeline-zoom-button"
                        aria-pressed={zoom === 'month'}
                        onClick={() => setZoom('month')}
                      >
                        Month
                      </button>
                    </div>
                  </div>
                  <ProjectTimeline
                    detail={detail}
                    todayIso={todayIso}
                    zoom={zoom}
                    busy={busy}
                    onRescheduleTask={handleRescheduleTask}
                  />
                  <p className="project-hint" id="project-timeline-hint">
                    The table above is the accessible task list/editor; the
                    chart shows the same dates visually. Drag a bar to move it
                    or drag bar edges to resize; duplicate keyboard access is in
                    the table. Baseline bars sit beneath current bars and critical
                    tasks/arrows are marked. Today&apos;s line is drawn when today
                    falls inside the range.
                  </p>
                </section>

                <section
                  className="project-dependency-section"
                  aria-labelledby="project-dependency-heading"
                >
                  <div className="project-section-head">
                    <h4 id="project-dependency-heading">Dependencies</h4>
                    <p className="project-hint">
                      Choose FS (finish-to-start), SS (start-to-start), FF
                      (finish-to-finish), or SF (start-to-finish) plus a working-day
                      lag. Later dates move forward automatically; cycles and parent
                      endpoints are rejected.
                    </p>
                  </div>
                  {leafRows.length >= 2 ? (
                    <form
                      className="project-dependency-form"
                      onSubmit={handleAddDependency}
                    >
                      <label className="project-inline-field">
                        <span>Predecessor</span>
                        <select
                          className="project-select"
                          value={predId}
                          onChange={(event) => setPredId(event.target.value)}
                          aria-label="Predecessor task"
                        >
                          <option value="">Choose task…</option>
                          {leafRows.map((row) => (
                            <option key={row.task.id} value={row.task.id}>
                              {row.depth === 1
                                ? `↳ ${row.task.title}`
                                : row.task.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      <span className="project-dependency-arrow" aria-hidden="true">
                        →
                      </span>
                      <label className="project-inline-field">
                        <span>Successor</span>
                        <select
                          className="project-select"
                          value={succId}
                          onChange={(event) => setSuccId(event.target.value)}
                          aria-label="Successor task"
                        >
                          <option value="">Choose task…</option>
                          {leafRows.map((row) => (
                            <option key={row.task.id} value={row.task.id}>
                              {row.depth === 1
                                ? `↳ ${row.task.title}`
                                : row.task.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="project-inline-field">
                        <span>Type</span>
                        <select
                          className="project-select"
                          value={depType}
                          onChange={(event) =>
                            setDepType(event.target.value as DependencyType)
                          }
                          aria-label="Dependency type"
                        >
                          {(['FS', 'SS', 'FF', 'SF'] as DependencyType[]).map((type) => (
                            <option key={type} value={type}>
                              {type} — {dependencyTypeLabel(type)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="project-inline-field">
                        <span>Lag (working days)</span>
                        <input
                          type="number"
                          className="project-input project-input--short"
                          min={0}
                          max={3650}
                          step={1}
                          value={depLag}
                          onChange={(event) => setDepLag(event.target.value)}
                          aria-label="Dependency lag in working days"
                        />
                      </label>
                      <button
                        type="submit"
                        className="project-primary"
                        disabled={!predId || !succId || predId === succId || busy}
                      >
                        Add dependency
                      </button>
                    </form>
                  ) : (
                    <p className="project-empty-note">
                      Add at least two leaf tasks to link them.
                    </p>
                  )}
                  {detail.dependencies.length > 0 ? (
                    <ul className="project-dependency-list">
                      {detail.dependencies.map((dep) => {
                        const predTitle =
                          titleById.get(dep.predecessorTaskId) ?? 'Missing task';
                        const succTitle =
                          titleById.get(dep.successorTaskId) ?? 'Missing task';
                        return (
                          <li key={dep.id} className="project-dependency-item">
                            <span className="project-dependency-label">
                              <span>
                                {predTitle} <span aria-hidden="true">→</span>{' '}
                                <span className="sr-only">
                                  {dependencyTypeLabel(dep.dependencyType)}
                                </span>
                                {succTitle}
                              </span>
                              <span className="project-dependency-meta">
                                {dep.dependencyType} · {dependencyTypeLabel(dep.dependencyType)}
                                {dep.lagDays > 0 ? ` +${dep.lagDays}d lag` : ''}
                                {criticalDependencyIds.has(dep.id) ? ' · Critical' : ''}
                              </span>
                            </span>
                            <button
                              type="button"
                              className="project-row-action"
                              onClick={() => {
                                void handleRemoveDependency(dep.id);
                              }}
                              disabled={busy}
                              aria-label={`Remove dependency ${predTitle} to ${succTitle}`}
                            >
                              Remove
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="project-empty-note">No dependencies yet.</p>
                  )}
                </section>
              </>
            ) : (
              <p className="project-empty-note">Select a project to view it.</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
