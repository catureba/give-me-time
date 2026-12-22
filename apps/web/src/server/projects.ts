import "server-only";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { COLORS } from "@gmt/core";
import { getDb } from "./db";
import { UserError } from "./errors";
import { projects, tasks } from "./schema";

const fields = z.object({
  name: z.string().trim().min(1, "Nome obrigatório").max(60),
  color: z.enum(COLORS).nullable(),
});

export async function listProjects() {
  const db = await getDb();
  return db.select().from(projects).orderBy(projects.name);
}

export async function createProject(input: unknown) {
  const data = fields.partial({ color: true }).parse(input);
  const project = { id: randomUUID(), name: data.name, color: data.color ?? null, createdAt: new Date().toISOString() };
  const db = await getDb();
  await db.insert(projects).values(project);
  return project;
}

export async function updateProject(id: string, input: unknown) {
  const patch = fields.partial().parse(input);
  const db = await getDb();
  const [project] = await db.update(projects).set(patch).where(eq(projects.id, id)).returning();
  if (!project) throw new UserError("Projeto não encontrado", 404);
  return project;
}

/** The tasks stay; they just leave the project. */
export async function deleteProject(id: string) {
  const db = await getDb();
  await db.batch([
    db.update(tasks).set({ projectId: null }).where(eq(tasks.projectId, id)),
    db.delete(projects).where(eq(projects.id, id)),
  ]);
}
