import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, isNotNull, isNull, sql, ne } from "drizzle-orm";
import {
  addDays,
  createTaskSchema,
  daysBetween,
  freeWindows,
  levelFor,
  occurrence,
  occurrenceDates,
  scheduleError,
  streak,
  suggestNext,
  updateTaskSchema,
  viewTasks,
  xpFor,
  zonedNow,
  coversDay,
  type CreateTaskInput,
  type Task,
  type UpdateTaskInput,
} from "@gmt/core";
import { TIME_ZONE } from "./config";
import { getDb } from "./db";
import { UserError } from "./errors";
import { completions, history, projects, tasks, connectionAnswers } from "./schema";

export { UserError };

/** How far a change to a repeating task reaches, as in a calendar. */
export type Scope = "one" | "following" | "all";

const now = () => new Date().toISOString();

async function log(taskId: string, action: string) {
  const db = await getDb();
  await db.insert(history).values({ taskId, action, at: now() });
}

const splitId = (id: string) => {
  const [base, day] = id.split("@");
  return { base, day };
};

/** Everything that is not in the trash, archived included. Repeating tasks come as their series. */
export async function listTasks(): Promise<Task[]> {
  const db = await getDb();
  return db.select().from(tasks).where(isNull(tasks.trashedAt)).orderBy(tasks.createdAt);
}

export async function listTrash(): Promise<Task[]> {
  const db = await getDb();
  return db.select().from(tasks).where(isNotNull(tasks.trashedAt)).orderBy(desc(tasks.trashedAt));
}

async function getRow(id: string): Promise<Task> {
  const db = await getDb();
  const [task] = await db.select().from(tasks).where(eq(tasks.id, id));
  if (!task) throw new UserError("Tarefa não encontrada", 404);
  return task;
}

/** A task, or one occurrence of a repeating one when the id is `seriesId@date`. */
export async function getTask(id: string): Promise<Task> {
  const { base, day } = splitId(id);
  const row = await getRow(base);
  if (!day) return row;
  if (!row.recurrence || !row.date || !occurrenceDates(row.recurrence, row.date, day, day).length) {
    throw new UserError("Essa repetição não existe", 404);
  }
  return occurrence(row, day);
}

export async function getTaskHistory(id: string) {
  const db = await getDb();
  return db.select().from(history).where(eq(history.taskId, splitId(id).base)).orderBy(desc(history.id)).limit(50);
}

/** The project, the parent and the blockers must exist and must not form a loop. */
async function checkLinks(task: Task) {
  const db = await getDb();
  if (task.projectId) {
    const [found] = await db.select().from(projects).where(eq(projects.id, task.projectId));
    if (!found) throw new UserError("Projeto não encontrado");
  }
  if (!task.parentId && !task.blockedBy.length) return;
  const all = new Map((await listTasks()).map((t) => [t.id, t]));
  all.set(task.id, task);

  for (const [label, next] of [
    ["tarefa mãe", (t: Task) => (t.parentId ? [t.parentId] : [])],
    ["dependência", (t: Task) => t.blockedBy],
  ] as const) {
    const seen = new Set<string>();
    const queue = [...next(task)];
    while (queue.length) {
      const id = queue.pop()!;
      if (id === task.id) throw new UserError(`Isso criaria um ciclo de ${label}`);
      const found = all.get(id);
      if (!found) {
        if (next(task).includes(id)) throw new UserError(`A ${label} não foi encontrada`);
        continue;
      }
      if (!seen.has(id)) {
        seen.add(id);
        queue.push(...next(found));
      }
    }
  }
}

function checkSchedule(task: Task) {
  const error = scheduleError(task);
  if (error) throw new UserError(error);
  const rule = task.recurrence;
  if (rule && !occurrenceDates(rule, task.date!, task.date!, addDays(task.date!, 366 * 8)).length) {
    throw new UserError("Essa repetição não cai em nenhum dia");
  }
}

async function insert(task: Task) {
  checkSchedule(task);
  await checkLinks(task);
  const db = await getDb();
  await db.insert(tasks).values(task);
  await log(task.id, "criada");
  return task;
}

const fresh = () => {
  const at = now();
  return {
    id: randomUUID(),
    status: "pending" as const,
    origin: "manual",
    startedAt: null,
    completedAt: null,
    trashedAt: null,
    createdAt: at,
    updatedAt: at,
  };
};

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const data = createTaskSchema.parse(input);
  if (data.recurrence) data.recurrence = { ...data.recurrence, exceptions: [], done: [] };
  return insert({ ...data, ...fresh() });
}

async function setXp(key: string, task: Task, done: boolean) {
  const db = await getDb();
  if (!done) return db.delete(completions).where(eq(completions.taskId, key));
  return db
    .insert(completions)
    .values({ taskId: key, xp: xpFor({ ...task, completedAt: now() }), date: zonedNow(TIME_ZONE).date })
    .onConflictDoNothing();
}

async function save(next: Task, action: string) {
  const db = await getDb();
  await db.update(tasks).set(next).where(eq(tasks.id, next.id));
  await log(next.id, action);
  return next;
}

async function updateRow(current: Task, patch: UpdateTaskInput) {
  const next: Task = { ...current, ...patch, updatedAt: now() };
  // Removing the date turns it back into a flexible task.
  if (patch.date === null) {
    Object.assign(next, { startMin: null, endMin: null, allDay: false, endDate: null, recurrence: null });
  }
  if (patch.allDay) Object.assign(next, { startMin: null, endMin: null });
  if (patch.allDay === false) next.endDate = null;
  if (patch.recurrence) {
    next.recurrence = {
      ...patch.recurrence,
      exceptions: current.recurrence?.exceptions ?? [],
      done: current.recurrence?.done ?? [],
    };
  }
  checkSchedule(next);
  if (patch.parentId !== undefined || patch.blockedBy || patch.projectId) await checkLinks(next);

  let action = "alterada";
  if (next.status === "done" && current.status !== "done") {
    if (next.recurrence) throw new UserError("Em tarefa que se repete, conclua um dia específico (id@data)");
    next.completedAt = next.updatedAt;
    action = "concluída";
    await setXp(next.id, next, true);
  } else if (next.status === "pending" && current.status !== "pending") {
    next.completedAt = null;
    next.startedAt = null;
    action = "reaberta";
    await setXp(next.id, next, false);
  } else if (next.status === "archived" && current.status !== "archived") {
    action = "arquivada";
  }
  return save(next, action);
}

/** Takes one day out of a series and makes it a task of its own. */
async function detach(series: Task, day: string, patch: UpdateTaskInput) {
  const base = occurrence(series, day);
  delete base.occurrenceOf;
  const copy: Task = { ...base, ...patch, ...fresh(), recurrence: null };
  if (patch.date === null) Object.assign(copy, { startMin: null, endMin: null, allDay: false, endDate: null });
  if (patch.allDay) Object.assign(copy, { startMin: null, endMin: null });
  const key = `${series.id}@${day}`;
  const wasDone = base.status === "done";
  const status = patch.status ?? base.status;
  Object.assign(copy, { status, completedAt: status === "done" ? copy.updatedAt : null });
  await insert(copy);
  // The points follow the day to its new task.
  const db = await getDb();
  if (wasDone) await db.update(completions).set({ taskId: copy.id }).where(eq(completions.taskId, key));
  if (wasDone !== (status === "done")) await setXp(copy.id, copy, status === "done");
  const rule = series.recurrence!;
  await save(
    { ...series, recurrence: { ...rule, exceptions: [...rule.exceptions, day] }, updatedAt: now() },
    `dia ${day} separado`,
  );
  return copy;
}

export async function updateTask(id: string, input: unknown, scope: Scope = "one"): Promise<Task> {
  const patch = updateTaskSchema.parse(input);
  const { base, day } = splitId(id);
  if (!day) return updateRow(await getRow(base), patch);

  await getTask(id);
  const series = await getRow(base);
  const rule = series.recurrence!;
  const keys = Object.keys(patch);

  // Completing or reopening only touches that day.
  if (keys.length === 1 && (patch.status === "done" || patch.status === "pending")) {
    const done = rule.done.filter((d) => d !== day);
    if (patch.status === "done") done.push(day);
    const next = { ...series, recurrence: { ...rule, done }, updatedAt: now() };
    await setXp(id, series, patch.status === "done");
    await save(next, `${patch.status === "done" ? "concluído" : "reaberto"} o dia ${day}`);
    return occurrence(next, day);
  }

  if (scope === "one") return detach(series, day, { ...patch, recurrence: undefined });

  if (scope === "following" && day > series.date!) {
    const before = occurrenceDates({ ...rule, exceptions: [] }, series.date!, series.date!, addDays(day, -1)).length;
    const wanted = patch.recurrence === undefined ? rule : patch.recurrence;
    const start = patch.date === undefined ? day : patch.date;
    const next: Task = {
      ...occurrence(series, day),
      ...patch,
      ...fresh(),
      date: start,
      occurrenceOf: undefined,
      recurrence:
        wanted && start
          ? {
              ...wanted,
              count: wanted.count && wanted.count === rule.count ? Math.max(1, rule.count - before) : wanted.count,
              exceptions: rule.exceptions.filter((d) => d >= day),
              done: rule.done.filter((d) => d >= day),
            }
          : null,
    };
    delete next.occurrenceOf;
    if (next.date === null) Object.assign(next, { startMin: null, endMin: null, allDay: false, endDate: null });
    await insert(next);
    await save(
      { ...series, recurrence: { ...rule, until: addDays(day, -1), count: null }, updatedAt: now() },
      `repetição encerrada antes de ${day}`,
    );
    return next;
  }

  // The whole series: a new date on this occurrence moves the start by the same number of days.
  const { date, endDate, ...rest } = patch;
  const shift: UpdateTaskInput = rest;
  if (date === null) shift.date = null;
  else if (date !== undefined) shift.date = addDays(series.date!, daysBetween(day, date));
  if (endDate !== undefined) {
    shift.endDate = endDate && addDays(shift.date ?? series.date!, daysBetween(date ?? day, endDate));
  }
  return updateRow(series, shift);
}

export async function startTask(id: string): Promise<Task> {
  const { day } = splitId(id);
  // Starting one day of a series gives that day a life of its own.
  const task = day ? await updateTask(id, { pinned: (await getTask(id)).pinned }, "one") : await getRow(id);
  const db = await getDb();
  const startedAt = now();
  const [started] = await db
    .update(tasks)
    .set({ startedAt, updatedAt: startedAt })
    .where(and(eq(tasks.id, task.id), eq(tasks.status, "pending"), isNull(tasks.trashedAt)))
    .returning();
  if (!started) throw new UserError("Só dá para começar uma tarefa pendente", 409);
  await log(task.id, "iniciada");
  return started;
}

export async function stopTask(id: string) {
  const row = await getRow(id);
  return save({ ...row, startedAt: null, updatedAt: now() }, "pausada");
}

/** Deleting moves to the trash; `permanent` erases. */
export async function deleteTask(id: string, { scope = "one" as Scope, permanent = false } = {}) {
  const { base, day } = splitId(id);
  const row = await getRow(base);

  if (day) {
    await getTask(id);
    const rule = row.recurrence!;
    if (scope === "one") {
      await save({ ...row, recurrence: { ...rule, exceptions: [...rule.exceptions, day] } }, `dia ${day} excluído`);
      return;
    }
    if (scope === "following" && day > row.date!) {
      await save({ ...row, recurrence: { ...rule, until: addDays(day, -1), count: null } }, `repetição encerrada antes de ${day}`);
      return;
    }
  }

  const db = await getDb();
  if (!permanent) {
    await save({ ...row, trashedAt: now() }, "enviada para a lixeira");
    return;
  }
  await db.batch([
    db.delete(tasks).where(eq(tasks.id, base)),
    db.delete(history).where(eq(history.taskId, base)),
    db.update(tasks).set({ parentId: null }).where(eq(tasks.parentId, base)),
    db
      .update(tasks)
      .set({ blockedBy: sql`(select json_group_array(value) from json_each(${tasks.blockedBy}) where value <> ${base})` })
      .where(sql`exists (select 1 from json_each(${tasks.blockedBy}) where value = ${base})`),
  ]);
}

export async function restoreTask(id: string) {
  const row = await getRow(id);
  return save({ ...row, trashedAt: null, updatedAt: now() }, "restaurada");
}

const XP_PER_ANSWER = 2;

export async function getStats() {
  const db = await getDb();
  const [{ total }] = await db
    .select({ total: sql<number>`coalesce(sum(${completions.xp}), 0)` })
    .from(completions);
  const days = await db.selectDistinct({ date: completions.date }).from(completions);
  // Organizing people counts too: pairs answered in the connection game.
  const [{ answers }] = await db
    .select({ answers: sql<number>`count(*)` })
    .from(connectionAnswers)
    .where(ne(connectionAnswers.answer, "skip"));
  return {
    ...levelFor(total + XP_PER_ANSWER * answers),
    streak: streak(
      days.map((d) => d.date),
      zonedNow(TIME_ZONE).date,
    ),
  };
}

export async function getDay(date?: string) {
  const today = zonedNow(TIME_ZONE);
  const day = date ?? today.date;
  const all = viewTasks(await listTasks(), day, day);
  const fixed = all.filter((t) => coversDay(t, day)).sort((a, b) => (a.startMin ?? -1) - (b.startMin ?? -1));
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
