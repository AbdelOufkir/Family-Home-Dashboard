import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { db, googleConnections, googleOAuthStates, homeworkInboxes } from "@workspace/db";
import { z } from "zod";
import { inputError } from "./plugins";

export const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.readonly";
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.metadata";
export const GOOGLE_SCOPES = ["openid", "email", CALENDAR_SCOPE, GMAIL_SCOPE];
export class CalendarPermissionError extends Error {}
const credentialsSchema = z.object({
  access_token: z.string().min(1), refresh_token: z.string().min(1),
  expiresAt: z.number(),
});
const tokenResponse = z.object({
  access_token: z.string().min(1), expires_in: z.number(),
  refresh_token: z.string().optional(), scope: z.string().optional(),
});
export const emptyGoogleSummary = { unreadCount: 0, messages: [] };
export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET &&
    process.env.GOOGLE_REDIRECT_URI && process.env.SESSION_SECRET);
}
export function config() {
  if (!googleConfigured()) throw inputError("An administrator must configure Google OAuth before users can connect their own accounts.", 503);
  const redirect = new URL(process.env.GOOGLE_REDIRECT_URI!);
  if (redirect.protocol !== "https:" || redirect.pathname !== "/api/integrations/google/callback") {
    throw inputError("Google's HTTPS callback URL is not configured correctly.", 503);
  }
  return { client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
    redirect_uri: redirect.toString() };
}
const key = () => createHash("sha256").update(`sakina:google:v1:${process.env.SESSION_SECRET!}`).digest();
function seal(value: unknown, householdId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(householdId));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map(b => b.toString("base64url")).join(".");
}
function open(value: string, householdId: string): unknown {
  const [iv, tag, ciphertext] = value.split(".").map(v => Buffer.from(v, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv!);
  decipher.setAAD(Buffer.from(householdId));
  decipher.setAuthTag(tag!);
  return JSON.parse(Buffer.concat([decipher.update(ciphertext!), decipher.final()]).toString("utf8"));
}
export { seal as sealGoogleData, open as openGoogleData };
export async function exchange(body: Record<string, string>) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body), signal: AbortSignal.timeout(15000),
  });
  // Never include OAuth response payloads, authorization codes or tokens in logs/errors.
  if (!response.ok) throw inputError("Google authorization could not be refreshed. Reconnect your Google account.", 502);
  return tokenResponse.parse(await response.json());
}
export const MAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
export const mailContext = (id: string) => "homework:" + id;
export async function beginGoogleConsent(householdId: string, inbox?: string) {
  if (inbox) householdId = mailContext(householdId);
  const c = config();
  const state = (inbox ? "mail." : "") + randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  await db.delete(googleOAuthStates).where(lt(googleOAuthStates.expiresAt, new Date()));
  await db.insert(googleOAuthStates).values({
    hash: createHash("sha256").update(state).digest("hex"), householdId,
    encryptedVerifier: seal(inbox ? { verifier, inbox } : verifier, householdId), expiresAt: new Date(Date.now() + 600000),
  });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: c.client_id, redirect_uri: c.redirect_uri, response_type: "code",
    ...(inbox ? { login_hint: inbox } : {}),
    scope: (inbox ? ["openid", "email", MAIL_SCOPE] : GOOGLE_SCOPES).join(" "), state, access_type: "offline", prompt: "consent",
    code_challenge_method: "S256", code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  }).toString();
  return url.toString();
}
export async function finishGoogleConsent(householdId: string, state: string, code: string) {
  const mail = state.startsWith("mail.");
  const context = mail ? mailContext(householdId) : householdId;
  const c = config();
  const [pending] = await db.delete(googleOAuthStates).where(and(
    eq(googleOAuthStates.hash, createHash("sha256").update(state).digest("hex")),
    eq(googleOAuthStates.householdId, context), gt(googleOAuthStates.expiresAt, new Date()),
  )).returning();
  if (!pending) throw inputError("This Google consent link expired or belongs to a different session.", 400);
  const payload = open(pending.encryptedVerifier, context);
  const { verifier, inbox } = mail
    ? z.object({ verifier: z.string(), inbox: z.string().email() }).parse(payload)
    : { verifier: z.string().parse(payload), inbox: undefined };
  const tokens = await exchange({ ...c, code, code_verifier: verifier, grant_type: "authorization_code" });
  const scopes = (tokens.scope ?? "").split(" ");
  if (!mail && !scopes.includes(CALENDAR_SCOPE)) {
    await revokeGoogleToken(tokens.refresh_token ?? tokens.access_token);
    throw new CalendarPermissionError("Calendar read access is required.");
  }
  if (!tokens.refresh_token) throw inputError("Google did not issue offline access. Please reconnect and approve consent.", 400);
  const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` }, signal: AbortSignal.timeout(10000),
  });
  if (!info.ok) throw inputError("Could not identify your Google account.", 502);
  const account = z.object({ sub: z.string(), email: z.string().email(), email_verified: z.boolean() }).parse(await info.json());
  if (!account.email_verified) throw inputError("Use a verified Google account.");
  if (mail) {
    if (!scopes.includes(MAIL_SCOPE) || account.email.toLowerCase() !== inbox) {
      throw inputError("Choose the dedicated inbox and approve read-only access.");
    }
    const encryptedTokens = seal({ refresh_token: tokens.refresh_token }, context);
    const values = { householdId, email: inbox, encryptedTokens, revision: randomUUID(),
      recipients: {}, processed: [], synced: null, lastError: null };
    const saved = await db.insert(homeworkInboxes).values(values).onConflictDoUpdate({
      target: homeworkInboxes.householdId, set: { encryptedTokens, revision: values.revision, lastError: null },
      setWhere: eq(homeworkInboxes.email, inbox),
    }).returning({ id: homeworkInboxes.householdId });
    if (!saved.length) throw inputError("The homework inbox changed.");
    return;
  }
  const values = {
    householdId, accountId: account.sub, accountLabel: account.email,
    encryptedTokens: seal({ access_token: tokens.access_token, refresh_token: tokens.refresh_token,
      expiresAt: Date.now() + tokens.expires_in * 1000 }, householdId),
    revision: randomUUID(), scopes, summary: emptyGoogleSummary, lastError: null, lastSyncedAt: null, leaseUntil: null,
  };
  await db.insert(googleConnections).values(values).onConflictDoUpdate({ target: googleConnections.householdId, set: values });
}
export async function getGoogleAccess(householdId: string) {
  const c = config();
  const [row] = await db.select().from(googleConnections).where(eq(googleConnections.householdId, householdId));
  if (!row) throw inputError("Connect your own Google account first.", 409);
  const tokens = credentialsSchema.parse(open(row.encryptedTokens, householdId));
  if (tokens.expiresAt > Date.now() + 60000) return { row, accessToken: tokens.access_token };
  const refreshed = await exchange({ client_id: c.client_id, client_secret: c.client_secret,
    refresh_token: tokens.refresh_token, grant_type: "refresh_token" });
  const next = { access_token: refreshed.access_token, refresh_token: refreshed.refresh_token ?? tokens.refresh_token,
    expiresAt: Date.now() + refreshed.expires_in * 1000 };
  await db.update(googleConnections).set({ encryptedTokens: seal(next, householdId) }).where(and(
    eq(googleConnections.householdId, householdId), eq(googleConnections.revision, row.revision),
  ));
  return { row, accessToken: next.access_token };
}
export async function revokeGoogleToken(token: string) {
  await fetch("https://oauth2.googleapis.com/revoke", { method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }), signal: AbortSignal.timeout(10000) });
}
export async function removeGoogleConnection(householdId: string) {
  const [row] = await db.delete(googleConnections).where(eq(googleConnections.householdId, householdId)).returning();
  await db.delete(googleOAuthStates).where(eq(googleOAuthStates.householdId, householdId));
  if (row) {
    try {
      const tokens = credentialsSchema.parse(open(row.encryptedTokens, householdId));
      await revokeGoogleToken(tokens.refresh_token);
    } catch {
      // Local credentials are already removed. Remote revocation is best-effort;
      // the UI also directs users to Google's permissions page.
    }
  }
}
