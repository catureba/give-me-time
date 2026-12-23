import "server-only";
import { randomUUID } from "node:crypto";
import { eq, or, and } from "drizzle-orm";
import { z } from "zod";
import {
  addDays,
  birthdaysBetween,
  createCircleSchema,
  createPersonSchema,
  updateCircleSchema,
  updatePersonSchema,
  type Person,
} from "@gmt/core";
import { getDb } from "./db";
import { UserError } from "./errors";
import { circleMembers, circles, people, relationships } from "./schema";

const now = () => new Date().toISOString();

/** Everything about people at once: a personal address book is small. */
export async function getDirectory() {
  const db = await getDb();
  const [allPeople, allCircles, members, links] = await Promise.all([
    db.select().from(people),
    db.select().from(circles),
    db.select().from(circleMembers),
    db.select().from(relationships),
  ]);
  const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, "pt-BR");
  return { people: allPeople.sort(byName), circles: allCircles.sort(byName), members, relationships: links };
}
export type Directory = Awaited<ReturnType<typeof getDirectory>>;

export async function listPeople(): Promise<Person[]> {
  const db = await getDb();
  return db.select().from(people);
}

export async function getPerson(id: string): Promise<Person> {
  const db = await getDb();
  const [person] = await db.select().from(people).where(eq(people.id, id));
  if (!person) throw new UserError("Pessoa não encontrada", 404);
  return person;
}

/** The circles of a person, replacing the current ones. */
const memberships = z.array(z.object({ circleId: z.string(), role: z.string().trim().max(60).default("") })).max(50);

async function setCircles(personId: string, input: unknown) {
  const list = memberships.parse(input);
  const db = await getDb();
  const known = new Set((await db.select({ id: circles.id }).from(circles)).map((c) => c.id));
  if (list.some((m) => !known.has(m.circleId))) throw new UserError("Círculo não encontrado");
  const unique = [...new Map(list.map((m) => [m.circleId, m])).values()];
  await db.delete(circleMembers).where(eq(circleMembers.personId, personId));
  if (unique.length) await db.insert(circleMembers).values(unique.map((m) => ({ ...m, personId })));
}

export async function createPerson(input: unknown): Promise<Person> {
  const { circles: wanted, ...rest } = (input ?? {}) as Record<string, unknown>;
  const data = createPersonSchema.parse(rest);
  if (wanted !== undefined) memberships.parse(wanted);
  const at = now();
  const person = { ...data, id: randomUUID(), createdAt: at, updatedAt: at };
  const db = await getDb();
  await db.insert(people).values(person);
  if (wanted !== undefined) await setCircles(person.id, wanted);
  return person;
}

export async function updatePerson(id: string, input: unknown): Promise<Person> {
  const { circles: wanted, ...rest } = (input ?? {}) as Record<string, unknown>;
  const patch = updatePersonSchema.parse(rest);
  const current = await getPerson(id);
  if (wanted !== undefined) await setCircles(id, wanted);
  const next = { ...current, ...patch, updatedAt: now() };
  const db = await getDb();
  await db.update(people).set(next).where(eq(people.id, id));
  return next;
}

export async function deletePerson(id: string) {
  await getPerson(id);
  const db = await getDb();
  await db.batch([
    db.delete(people).where(eq(people.id, id)),
    db.delete(circleMembers).where(eq(circleMembers.personId, id)),
    db.delete(relationships).where(or(eq(relationships.personId, id), eq(relationships.relatedId, id))),
  ]);
}

export async function createCircle(input: unknown) {
  const data = createCircleSchema.parse(input);
  const circle = { ...data, id: randomUUID() };
  const db = await getDb();
  await db.insert(circles).values(circle);
  return circle;
}

export async function updateCircle(id: string, input: unknown) {
  const patch = updateCircleSchema.parse(input);
  const db = await getDb();
  const [circle] = await db.update(circles).set(patch).where(eq(circles.id, id)).returning();
  if (!circle) throw new UserError("Círculo não encontrado", 404);
  return circle;
}

/** The people stay; they just leave the circle. */
export async function deleteCircle(id: string) {
  const db = await getDb();
  await db.batch([
    db.delete(circleMembers).where(eq(circleMembers.circleId, id)),
    db.delete(circles).where(eq(circles.id, id)),
  ]);
}

const relation = z.object({
  personId: z.string(),
  relatedId: z.string(),
  type: z.string().trim().min(1, "Diga qual é a relação").max(60),
});

export async function relate(input: unknown) {
  const data = relation.parse(input);
  if (data.personId === data.relatedId) throw new UserError("Escolha duas pessoas diferentes");
  await getPerson(data.personId);
  await getPerson(data.relatedId);
  const db = await getDb();
  const [same] = await db
    .select()
    .from(relationships)
    .where(
      and(
        eq(relationships.personId, data.personId),
        eq(relationships.relatedId, data.relatedId),
        eq(relationships.type, data.type),
      ),
    );
  if (same) return same;
  const row = { ...data, id: randomUUID() };
  await db.insert(relationships).values(row);
  return row;
}

export async function unrelate(id: string) {
  const db = await getDb();
  await db.delete(relationships).where(eq(relationships.id, id));
}

export async function birthdays(from: string, days: number) {
  return birthdaysBetween(await listPeople(), from, addDays(from, days - 1));
}
