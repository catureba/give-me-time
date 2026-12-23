import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { UserError } from "./errors";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/calendar/v3";

export const SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
];

export const googleConfigured = () =>
  !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET && process.env.AUTH_SECRET);

function key() {
  if (!process.env.AUTH_SECRET) throw new UserError("Defina AUTH_SECRET para conectar o Google");
  return createHash("sha256").update(`google-token:${process.env.AUTH_SECRET}`).digest();
}

/** The refresh token is the key to the user's calendar: it is never stored in the clear. */
export function encrypt(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

export function decrypt(value: string) {
  const raw = Buffer.from(value, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

export function consentUrl(state: string, redirectUri: string) {
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: process.env.AUTH_GOOGLE_ID!,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES.join(" "),
    // Both are needed to get a refresh token, also when reconnecting.
    access_type: "offline",
    prompt: "consent",
    state,
  }).toString();
  return url.toString();
}

async function token(params: Record<string, string>) {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      client_id: process.env.AUTH_GOOGLE_ID!,
      client_secret: process.env.AUTH_GOOGLE_SECRET!,
      ...params,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new UserError(
      data.error === "invalid_grant"
        ? "O Google encerrou o acesso. Conecte a conta de novo."
        : "O Google recusou o acesso",
      502,
    );
  }
  return data as { access_token: string; refresh_token?: string; scope?: string };
}

export const exchangeCode = (code: string, redirectUri: string) =>
  token({ grant_type: "authorization_code", code, redirect_uri: redirectUri });

export const accessToken = async (refreshToken: string) =>
  (await token({ grant_type: "refresh_token", refresh_token: refreshToken })).access_token;

export const revoke = (refreshToken: string) =>
  fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    body: new URLSearchParams({ token: refreshToken }),
    signal: AbortSignal.timeout(10_000),
  });

export class GoogleError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function calendarApi<T>(access: string, method: string, path: string, body?: unknown): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${access}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    if (response.ok) return (response.status === 204 ? null : await response.json()) as T;
    const data = await response.json().catch(() => null);
    const message: string = data?.error?.message ?? `Erro ${response.status}`;
    const busy = response.status === 429 || response.status >= 500 || /rate limit/i.test(message);
    if (!busy || attempt === 3) throw new GoogleError(response.status, message);
    await wait(500 * 2 ** attempt);
  }
}

export interface Calendar {
  id: string;
  summary: string;
  primary?: boolean;
}

/** Calendars the user can write to. */
export async function listCalendars(access: string) {
  const data = await calendarApi<{ items: (Calendar & { summaryOverride?: string })[] }>(
    access,
    "GET",
    "/users/me/calendarList?minAccessRole=writer&maxResults=250",
  );
  return data.items.map((c) => ({ id: c.id, summary: c.summaryOverride ?? c.summary, primary: c.primary }));
}
