import { z } from "zod";

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export const STATUSES = ["pending", "done", "archived"] as const;

export type Difficulty = (typeof DIFFICULTIES)[number];
export type Status = (typeof STATUSES)[number];

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: "Fácil",
  medium: "Média",
  hard: "Difícil",
};

export const PRIORITY_LABEL: Record<number, string> = {
  1: "Baixa",
  2: "Média",
  3: "Alta",
  4: "Urgente",
};

/** A calendar day as YYYY-MM-DD. Rejects dates that do not exist, such as 2026-02-30. */
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato AAAA-MM-DD")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  }, "Data inexistente");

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
}

/**
 * A task is either flexible (no date at all) or fixed (date, start and end).
 * Returns an error message for any other combination.
 */
export function scheduleError({ date, startMin, endMin }: Schedule): string | null {
  const set = [date, startMin, endMin].filter((v) => v !== null).length;
  if (set === 0) return null;
  if (set !== 3) return "Uma tarefa fixa precisa de data, início e fim";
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
}

export const isFixed = (t: Schedule) => t.date !== null;
