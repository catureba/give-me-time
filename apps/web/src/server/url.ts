import "server-only";

/**
 * The address people and AI clients reach the app at. In production it comes from
 * AUTH_URL, never from request headers, which a caller could forge.
 */
export function publicUrl(headers: Headers) {
  if (process.env.AUTH_URL) return new URL(process.env.AUTH_URL).origin;
  return `${headers.get("x-forwarded-proto") ?? "http"}://${headers.get("host")}`;
}

export const mcpUrl = (base: string) => `${base}/api/mcp`;
