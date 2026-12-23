import { rmSync, mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { zonedNow, addDays, type GoogleEvent } from "@gmt/core";

const dir = mkdtempSync(path.join(os.tmpdir(), "gmt-sync-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
process.env.AUTH_SECRET = "test-secret-not-real";
process.env.AUTH_GOOGLE_ID = "id";
process.env.AUTH_GOOGLE_SECRET = "secret";

const { getDb } = await import("../src/server/db");
const schema = await import("../src/server/schema");
const { encrypt } = await import("../src/server/google");
const { sync } = await import("../src/server/google-sync");
const tasks = await import("../src/server/tasks");
const people = await import("../src/server/people");

/** A calendar in memory that answers like the Events API. */
const events = new Map<string, GoogleEvent & { version: number }>();
let version = 0;
let writes = 0;
const put = (event: GoogleEvent) =>
  events.set(event.id, { updated: new Date().toISOString(), ...event, version: ++version });

vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
  const url = new URL(input);
  if (url.pathname === "/token") return Response.json({ access_token: "a" });
  const id = url.pathname.split("/events/")[1];
  const body = init.body ? JSON.parse(String(init.body)) : {};
  const method = init.method ?? "GET";
  if (method === "GET") {
    const since = Number(url.searchParams.get("syncToken") ?? 0);
    return Response.json({ items: [...events.values()].filter((e) => e.version > since), nextSyncToken: String(version) });
  }
  writes++;
  if (method === "POST") {
    if (events.has(body.id)) return Response.json({ error: { message: "duplicate" } }, { status: 409 });
    put(body);
    return Response.json(body);
  }
  const current = events.get(id);
  if (!current) return Response.json({ error: { message: "not found" } }, { status: 404 });
  if (method === "DELETE") {
    put({ id, status: "cancelled" });
    return new Response(null, { status: 204 });
  }
  put({ ...current, ...body, updated: new Date().toISOString() });
  return Response.json(events.get(id));
});

const today = zonedNow("America/Sao_Paulo").date;
const tomorrow = addDays(today, 1);
const at = (date: string, time: string) => ({ dateTime: `${date}T${time}:00-03:00` });
const live = () => [...events.values()].filter((e) => e.status !== "cancelled");
const all = () => tasks.listTasks();

async function direction(value: "import" | "export" | "both") {
  const db = await getDb();
  await db.update(schema.googleSync).set({ direction: value, syncToken: null });
}

beforeEach(async () => {
  const db = await getDb();
  for (const table of [schema.tasks, schema.history, schema.people, schema.googleLinks, schema.googleSync]) await db.delete(table);
  events.clear();
  version = writes = 0;
  await db.insert(schema.googleSync).values({ id: "main", refreshToken: encrypt("r"), calendarId: "me@test", direction: "both" });
});
beforeAll(async () => void (await getDb()));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("sincronização com o Google Agenda", () => {
  it("só importa: traz o evento e não escreve nada no Google", async () => {
    await direction("import");
    put({ id: "g1", summary: "Reunião", start: at(tomorrow, "09:00"), end: at(tomorrow, "10:00") });
    await tasks.createTask({ title: "Só no app", date: tomorrow, allDay: true });
    await sync();
    expect((await all()).map((t) => [t.title, t.origin])).toEqual(expect.arrayContaining([["Reunião", "google"]]));
    expect(writes).toBe(0);
    await sync();
    expect(await all()).toHaveLength(2);
  });

  it("só exporta: envia tarefas e aniversários e ignora o que está no Google", async () => {
    await direction("export");
    put({ id: "g1", summary: "Do Google", start: at(tomorrow, "09:00"), end: at(tomorrow, "10:00") });
    await tasks.createTask({ title: "Dentista", date: tomorrow, startMin: 600, endMin: 660 });
    await tasks.createTask({ title: "Sem data" });
    await people.createPerson({ name: "Ana", birthday: { day: 3, month: 5 } });
    await sync();
    expect(await all()).toHaveLength(2);
    expect(live().map((e) => e.summary).sort()).toEqual(["Dentista", "Do Google", "🎂 Aniversário de Ana"].sort());
    const before = writes;
    await sync();
    expect(writes).toBe(before);
  });

  it("nos dois sentidos, não duplica e propaga alteração e exclusão", async () => {
    put({ id: "g1", summary: "Reunião", start: at(tomorrow, "09:00"), end: at(tomorrow, "10:00") });
    const mine = await tasks.createTask({ title: "Academia", date: tomorrow, startMin: 420, endMin: 480 });
    await sync();
    await sync();
    expect(await all()).toHaveLength(2);
    expect(live()).toHaveLength(2);

    put({ ...events.get("g1")!, summary: "Reunião nova" });
    await tasks.updateTask(mine.id, { title: "Treino" });
    await sync();
    expect((await all()).map((t) => t.title).sort()).toEqual(["Reunião nova", "Treino"]);
    expect(live().map((e) => e.summary).sort()).toEqual(["Reunião nova", "Treino"]);

    put({ id: "g1", status: "cancelled" });
    await tasks.deleteTask(mine.id);
    await sync();
    expect(await all()).toHaveLength(0);
    expect(live()).toHaveLength(0);

    await tasks.restoreTask(mine.id);
    await sync();
    expect(live().map((e) => e.summary)).toEqual(["Treino"]);
  });

  it("não corta no Google um evento que passa da meia-noite ao editar o título no app", async () => {
    const end = at(addDays(tomorrow, 1), "01:00");
    put({ id: "g1", summary: "Festa", start: at(tomorrow, "23:00"), end });
    await sync();
    const [task] = await all();
    await tasks.updateTask(task.id, { title: "Festa da Ana" });
    await sync();
    expect(events.get("g1")).toMatchObject({ summary: "Festa da Ana", end });
  });

  it("acompanha um dia cancelado e um dia alterado de uma série", async () => {
    put({ id: "s", summary: "Aula", start: at(tomorrow, "19:00"), end: at(tomorrow, "20:00"), recurrence: ["RRULE:FREQ=DAILY;COUNT=5"] });
    await sync();
    const second = addDays(tomorrow, 1);
    const third = addDays(tomorrow, 2);
    put({ id: "s_2", status: "cancelled", recurringEventId: "s", originalStartTime: at(second, "19:00") });
    put({ id: "s_3", summary: "Aula extra", recurringEventId: "s", originalStartTime: at(third, "19:00"), start: at(third, "21:00"), end: at(third, "22:00") });
    await sync();
    await sync();
    const list = await all();
    expect(list.find((t) => t.title === "Aula")!.recurrence!.exceptions.sort()).toEqual([second, third]);
    expect(list.find((t) => t.title === "Aula extra")).toMatchObject({ date: third, startMin: 1260 });
    expect(list).toHaveLength(2);
    expect(writes).toBe(0);
  });

  it("apaga o aniversário quando a pessoa sai do cadastro", async () => {
    const ana = await people.createPerson({ name: "Ana", birthday: { day: 29, month: 2, year: 2000 } });
    await sync();
    expect(live()).toHaveLength(1);
    await people.deletePerson(ana.id);
    await sync();
    expect(live()).toHaveLength(0);
  });

  it("guarda o token cifrado", async () => {
    const db = await getDb();
    const [row] = await db.select().from(schema.googleSync).where(eq(schema.googleSync.id, "main"));
    expect(row.refreshToken).not.toBe("r");
  });
});
