import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";

export const dynamic = "force-dynamic";

/** Used by Docker: a release is only healthy once the database opens and migrates. */
export async function GET() {
  try {
    await (await getDb()).run(sql`select 1`);
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
