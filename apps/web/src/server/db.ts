import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as schema from "./schema";

export const DATA_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), "data");

async function open() {
  mkdirSync(DATA_DIR, { recursive: true });
  const url = process.env.DATABASE_URL || `file:${path.join(DATA_DIR, "gmt.db")}`;
  const db = drizzle(createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN }), { schema });
  await migrate(db, { migrationsFolder: path.join(/* turbopackIgnore: true */ process.cwd(), "drizzle") });
  return db;
}

const globals = globalThis as { gmtDb?: Promise<LibSQLDatabase<typeof schema>> };

export function getDb() {
  globals.gmtDb ??= open().catch((error) => {
    globals.gmtDb = undefined;
    throw error;
  });
  return globals.gmtDb;
}
