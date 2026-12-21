import { Router, type IRouter } from "express";
import { db, households, members, assignments, events, classroomConnections } from "@workspace/db";
import { eq, asc, and, ne } from "drizzle-orm";
import * as schemas from "@workspace/api-zod";
import { getHousehold, localDay } from "../lib/household";
import { prayerSchedule } from "../lib/prayers";
import { classroomEnabled } from "../lib/classroom-auth";

const router: IRouter = Router();
router.get("/settings", async (req, res): Promise<void> => {
  res.json(await getHousehold(req.householdId));
});
router.put("/settings", async (req, res): Promise<void> => {
  const parsed = schemas.SaveSettingsBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  if (parsed.data.wallRoutines?.some(row => {
    const starts = row.filter(Boolean);
    return starts.some((time, i) => i > 0 && time <= starts[i - 1]!);
  })) {
    res.status(400).json({ error: "Set each active mode later than the previous one." });
    return;
  }
  try { new Intl.DateTimeFormat("en", { timeZone: parsed.data.timezone }); }
  catch { res.status(400).json({ error: "Enter a valid IANA time zone, such as America/New_York." }); return; }
  await db.insert(households).values({ id: req.householdId, preferences: parsed.data })
    .onConflictDoUpdate({ target: households.id, set: { preferences: parsed.data } });
  res.json(schemas.SaveSettingsResponse.parse(parsed.data));
});
router.get("/dashboard", async (req, res): Promise<void> => {
  const s = await getHousehold(req.householdId);
  const today = localDay(new Date(), s.timezone);
  const classroom = await classroomEnabled(req.householdId);
  const [tasks, agenda] = await Promise.all([
    db.select().from(assignments).where(and(eq(assignments.householdId, req.householdId),
      classroom ? undefined : ne(assignments.source, "classroom"))),
    db.select().from(events).where(eq(events.householdId, req.householdId)),
  ]);
  res.json(schemas.GetDashboardResponse.parse({
    openAssignments: tasks.filter(t => !t.completed).length,
    overdueAssignments: tasks.filter(t => !t.completed &&
      (t.dueAt ? t.dueAt.getTime() < Date.now() : t.dueDate !== null && t.dueDate < today)).length,
    completedAssignments: tasks.filter(t => t.completed).length,
    eventsToday: agenda.filter(e => {
      const start = e.allDay ? new Date(e.startAt).toISOString().slice(0, 10) : localDay(e.startAt, s.timezone);
      const endInstant = new Date(new Date(e.endAt).getTime() - (e.allDay ? 0 : 1));
      const end = e.allDay ? endInstant.toISOString().slice(0, 10) : localDay(endInstant, s.timezone);
      return start <= today && end >= today;
    }).length,
    serverTime: new Date().toISOString(),
  }));
});
router.get("/prayers", async (req, res): Promise<void> => {
  res.json(schemas.GetPrayersResponse.parse(await prayerSchedule(req.householdId)));
});
router.get("/members", async (req, res): Promise<void> => {
  res.json(schemas.ListMembersResponse.parse(await db.select().from(members).where(eq(members.householdId, req.householdId)).orderBy(asc(members.id))));
});
router.post("/members", async (req, res): Promise<void> => {
  const p = schemas.CreateMemberBody.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: p.error.message }); return; }
  const [row] = await db.insert(members).values({ ...p.data, householdId: req.householdId }).returning();
  res.status(201).json(schemas.CreateMemberResponse.parse(row));
});
router.put("/members/:id", async (req, res): Promise<void> => {
  const p = schemas.UpdateMemberBody.safeParse(req.body);
  const id = schemas.UpdateMemberParams.safeParse(req.params);
  if (!p.success || !id.success) { res.status(400).json({ error: "Invalid member." }); return; }
  const [row] = await db.update(members).set(p.data).where(and(eq(members.id, id.data.id), eq(members.householdId, req.householdId))).returning();
  if (!row) { res.status(404).json({ error: "Member not found." }); return; }
  res.json(schemas.UpdateMemberResponse.parse(row));
});
router.delete("/members/:id", async (req, res): Promise<void> => {
  const id = schemas.DeleteMemberParams.safeParse(req.params);
  if (!id.success) { res.status(400).json({ error: "Invalid member." }); return; }
  const connected = await db.select({ id: classroomConnections.id }).from(classroomConnections)
    .where(and(eq(classroomConnections.householdId, req.householdId), eq(classroomConnections.memberId, id.data.id))).limit(1);
  if (connected.length) { res.status(409).json({ error: "Disconnect this member's Classroom account before removing them." }); return; }
  const tasks = await db.select().from(assignments).where(and(eq(assignments.memberId, id.data.id), eq(assignments.householdId, req.householdId))).limit(1);
  if (tasks.length) { res.status(409).json({ error: "Reassign or delete this member's schoolwork before removing them." }); return; }
  const [row] = await db.delete(members).where(and(eq(members.id, id.data.id), eq(members.householdId, req.householdId))).returning();
  if (!row) { res.status(404).json({ error: "Member not found." }); return; }
  res.sendStatus(204);
});
export default router;
