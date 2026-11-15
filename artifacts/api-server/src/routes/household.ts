import { Router, type IRouter } from "express";
import { db, settings, members, assignments, events } from "@workspace/db";
import { eq, asc } from "drizzle-orm";
import * as schemas from "@workspace/api-zod";
import { getHousehold, localDay } from "../lib/household";
import { prayerSchedule } from "../lib/prayers";

const router: IRouter = Router();
router.get("/settings", async (_req, res): Promise<void> => {
  res.json(await getHousehold());
});
router.put("/settings", async (req, res): Promise<void> => {
  const parsed = schemas.SaveSettingsBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  try { new Intl.DateTimeFormat("en", { timeZone: parsed.data.timezone }); }
  catch { res.status(400).json({ error: "Enter a valid IANA time zone, such as America/New_York." }); return; }
  await db.insert(settings).values({ id: 1, value: parsed.data })
    .onConflictDoUpdate({ target: settings.id, set: { value: parsed.data } });
  res.json(schemas.SaveSettingsResponse.parse(parsed.data));
});
router.get("/dashboard", async (_req, res): Promise<void> => {
  const s = await getHousehold();
  const today = localDay(new Date(), s.timezone);
  const [tasks, agenda] = await Promise.all([db.select().from(assignments), db.select().from(events)]);
  res.json(schemas.GetDashboardResponse.parse({
    openAssignments: tasks.filter(t => !t.completed).length,
    overdueAssignments: tasks.filter(t => !t.completed && t.dueDate < today).length,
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
router.get("/prayers", async (_req, res): Promise<void> => {
  res.json(schemas.GetPrayersResponse.parse(await prayerSchedule()));
});
router.get("/members", async (_req, res): Promise<void> => {
  res.json(schemas.ListMembersResponse.parse(await db.select().from(members).orderBy(asc(members.id))));
});
router.post("/members", async (req, res): Promise<void> => {
  const p = schemas.CreateMemberBody.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: p.error.message }); return; }
  const [row] = await db.insert(members).values(p.data).returning();
  res.status(201).json(schemas.CreateMemberResponse.parse(row));
});
router.put("/members/:id", async (req, res): Promise<void> => {
  const p = schemas.UpdateMemberBody.safeParse(req.body);
  const id = schemas.UpdateMemberParams.safeParse(req.params);
  if (!p.success || !id.success) { res.status(400).json({ error: "Invalid member." }); return; }
  const [row] = await db.update(members).set(p.data).where(eq(members.id, id.data.id)).returning();
  if (!row) { res.status(404).json({ error: "Member not found." }); return; }
  res.json(schemas.UpdateMemberResponse.parse(row));
});
router.delete("/members/:id", async (req, res): Promise<void> => {
  const id = schemas.DeleteMemberParams.safeParse(req.params);
  if (!id.success) { res.status(400).json({ error: "Invalid member." }); return; }
  const tasks = await db.select().from(assignments).where(eq(assignments.memberId, id.data.id)).limit(1);
  if (tasks.length) { res.status(409).json({ error: "Reassign or delete this member's schoolwork before removing them." }); return; }
  const [row] = await db.delete(members).where(eq(members.id, id.data.id)).returning();
  if (!row) { res.status(404).json({ error: "Member not found." }); return; }
  res.sendStatus(204);
});
export default router;
