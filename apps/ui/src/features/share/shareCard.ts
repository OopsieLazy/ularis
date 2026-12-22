/**
 * Shareable Ularis progress card ("business card" style).
 *
 * Builds a self-contained SVG and standalone HTML page using the same compact
 * heatmap card language as the app: rounded white widget, Ularis brand, year
 * heatmap, totals, and optional display name / tagline / link. Privacy-first:
 * only yearly totals, streak, routine count, and the heatmap are included — no
 * task titles, task notes, daily notes, or routine names.
 *
 * Pure and dependency-free so it can be unit-tested and lazy-loaded from the
 * share dialog without growing the initial UI bundle.
 */
import type { RoutineHeatmap, YearExport } from '../../data/types';
import { escapeHtml } from '../export/builders';
import {
  buildHeatmapWeeks,
  levelForCompleted,
  monthLabels,
  yearDates,
  type HeatmapDay,
} from '../heatmap/heatmap';

export type ShareCardFormat = 'svg' | 'html';

export interface ShareCardInput {
  year: number;
  todayIso: string;
  snapshot: YearExport;
  routineHeatmaps: readonly RoutineHeatmap[];
  displayName?: string;
  tagline?: string;
  link?: string;
}

export interface ShareCardStats {
  completed: number;
  activeDays: number;
  longestStreak: number;
  routineCount: number;
}

const HEAT_COLOURS = ['#e9eee8', '#b7dfc0', '#7bc58c', '#3c9e59', '#176a3b'] as const;
const INK = '#17241c';
const MUTED = '#586a5e';
const ACCENT = '#2f6f8f';
const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

/** Count tasks completed in the year, active days, longest daily streak, and routines. */
export function computeShareCardStats(
  year: number,
  snapshot: YearExport,
): ShareCardStats {
  const prefix = `${String(year).padStart(4, '0')}-`;
  const completedByDate = new Map<string, number>();
  for (const task of snapshot.tasks) {
    if (task.completedAt !== null && task.taskDate.startsWith(prefix)) {
      completedByDate.set(task.taskDate, (completedByDate.get(task.taskDate) ?? 0) + 1);
    }
  }
  const completed = [...completedByDate.values()].reduce((sum, count) => sum + count, 0);
  let longestStreak = 0;
  let currentStreak = 0;
  for (const date of yearDates(year)) {
    if (completedByDate.has(date)) {
      currentStreak += 1;
      longestStreak = Math.max(longestStreak, currentStreak);
    } else {
      currentStreak = 0;
    }
  }
  return {
    completed,
    activeDays: completedByDate.size,
    longestStreak,
    routineCount: 0,
  };
}

/** Keep free-text card fields single-line, bounded, and control-character free. */
function cleanField(value: string | undefined, maxLength: number): string {
  if (!value) {
    return '';
  }
  const cleaned = [...value]
    .map((character) => (character.charCodeAt(0) < 32 ? ' ' : character))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  return [...cleaned].slice(0, maxLength).join('');
}

/** Accept only http/https links; schemeless domains get https://. */
export function sanitizeShareLink(value: string | undefined): string {
  const trimmed = cleanField(value, 140);
  if (!trimmed) {
    return '';
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

function displayLink(url: string): string {
  const withoutScheme = url.replace(/^https?:\/\//i, '');
  return [...withoutScheme].slice(0, 140).join('');
}

/** Build the standalone SVG progress card. */
export function buildShareCardSvg(input: ShareCardInput): string {
  const { year, todayIso, snapshot, routineHeatmaps } = input;
  const stats = computeShareCardStats(year, snapshot);
  stats.routineCount = routineHeatmaps.length;

  const prefix = `${String(year).padStart(4, '0')}-`;
  const yearTasks = snapshot.tasks.filter((task) => task.taskDate.startsWith(prefix));
  const completedByDate = new Map<string, number>();
  for (const task of yearTasks) {
    if (task.completedAt !== null) {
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
  const cell = 14;
  const gap = 4;
  const left = 26;
  const top = 18;
  const gridWidth = left + weeks.length * (cell + gap) + 4;
  const gridHeight = top + 7 * (cell + gap) + 4;
  const gridX = (1200 - gridWidth) / 2;
  const gridY = 152;

  const markCells: ReadonlyArray<[number, number, number]> = [
    [0, 0, 2],
    [1, 0, 4],
    [2, 0, 1],
    [0, 1, 3],
    [1, 1, 0],
    [2, 1, 2],
    [0, 2, 1],
    [1, 2, 3],
    [2, 2, 4],
  ];
  const mark = markCells
    .map(
      ([mx, my, level]) =>
        `<rect x="${78 + mx * 11}" y="${70 + my * 11}" width="9" height="9" rx="2.5" fill="${HEAT_COLOURS[level]}"/>`,
    )
    .join('');

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" role="img" aria-label="${escapeHtml(
      `Ularis progress card for ${year}: ${stats.completed} completed tasks across ${stats.activeDays} active days, ${stats.longestStreak}-day longest streak.`,
    )}">`,
  );
  parts.push(`<title>${escapeHtml(`Ularis - ${year} progress card`)}</title>`);
  parts.push(`<rect width="1200" height="630" rx="36" fill="#e7eee8"/>`);
  parts.push(
    `<rect x="34" y="34" width="1132" height="562" rx="28" fill="#ffffff" stroke="#d5dfd7" stroke-width="2"/>`,
  );
  parts.push(mark);
  parts.push(
    `<text x="128" y="101" font-family='${FONT}' font-size="32" font-weight="700" fill="${INK}">Ularis</text>`,
  );
  parts.push(
    `<rect x="990" y="64" width="132" height="46" rx="23" fill="#eef5ee" stroke="#c9d9cc"/>`,
  );
  parts.push(
    `<text x="1056" y="94" text-anchor="middle" font-family='${FONT}' font-size="20" font-weight="700" fill="${INK}">${year}</text>`,
  );

  parts.push(
    `<g transform="translate(${gridX.toFixed(2)} ${gridY})" font-family='${FONT}'>`,
  );
  for (const month of months) {
    const x = left + month.column * (cell + gap);
    parts.push(
      `<text x="${x}" y="11" font-size="10" fill="${MUTED}">${escapeHtml(month.label)}</text>`,
    );
  }
  for (const [weekday, label] of [
    [1, 'Mon'],
    [3, 'Wed'],
    [5, 'Fri'],
  ] as const) {
    parts.push(
      `<text x="0" y="${top + weekday * (cell + gap) + 11}" font-size="9" fill="${MUTED}">${label}</text>`,
    );
  }
  weeks.forEach((week, weekIndex) => {
    week.forEach((day, weekdayIndex) => {
      if (!day) return;
      const x = left + weekIndex * (cell + gap);
      const y = top + weekdayIndex * (cell + gap);
      const isToday = day.date === todayIso;
      const stroke = isToday ? ` stroke="${INK}" stroke-width="1.6"` : '';
      parts.push(
        `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3.5" fill="${HEAT_COLOURS[day.level]}"${stroke}/>`,
      );
      const info = scheduledByDate.get(day.date);
      if (info && info.scheduled > 0) {
        const done = info.completed >= info.scheduled;
        parts.push(
          `<circle cx="${x + cell - 3}" cy="${y + cell - 3}" r="2.2" fill="${done ? ACCENT : '#ffffff'}" stroke="${ACCENT}" stroke-width="1.1"/>`,
        );
      }
    });
  });
  parts.push('</g>');

  const legendY = gridY + gridHeight + 28;
  parts.push(`<g font-family='${FONT}'>`);
  parts.push(
    `<text x="${gridX}" y="${legendY}" font-size="12" fill="${MUTED}">Less</text>`,
  );
  HEAT_COLOURS.forEach((colour, index) => {
    parts.push(
      `<rect x="${gridX + 36 + index * 16}" y="${legendY - 11}" width="12" height="12" rx="3" fill="${colour}"/>`,
    );
  });
  parts.push(
    `<text x="${gridX + 36 + 5 * 16 + 4}" y="${legendY}" font-size="12" fill="${MUTED}">More</text>`,
  );
  parts.push(
    `<circle cx="${gridX + 168}" cy="${legendY - 5}" r="3" fill="${ACCENT}"/>`,
  );
  parts.push(
    `<text x="${gridX + 178}" y="${legendY}" font-size="12" fill="${MUTED}">scheduled recurring-task day</text>`,
  );
  parts.push('</g>');

  parts.push(`<line x1="82" y1="356" x2="1118" y2="356" stroke="#e5ede7" stroke-width="1.5"/>`);

  const name = cleanField(input.displayName, 60);
  const tagline = cleanField(input.tagline, 90);
  const link = sanitizeShareLink(input.link);
  parts.push(`<g font-family='${FONT}'>`);
  if (name) {
    parts.push(
      `<text x="82" y="404" font-size="25" font-weight="700" fill="${INK}">${escapeHtml(name)}</text>`,
    );
    parts.push(
      `<text x="82" y="436" font-size="17" fill="${MUTED}">${escapeHtml(tagline || 'Small wins, one square at a time.')}</text>`,
    );
  } else if (tagline) {
    parts.push(
      `<text x="82" y="410" font-size="21" fill="${MUTED}">${escapeHtml(tagline)}</text>`,
    );
  } else {
    parts.push(
      `<text x="82" y="410" font-size="21" fill="${MUTED}">Small wins, one square at a time.</text>`,
    );
  }
  if (link) {
    parts.push(
      `<text x="82" y="472" font-size="15" fill="${ACCENT}">${escapeHtml(displayLink(link))}</text>`,
    );
  }
  parts.push(
    `<text x="1118" y="408" text-anchor="end" font-size="22" font-weight="700" fill="${INK}">${stats.completed} ${stats.completed === 1 ? 'task' : 'tasks'} completed</text>`,
  );
  parts.push(
    `<text x="1118" y="440" text-anchor="end" font-size="16" fill="${MUTED}">${stats.activeDays} active ${stats.activeDays === 1 ? 'day' : 'days'} · ${stats.longestStreak}-day best streak</text>`,
  );
  parts.push(
    `<text x="1118" y="472" text-anchor="end" font-size="15" fill="${MUTED}">${stats.routineCount} recurring ${stats.routineCount === 1 ? 'routine' : 'routines'}</text>`,
  );
  parts.push(
    `<text x="1118" y="554" text-anchor="end" font-size="13" fill="${ACCENT}">Made with Ularis · github.com/OopsieLazy/ularis</text>`,
  );
  parts.push('</g>');
  parts.push('</svg>');
  return parts.join('');
}

/** Build a self-contained HTML page that displays the progress card online. */
export function buildShareCardHtml(input: ShareCardInput): string {
  const svg = buildShareCardSvg(input);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(`Ularis - ${input.year} progress card`)}</title>
<style>
:root { color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #e7eee8; font-family: ${FONT}; }
main { width: min(1200px, 100%); }
svg { display: block; width: 100%; height: auto; border-radius: 30px; box-shadow: 0 24px 60px -24px rgb(23 36 28 / 35%); }
</style>
</head>
<body>
<main>${svg}</main>
</body>
</html>
`;
}

export function shareCardFilename(year: number, format: ShareCardFormat): string {
  return `ularis-${String(year).padStart(4, '0')}-progress-card.${format}`;
}
