import { daysBetween, occurrenceDates } from "./recurrence";
import { addDays } from "./time";
import type { Task } from "./task";

/** One day of a repeating task, addressed as `seriesId@date`. */
export function occurrence(series: Task, date: string): Task {
  const span = series.endDate && series.date ? daysBetween(series.date, series.endDate) : 0;
  const done = series.recurrence!.done.includes(date);
  return {
    ...series,
    id: `${series.id}@${date}`,
    occurrenceOf: series.id,
    date,
    endDate: series.endDate ? addDays(date, span) : null,
    status: series.status === "archived" ? "archived" : done ? "done" : "pending",
    startedAt: null,
    completedAt: null,
  };
}

/**
 * The tasks as seen between two days: repeating tasks become their occurrences in the range,
 * everything else passes through. Trashed and archived tasks are left out.
 */
export function viewTasks(tasks: Task[], from: string, to: string): Task[] {
  return tasks
    .filter((t) => !t.trashedAt && t.status !== "archived")
    .flatMap((t) => {
      if (!t.recurrence || !t.date) return [t];
      const span = t.endDate ? daysBetween(t.date, t.endDate) : 0;
      return occurrenceDates(t.recurrence, t.date, addDays(from, -span), to).map((d) => occurrence(t, d));
    });
}

export const coversDay = (t: Task, day: string) =>
  t.date !== null && t.date <= day && (t.endDate ?? t.date) >= day;

/** A pending task left behind. Events imported from a calendar just happen; they are not owed. */
export const isOverdue = (t: Task, today: string) =>
  t.status === "pending" && !t.recurrence && t.origin !== "google" && t.date !== null && (t.endDate ?? t.date) < today;

const open = (t: Task) => t.status === "pending" && !t.trashedAt;

/** Waiting for another task to be finished. */
export const isBlocked = (task: Task, all: Task[]) =>
  task.blockedBy.some((id) => all.some((t) => t.id === id && open(t)));

export const subtasksOf = (task: Task, all: Task[]) => all.filter((t) => t.parentId === task.id && !t.trashedAt);

/**
 * Places timed blocks side by side. Only blocks that actually overlap share the
 * width: each run of overlapping blocks gets its own number of lanes.
 */
export function layoutBlocks(list: Task[]) {
  const placed: { task: Task; lane: number; lanes: number }[] = [];
  let group: typeof placed = [];
  let ends: number[] = [];
  const close = () => {
    for (const block of group) block.lanes = ends.length;
    group = [];
    ends = [];
  };
  for (const task of [...list].sort((a, b) => a.startMin! - b.startMin!)) {
    if (ends.every((end) => end <= task.startMin!)) close();
    let lane = ends.findIndex((end) => end <= task.startMin!);
    if (lane === -1) lane = ends.length;
    ends[lane] = task.endMin!;
    const block = { task, lane, lanes: 1 };
    group.push(block);
    placed.push(block);
  }
  close();
  return placed;
}
