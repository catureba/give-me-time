import "server-only";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "./auth";
import { allowedEmails, authDisabled } from "./config";
import { UserError } from "./tasks";

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export async function isSignedIn() {
  if (authDisabled()) return LOCAL_HOST.test((await headers()).get("host") ?? "");
  const email = (await auth())?.user?.email?.toLowerCase();
  return !!email && allowedEmails().includes(email);
}

/** Wraps a browser-facing API handler: session, same-origin writes and error mapping. */
export function api<C>(handler: (request: Request, context: C) => Promise<unknown>) {
  return async (request: Request, context: C) => {
    try {
      if (!(await isSignedIn())) throw new UserError("Faça login", 401);

      const origin = request.headers.get("origin");
      if (request.method !== "GET" && origin) {
        if (URL.parse(origin)?.host !== request.headers.get("host")) {
          throw new UserError("Origem não permitida", 403);
        }
      }

      const result = await handler(request, context);
      return result instanceof Response ? result : Response.json(result ?? { ok: true });
    } catch (error) {
      if (error instanceof UserError) {
        return Response.json({ error: error.message }, { status: error.status });
      }
      if (error instanceof z.ZodError) {
        return Response.json({ error: error.issues.map((i) => i.message).join("; ") }, { status: 400 });
      }
      if (error instanceof SyntaxError) {
        return Response.json({ error: "JSON inválido" }, { status: 400 });
      }
      console.error(error);
      return Response.json({ error: "Erro interno" }, { status: 500 });
    }
  };
}
