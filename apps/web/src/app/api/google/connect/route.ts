import { randomBytes } from "node:crypto";
import { consentUrl, googleConfigured } from "@/server/google";
import { isSignedIn } from "@/server/guard";
import { publicUrl } from "@/server/url";

export async function GET(request: Request) {
  const base = publicUrl(request.headers);
  if (!(await isSignedIn())) return Response.redirect(`${base}/login`);
  if (!googleConfigured()) return Response.redirect(`${base}/sync?erro=config`);
  // Ties the answer from Google to this browser.
  const state = randomBytes(24).toString("base64url");
  const secure = base.startsWith("https:") ? "; Secure" : "";
  return new Response(null, {
    status: 302,
    headers: {
      Location: consentUrl(state, `${base}/api/google/callback`),
      "Set-Cookie": `gmt_google=${state}; HttpOnly; SameSite=Lax; Path=/api/google; Max-Age=600${secure}`,
    },
  });
}
