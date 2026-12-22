import { exchangeToken } from "@/server/oauth";
import { oauthResponse } from "@/server/oauth-http";

export const POST = (request: Request) =>
  oauthResponse(async () => exchangeToken(new URLSearchParams(await request.text())));
