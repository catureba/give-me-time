import "server-only";
import { randomUUID } from "node:crypto";
import { eq, or, and } from "drizzle-orm";
import { z } from "zod";
import {
  addDays,
  birthdaysBetween,
  createCircleSchema,
  createPersonSchema,
  duplicateReason,
  pairKey,
  suggestConnections,
  updateCircleSchema,
  updatePersonSchema,
  zonedNow,
  type Person,
} from "@gmt/core";
import { TIME_ZONE } from "./config";
import { getDb } from "./db";
import { UserError } from "./errors";
import { circleMembers, circles, connectionAnswers, people, relationships } from "./schema";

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
  await forgetAnswers(id);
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

const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
const SKIP_DAYS = 30;

async function forgetAnswers(personId: string) {
  const db = await getDb();
  const rows = await db.select().from(connectionAnswers);
  for (const { pair } of rows) {
    if (pair.split("|").includes(personId)) await db.delete(connectionAnswers).where(eq(connectionAnswers.pair, pair));
  }
}

const imported = z.object({
  person: createPersonSchema,
  circles: z.array(z.object({ name: createCircleSchema.shape.name, role: z.string().trim().max(60).default("") })).max(50),
});

/**
 * Many people at once. Everything is checked before anything is written, and the
 * write is a single batch. Lines that look like someone already there (or like an
 * earlier line) are left out unless listed in `force`.
 */
export async function importPeople(lines: { person: unknown; circles: unknown }[], options: { dryRun: boolean; force?: number[] }) {
  const directory = await getDirectory();
  const circleByName = new Map(directory.circles.map((c) => [fold(c.name), c]));
  const newCircles = new Map<string, typeof circles.$inferInsert>();
  const create: (Person & { line: number })[] = [];
  const memberships: (typeof circleMembers.$inferInsert)[] = [];
  const duplicates: { line: number; name: string; reason: string; existingId?: string; existingName: string }[] = [];
  const errors: { line: number; message: string }[] = [];
  const at = now();

  lines.forEach((raw, index) => {
    const line = index + 1;
    const parsed = imported.safeParse(raw);
    if (!parsed.success) {
      errors.push({ line, message: parsed.error.issues.map((i) => i.message).join("; ") });
      return;
    }
    const { person } = parsed.data;
    if (!options.force?.includes(line)) {
      for (const other of [...directory.people, ...create]) {
        const reason = duplicateReason(person, other);
        if (!reason) continue;
        const existingId = "line" in other ? undefined : other.id;
        duplicates.push({ line, name: person.name, reason, existingId, existingName: other.name });
        return;
      }
    }
    const id = randomUUID();
    create.push({ ...person, id, line, createdAt: at, updatedAt: at });
    for (const { name, role } of parsed.data.circles) {
      const key = fold(name);
      let circle = circleByName.get(key) ?? newCircles.get(key);
      if (!circle) newCircles.set(key, (circle = { id: randomUUID(), name, color: null, description: "", places: [] }));
      if (!memberships.some((m) => m.personId === id && m.circleId === circle.id)) {
        memberships.push({ circleId: circle.id!, personId: id, role });
      }
    }
  });

  const write = !options.dryRun && errors.length === 0 && create.length > 0;
  if (write) {
    const db = await getDb();
    // One statement per row keeps each one under SQLite's parameter limit.
    const [first, ...rest] = [
      ...[...newCircles.values()].map((c) => db.insert(circles).values(c)),
      ...create.map(({ line: _, ...person }) => db.insert(people).values(person)),
      ...memberships.map((m) => db.insert(circleMembers).values(m)),
    ];
    await db.batch([first, ...rest]);
  }
  return {
    written: write,
    create: create.map(({ line, id, name }) => ({ line, id: write ? id : undefined, name })),
    newCircles: [...newCircles.values()].map((c) => c.name),
    duplicates,
    errors,
  };
}

/** Adds people to a circle, leaving their other circles as they are. */
export async function addToCircle(name: string, personIds: string[], role?: string) {
  const wanted = createCircleSchema.shape.name.parse(name);
  const newRole = z.string().trim().max(60).optional().parse(role);
  const ids = [...new Set(personIds)];
  for (const id of ids) await getPerson(id);
  const directory = await getDirectory();
  const circle = directory.circles.find((c) => fold(c.name) === fold(wanted)) ?? (await createCircle({ name: wanted }));
  const inside = new Set(directory.members.filter((m) => m.circleId === circle.id).map((m) => m.personId));
  const db = await getDb();
  for (const personId of ids) {
    const row = { circleId: circle.id, personId, role: newRole ?? "" };
    const insert = db.insert(circleMembers).values(row);
    if (newRole === undefined) await insert.onConflictDoNothing();
    else await insert.onConflictDoUpdate({ target: [circleMembers.circleId, circleMembers.personId], set: { role: newRole } });
  }
  return { circle: circle.name, added: ids.filter((id) => !inside.has(id)).length, alreadyThere: ids.filter((id) => inside.has(id)).length };
}

export async function suggestions(circleName?: string) {
  const directory = await getDirectory();
  const circle = circleName === undefined ? undefined : directory.circles.find((c) => fold(c.name) === fold(circleName));
  if (circleName !== undefined && !circle) throw new UserError("Círculo não encontrado", 404);
  const db = await getDb();
  const rows = await db.select().from(connectionAnswers);
  const skipUntil = new Date(Date.now() - SKIP_DAYS * 86_400_000).toISOString();
  const answered = new Set(rows.filter((r) => r.answer === "none" || (r.answer === "skip" && r.at > skipUntil)).map((r) => r.pair));
  return suggestConnections({ ...directory, answered, circleId: circle?.id });
}

const pair = { personId: z.string(), relatedId: z.string() };
const answers = z
  .array(
    z.discriminatedUnion("answer", [
      z.object({ ...pair, answer: z.literal("related"), type: relation.shape.type }),
      z.object({ ...pair, answer: z.enum(["none", "skip"]) }),
    ]),
  )
  .max(200);

/** What the game screen needs: the next pairs, today's count and the circles. */
export async function getGame(circleName?: string) {
  const [all, directory, db] = [await suggestions(circleName), await getDirectory(), await getDb()];
  const face = ({ id, name, nickname, photo }: Person) => ({ id, name, nickname, photo });
  const today = zonedNow(TIME_ZONE).date;
  const rows = await db.select().from(connectionAnswers);
  return {
    today: rows.filter((r) => r.answer !== "skip" && zonedNow(TIME_ZONE, new Date(r.at)).date === today).length,
    total: all.length,
    pairs: all.slice(0, 1).map((s) => ({ a: face(s.a), b: face(s.b), reasons: s.reasons })),
    people: directory.people.map(face),
    circles: directory.circles.map(({ id, name }) => ({ id, name })),
    members: directory.members,
  };
}

/** Takes back the answer to a pair, with any relationship made between the two. */
export async function undoAnswer(input: unknown) {
  const { personId, relatedId } = z.object(pair).parse(input);
  const db = await getDb();
  const key = pairKey(personId, relatedId);
  const [row] = await db.select().from(connectionAnswers).where(eq(connectionAnswers.pair, key));
  if (!row) throw new UserError("Resposta não encontrada", 404);
  if (row.answer === "related") {
    await db
      .delete(relationships)
      .where(
        or(
          and(eq(relationships.personId, personId), eq(relationships.relatedId, relatedId)),
          and(eq(relationships.personId, relatedId), eq(relationships.relatedId, personId)),
        ),
      );
  }
  await db.delete(connectionAnswers).where(eq(connectionAnswers.pair, key));
}

/** Answers to suggested pairs. All are checked before the first one is saved. */
export async function answerConnections(input: unknown) {
  const list = answers.parse(input);
  for (const item of list) {
    if (item.personId === item.relatedId) throw new UserError("Escolha duas pessoas diferentes");
    await getPerson(item.personId);
    await getPerson(item.relatedId);
  }
  const db = await getDb();
  for (const item of list) {
    const key = pairKey(item.personId, item.relatedId);
    if (item.answer === "related") {
      await relate({ personId: item.personId, relatedId: item.relatedId, type: item.type });
    }
    const row = { pair: key, answer: item.answer, at: now() };
    await db.insert(connectionAnswers).values(row).onConflictDoUpdate({ target: connectionAnswers.pair, set: row });
  }
  return list.length;
}

/**
 * Joins two records of the same person into `keepId`. Where both have a value,
 * the kept one wins and the other is reported in `discarded`.
 */
export async function mergePeople(keepId: string, removeId: string, { dryRun }: { dryRun: boolean }) {
  if (keepId === removeId) throw new UserError("Escolha duas pessoas diferentes");
  const keep = await getPerson(keepId);
  const gone = await getPerson(removeId);
  const union = (a: string[], b: string[]) => [...new Map([...a, ...b].map((v) => [fold(v), v])).values()];
  const discarded: Record<string, unknown> = {};
  const pick = <K extends "nickname" | "city" | "birthday" | "photo">(key: K): Person[K] => {
    if (keep[key] && gone[key] && JSON.stringify(keep[key]) !== JSON.stringify(gone[key])) discarded[key] = gone[key];
    return keep[key] || gone[key];
  };
  if (fold(keep.name) !== fold(gone.name)) discarded.name = gone.name;
  const merged = {
    nickname: pick("nickname"),
    city: pick("city"),
    birthday: pick("birthday"),
    photo: pick("photo"),
    photos: [...new Set([...keep.photos, ...gone.photos])],
    emails: union(keep.emails, gone.emails),
    phones: union(keep.phones, gone.phones),
    notes: [...new Set([keep.notes, gone.notes].filter(Boolean))].join("\n\n"),
  };
  // Fails here, before any write, if the two together exceed a limit.
  updatePersonSchema.parse(merged);
  const result = { person: { ...keep, ...merged }, removed: gone.name, discarded };
  if (dryRun) return result;

  const directory = await getDirectory();
  const mine = new Set(directory.members.filter((m) => m.personId === keepId).map((m) => m.circleId));
  const moved = directory.members.filter((m) => m.personId === removeId && !mine.has(m.circleId));
  const swap = (id: string) => (id === removeId ? keepId : id);
  const seen = new Set(directory.relationships.filter((r) => r.personId !== removeId && r.relatedId !== removeId).map((r) => `${r.personId}|${r.type}|${r.relatedId}`));

  await updatePerson(keepId, merged);
  const db = await getDb();
  for (const m of moved) await db.insert(circleMembers).values({ ...m, personId: keepId });
  for (const r of directory.relationships) {
    if (r.personId !== removeId && r.relatedId !== removeId) continue;
    const next = { ...r, personId: swap(r.personId), relatedId: swap(r.relatedId) };
    const key = `${next.personId}|${next.type}|${next.relatedId}`;
    if (next.personId === next.relatedId || seen.has(key)) continue;
    seen.add(key);
    await db.update(relationships).set(next).where(eq(relationships.id, r.id));
  }
  for (const row of await db.select().from(connectionAnswers)) {
    const ids = row.pair.split("|");
    if (!ids.includes(removeId)) continue;
    const [a, b] = ids.map(swap);
    if (a !== b) await db.insert(connectionAnswers).values({ ...row, pair: pairKey(a, b) }).onConflictDoNothing();
  }
  // Drops what was left behind: the record, its memberships, repeated links and old answers.
  await deletePerson(removeId);
  return result;
}
