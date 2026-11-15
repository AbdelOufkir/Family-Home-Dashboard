import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt, lt, ne } from "drizzle-orm";
import { db, classroomConnections, classroomOAuthStates, members, households } from "@workspace/db";
import { z } from "zod";
import { sealGoogleData, openGoogleData, googleConfigured } from "./google-auth";
import { inputError, listHouseholdPlugins } from "./plugins";

export const CLASSROOM_SCOPES = [
  "openid", "email", "https://www.googleapis.com/auth/classroom.courses.readonly",
  "https://www.googleapis.com/auth/classroom.coursework.me.readonly",
];
export const classroomFailure = (message: string, reason: string, status = 400) =>
  Object.assign(inputError(message, status), { classroomReason: reason });
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const context = (householdId: string, memberId: number) => `classroom:${householdId}:${memberId}`;
const tokenSchema = z.object({
  access_token: z.string().min(1), refresh_token: z.string().min(1), expiresAt: z.number(),
});
const tokenReply = z.object({
  access_token: z.string().min(1), refresh_token: z.string().optional(),
  expires_in: z.number(), scope: z.string().optional(),
});
export function classroomCallbackUri() {
  if (!googleConfigured()) return "";
  try {
    const url = new URL(process.env.GOOGLE_REDIRECT_URI!);
    if (url.protocol !== "https:" || !url.pathname.endsWith("/google/callback")) return "";
    url.pathname = url.pathname.replace(/\/google\/callback$/, "/classroom/callback");
    url.search = ""; url.hash = "";
    return url.toString();
  } catch { return ""; }
}
export async function classroomEnabled(householdId: string) {
  const plugins = await listHouseholdPlugins(householdId);
  return ["google-classroom", "schoolwork"].every(id => plugins.some(p => p.id === id && p.enabled));
}
export async function requireClassroomMember(householdId: string, memberId: number) {
  const [member] = await db.select().from(members).where(and(eq(members.householdId, householdId), eq(members.id, memberId)));
  if (!member) throw inputError("Family member not found.", 404);
  return member;
}
export async function requireClassroom(householdId: string) {
  if (!await classroomEnabled(householdId)) {
    throw classroomFailure("Enable Schoolwork and Google Classroom in Settings first.", "plugin_disabled", 409);
  }
}
function credentials() {
  const redirect_uri = classroomCallbackUri();
  if (!redirect_uri) throw inputError("The administrator must configure Google OAuth before Classroom can connect.", 503);
  return { client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri };
}
async function exchange(body: Record<string, string>) {
  const result = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body), signal: AbortSignal.timeout(15000),
  });
  if (!result.ok) throw classroomFailure("Classroom authorization failed or expired. Reconnect this child's school account.", "permissions", 502);
  return tokenReply.parse(await result.json());
}
export async function beginClassroomConsent(householdId: string, memberId: number) {
  await requireClassroomMember(householdId, memberId);
  await requireClassroom(householdId);
  const c = credentials();
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  await db.delete(classroomOAuthStates).where(lt(classroomOAuthStates.expiresAt, new Date()));
  await db.insert(classroomOAuthStates).values({
    hash: hash(state), householdId, memberId,
    encryptedVerifier: sealGoogleData(verifier, context(householdId, memberId)),
    expiresAt: new Date(Date.now() + 600000),
  });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: c.client_id, redirect_uri: c.redirect_uri, response_type: "code",
    scope: CLASSROOM_SCOPES.join(" "), state, access_type: "offline",
    prompt: "select_account consent", code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  }).toString();
  return url.toString();
}
export async function finishClassroomConsent(householdId: string, state: string, code: string) {
  const [pending] = await db.delete(classroomOAuthStates).where(and(
    eq(classroomOAuthStates.hash, hash(state)), eq(classroomOAuthStates.householdId, householdId),
    gt(classroomOAuthStates.expiresAt, new Date()),
  )).returning();
  if (!pending) throw classroomFailure("This connection link expired or belongs to another household.", "expired");
  await requireClassroomMember(householdId, pending.memberId);
  await requireClassroom(householdId);
  const verifier = z.string().parse(openGoogleData(pending.encryptedVerifier, context(householdId, pending.memberId)));
  const tokens = await exchange({ ...credentials(), code, code_verifier: verifier, grant_type: "authorization_code" });
  const scopes = (tokens.scope ?? "").split(" ");
  if (!tokens.refresh_token || !CLASSROOM_SCOPES.filter(s => s.startsWith("https:")).every(s => scopes.includes(s))) {
    throw classroomFailure("Approve both courses and coursework read access for this child's school account.", "permissions");
  }
  const response = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` }, signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw classroomFailure("Could not identify the authorizing account.", "unavailable", 502);
  const account = z.object({ sub: z.string(), email: z.string().email(), email_verified: z.boolean() }).parse(await response.json());
  if (!account.email_verified) throw classroomFailure("Use a verified school Google account.", "permissions");
  await db.transaction(async tx => {
    await tx.select().from(households).where(eq(households.id, householdId)).for("update");
    await requireClassroom(householdId);
    const [member] = await tx.select().from(members).where(and(eq(members.householdId, householdId), eq(members.id, pending.memberId))).for("update");
    if (!member) throw classroomFailure("The selected child no longer exists.", "expired");
    const [other] = await tx.select().from(classroomConnections).where(and(
      eq(classroomConnections.householdId, householdId), eq(classroomConnections.accountId, account.sub),
      ne(classroomConnections.memberId, pending.memberId),
    ));
    if (other) throw classroomFailure("That Google account is already linked to another child in this household.", "account_in_use");
    const values = {
      id: randomUUID(), householdId, memberId: pending.memberId, accountId: account.sub, accountLabel: account.email,
      encryptedTokens: sealGoogleData({
        access_token: tokens.access_token, refresh_token: tokens.refresh_token!,
        expiresAt: Date.now() + tokens.expires_in * 1000,
      }, context(householdId, pending.memberId)),
      revision: randomUUID(), lastError: null, lastSyncedAt: null, leaseUntil: null,
    };
    const { id: _id, ...updates } = values;
    await tx.insert(classroomConnections).values(values).onConflictDoUpdate({
      target: [classroomConnections.householdId, classroomConnections.memberId], set: updates,
    });
  });
}
export async function classroomAccess(householdId: string, memberId: number) {
  const [row] = await db.select().from(classroomConnections).where(and(
    eq(classroomConnections.householdId, householdId), eq(classroomConnections.memberId, memberId),
  ));
  if (!row) throw inputError("Connect this child's school account first.", 409);
  let tokens = tokenSchema.parse(openGoogleData(row.encryptedTokens, context(householdId, memberId)));
  if (tokens.expiresAt <= Date.now() + 60000) {
    const c = credentials();
    const result = await exchange({
      client_id: c.client_id, client_secret: c.client_secret,
      refresh_token: tokens.refresh_token, grant_type: "refresh_token",
    });
    tokens = { access_token: result.access_token, refresh_token: result.refresh_token ?? tokens.refresh_token,
      expiresAt: Date.now() + result.expires_in * 1000 };
    await db.update(classroomConnections).set({ encryptedTokens: sealGoogleData(tokens, context(householdId, memberId)) })
      .where(and(eq(classroomConnections.id, row.id), eq(classroomConnections.revision, row.revision)));
  }
  return { row, token: tokens.access_token };
}
