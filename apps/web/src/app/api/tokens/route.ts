import { z } from "zod";
import { api } from "@/server/guard";
import { createToken, listTokens } from "@/server/tokens";

const body = z.object({ name: z.string().trim().min(1, "Dê um nome ao token").max(60) });

export const GET = api(() => listTokens());
export const POST = api(async (request) => ({
  token: await createToken(body.parse(await request.json()).name),
}));
