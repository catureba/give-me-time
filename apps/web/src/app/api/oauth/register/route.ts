import { registerClient } from "@/server/oauth";
import { oauthResponse } from "@/server/oauth-http";

export const POST = (request: Request) =>
  oauthResponse(async () => registerClient(await request.json().catch(() => null)), 201);
