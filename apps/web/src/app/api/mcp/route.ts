import { createMcpHandler } from "@modelcontextprotocol/server";
import { buildServer } from "@/server/mcp";
import { verifyToken } from "@/server/tokens";

const handler = createMcpHandler(() => buildServer());

// Only a personal token opens this door: the browser session and AUTH_DISABLED do not apply.
async function serve(request: Request) {
  const [scheme, token] = (request.headers.get("authorization") ?? "").split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token || !(await verifyToken(token))) {
    return Response.json({ error: "Token ausente ou revogado" }, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  }
  return handler.fetch(request);
}

export { serve as GET, serve as POST, serve as DELETE };
