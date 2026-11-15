import { Router, type IRouter } from "express";
import { db, assignments, members } from "@workspace/db";
import { eq, asc } from "drizzle-orm";
import * as s from "@workspace/api-zod";
const router: IRouter = Router();
router.get("/assignments", async (_req, res): Promise<void> => {
  res.json(s.ListAssignmentsResponse.parse(await db.select().from(assignments).orderBy(asc(assignments.dueDate))));
});
router.post("/assignments", async (req, res): Promise<void> => {
  const p = s.CreateAssignmentBody.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: p.error.message }); return; }
  const member = await db.select().from(members).where(eq(members.id, p.data.memberId));
  if (!member.length) { res.status(400).json({ error: "Choose an existing family member." }); return; }
  const [row] = await db.insert(assignments).values(p.data).returning();
  res.status(201).json(s.CreateAssignmentResponse.parse(row));
});
router.put("/assignments/:id", async (req, res): Promise<void> => {
  const p = s.UpdateAssignmentBody.safeParse(req.body);
  const id = s.UpdateAssignmentParams.safeParse(req.params);
  if (!p.success || !id.success) { res.status(400).json({ error: "Invalid assignment." }); return; }
  const member = await db.select().from(members).where(eq(members.id, p.data.memberId));
  if (!member.length) { res.status(400).json({ error: "Choose an existing family member." }); return; }
  const [row] = await db.update(assignments).set(p.data).where(eq(assignments.id, id.data.id)).returning();
  if (!row) { res.status(404).json({ error: "Assignment not found." }); return; }
  res.json(s.UpdateAssignmentResponse.parse(row));
});
router.delete("/assignments/:id", async (req, res): Promise<void> => {
  const id = s.DeleteAssignmentParams.safeParse(req.params);
  if (!id.success) { res.status(400).json({ error: "Invalid assignment." }); return; }
  const [row] = await db.delete(assignments).where(eq(assignments.id, id.data.id)).returning();
  if (!row) { res.status(404).json({ error: "Assignment not found." }); return; }
  res.sendStatus(204);
});
export default router;
