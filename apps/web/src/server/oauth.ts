import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, gt, lt, notInArray } from "drizzle-orm";
import { z } from "zod";
import { secret, sha256 } from "./crypto";
import { getDb } from "./db";
import { oauthClients, oauthCodes, oauthGrants } from "./schema";

const CODE_TTL = 5 * 60;
const ACCESS_TTL = 60 * 60;
const REFRESH_TTL = 60 * 24 * 60 * 60;
const MAX_CLIENTS = 200;

/** Where an authorization code may be sent: Claude, ChatGPT or a program on this computer. */
const TRUSTED_HOSTS = ["claude.ai", "claude.com", "chatgpt.com"];
const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];

export function isAllowedRedirect(value: string) {
  const url = URL.parse(value);
  if (!url || url.hash || url.username || url.password) return false;
  if (LOOPBACK.includes(url.hostname)) return ["http:", "https:"].includes(url.protocol);
  return url.protocol === "https:" && url.port === "" && TRUSTED_HOSTS.includes(url.hostname);
}

export class OAuthError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const inSeconds = (s: number) => new Date(Date.now() + s * 1000).toISOString();

const registration = z.object({
  client_name: z.string().trim().max(100).optional(),
  redirect_uris: z.array(z.string().max(500)).min(1).max(10),
});

/** Dynamic Client Registration (RFC 7591) for public clients. */
export async function registerClient(body: unknown) {
  const parsed = registration.safeParse(body);
  if (!parsed.success) throw new OAuthError("invalid_client_metadata", "Cadastro inválido");
  const { client_name, redirect_uris } = parsed.data;
  if (!redirect_uris.every(isAllowedRedirect)) {
    throw new OAuthError("invalid_redirect_uri", "Só aceito Claude, ChatGPT ou um programa local");
  }

  const db = await getDb();
  // Registration is open, so forget old clients that never got authorized.
  await db.delete(oauthClients).where(
    and(
      lt(oauthClients.createdAt, inSeconds(-24 * 60 * 60)),
      notInArray(oauthClients.id, db.select({ id: oauthGrants.clientId }).from(oauthGrants)),
    ),
  );
  if ((await db.$count(oauthClients)) >= MAX_CLIENTS) {
    throw new OAuthError("temporarily_unavailable", "Muitos cadastros. Tente amanhã.");
  }

  const client = {
    id: randomUUID(),
    name: client_name || "Cliente MCP",
    redirectUris: redirect_uris,
    createdAt: new Date().toISOString(),
  };
  await db.insert(oauthClients).values(client);
  return {
    client_id: client.id,
    client_name: client.name,
    redirect_uris,
    token_endpoint_auth_method: "none",
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
  };
}

export type AuthorizeParams = Record<string, string | string[] | undefined>;

export interface AuthorizeRequest {
  clientId: string;
  clientName: string;
  redirectUri: string;
  challenge: string;
  state: string | null;
}

/** Validates an authorization request. Never redirect anywhere before this succeeds. */
export async function readAuthorizeRequest(params: AuthorizeParams): Promise<AuthorizeRequest> {
  const get = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : null);
  const db = await getDb();
  const [client] = await db.select().from(oauthClients).where(eq(oauthClients.id, get("client_id") ?? ""));
  const redirectUri = get("redirect_uri");
  if (!client) throw new OAuthError("invalid_client", "Aplicativo não cadastrado. Refaça a conexão.");
  if (!redirectUri || !client.redirectUris.includes(redirectUri) || !isAllowedRedirect(redirectUri)) {
    throw new OAuthError("invalid_request", "Endereço de retorno não confere");
  }
  const challenge = get("code_challenge");
  if (get("response_type") !== "code" || get("code_challenge_method") !== "S256" || !challenge) {
    throw new OAuthError("invalid_request", "O aplicativo precisa usar código de autorização com PKCE (S256)");
  }
  return { clientId: client.id, clientName: client.name, redirectUri, challenge, state: get("state") };
}

export async function issueCode(request: AuthorizeRequest) {
  const code = secret("gmtc");
  const db = await getDb();
  await db.delete(oauthCodes).where(lt(oauthCodes.expiresAt, new Date().toISOString()));
  await db.insert(oauthCodes).values({
    hash: sha256(code),
    clientId: request.clientId,
    redirectUri: request.redirectUri,
    challenge: request.challenge,
    expiresAt: inSeconds(CODE_TTL),
  });
  return code;
}

function newTokens() {
  const access = secret("gmta");
  const refresh = secret("gmtr");
  return {
    row: {
      accessHash: sha256(access),
      accessExpiresAt: inSeconds(ACCESS_TTL),
      refreshHash: sha256(refresh),
      refreshExpiresAt: inSeconds(REFRESH_TTL),
    },
    response: { access_token: access, refresh_token: refresh, token_type: "Bearer", expires_in: ACCESS_TTL },
  };
}

export async function exchangeToken(form: URLSearchParams) {
  const db = await getDb();
  const clientId = form.get("client_id") ?? "";
  const tokens = newTokens();

  if (form.get("grant_type") === "authorization_code") {
    // Deleting while reading makes each code usable once, even under concurrency.
    const [code] = await db
      .delete(oauthCodes)
      .where(eq(oauthCodes.hash, sha256(form.get("code") ?? "")))
      .returning();
    const verifier = form.get("code_verifier") ?? "";
    if (
      !code ||
      code.expiresAt < new Date().toISOString() ||
      code.clientId !== clientId ||
      code.redirectUri !== form.get("redirect_uri") ||
      sha256(verifier, "base64url") !== code.challenge
    ) {
      throw new OAuthError("invalid_grant", "Código inválido ou expirado");
    }
    const [client] = await db.select().from(oauthClients).where(eq(oauthClients.id, clientId));
    if (!client) throw new OAuthError("invalid_client", "Aplicativo não cadastrado");
    await db.insert(oauthGrants).values({
      id: randomUUID(),
      clientId,
      name: client.name,
      createdAt: new Date().toISOString(),
      // Full access from the start; the user can turn people off under Conectar IA.
      people: true,
      ...tokens.row,
    });
    return tokens.response;
  }

  if (form.get("grant_type") === "refresh_token") {
    // Rotation: the old refresh token stops working as soon as it is used.
    const rows = await db
      .update(oauthGrants)
      .set(tokens.row)
      .where(
        and(
          eq(oauthGrants.refreshHash, sha256(form.get("refresh_token") ?? "")),
          eq(oauthGrants.clientId, clientId),
          gt(oauthGrants.refreshExpiresAt, new Date().toISOString()),
        ),
      )
      .returning({ id: oauthGrants.id });
    if (rows.length !== 1) throw new OAuthError("invalid_grant", "Conexão expirada ou revogada");
    return tokens.response;
  }

  throw new OAuthError("unsupported_grant_type", "grant_type não suportado");
}

export async function verifyAccessToken(token: string) {
  const db = await getDb();
  const now = new Date().toISOString();
  const rows = await db
    .update(oauthGrants)
    .set({ lastUsedAt: now })
    .where(and(eq(oauthGrants.accessHash, sha256(token)), gt(oauthGrants.accessExpiresAt, now)))
    .returning({ people: oauthGrants.people });
  return rows[0] ?? null;
}

export async function setGrantPeople(id: string, people: boolean) {
  const db = await getDb();
  await db.update(oauthGrants).set({ people }).where(eq(oauthGrants.id, id));
}

export async function listGrants() {
  const db = await getDb();
  return db
    .select({
      id: oauthGrants.id,
      name: oauthGrants.name,
      createdAt: oauthGrants.createdAt,
      lastUsedAt: oauthGrants.lastUsedAt,
      people: oauthGrants.people,
    })
    .from(oauthGrants)
    .orderBy(desc(oauthGrants.createdAt));
}

export async function revokeGrant(id: string) {
  const db = await getDb();
  await db.delete(oauthGrants).where(eq(oauthGrants.id, id));
}
