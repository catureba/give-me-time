import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { apiTokens } from "./schema";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createToken(name: string) {
  const token = `gmt_${randomBytes(32).toString("base64url")}`;
  const db = await getDb();
  await db.insert(apiTokens).values({
    id: randomUUID(),
    name,
    hash: hashToken(token),
    createdAt: new Date().toISOString(),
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
    })
    .from(apiTokens)
    .orderBy(desc(apiTokens.createdAt));
}

export async function revokeToken(id: string) {
  const db = await getDb();
  await db.delete(apiTokens).where(eq(apiTokens.id, id));
}

export async function verifyToken(token: string) {
  const db = await getDb();
  const rows = await db
    .update(apiTokens)
    .set({ lastUsedAt: new Date().toISOString() })
    .where(eq(apiTokens.hash, hashToken(token)))
    .returning({ id: apiTokens.id });
  return rows.length === 1;
}
