import { mcpUrl, publicUrl } from "@/server/url";

// RFC 9728: tells an AI client which authorization server protects the MCP endpoint.
export function GET(request: Request) {
  const base = publicUrl(request.headers);
  return Response.json(
    { resource: mcpUrl(base), authorization_servers: [base], bearer_methods_supported: ["header"] },
    { headers: { "Access-Control-Allow-Origin": "*" } },
  );
}
