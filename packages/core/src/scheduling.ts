import type { Difficulty, Task } from "./task";
import { isBlocked, subtasksOf, viewTasks } from "./views";

export interface Window {
  startMin: number;
  endMin: number;
}

export interface DayBounds {
  startMin: number;
  endMin: number;
}

export const DEFAULT_DAY: DayBounds = { startMin: 7 * 60, endMin: 22 * 60 };

/** Gaps between the fixed tasks of one day. Overlapping tasks are merged. */
export function freeWindows(
  busy: { startMin: number | null; endMin: number | null }[],
  day: DayBounds = DEFAULT_DAY,
  fromMin: number = day.startMin,
  minSize = 5,
): Window[] {
  let cursor = Math.max(day.startMin, fromMin);
  const windows: Window[] = [];
  const blocks = busy
    .filter((b): b is Window => b.startMin !== null && b.endMin !== null)
    .sort((a, b) => a.startMin - b.startMin);

  for (const block of blocks) {
    const end = Math.min(block.startMin, day.endMin);
    if (end - cursor >= minSize) windows.push({ startMin: cursor, endMin: end });
    cursor = Math.max(cursor, block.endMin);
  }
  if (day.endMin - cursor >= minSize) windows.push({ startMin: cursor, endMin: day.endMin });
  return windows;
}

const EFFORT: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };
const LONG_WINDOW = 90;

/**
 * Flexible pending tasks that fit in `size` minutes, best first:
 * higher priority, then harder first in long windows (easier first in short ones),
 * then the oldest.
 */
export function rankForWindow(tasks: Task[], size: number): Task[] {
  const harderFirst = size >= LONG_WINDOW ? -1 : 1;
  return tasks
    .filter((t) => t.status === "pending" && !t.trashedAt && t.date === null && t.estimateMin <= size)
    // Blocked tasks wait; a task with open subtasks is done through them.
    .filter((t) => !isBlocked(t, tasks) && !subtasksOf(t, tasks).some((c) => c.status === "pending"))
    .sort(
      (a, b) =>
        b.priority - a.priority ||
        (EFFORT[a.difficulty] - EFFORT[b.difficulty]) * harderFirst ||
        a.createdAt.localeCompare(b.createdAt),
    );
}

export interface Suggestion {
  window: Window | null;
  task: Task | null;
  alternatives: Task[];
}

/** What to do right now: only the window that contains `nowMin` counts. */
export function suggestNext(
  tasks: Task[],
  today: string,
  nowMin: number,
  skipIds: string[] = [],
  day: DayBounds = DEFAULT_DAY,
): Suggestion {
  const busy = viewTasks(tasks, today, today).filter((t) => t.date === today && t.status === "pending");
  const window = freeWindows(busy, day, nowMin).find((w) => w.startMin <= nowMin) ?? null;
  if (!window) return { window: null, task: null, alternatives: [] };

  const [task = null, ...rest] = rankForWindow(tasks, window.endMin - window.startMin).filter(
    (t) => !skipIds.includes(t.id),
  );
  return { window, task, alternatives: rest.slice(0, 3) };
}
