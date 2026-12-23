import { z } from "zod";
import { api } from "@/server/guard";
import { addToCircle } from "@/server/people";

const body = z.object({ circle: z.string(), personIds: z.array(z.string()).min(1).max(500) });

export const POST = api(async (request) => {
  const { circle, personIds } = body.parse(await request.json());
  return addToCircle(circle, personIds);
});
