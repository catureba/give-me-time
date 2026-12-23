import { createMcpHandler } from "@modelcontextprotocol/server";
import { buildServer } from "@/server/mcp";
import { verifyAccessToken } from "@/server/oauth";
import { verifyToken } from "@/server/tokens";
import { publicUrl } from "@/server/url";

// The handler builds a server per request, so each one gets only what its connection may do.
const handlers = {
  people: createMcpHandler(() => buildServer({ people: true })),
  tasks: createMcpHandler(() => buildServer({ people: false })),
};

// Only an OAuth access token or a personal token opens this door: the browser session
// and AUTH_DISABLED do not apply.
async function serve(request: Request) {
  const [scheme, token] = (request.headers.get("authorization") ?? "").split(" ");
  const access =
    scheme?.toLowerCase() === "bearer" && token
      ? ((await verifyAccessToken(token)) ?? (await verifyToken(token)))
      : null;
  if (!access) {
    // The metadata address is how Claude and ChatGPT discover where to sign in.
    const metadata = `${publicUrl(request.headers)}/.well-known/oauth-protected-resource/api/mcp`;
    return Response.json(
      { error: "Token ausente, expirado ou revogado" },
      { status: 401, headers: { "WWW-Authenticate": `Bearer resource_metadata="${metadata}"` } },
    );
  }
  return handlers[access.people ? "people" : "tasks"].fetch(request);
}

export { serve as GET, serve as POST, serve as DELETE };
