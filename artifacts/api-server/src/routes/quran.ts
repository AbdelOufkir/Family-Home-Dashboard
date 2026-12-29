import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { db, quranGoals, members } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { setTodayTarget, setQuranGoalPaused, backfillQuranAyat, getQuranProgress, saveQuranGoal, verifyQuranAyah, verifyFullSurah, recordQuranReview, QuranNotFound, QuranConflict } from "../lib/quran-store";
import { getQuranCatalog, getQuranChapter } from "../lib/quran-content";
const router: IRouter = Router();
const positive = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const memberParams = z.object({ memberId: positive });
const goalParams = memberParams.extend({ surah: positive.max(114) });
const ayahParams = goalParams.extend({ ayah: positive.max(286) });
const scoring = z.object({ ayahXp: z.number().int().min(0).max(10000), completionXpPerAyah: z.number().int().min(0).max(10000) }).strict();
const assignment = z.object({ startAyah: z.number().int().positive(), endAyah: z.number().int().positive() }).strict();
const goalBody = z.object({ assignment: assignment.optional(), dailyTarget: z.number().int().min(1).max(286), scoring: scoring.optional() }).strict();
const verifyBody = z.object({ previouslyMemorized: z.boolean().default(false) }).strict();
const handle = (fn: (req: Request, res: Response) => Promise<void>) => async (req: Request, res: Response, next: NextFunction) => {
  try { await fn(req, res); }
  catch (err) {
    if (err instanceof z.ZodError || err instanceof RangeError) { res.status(400).json({ error: "Invalid Quran Journey request." }); return; }
    if (err instanceof QuranNotFound) { res.status(404).json({ error: err.message }); return; }
    if (err instanceof QuranConflict) { res.status(409).json({ error: err.message }); return; }
    next(err);
  }
};
// Public reads follow the existing wall display policy. All writes are protected by householdScope.
router.get("/catalog", handle(async (_req, res) => {
  try { res.json(await getQuranCatalog()); }
  catch { res.status(503).json({ error: "Quran text provider unavailable." }); }
}));
router.get("/surahs/:surah", handle(async (req, res) => {
  const { surah } = z.object({ surah: positive.max(114) }).parse(req.params);
  try { res.json(await getQuranChapter(surah)); }
  catch { res.status(503).json({ error: "Quran text provider unavailable." }); }
}));
router.get("/progress", handle(async (req, res) => {
  const rows = await db.selectDistinct({ memberId: members.id, name: members.name, color: members.color }).from(quranGoals)
    .innerJoin(members, and(eq(members.id, quranGoals.memberId), eq(members.householdId, quranGoals.householdId)))
    .where(eq(quranGoals.householdId, req.householdId));
  res.json(await Promise.all(rows.map(async row => ({ name: row.name, color: row.color, ...await getQuranProgress(req.householdId, row.memberId) }))));
}));
router.get("/members/:memberId", handle(async (req, res) => {
  const { memberId } = memberParams.parse(req.params);
  res.json(await getQuranProgress(req.householdId, memberId));
}));
router.put("/members/:memberId/goals/:surah", handle(async (req, res) => {
  const { memberId, surah } = goalParams.parse(req.params);
  const body = goalBody.parse(req.body);
  res.json(await saveQuranGoal(req.householdId, memberId, surah, body.dailyTarget, body.scoring, body.assignment));
}));
router.put("/members/:memberId/goals/:surah/today", handle(async (req, res) => {
  const { memberId, surah } = goalParams.parse(req.params);
  const { range } = z.object({ range: assignment.nullable() }).strict().parse(req.body);
  res.json(await setTodayTarget(req.householdId, memberId, surah, range));
}));
router.put("/members/:memberId/goals/:surah/paused", handle(async (req, res) => {
  const { memberId, surah } = goalParams.parse(req.params);
  const { paused } = z.object({ paused: z.boolean() }).strict().parse(req.body);
  res.json(await setQuranGoalPaused(req.householdId, memberId, surah, paused));
}));
router.post("/members/:memberId/goals/:surah/backfill", handle(async (req, res) => {
  const { memberId, surah } = goalParams.parse(req.params);
  const { date, range, previouslyMemorized } = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), range: assignment, previouslyMemorized: z.boolean().default(false),
  }).strict().parse(req.body);
  res.json(await backfillQuranAyat(req.householdId, memberId, surah, date, range, previouslyMemorized));
}));
router.post("/members/:memberId/goals/:surah/ayat/:ayah/verify", handle(async (req, res) => {
  const { memberId, surah, ayah } = ayahParams.parse(req.params);
  const body = verifyBody.parse(req.body ?? {});
  res.json(await verifyQuranAyah(req.householdId, memberId, surah, ayah, body.previouslyMemorized));
}));
router.post("/members/:memberId/goals/:surah/verify", handle(async (req, res) => {
  const { memberId, surah } = goalParams.parse(req.params);
  res.json(await verifyFullSurah(req.householdId, memberId, surah));
}));
router.post("/members/:memberId/goals/:surah/review", handle(async (req,res)=>{
  const {memberId,surah} = goalParams.parse(req.params);
  const {outcome,expectedReviewCount} = z.object({outcome:z.enum(["fluent","needs-practice"]),expectedReviewCount:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)}).strict().parse(req.body);
  res.json(await recordQuranReview(req.householdId,memberId,surah,outcome,expectedReviewCount));
}));
export default router;
