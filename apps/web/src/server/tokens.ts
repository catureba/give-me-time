import "server-only";
import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { secret, sha256 } from "./crypto";
import { getDb } from "./db";
import { apiTokens } from "./schema";

export async function createToken(name: string) {
  const token = secret("gmt");
  const db = await getDb();
  await db.insert(apiTokens).values({
    id: randomUUID(),
    name,
    hash: sha256(token),
    createdAt: new Date().toISOString(),
    people: true,
  });
  return token;
}

export async function listTokens() {
  const db = await getDb();
  return db
    .select({
      id: apiTokens.id,
      name: apiTokens.name,
      createdAt: apiTokens.createdAt,
      lastUsedAt: apiTokens.lastUsedAt,
      people: apiTokens.people,
    })
    .from(apiTokens)
    .orderBy(desc(apiTokens.createdAt));
}

export async function revokeToken(id: string) {
  const db = await getDb();
  await db.delete(apiTokens).where(eq(apiTokens.id, id));
}

export async function setTokenPeople(id: string, people: boolean) {
  const db = await getDb();
  await db.update(apiTokens).set({ people }).where(eq(apiTokens.id, id));
}

/** What a token may do, or null when it is not valid. */
export async function verifyToken(token: string) {
  const db = await getDb();
  const rows = await db
    .update(apiTokens)
    .set({ lastUsedAt: new Date().toISOString() })
    .where(eq(apiTokens.hash, sha256(token)))
    .returning({ people: apiTokens.people });
  return rows[0] ?? null;
}
