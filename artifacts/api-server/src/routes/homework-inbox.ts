import { Router, type IRouter } from "express";
import { randomUUID } from "node:crypto";
import { and, eq, desc } from "drizzle-orm";
import { z } from "zod";
import { db, homeworkReviews, homeworkChecks, assignments, googleConnections, googleOAuthStates, homeworkInboxes } from "@workspace/db";
import { aiSettings, type Review } from "../lib/homework-ai";
import { openGoogleData, beginGoogleConsent, mailContext, revokeGoogleToken } from "../lib/google-auth";
import { requireClassroomMember } from "../lib/classroom-auth";
import { inputError } from "../lib/plugins";
import { inboxFor, refreshToken, schoolEnabled, syncInbox } from "../lib/homework-inbox";

const router: IRouter = Router();
const email = z.string().trim().email().max(254).toLowerCase();
router.use((req, res, next) => {
  if (req.isDemo) { res.sendStatus(401); return; }
  next();
});
router.get("/", async (req, res) => {
  const row = await inboxFor(req.householdId);
  const reviews = await db.select().from(homeworkReviews).where(eq(homeworkReviews.householdId, req.householdId))
    .orderBy(desc(homeworkReviews.sent)).limit(100);
  res.json({ runs: row?.runs ?? [], ai: aiSettings(), reviews: reviews.map(r => ({
    id: r.id, memberId: r.memberId, sent: r.sent, ...openGoogleData(r.payload, r.id) as Review,
  })), enabled: await schoolEnabled(req.householdId), email: row?.email, recipients: row?.recipients ?? {},
    synced: row?.synced, lastError: row?.lastError });
});
router.post("/connect", async (req, res) => {
  const row = await inboxFor(req.householdId);
  const address = email.parse(req.body.email);
  const [calendar] = await db.select({ email: googleConnections.accountLabel }).from(googleConnections)
    .where(eq(googleConnections.householdId, req.householdId));
  if (calendar?.email.toLowerCase() === address) throw inputError("Use a separate inbox from the connected family calendar.");
  if (row && row.email !== address) throw inputError("Disconnect the current homework inbox first.");
  res.json({ url: await beginGoogleConsent(req.householdId, address) });
});
router.post("/recipient", async (req, res) => {
  const id = req.householdId;
  const { address, memberId } = z.object({ address: email, memberId: z.number().int().positive().nullable() }).parse(req.body);
  const row = await inboxFor(id);
  if (!row) throw inputError("Connect a homework inbox first.");
  const recipients = { ...row.recipients };
  if (memberId === null) delete recipients[address];
  else {
    const member = await requireClassroomMember(id, memberId);
    if (member.role !== "child" || recipients[address]) throw inputError("Choose a child and an unused school address.");
    recipients[address] = memberId;
  }
  const changed = await db.update(homeworkInboxes).set({ recipients, revision: randomUUID() })
    .where(and(eq(homeworkInboxes.householdId, id), eq(homeworkInboxes.revision, row.revision))).returning();
  if (!changed.length) throw inputError("Settings changed. Refresh and retry.", 409);
  if (memberId === null) await db.delete(homeworkReviews).where(and(eq(homeworkReviews.householdId, id),
    eq(homeworkReviews.memberId, row.recipients[address] ?? -1)));
  res.sendStatus(204);
});
router.post("/review", async (req, res) => {
  const { id, action } = z.object({ id: z.string().uuid(), action: z.enum(["approve", "dismiss"]) }).parse(req.body);
  const householdId = req.householdId;
  await db.transaction(async tx => {
    const [row] = await tx.delete(homeworkReviews).where(and(eq(homeworkReviews.id, id),
      eq(homeworkReviews.householdId, householdId))).returning();
    if (!row) throw inputError("Already reviewed or superseded.", 409);
    if (action === "dismiss") return;
    const item = z.object({ title: z.string().trim().min(1).max(200), subject: z.string().trim().min(1).max(80),
      kind: z.enum(["homework", "quiz", "test", "project"]), dueDate: z.string().date().nullable() }).parse(req.body);
    const { sourceUrl } = openGoogleData(row.payload, row.id) as Review;
    await tx.insert(assignments).values({ ...item, memberId: row.memberId, householdId,
      source: "classroom-email", externalKey: row.externalKey, sourceUrl })
      .onConflictDoUpdate({ target: assignments.externalKey, set: item });
  });
  res.sendStatus(204);
});
router.post("/sync", async (req, res) => {
  res.json({ count: await syncInbox(req.householdId) });
});
router.delete("/", async (req, res) => {
  const id = req.householdId;
  await db.delete(googleOAuthStates).where(eq(googleOAuthStates.householdId, mailContext(id)));
  const [row] = await db.delete(homeworkInboxes).where(eq(homeworkInboxes.householdId, id)).returning();
  await db.delete(homeworkReviews).where(eq(homeworkReviews.householdId, id));
  await db.update(homeworkChecks).set({ result: null }).where(eq(homeworkChecks.householdId, id));
  if (row) {
    try { await revokeGoogleToken(refreshToken(id, row.encryptedTokens)); } catch { /* Local removal succeeded. */ }
  }
  res.sendStatus(204);
});
export default router;
