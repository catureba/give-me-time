import { addDays } from "./time";
import type { Difficulty } from "./task";

const DIFFICULTY_XP: Record<Difficulty, number> = { easy: 0, medium: 5, hard: 10 };

export function xpFor(task: {
  priority: number;
  difficulty: Difficulty;
  estimateMin: number;
  startedAt: string | null;
  completedAt: string;
}): number {
  let xp = 10 + (task.priority - 1) * 5 + DIFFICULTY_XP[task.difficulty];
  if (task.startedAt) {
    const spent = (Date.parse(task.completedAt) - Date.parse(task.startedAt)) / 60_000;
    if (spent <= task.estimateMin) xp += 3;
  }
  return xp;
}

/** Level n starts at 50·(n−1)² XP, so each level takes a bit longer than the one before. */
export function levelFor(xp: number) {
  const level = Math.floor(Math.sqrt(xp / 50)) + 1;
  return {
    level,
    xp,
    levelStart: 50 * (level - 1) ** 2,
    nextLevel: 50 * level ** 2,
  };
}

/**
 * Number of days with a completion in the current run. One missed day in any
 * 7-day stretch is a pause and keeps the run alive. Today still being empty
 * neither counts nor uses the pause.
 */
export function streak(completionDates: string[], today: string): number {
  const done = new Set(completionDates);
  let day = done.has(today) ? today : addDays(today, -1);
  let count = 0;
  let missed: string[] = [];

  for (;;) {
    if (done.has(day)) {
      count++;
    } else {
      // Walking backwards: a second gap less than 7 days from the last one ends the run.
      const last = missed.at(-1);
      if (last && day > addDays(last, -7)) break;
      missed = [...missed, day];
    }
    day = addDays(day, -1);
  }
  return count;
}
