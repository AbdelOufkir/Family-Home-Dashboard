import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, classroomConnections, classroomOAuthStates, households } from "@workspace/db";
import * as s from "@workspace/api-zod";
import { beginClassroomConsent, finishClassroomConsent, classroomCallbackUri, classroomEnabled, requireClassroomMember } from "../lib/classroom-auth";
import { syncClassroomHomework } from "../lib/classroom-sync";
import { inputError } from "../lib/plugins";

const router: IRouter = Router();
router.get("/integrations/classroom", async (req, res): Promise<void> => {
  const rows = await db.select({
    memberId: classroomConnections.memberId, accountLabel: classroomConnections.accountLabel,
    lastSyncedAt: classroomConnections.lastSyncedAt, lastError: classroomConnections.lastError,
  }).from(classroomConnections).where(eq(classroomConnections.householdId, req.householdId));
  res.json(s.GetClassroomResponse.parse({
    configured: Boolean(classroomCallbackUri()), enabled: await classroomEnabled(req.householdId),
    callbackUri: classroomCallbackUri(),
    connections: rows.map(row => ({ ...row, status: row.lastError ? "error" : "connected",
      lastSyncedAt: row.lastSyncedAt?.toISOString() ?? null })),
  }));
});
router.post("/integrations/classroom/connect", async (req, res): Promise<void> => {
  const p = s.ConnectClassroomBody.safeParse(req.body);
  if (!p.success) throw inputError("Choose a family member.");
  res.json(s.ConnectClassroomResponse.parse({
    authorizationUrl: await beginClassroomConsent(req.householdId, p.data.memberId),
  }));
});
router.get("/integrations/classroom/callback", async (req, res): Promise<void> => {
  if (req.isDemo) {
    res.status(401).send("Sign in to the same Sakina household account before completing Classroom authorization.");
    return;
  }
  const { code, state, error } = req.query;
  if (error || typeof code !== "string" || code.length > 5000 ||
      typeof state !== "string" || state.length > 200) {
    res.redirect("/settings?classroom=error&classroomReason=permissions"); return;
  }
  try {
    await finishClassroomConsent(req.householdId, state, code);
    res.redirect("/settings?classroom=connected");
  } catch (error) {
    const reason = error && typeof error === "object" && "classroomReason" in error &&
      ["expired", "permissions", "account_in_use", "plugin_disabled"].includes(String(error.classroomReason))
      ? String(error.classroomReason) : "unavailable";
    req.log.warn({ reason }, "Classroom authorization did not complete");
    res.redirect(`/settings?classroom=error&classroomReason=${reason}`);
  }
});
router.post("/integrations/classroom/:memberId/sync", async (req, res): Promise<void> => {
  const p = s.SyncClassroomParams.safeParse(req.params);
  if (!p.success) throw inputError("Choose a valid family member.");
  res.json(s.SyncClassroomResponse.parse(await syncClassroomHomework(req.householdId, p.data.memberId)));
});
router.delete("/integrations/classroom/:memberId", async (req, res): Promise<void> => {
  const p = s.DisconnectClassroomParams.safeParse(req.params);
  if (!p.success) throw inputError("Choose a valid family member.");
  await requireClassroomMember(req.householdId, p.data.memberId);
  await db.transaction(async tx => {
    await tx.select().from(households).where(eq(households.id, req.householdId)).for("update");
    await tx.delete(classroomConnections).where(and(
      eq(classroomConnections.householdId, req.householdId), eq(classroomConnections.memberId, p.data.memberId),
    ));
    await tx.delete(classroomOAuthStates).where(and(
      eq(classroomOAuthStates.householdId, req.householdId), eq(classroomOAuthStates.memberId, p.data.memberId),
    ));
  });
  // No account-wide revocation: that could revoke this account's separate Gmail/Calendar connection.
  res.sendStatus(204);
});
export default router;
