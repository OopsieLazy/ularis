/**
 * Pure export builders for M3.8 (ADR 0010):
 * - Markdown for one task (title, date, status, type, task notes).
 * - Markdown for one day (completion summary, tasks, task notes, daily note).
 * - Self-contained printable HTML year overview (inline CSS/SVG heatmap,
 *   annual stats, recurring-task consistency, chronological day log).
 *
 * No dependencies, no network access, and all user text is HTML-escaped in the
 * HTML document so notes/titles can never inject markup. Note bodies keep their
 * line breaks and leading spaces verbatim.
 */
import type {
  RoutineHeatmap,
  Task,
  YearExport,
} from '../../data/types';
import {
  buildHeatmapWeeks,
  formatReadableDate,
  levelForCompleted,
  monthLabels,
  weekdayNameOf,
  type HeatmapDay,
} from '../heatmap/heatmap';
import {
  formatWeekdaySchedule,
  formatWeekdayNames,
} from '../routines/schedule';

/** Escape the five HTML-significant characters in user-controlled text/attrs. */
export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Make a single filename segment safe on Windows/macOS/Linux. */
export function sanitizeFilenameSegment(
  value: string,
  fallback = 'untitled',
): string {
  const withoutControls = [...value]
    .map((character) => (character.charCodeAt(0) < 32 ? ' ' : character))
    .join('');
  const cleaned = withoutControls
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/[. -]+$/g, '')
    .replace(/^[. -]+/g, '')
    .slice(0, 60);
  return cleaned || fallback;
}

export function taskFilename(task: Task): string {
  return `ularis-task-${task.taskDate}-${sanitizeFilenameSegment(task.title, 'task')}.md`;
}

export function dayFilename(date: string): string {
  return `ularis-day-${date}.md`;
}

export function yearFilename(year: number): string {
  return `ularis-${String(year).padStart(4, '0')}-overview.html`;
}

export function tasksCsvFilename(year: number): string {
  return `ularis-${String(year).padStart(4, '0')}-tasks.csv`;
}

/**
 * Escape one CSV cell (RFC 4180 quoting) and guard spreadsheet formula
 * injection. Text starting with `= + - @`, tab, or CR gets a leading apostrophe
 * so Excel/Calc/LibreOffice treat it as plain text rather than executing it.
 */
function csvCell(value: string): string {
  const guarded = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(guarded) ? `"${guarded.replaceAll('"', '""')}"` : guarded;
}

/**
 * Build a UTF-8 CSV of tasks for spreadsheet use/backup. Keeps task notes with
 * their line breaks inside quoted cells; headers are stable so scripts can
 * parse exported files. Rows are sorted by local date, creation time, then id.
 */
export function buildTasksCsv(tasks: readonly Task[]): string {
  const header = [
    'date',
    'title',
    'notes',
    'completed',
    'completed_at',
    'routine',
    'created_at',
    'updated_at',
    'id',
    'waiting_on',
  ];
  const rows = [...tasks]
    .sort(
      (left, right) =>
        left.taskDate.localeCompare(right.taskDate) ||
        left.createdAt.localeCompare(right.createdAt) ||
        left.id.localeCompare(right.id),
    )
    .map((task) =>
      [
        task.taskDate,
        task.title,
        task.notes,
        task.completedAt !== null ? 'true' : 'false',
        task.completedAt ?? '',
        task.routineId !== null ? 'true' : 'false',
        task.createdAt,
        task.updatedAt,
        task.id,
        task.waitingOn,
      ]
        .map(csvCell)
        .join(','),
    );
  return [header.join(','), ...rows].join('\r\n') + '\r\n';
}

/** Markdown/plain-text export for one task row. */
export function buildTaskExport(task: Task): string {
  const notes = task.notes.trim() === '' ? '(none)' : task.notes;
  return [
    `# ${task.title}`,
    '',
    `- Date: ${formatReadableDate(task.taskDate)} (${task.taskDate})`,
    `- Status: ${task.completedAt !== null ? 'Completed' : 'Open'}`,
    `- Type: ${task.routineId !== null ? 'Recurring routine' : 'One-off task'}`,
    ...(task.waitingOn !== '' ? [`- Waiting on: ${task.waitingOn}`] : []),
    '',
    '## Notes',
    '',
    notes,
    '',
  ].join('\n');
}

function indentLines(text: string, prefix: string): string {
  return text
    .split('\n')
    .map((line) => `${prefix}${line}`)
    .join('\n');
}

export interface DayExportInput {
  date: string;
  tasks: Task[];
  noteBody: string;
}

/** Markdown/plain-text export for Today or a selected day. */
export function buildDayExport(input: DayExportInput): string {
  const completed = input.tasks.filter(
    (task) => task.completedAt !== null,
  ).length;
  const lines: string[] = [
    `# ${formatReadableDate(input.date)}`,
    '',
    `- Date: ${input.date}`,
    `- Completion: ${completed} of ${input.tasks.length} ${input.tasks.length === 1 ? 'task' : 'tasks'} done`,
    '',
    '## Tasks',
    '',
  ];
  if (input.tasks.length === 0) {
    lines.push('No tasks on this day.');
  } else {
    for (const task of input.tasks) {
      const box = task.completedAt !== null ? '[x]' : '[ ]';
      const routine = task.routineId !== null ? ' (Recurring routine)' : '';
      const waiting =
        task.waitingOn !== '' ? ` (Waiting on: ${task.waitingOn})` : '';
      lines.push(`- ${box} ${task.title}${routine}${waiting}`);
      if (task.notes.trim() !== '') {
        lines.push('', indentLines(task.notes, '    '));
      }
    }
  }
  lines.push(
    '',
    '## Daily note',
    '',
    input.noteBody.trim() === '' ? '(no note)' : input.noteBody,
    '',
  );
  return lines.join('\n');
}

const HEAT_COLOURS = ['#e9eee8', '#b7dfc0', '#7bc58c', '#3c9e59', '#176a3b'];

function scheduleClass(scheduled: boolean, completed: boolean, date: string, todayIso: string): string {
  if (!scheduled) {
    return 'off';
  }
  if (completed) {
    return date === todayIso ? 'done today' : 'done';
  }
  if (date > todayIso) {
    return 'future';
  }
  return date === todayIso ? 'today' : 'missed';
}

function renderYearHeatmapSvg(
  year: number,
  tasks: readonly Task[],
  routineHeatmaps: readonly RoutineHeatmap[],
  todayIso: string,
): string {
  const completedByDate = new Map<string, number>();
  for (const task of tasks) {
    if (task.completedAt !== null && task.taskDate.startsWith(`${String(year).padStart(4, '0')}-`)) {
      completedByDate.set(task.taskDate, (completedByDate.get(task.taskDate) ?? 0) + 1);
    }
  }
  const peak = Math.max(0, ...completedByDate.values());
  const scheduledByDate = new Map<string, { scheduled: number; completed: number }>();
    for (const heatmap of routineHeatmaps) {
      for (const day of heatmap.days) {
        if (!day.scheduled && !day.completed) {
          continue;
        }
        const entry = scheduledByDate.get(day.date) ?? { scheduled: 0, completed: 0 };
        if (day.scheduled) entry.scheduled += 1;
        if (day.completed) entry.completed += 1;
        scheduledByDate.set(day.date, entry);
      }
    }
    const filled: HeatmapDay[] = [...completedByDate.entries()]
      .filter(([, completed]) => completed > 0)
      .map(([date, completed]) => ({
        date,
        completed,
        level: levelForCompleted(completed, peak),
      }));
    const weeks = buildHeatmapWeeks(year, filled, peak);
    const months = monthLabels(year, weeks.length);
    const cell = 11;
    const gap = 3;
    const left = 28;
    const top = 18;
    const svgWidth = left + weeks.length * (cell + gap) + 4;
    const svgHeight = top + 7 * (cell + gap) + 4;
    const parts: string[] = [];
    parts.push(
      `<svg class="year-heatmap" viewBox="0 0 ${svgWidth} ${svgHeight}" role="img" aria-label="${escapeHtml(
        `Contribution heatmap for ${year}: ${tasks.filter((t) => t.completedAt !== null).length} completed tasks. Darker green means more tasks completed in a day. A small dot marks scheduled recurring-task days.`,
      )}">`,
    );
    for (const month of months) {
      const x = left + month.column * (cell + gap);
      parts.push(
        `<text x="${x}" y="11" class="month">${escapeHtml(month.label)}</text>`,
      );
    }
    for (const [weekday, label] of [
      [1, 'Mon'],
      [3, 'Wed'],
      [5, 'Fri'],
    ] as const) {
      parts.push(
        `<text x="0" y="${top + weekday * (cell + gap) + 9}" class="weekday">${label}</text>`,
      );
    }
    weeks.forEach((week, weekIndex) => {
      week.forEach((day, weekdayIndex) => {
        if (!day) return;
        const x = left + weekIndex * (cell + gap);
        const y = top + weekdayIndex * (cell + gap);
        const info = scheduledByDate.get(day.date);
        const scheduleText =
          info && info.scheduled > 0
            ? `; ${info.scheduled} scheduled recurring ${info.scheduled === 1 ? 'task' : 'tasks'}, ${info.completed} completed`
            : '';
        const title = `${weekdayNameOf(day.date)}, ${formatReadableDate(day.date)}: ${
          day.completed === 0
            ? 'no completed tasks'
            : `${day.completed} ${day.completed === 1 ? 'task' : 'tasks'} completed`
        }${scheduleText}${day.date === todayIso ? ' (today)' : ''}`;
        const stroke = day.date === todayIso ? ' stroke="#17241c" stroke-width="1.5"' : '';
        parts.push(
          `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${HEAT_COLOURS[day.level]}"${stroke}><title>${escapeHtml(title)}</title></rect>`,
        );
        if (info && info.scheduled > 0) {
          const done = info.completed >= info.scheduled;
          parts.push(
            `<circle cx="${x + cell - 2.5}" cy="${y + cell - 2.5}" r="2" fill="${done ? '#2f6f8f' : '#ffffff'}" stroke="#2f6f8f" stroke-width="1"/>`,
          );
        }
      });
    });
    parts.push('</svg>');
    return parts.join('');
}

function renderRoutineCard(heatmap: RoutineHeatmap, todayIso: string): string {
  const { routine, stats, year } = heatmap;
  const schedule = formatWeekdaySchedule(routine.weekdays);
  const weekLabel = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;
  const cells = heatmap.days
    .map((day) => {
      const cls = scheduleClass(day.scheduled, day.completed, day.date, todayIso);
      const stateLabel =
        cls === 'off'
          ? 'not scheduled'
          : cls === 'done' || cls === 'done today'
            ? 'done'
            : cls === 'future'
              ? 'upcoming'
              : cls === 'today'
                ? 'not done yet'
                : 'not done';
      return `<span class="mc ${cls}" title="${escapeHtml(`${formatReadableDate(day.date)}: ${stateLabel}`)}"></span>`;
    })
    .join('');
  const summary = `Consistency for ${routine.title} in ${year}: ${stats.completedDays} of ${stats.scheduledDays} scheduled days completed (${stats.consistencyPercent}%). ${formatWeekdayNames(routine.weekdays)}.`;
  return `<article class="routine-card">
<h3>${escapeHtml(routine.title)}</h3>
<p class="meta">${escapeHtml(schedule)} · ${stats.consistencyPercent}% all-time (${stats.completedDays}/${stats.scheduledDays} days) · Last 30 days ${stats.last30CompletedDays}/${stats.last30ScheduledDays} · Current streak ${weekLabel(stats.currentStreak)} · Best streak ${weekLabel(stats.bestStreak)}</p>
<div class="mini-grid" role="img" aria-label="${escapeHtml(summary)}">${cells}</div>
</article>`;
}

export interface YearOverviewInput {
  year: number;
  todayIso: string;
  generatedOn: string;
  snapshot: YearExport;
  routineHeatmaps: readonly RoutineHeatmap[];
}

/** Self-contained printable HTML year overview (open offline; print/Save as PDF). */
export function buildYearOverviewHtml(input: YearOverviewInput): string {
  const { year, todayIso, generatedOn, snapshot, routineHeatmaps } = input;
  const yearPrefix = `${String(year).padStart(4, '0')}-`;
  const tasks = snapshot.tasks.filter((task) => task.taskDate.startsWith(yearPrefix));
  const notes = snapshot.notes.filter((note) => note.date.startsWith(yearPrefix));
  const completedTasks = tasks.filter((task) => task.completedAt !== null);
  const openTasks = tasks.filter((task) => task.completedAt === null);

  const tasksByDate = new Map<string, Task[]>();
  for (const task of tasks) {
    const list = tasksByDate.get(task.taskDate) ?? [];
    list.push(task);
    tasksByDate.set(task.taskDate, list);
  }
  const notesByDate = new Map(notes.map((note) => [note.date, note]));
  const dates = [...new Set([...tasksByDate.keys(), ...notesByDate.keys()])].sort();

  const completedByDate = new Map<string, number>();
  for (const task of completedTasks) {
    completedByDate.set(task.taskDate, (completedByDate.get(task.taskDate) ?? 0) + 1);
  }
  const activeDays = completedByDate.size;
  let bestDay: { date: string; count: number } | null = null;
  for (const [date, count] of completedByDate) {
    if (!bestDay || count > bestDay.count || (count === bestDay.count && date < bestDay.date)) {
      bestDay = { date, count };
    }
  }

  const heatmapSvg = renderYearHeatmapSvg(year, tasks, routineHeatmaps, todayIso);
  const routineSection =
    routineHeatmaps.length === 0
      ? '<p class="empty">No recurring tasks recorded for this year.</p>'
      : routineHeatmaps.map((heatmap) => renderRoutineCard(heatmap, todayIso)).join('\n');

  const daySections = dates
    .map((date) => {
      const dayTasks = tasksByDate.get(date) ?? [];
      const note = notesByDate.get(date);
      const completed = dayTasks.filter((task) => task.completedAt !== null).length;
      const taskItems = dayTasks
        .map((task) => {
          const done = task.completedAt !== null;
          const routine = task.routineId !== null ? ' <span class="tag">Routine</span>' : '';
          const waiting =
            task.waitingOn !== ''
              ? ` <span class="tag tag--waiting">Waiting on ${escapeHtml(task.waitingOn)}</span>`
              : '';
          const taskNote =
            task.notes.trim() !== ''
              ? `<pre class="note">${escapeHtml(task.notes)}</pre>`
              : '';
          return `<li><span class="mark">${done ? '&#10003;' : '&#9675;'}</span> <span class="status">${done ? 'Completed' : 'Open'}:</span> <span class="title">${escapeHtml(task.title)}</span>${routine}${waiting}${taskNote}</li>`;
        })
        .join('');
      const dayNote = note
        ? `<h4>Daily note</h4><pre class="note">${escapeHtml(note.body)}</pre>`
        : '';
      return `<section class="day">
<h3>${escapeHtml(weekdayNameOf(date))}, ${escapeHtml(formatReadableDate(date))}</h3>
${dayTasks.length > 0 ? `<p class="meta">${completed} of ${dayTasks.length} ${dayTasks.length === 1 ? 'task' : 'tasks'} done</p><ul class="tasks">${taskItems}</ul>` : '<p class="meta">No tasks on this day.</p>'}
${dayNote}
</section>`;
    })
    .join('\n');

  const bestDayText = bestDay
    ? `${formatReadableDate(bestDay.date)} (${bestDay.count} ${bestDay.count === 1 ? 'task' : 'tasks'})`
    : '—';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(`Ularis — ${year} Year Overview`)}</title>
<style>
:root { color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; padding: 28px; background: #f2f5f1; color: #17241c; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; font-size: 13px; line-height: 1.45; }
main { max-width: 960px; margin: 0 auto; background: #ffffff; border: 1px solid #dde5dd; border-radius: 16px; padding: 28px 32px; }
h1 { margin: 0; font-size: 24px; letter-spacing: -0.02em; }
h2 { margin: 26px 0 10px; padding-top: 16px; border-top: 1px solid #edf2ed; font-size: 16px; }
h3 { margin: 0 0 2px; font-size: 14px; }
h4 { margin: 8px 0 4px; font-size: 12px; color: #586a5e; text-transform: uppercase; letter-spacing: 0.04em; }
.subtitle { margin: 4px 0 0; color: #586a5e; }
.stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin: 18px 0; }
.stat { border: 1px solid #dde5dd; border-radius: 10px; padding: 10px 12px; background: #fafcfa; }
.stat strong { display: block; font-size: 17px; }
.stat span { color: #586a5e; font-size: 11px; }
.heatmap-wrap { overflow-x: auto; padding: 4px 0 6px; }
.year-heatmap { display: block; max-width: 100%; height: auto; }
.year-heatmap text { font-family: inherit; fill: #586a5e; font-size: 9px; }
.year-heatmap .weekday { font-size: 8px; }
.legend { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; color: #586a5e; font-size: 11px; }
.legend-cells { display: inline-flex; align-items: center; gap: 3px; }
.swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; }
.dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #2f6f8f; margin: 0 3px; }
.routine-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.routine-card { border: 1px solid #dde5dd; border-radius: 12px; padding: 12px; break-inside: avoid; }
.meta { margin: 0 0 6px; color: #586a5e; font-size: 11px; }
.mini-grid { display: grid; grid-template-rows: repeat(7, 7px); grid-auto-flow: column; grid-auto-columns: 7px; gap: 2px; overflow-x: auto; padding-bottom: 2px; }
.mc { display: block; width: 7px; height: 7px; border-radius: 2px; background: transparent; }
.mc.done, .mc.done.today { background: #176a3b; }
.mc.missed { background: #e9eee8; }
.mc.future { background: #f7f9f7; box-shadow: inset 0 0 0 1px #e1e9e2; }
.mc.today { background: #e9eee8; outline: 1px solid #17241c; outline-offset: 1px; }
.day { padding: 10px 0; border-top: 1px solid #edf2ed; break-inside: avoid; }
.day:first-of-type { border-top: 0; padding-top: 0; }
.tasks { margin: 4px 0 0; padding: 0; list-style: none; }
.tasks li { padding: 3px 0; }
.tasks .mark { display: inline-block; width: 16px; color: #1c7a44; font-weight: 700; }
.tasks .status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.tag { display: inline-block; margin-left: 6px; padding: 1px 5px; border-radius: 999px; background: #e7f2e9; border: 1px solid #c3dcc8; color: #145a32; font-size: 9px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
.tag--waiting { background: #fbf6e7; border-color: #d9c99a; color: #6a5212; }
.note { margin: 4px 0 6px 24px; padding: 6px 8px; border-left: 2px solid #dde5dd; background: #fafcfa; font: inherit; white-space: pre-wrap; overflow-wrap: anywhere; }
.empty { color: #586a5e; }
footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #edf2ed; color: #586a5e; font-size: 11px; }
@media print {
  body { padding: 0; background: #ffffff; }
  main { max-width: none; border: 0; border-radius: 0; padding: 0; }
  h2 { break-after: avoid; }
}
@media (max-width: 640px) {
  body { padding: 12px; }
  main { padding: 18px; }
  .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .routine-grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
</head>
<body>
<main>
<header>
<h1>${escapeHtml(`Ularis — ${year} Year Overview`)}</h1>
<p class="subtitle">${escapeHtml(`Generated ${formatReadableDate(generatedOn)}`)}</p>
</header>
<section class="stats" aria-label="Year summary">
<div class="stat"><strong>${completedTasks.length}</strong><span>Completed tasks</span></div>
<div class="stat"><strong>${activeDays}</strong><span>Active days</span></div>
<div class="stat"><strong>${openTasks.length}</strong><span>Open tasks</span></div>
<div class="stat"><strong>${escapeHtml(bestDayText)}</strong><span>Busiest day</span></div>
</section>
<h2>Heatmap</h2>
<div class="heatmap-wrap">${heatmapSvg}</div>
<p class="legend"><span class="legend-cells">Less ${HEAT_COLOURS.map(
    (colour, level) => `<span class="swatch" style="background:${colour}" title="Level ${level}"></span>`,
  ).join('')} More</span><span><span class="dot"></span>Scheduled recurring-task day</span><span>Darker green = more completed tasks; dots show scheduled routine days.</span></p>
<h2>Recurring tasks</h2>
<div class="routine-grid">
${routineSection}
</div>
<h2>Day-by-day log</h2>
${dates.length > 0 ? daySections : `<p class="empty">No tasks or notes recorded for ${year}.</p>`}
<footer>Generated by Ularis · ${escapeHtml(String(year))} · self-contained printable overview (use Print → Save as PDF if you want a PDF copy).</footer>
</main>
</body>
</html>
`;
}
