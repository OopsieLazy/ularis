/**
 * Stable task ordering shared by today's list and past-day detail.
 * Oldest first, then by id — identical to the core's `ORDER BY created_at, id`.
 */
import type { Task } from '../../data/types';

export function sortTasks(tasks: readonly Task[]): Task[] {
  return [...tasks].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
}
