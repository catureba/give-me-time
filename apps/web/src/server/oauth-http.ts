import "server-only";
import { OAuthError } from "./oauth";

/** JSON responses in the shape OAuth clients expect, errors included. */
export async function oauthResponse(work: () => Promise<unknown>, status = 200) {
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json(await work(), { status, headers });
  } catch (error) {
    if (error instanceof OAuthError) {
      return Response.json({ error: error.code, error_description: error.message }, { status: 400, headers });
    }
    console.error(error);
    return Response.json({ error: "server_error" }, { status: 500, headers });
  }
}
