import type { Color, Person, Task, ZonedNow } from "@gmt/core";
import type { Scope } from "@/server/tasks";

export type { Scope };
export const DRAG_TYPE = "text/gmt-task";

export interface Project {
  id: string;
  name: string;
  color: Color | null;
}

export interface Stats {
  xp: number;
  level: number;
  levelStart: number;
  nextLevel: number;
  streak: number;
}

export interface Actions {
  open: (id: string) => void;
  /** Opens the form for a new task, already filled with what the screen knows. */
  draft: (prefill?: Partial<Task>) => void;
  create: (input: Partial<Task>) => Promise<void>;
  update: (id: string, patch: Partial<Task>) => Promise<void>;
  start: (id: string) => Promise<void>;
  stop: (id: string) => Promise<void>;
  restore: (id: string) => Promise<void>;
  erase: (id: string) => Promise<void>;
}

export interface ViewProps {
  /** Tasks after the search and filters. Repeating ones are still series: expand with viewTasks. */
  tasks: Task[];
  /** Every task, for relations such as blockers and subtasks. */
  all: Task[];
  projects: Project[];
  /** For birthdays, which are shown from the register and are not tasks. */
  people: Person[];
  now: ZonedNow;
  actions: Actions;
}

export const dayLabel = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", options);
