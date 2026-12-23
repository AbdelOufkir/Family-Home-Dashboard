import { Router } from "express";
import { and, eq } from "drizzle-orm";
import { assignments, db, events } from "@workspace/db";
import { getHousehold, localDay } from "../lib/household";
import { listHouseholdPlugins } from "../lib/plugins";
import { displayPlannerSettings, planDisplay } from "../lib/display-planner";

const router = Router();
router.get("/display/plan", async (req, res) => {
  if (!displayPlannerSettings().enabled) {
    res.json({ source: "rules", priorities: [], plannedAt: null });
    return;
  }
  const active = (await listHouseholdPlugins(req.householdId)).filter(
    (p) => p.enabled && p.availability === "available",
  );
  const modules = active.map((p) => p.id).sort();
  const settings = await getHousehold(req.householdId),
    now = new Date(),
    day = localDay(now, settings.timezone);
  const [tasks, agenda] = await Promise.all([
    modules.includes("schoolwork")
      ? db
          .select({ dueDate: assignments.dueDate, dueAt: assignments.dueAt })
          .from(assignments)
          .where(
            and(
              eq(assignments.householdId, req.householdId),
              eq(assignments.completed, false),
            ),
          )
      : Promise.resolve([] as { dueDate: string | null; dueAt: Date | null }[]),
    modules.includes("family-calendar")
      ? db
          .select({ startAt: events.startAt, endAt: events.endAt })
          .from(events)
          .where(eq(events.householdId, req.householdId))
      : Promise.resolve([] as { startAt: string; endAt: string }[]),
  ]);
  const upcoming = agenda.filter(
    (e) =>
      new Date(e.endAt).getTime() > now.getTime() &&
      new Date(e.startAt).getTime() < now.getTime() + 86400000,
  );
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: settings.timezone,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  const dimension = (v: unknown, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 240 && n <= 8000 ? n : fallback;
  };
  const width = dimension(req.query.width, 1080),
    height = dimension(req.query.height, 1920);
  // No names, task titles, calendar text, locations or Quran progress leave the server.
  res.json(
    await planDisplay(req.householdId, {
      modules,
      localDay: day,
      timeBlock: Math.floor(hour / 3),
      orientation: height > width ? "portrait" : "landscape",
      heightClass: height < 1000 ? "short" : "tall",
      openTasks: tasks.length,
      overdueTasks: tasks.filter((t) =>
        t.dueAt
          ? t.dueAt.getTime() < now.getTime()
          : !!t.dueDate && t.dueDate < day,
      ).length,
      upcomingEvents: upcoming.length,
      nextEventMinutes: upcoming.length
        ? Math.floor(
            Math.max(
              0,
              Math.min(...upcoming.map((e) => new Date(e.startAt).getTime())) -
                now.getTime(),
            ) / 900000,
          ) * 15
        : null,
    }),
  );
});
export default router;
