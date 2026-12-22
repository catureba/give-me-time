import { z } from "zod";
import { dateSchema } from "./date";
import { recurrenceSchema, type Recurrence } from "./recurrence";

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export const STATUSES = ["pending", "done", "archived"] as const;

export type Difficulty = (typeof DIFFICULTIES)[number];
export type Status = (typeof STATUSES)[number];

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: "Fácil",
  medium: "Média",
  hard: "Difícil",
};

export const COLORS = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "gray"] as const;
export type Color = (typeof COLORS)[number];

export const PRIORITY_LABEL: Record<number, string> = {
  1: "Baixa",
  2: "Média",
  3: "Alta",
  4: "Urgente",
};

/** Wall-clock time, stored as minutes since midnight. */
const minuteOfDay = z.number().int().min(0).max(24 * 60);

const linkSchema = z
  .string()
  .trim()
  .max(2000)
  .refine((s) => {
    try {
      return ["http:", "https:"].includes(new URL(s).protocol);
    } catch {
      return false;
    }
  }, "Link precisa começar com http:// ou https://");

const imageSchema = z.string().regex(/^[a-f0-9-]{36}\.(png|jpg|gif|webp)$/);

const fields = {
  title: z.string().trim().min(1, "Título obrigatório").max(200),
  description: z.string().max(20_000),
  links: z.array(linkSchema).max(20),
  images: z.array(imageSchema).max(20),
  priority: z.number().int().min(1).max(4),
  difficulty: z.enum(DIFFICULTIES),
  estimateMin: z.number().int().min(5).max(12 * 60),
  date: dateSchema.nullable(),
  startMin: minuteOfDay.nullable(),
  endMin: minuteOfDay.nullable(),
  allDay: z.boolean(),
  /** Last day of an all-day task that spans several days. */
  endDate: dateSchema.nullable(),
  recurrence: recurrenceSchema.nullable(),
  location: z.string().trim().max(200),
  reminders: z.array(z.number().int().min(0).max(40_320)).max(5),
  color: z.enum(COLORS).nullable(),
  pinned: z.boolean(),
  labels: z.array(z.string().trim().min(1).max(30)).max(20),
  checklist: z.array(z.object({ text: z.string().trim().min(1).max(300), done: z.boolean() })).max(100),
  projectId: z.string().max(60).nullable(),
  parentId: z.string().max(60).nullable(),
  blockedBy: z.array(z.string().max(60)).max(20),
};

export const createTaskSchema = z.object({
  title: fields.title,
  description: fields.description.default(""),
  links: fields.links.default([]),
  images: fields.images.default([]),
  priority: fields.priority.default(2),
  difficulty: fields.difficulty.default("medium"),
  estimateMin: fields.estimateMin.default(30),
  date: fields.date.default(null),
  startMin: fields.startMin.default(null),
  endMin: fields.endMin.default(null),
  allDay: fields.allDay.default(false),
  endDate: fields.endDate.default(null),
  recurrence: fields.recurrence.default(null),
  location: fields.location.default(""),
  reminders: fields.reminders.default([]),
  color: fields.color.default(null),
  pinned: fields.pinned.default(false),
  labels: fields.labels.default([]),
  checklist: fields.checklist.default([]),
  projectId: fields.projectId.default(null),
  parentId: fields.parentId.default(null),
  blockedBy: fields.blockedBy.default([]),
});

/** Partial update: only the keys present are changed, so no field has a default here. */
export const updateTaskSchema = z
  .object({ ...fields, status: z.enum(STATUSES) })
  .partial();

export type CreateTaskInput = z.input<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export interface Schedule {
  date: string | null;
  startMin: number | null;
  endMin: number | null;
  allDay?: boolean;
  endDate?: string | null;
  recurrence?: Recurrence | null;
}

/**
 * A task is flexible (no date), timed (date, start and end) or all-day (date, no times).
 * Returns an error message for any other combination.
 */
export function scheduleError({ date, startMin, endMin, allDay, endDate, recurrence }: Schedule): string | null {
  const times = [startMin, endMin].filter((v) => v !== null).length;
  if (date === null) {
    if (recurrence) return "Uma tarefa que se repete precisa de uma data de início";
    return times || allDay || endDate ? "Uma tarefa fixa precisa de data, início e fim" : null;
  }
  if (recurrence?.until && recurrence.until < date) return "A repetição termina antes de começar";
  if (allDay) {
    if (times) return "Uma tarefa de dia inteiro não tem horário";
    return endDate && endDate < date ? "A data final é anterior à inicial" : null;
  }
  if (times !== 2) return "Uma tarefa fixa precisa de data, início e fim";
  if (endDate) return "Só tarefas de dia inteiro ocupam vários dias";
  if (endMin! <= startMin!) return "O fim precisa ser depois do início";
  return null;
}

export interface Task extends Schedule {
  id: string;
  title: string;
  description: string;
  links: string[];
  images: string[];
  priority: number;
  difficulty: Difficulty;
  estimateMin: number;
  status: Status;
  origin: string;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  allDay: boolean;
  endDate: string | null;
  recurrence: Recurrence | null;
  location: string;
  reminders: number[];
  color: Color | null;
  pinned: boolean;
  labels: string[];
  checklist: { text: string; done: boolean }[];
  projectId: string | null;
  parentId: string | null;
  blockedBy: string[];
  trashedAt: string | null;
  /** Set only on an occurrence generated from a repeating task: the id of the series. */
  occurrenceOf?: string;
}

export const isFixed = (t: Schedule) => t.date !== null;
