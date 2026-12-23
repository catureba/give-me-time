import { SCOPES, exchangeCode } from "@/server/google";
import { connect } from "@/server/google-sync";
import { isSignedIn } from "@/server/guard";
import { publicUrl } from "@/server/url";

export async function GET(request: Request) {
  const base = publicUrl(request.headers);
  if (!(await isSignedIn())) return Response.redirect(`${base}/login`);
  const params = new URL(request.url).searchParams;
  const state = /(?:^|;\s*)gmt_google=([^;]+)/.exec(request.headers.get("cookie") ?? "")?.[1];
  const code = params.get("code");
  let result = "erro=acesso";
  if (state && state === params.get("state") && code) {
    try {
      const tokens = await exchangeCode(code, `${base}/api/google/callback`);
      // The consent screen lets each permission be unticked.
      if (tokens.refresh_token && SCOPES.every((s) => tokens.scope?.split(" ").includes(s))) {
        await connect(tokens.refresh_token, tokens.access_token);
        result = "conectado=1";
      } else result = "erro=permissao";
    } catch (error) {
      console.error(error);
    }
  }
  return new Response(null, {
    status: 302,
    headers: { Location: `${base}/sync?${result}`, "Set-Cookie": "gmt_google=; Path=/api/google; Max-Age=0" },
  });
}
