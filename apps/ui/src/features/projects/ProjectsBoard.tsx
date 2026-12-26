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
} from 'react';
import { toUserMessage } from '../../data/backend';
import type {
  ProjectDetail,
  ProjectSummary,
  Task,
  TaskBackend,
} from '../../data/types';
import {
  buildTimelineGeometry,
  formatProjectDate,
  formatProjectDateSpan,
  formatTaskDateRange,
  orderProjectTasks,
  projectProgress,
  taskProgress,
  type ProjectTaskRow,
  type TimelineZoom,
} from './projects';

interface ProjectsBoardProps {
  backend: TaskBackend;
  todayIso: string;
  /** Refresh Today/day detail/heatmap after project tasks change. */
  onDataChanged: () => void | Promise<void>;
}

interface ProjectTaskRowProps {
  row: ProjectTaskRow;
  busy: boolean;
  onToggle: (task: Task) => Promise<void>;
  onSave: (
    task: Task,
    changes: {
      title: string;
      taskDate: string;
      endDate: string | null;
      isMilestone: boolean;
    },
  ) => Promise<boolean>;
  onDelete: (task: Task) => Promise<boolean>;
}

function ProjectTaskRowItem({
  row,
  busy,
  onToggle,
  onSave,
  onDelete,
}: ProjectTaskRowProps) {
  const { task, children, depth } = row;
  const progress = taskProgress(task, children);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editStart, setEditStart] = useState(task.taskDate);
  const [editEnd, setEditEnd] = useState(task.endDate ?? '');
  const [editMilestone, setEditMilestone] = useState(Boolean(task.isMilestone));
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
    if (!editStart) {
      setLocalError('Choose a start date.');
      return;
    }
    const endDate = editMilestone ? null : editEnd.trim() || null;
    if (endDate !== null && endDate < editStart) {
      setLocalError('End date cannot be before the start date.');
      return;
    }
    setLocalError(null);
    const saved = await onSave(task, {
      title,
      taskDate: editStart,
      endDate,
      isMilestone: editMilestone,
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
        <td colSpan={4}>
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
                required
              />
            </label>
            {!editMilestone ? (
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
                aria-label="Edit milestone"
              />
              <span>Milestone</span>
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

  return (
    <tr
      className={`project-task-row${depth === 1 ? ' project-task-row--subtask' : ''}${progress.complete ? ' is-done' : ''}`}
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
        {task.isMilestone ? (
          <span className="project-milestone-badge">Milestone</span>
        ) : null}
        {depth === 1 ? <span className="project-subtask-tag">Subtask</span> : null}
      </th>
      <td className="project-task-dates">
        <time dateTime={task.taskDate}>{formatTaskDateRange(task)}</time>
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
}

function ProjectTimeline({ detail, todayIso, zoom }: ProjectTimelineProps) {
  const geometry = useMemo(
    () => buildTimelineGeometry(detail.tasks, detail.dependencies, todayIso, zoom),
    [detail.tasks, detail.dependencies, todayIso, zoom],
  );
  if (!geometry) {
    return <p className="project-empty-note">Add a task to see the timeline.</p>;
  }
  const taskCount = detail.tasks.length;
  const milestoneCount = detail.tasks.filter((task) => task.isMilestone).length;
  const summary = `Timeline for ${detail.project.title}: ${taskCount} ${taskCount === 1 ? 'task' : 'tasks'}${milestoneCount > 0 ? `, ${milestoneCount} ${milestoneCount === 1 ? 'milestone' : 'milestones'}` : ''}, from ${formatProjectDate(geometry.startIso)} to ${formatProjectDate(geometry.endIso)}${detail.dependencies.length > 0 ? `, ${detail.dependencies.length} finish-to-start ${detail.dependencies.length === 1 ? 'dependency' : 'dependencies'}` : ''}.`;
  return (
    <div className="project-timeline-wrap">
      <div
        className="project-timeline-scroll"
        tabIndex={0}
        role="region"
        aria-label={`${detail.project.title} timeline (scroll horizontally)`}
      >
        <svg
          className="project-timeline-svg"
          width={geometry.width}
          height={geometry.height}
          viewBox={`0 0 ${geometry.width} ${geometry.height}`}
          role="img"
          aria-label={summary}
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
            const tooltip = `${row.task.title} — ${formatTaskDateRange(row.task)}${isMilestone ? ' (milestone)' : ''} · ${row.done}/${row.total} done (${row.percent}%)`;
            return (
              <g
                key={row.task.id}
                className={`timeline-row${row.depth === 1 ? ' timeline-row--subtask' : ''}`}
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
                {isMilestone ? (
                  <polygon
                    points={`${row.centerX},${yMid - 6} ${row.centerX + 6},${yMid} ${row.centerX},${yMid + 6} ${row.centerX - 6},${yMid}`}
                    className="timeline-milestone"
                    data-complete={row.complete ? 'true' : 'false'}
                  />
                ) : (
                  <>
                    <rect
                      x={row.barX + 1.5}
                      y={row.y + 7}
                      width={Math.max(2, row.barWidth - 3)}
                      height={16}
                      rx={4}
                      className="timeline-bar-base"
                      data-complete={row.complete ? 'true' : 'false'}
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
                  </>
                )}
              </g>
            );
          })}
          {geometry.dependencies.map((dep) => (
            <path
              key={dep.id}
              d={dep.path}
              className="timeline-dependency"
              markerEnd="url(#project-dependency-arrow)"
            >
              <title>{dep.label}</title>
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
      {!geometry.todayInRange ? (
        <p className="project-timeline-note">
          Today is outside this project&apos;s date range.
        </p>
      ) : null}
    </div>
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
  const [zoom, setZoom] = useState<TimelineZoom>('week');
  const [predId, setPredId] = useState('');
  const [succId, setSuccId] = useState('');
  const projectTitleRef = useRef<HTMLHeadingElement | null>(null);
  const deleteProjectCancelRef = useRef<HTMLButtonElement | null>(null);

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
    setPredId('');
    setSuccId('');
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
      setSelectedId(project.id);
      await loadProjects(project.id);
      await refreshDetail(project.id);
      await Promise.resolve(onDataChanged());
      setNotice(`Project created: ${project.title}`);
    } catch (createError: unknown) {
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

  async function handleDeleteProject() {
    if (!detail || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const deletedId = detail.project.id;
      await backend.deleteProject(deletedId);
      setDetail(null);
      resetProjectForms();
      setSelectedId(null);
      await loadProjects(null);
      await Promise.resolve(onDataChanged());
      setNotice('Project deleted. Its tasks are now ordinary tasks.');
    } catch (deleteError: unknown) {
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
      });
      setTaskTitle('');
      setTaskEnd('');
      setTaskMilestone(false);
      setTaskParent('');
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

  async function handleDeleteTask(task: Task): Promise<boolean> {
    if (!detail || busy) {
      return false;
    }
    setBusy(true);
    setError(null);
    try {
      await backend.deleteTask(task.id);
      await refreshAll(detail.project.id);
      setNotice(`Task deleted: ${task.title}`);
      return true;
    } catch (deleteError: unknown) {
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
    setBusy(true);
    setError(null);
    try {
      await backend.addProjectDependency({
        projectId: detail.project.id,
        predecessorTaskId: predId,
        successorTaskId: succId,
      });
      setPredId('');
      setSuccId('');
      await refreshAll(detail.project.id);
      setNotice('Dependency added. Later task dates moved forward if needed.');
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
        <p className="board-loading">Loading projects…</p>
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
              <p className="board-loading">Loading project…</p>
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
                    </p>
                  </div>
                  {!editingProject && !confirmDeleteProject ? (
                    <div className="project-header-actions">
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

                <form
                  className="project-task-add"
                  onSubmit={handleAddTask}
                  aria-label={`Add task to "${detail.project.title}"`}
                >
                  <input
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
                  <ProjectTimeline detail={detail} todayIso={todayIso} zoom={zoom} />
                  <p className="project-hint">
                    The table above is the accessible task list/editor; the
                    chart shows the same dates visually. Today&apos;s line is
                    drawn when today falls inside the range.
                  </p>
                </section>

                <section
                  className="project-dependency-section"
                  aria-labelledby="project-dependency-heading"
                >
                  <div className="project-section-head">
                    <h4 id="project-dependency-heading">Dependencies</h4>
                    <p className="project-hint">
                      Finish-to-start: the second task starts after the first
                      ends. Later dates move forward automatically; cycles are
                      rejected.
                    </p>
                  </div>
                  {detail.tasks.length >= 2 ? (
                    <form
                      className="project-dependency-form"
                      onSubmit={handleAddDependency}
                    >
                      <label className="project-inline-field">
                        <span>Finishes first</span>
                        <select
                          className="project-select"
                          value={predId}
                          onChange={(event) => setPredId(event.target.value)}
                          aria-label="Predecessor task"
                        >
                          <option value="">Choose task…</option>
                          {orderedRows.map((row) => (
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
                        <span>Starts after</span>
                        <select
                          className="project-select"
                          value={succId}
                          onChange={(event) => setSuccId(event.target.value)}
                          aria-label="Successor task"
                        >
                          <option value="">Choose task…</option>
                          {orderedRows.map((row) => (
                            <option key={row.task.id} value={row.task.id}>
                              {row.depth === 1
                                ? `↳ ${row.task.title}`
                                : row.task.title}
                            </option>
                          ))}
                        </select>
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
                      Add at least two tasks to link them.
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
                            <span>
                              {predTitle} <span aria-hidden="true">→</span>{' '}
                              <span className="sr-only">finishes before</span>
                              {succTitle}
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
