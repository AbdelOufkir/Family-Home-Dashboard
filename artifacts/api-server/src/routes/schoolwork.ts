import { Router, type IRouter } from "express";
import { db, assignments, members } from "@workspace/db";
import { eq, asc, and, ne, or, isNull } from "drizzle-orm";
import * as s from "@workspace/api-zod";
import { classroomEnabled } from "../lib/classroom-auth";
const assignmentJson = (row: typeof assignments.$inferSelect) => ({ ...row, dueAt: row.dueAt?.toISOString() ?? null });
const router: IRouter = Router();
router.get("/assignments", async (req, res): Promise<void> => {
  const enabled = await classroomEnabled(req.householdId);
  const rows = await db.select().from(assignments).where(and(
    eq(assignments.householdId, req.householdId), enabled ? undefined : ne(assignments.source, "classroom"),
  )).orderBy(asc(assignments.dueDate));
  res.json(s.ListAssignmentsResponse.parse(rows.map(assignmentJson)));
});
router.post("/assignments", async (req, res): Promise<void> => {
  const p = s.CreateAssignmentBody.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: p.error.message }); return; }
  const member = await db.select().from(members).where(and(eq(members.id, p.data.memberId), eq(members.householdId, req.householdId)));
  if (!member.length) { res.status(400).json({ error: "Choose an existing family member." }); return; }
  const [row] = await db.insert(assignments).values({ ...p.data, householdId: req.householdId }).returning();
  res.status(201).json(s.CreateAssignmentResponse.parse(assignmentJson(row!)));
});
router.put("/assignments/:id", async (req, res): Promise<void> => {
  const p = s.UpdateAssignmentBody.safeParse(req.body);
  const id = s.UpdateAssignmentParams.safeParse(req.params);
  if (!p.success || !id.success) { res.status(400).json({ error: "Invalid assignment." }); return; }
  const [existing] = await db.select().from(assignments).where(and(eq(assignments.id, id.data.id), eq(assignments.householdId, req.householdId)));
  if (!existing) { res.status(404).json({ error: "Assignment not found." }); return; }
  if (existing.source === "classroom") { res.status(409).json({ error: "Classroom homework is read-only. Change its submission in Google Classroom, then sync." }); return; }
  const member = await db.select().from(members).where(and(eq(members.id, p.data.memberId), eq(members.householdId, req.householdId)));
  if (!member.length) { res.status(400).json({ error: "Choose an existing family member." }); return; }
  const [row] = await db.update(assignments).set(p.data).where(and(eq(assignments.id, id.data.id), eq(assignments.householdId, req.householdId))).returning();
  if (!row) { res.status(404).json({ error: "Assignment not found." }); return; }
  res.json(s.UpdateAssignmentResponse.parse(assignmentJson(row)));
});
router.delete("/assignments/:id", async (req, res): Promise<void> => {
  const id = s.DeleteAssignmentParams.safeParse(req.params);
  if (!id.success) { res.status(400).json({ error: "Invalid assignment." }); return; }
  const [row] = await db.delete(assignments).where(and(
    eq(assignments.id, id.data.id), eq(assignments.householdId, req.householdId),
    or(ne(assignments.source, "classroom"), isNull(assignments.classroomConnectionId)),
  )).returning();
  if (!row) {
    const [existing] = await db.select({ id: assignments.id }).from(assignments).where(and(eq(assignments.id, id.data.id), eq(assignments.householdId, req.householdId)));
    res.status(existing ? 409 : 404).json({ error: existing ? "Disconnect this child's Classroom connection before deleting imported homework." : "Assignment not found." }); return;
  }
  res.sendStatus(204);
});
export default router;
