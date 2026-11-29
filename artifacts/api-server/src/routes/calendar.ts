import { Router, type IRouter } from "express";
import { db, events, members } from "@workspace/db";
import { eq, asc, and } from "drizzle-orm";
import * as s from "@workspace/api-zod";
import ical from "node-ical";
import { fromZonedTime } from "date-fns-tz";
import { getHousehold } from "../lib/household";
const router: IRouter = Router();
function eventJson(row: typeof events.$inferSelect) {
  return { ...row, startAt: new Date(row.startAt).toISOString(), endAt: new Date(row.endAt).toISOString() };
}
router.get("/events", async (req, res): Promise<void> => {
  const rows = await db.select().from(events).where(eq(events.householdId, req.householdId)).orderBy(asc(events.startAt));
  res.json(s.ListEventsResponse.parse(rows.map(eventJson)));
});
router.post("/events", async (req, res): Promise<void> => {
  const p = s.CreateEventBody.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: p.error.message }); return; }
  if (new Date(p.data.endAt) <= new Date(p.data.startAt)) {
    res.status(400).json({ error: "End time must be after start time." }); return;
  }
  if (p.data.memberId !== null && !(await db.select().from(members).where(and(eq(members.id, p.data.memberId), eq(members.householdId, req.householdId)))).length) {
    res.status(400).json({ error: "Choose an existing family member." }); return;
  }
  const [row] = await db.insert(events).values({ ...p.data, startAt: new Date(p.data.startAt).toISOString(), endAt: new Date(p.data.endAt).toISOString(), householdId: req.householdId }).returning();
  res.status(201).json(s.CreateEventResponse.parse(eventJson(row!)));
});
router.put("/events/:id", async (req, res): Promise<void> => {
  const p = s.UpdateEventBody.safeParse(req.body);
  const id = s.UpdateEventParams.safeParse(req.params);
  if (!p.success || !id.success) { res.status(400).json({ error: "Invalid event." }); return; }
  if (new Date(p.data.endAt) <= new Date(p.data.startAt)) {
    res.status(400).json({ error: "End time must be after start time." }); return;
  }
  if (p.data.memberId !== null && !(await db.select().from(members).where(and(eq(members.id, p.data.memberId), eq(members.householdId, req.householdId)))).length) {
    res.status(400).json({ error: "Choose an existing family member." }); return;
  }
  const [row] = await db.update(events).set({ ...p.data, startAt: new Date(p.data.startAt).toISOString(), endAt: new Date(p.data.endAt).toISOString() }).where(and(eq(events.id, id.data.id), eq(events.householdId, req.householdId))).returning();
  if (!row) { res.status(404).json({ error: "Event not found." }); return; }
  res.json(s.UpdateEventResponse.parse(eventJson(row)));
});
router.delete("/events/:id", async (req, res): Promise<void> => {
  const id = s.DeleteEventParams.safeParse(req.params);
  if (!id.success) { res.status(400).json({ error: "Invalid event." }); return; }
  const [row] = await db.delete(events).where(and(eq(events.id, id.data.id), eq(events.householdId, req.householdId))).returning();
  if (!row) { res.status(404).json({ error: "Event not found." }); return; }
  res.sendStatus(204);
});
const text = (v: unknown): string => typeof v === "string" ? v : (v && typeof v === "object" && "val" in v ? String(v.val) : "");
router.post("/calendar/import", async (req, res): Promise<void> => {
  const p = s.ImportCalendarBody.safeParse(req.body);
  if (!p.success || !p.data.ics.includes("BEGIN:VCALENDAR")) {
    res.status(400).json({ error: "Choose a valid iCalendar (.ics) file." }); return;
  }
  try {
    // Bound calendar complexity before parsing any recurrence rules.
    if ((p.data.ics.match(/BEGIN:VEVENT/g) ?? []).length > 500 || /FREQ=(SECONDLY|MINUTELY|HOURLY)/i.test(p.data.ics)) {
      res.status(400).json({ error: "Import supports up to 500 events and daily or less frequent recurrences." }); return;
    }
    const household = await getHousehold(req.householdId);
    const parsed = await ical.async.parseICS(p.data.ics);
    const rows: (typeof events.$inferInsert)[] = [];
    const from = new Date(); from.setDate(from.getDate() - 7);
    const to = new Date(); to.setDate(to.getDate() + 90);
    for (const event of Object.values(parsed)) {
      if (!event || event.type !== "VEVENT" || event.status === "CANCELLED") continue;
      const instances = event.rrule
        ? ical.expandRecurringEvent(event, { from, to, maxIterations: 1000 })
        : [{ start: event.start, end: event.end, event, isFullDay: event.datetype === "date" }];
      for (const instance of instances) {
        const e = instance.event;
        let start = instance.start;
        let end = instance.end ?? new Date(start.getTime() + (instance.isFullDay ? 86400000 : 3600000));
        if (instance.isFullDay) {
          // App all-day convention: UTC date labels, inclusive end.
          // ICS DTEND is exclusive, so convert it to the last included millisecond.
          start = new Date(start.toISOString().slice(0, 10) + "T00:00:00.000Z");
          end = new Date(new Date(end.toISOString().slice(0, 10) + "T00:00:00.000Z").getTime() - 1);
        } else if (start.tz === undefined) {
          start = fromZonedTime(start, household.timezone);
          end = fromZonedTime(end, household.timezone);
        }
        rows.push({
          householdId: req.householdId,
          title: text(instance.event.summary).slice(0, 200) || "Calendar event",
          startAt: start.toISOString(), endAt: end.toISOString(), allDay: instance.isFullDay,
          memberId: null, location: text(e.location).slice(0, 200),
          notes: text(e.description).slice(0, 2000), source: "iCalendar",
          importKey: `${req.householdId}:${e.uid}:${instance.start.toISOString()}`,
        });
        if (rows.length > 1000) throw new Error("Calendar has too many occurrences. Import a smaller calendar.");
      }
    }
    if (!rows.length) { res.status(400).json({ error: "No supported events found. Recurring events are imported for the next 90 days." }); return; }
    await db.transaction(async tx => {
      for (const row of rows) {
        await tx.insert(events).values(row).onConflictDoUpdate({
          target: events.importKey, set: {
            title: row.title, startAt: row.startAt, endAt: row.endAt,
            allDay: row.allDay, location: row.location, notes: row.notes,
          },
        });
      }
    });
    res.json(s.ImportCalendarResponse.parse({
      imported: rows.length,
      message: `Imported or updated ${rows.length} events. Recurrences cover the next 90 days. This is a one-time import, not a live calendar connection.`,
    }));
  } catch (err) {
    req.log.warn({ err }, "Calendar import rejected");
    res.status(400).json({ error: "Could not import calendar. Check the .ics format, recurrence rules, and event dates." });
  }
});
export default router;
