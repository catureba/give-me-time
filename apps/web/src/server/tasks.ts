import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import {
  createTaskSchema,
  freeWindows,
  levelFor,
  scheduleError,
  streak,
  suggestNext,
  updateTaskSchema,
  xpFor,
  zonedNow,
  type CreateTaskInput,
  type Task,
} from "@gmt/core";
import { TIME_ZONE } from "./config";
import { getDb } from "./db";
import { completions, history, tasks } from "./schema";

export class UserError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const now = () => new Date().toISOString();

async function log(taskId: string, action: string) {
  const db = await getDb();
  await db.insert(history).values({ taskId, action, at: now() });
}

export async function listTasks({ archived = false } = {}): Promise<Task[]> {
  const db = await getDb();
  return db
    .select()
    .from(tasks)
    .where(archived ? undefined : ne(tasks.status, "archived"))
    .orderBy(tasks.createdAt);
}

export async function getTask(id: string): Promise<Task> {
  const db = await getDb();
  const [task] = await db.select().from(tasks).where(eq(tasks.id, id));
  if (!task) throw new UserError("Tarefa não encontrada", 404);
  return task;
}

export async function getTaskHistory(id: string) {
  const db = await getDb();
  return db.select().from(history).where(eq(history.taskId, id)).orderBy(desc(history.id)).limit(50);
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const data = createTaskSchema.parse(input);
  const error = scheduleError(data);
  if (error) throw new UserError(error);

  const at = now();
  const task: Task = {
    ...data,
    id: randomUUID(),
    status: "pending",
    origin: "manual",
    startedAt: null,
    completedAt: null,
    createdAt: at,
    updatedAt: at,
  };
  const db = await getDb();
  await db.insert(tasks).values(task);
  await log(task.id, "criada");
  return task;
}

export async function updateTask(id: string, input: unknown): Promise<Task> {
  const patch = updateTaskSchema.parse(input);
  const current = await getTask(id);
  const next: Task = { ...current, ...patch, updatedAt: now() };
  const error = scheduleError(next);
  if (error) throw new UserError(error);

  const db = await getDb();
  let action = "alterada";

  if (next.status === "done" && current.status !== "done") {
    next.completedAt = next.updatedAt;
    action = "concluída";
    await db
      .insert(completions)
      .values({
        taskId: id,
        xp: xpFor({ ...next, completedAt: next.completedAt }),
        date: zonedNow(TIME_ZONE).date,
      })
      .onConflictDoNothing();
  } else if (next.status === "pending" && current.status !== "pending") {
    next.completedAt = null;
    next.startedAt = null;
    action = "reaberta";
    await db.delete(completions).where(eq(completions.taskId, id));
  } else if (next.status === "archived" && current.status !== "archived") {
    action = "arquivada";
  }

  await db.update(tasks).set(next).where(eq(tasks.id, id));
  await log(id, action);
  return next;
}

export async function startTask(id: string): Promise<Task> {
  const db = await getDb();
  const startedAt = now();
  const [task] = await db
    .update(tasks)
    .set({ startedAt, updatedAt: startedAt })
    .where(and(eq(tasks.id, id), eq(tasks.status, "pending")))
    .returning();
  if (!task) throw new UserError("Só dá para começar uma tarefa pendente", 409);
  await log(id, "iniciada");
  return task;
}

export async function deleteTask(id: string) {
  await getTask(id);
  const db = await getDb();
  await db.batch([
    db.delete(tasks).where(eq(tasks.id, id)),
    db.delete(history).where(eq(history.taskId, id)),
  ]);
}

export async function getStats() {
  const db = await getDb();
  const [{ total }] = await db
    .select({ total: sql<number>`coalesce(sum(${completions.xp}), 0)` })
    .from(completions);
  const days = await db.selectDistinct({ date: completions.date }).from(completions);
  return {
    ...levelFor(total),
    streak: streak(
      days.map((d) => d.date),
      zonedNow(TIME_ZONE).date,
    ),
  };
}

export async function getDay(date?: string) {
  const today = zonedNow(TIME_ZONE);
  const day = date ?? today.date;
  const all = await listTasks();
  const fixed = all.filter((t) => t.date === day).sort((a, b) => a.startMin! - b.startMin!);
  const busy = fixed.filter((t) => t.status === "pending");
  // Time that has already passed is not free.
  const windows =
    day < today.date ? [] : freeWindows(busy, undefined, day === today.date ? today.minute : undefined);
  return { date: day, fixed, windows };
}

export async function getSuggestion(skipIds: string[] = []) {
  const { date, minute } = zonedNow(TIME_ZONE);
  return suggestNext(await listTasks(), date, minute, skipIds);
}
