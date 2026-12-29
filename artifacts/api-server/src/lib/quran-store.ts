import { db, members, quranGoals, quranAyahProgress, quranSurahProgress, quranReviews, xpTransactions } from "@workspace/db";
import { and, desc, eq, sql } from "drizzle-orm";
import { ayahCount, summarizeProgress, summarizeAssignment, type AssignmentRange, verificationAward, completionAward, defaultScoring, type Scoring } from "./quran-progress";

import { fromZonedTime } from "date-fns-tz";
import { getHousehold, localDay } from "./household";
import { quranAchievements } from "./quran-achievements";
import { nextReviewInterval, revisionSchedule, reviewAward, type ReviewOutcome } from "./quran-review";

export class QuranNotFound extends Error {}
export class QuranConflict extends Error {}

const scope = (householdId: string, memberId: number, surah: number) => ({
  goal: and(eq(quranGoals.householdId, householdId), eq(quranGoals.memberId, memberId), eq(quranGoals.surah, surah)),
  ayat: and(eq(quranAyahProgress.householdId, householdId), eq(quranAyahProgress.memberId, memberId), eq(quranAyahProgress.surah, surah)),
  completion: and(eq(quranSurahProgress.householdId, householdId), eq(quranSurahProgress.memberId, memberId), eq(quranSurahProgress.surah, surah)),
});

export async function saveQuranGoal(householdId: string, memberId: number, surah: number, dailyTarget: number, scoring: Scoring = defaultScoring, range?: AssignmentRange) {
  const assignment = range ?? { startAyah: 1, endAyah: ayahCount(surah) };
  summarizeAssignment(surah, [], dailyTarget, assignment);
  verificationAward(surah, 1, [], scoring);
  completionAward(surah, [], false, scoring);
  return db.transaction(async tx => {
    const [member] = await tx.select().from(members).where(and(eq(members.householdId, householdId), eq(members.id, memberId)));
    if (!member) throw new QuranNotFound("Family member not found");
    const values = { householdId, memberId, surah, dailyTarget, ...scoring, ...assignment };
    await tx.insert(quranGoals).values(values).onConflictDoUpdate({
      target: [quranGoals.householdId, quranGoals.memberId, quranGoals.surah],
      set: { dailyTarget, ...scoring, ...assignment },
    });
    return values;
  });
}

export function todayRange(goal: {targetStart: number | null; targetEnd: number | null; targetSetAt: number | null}, timezone: string, now = Date.now()) {
  if (goal.targetStart == null || goal.targetEnd == null || goal.targetSetAt == null) return null;
  return localDay(new Date(goal.targetSetAt), timezone) === localDay(new Date(now), timezone) ? {startAyah: goal.targetStart, endAyah: goal.targetEnd} : null;
}

export async function setTodayTarget(householdId: string, memberId: number, surah: number, range: AssignmentRange | null) {
  if (range) summarizeAssignment(surah, [], 1, range);
  const [saved] = await db.update(quranGoals)
    .set({targetStart: range?.startAyah ?? null, targetEnd: range?.endAyah ?? null, targetSetAt: range === null ? null : Date.now()})
    .where(scope(householdId, memberId, surah).goal)
    .returning({targetStart: quranGoals.targetStart, targetEnd: quranGoals.targetEnd});
  if (!saved) throw new QuranNotFound("Quran goal not found");
  return saved;
}

export async function setQuranGoalPaused(householdId: string, memberId: number, surah: number, paused: boolean) {
  const [goal] = await db.update(quranGoals).set({ paused }).where(scope(householdId, memberId, surah).goal)
    .returning({ paused: quranGoals.paused });
  if (!goal) throw new QuranNotFound("Quran goal not found");
  return goal;
}

/** Historical progress belongs to the household's calendar day, including DST transitions. */
export function backfillTimestamp(day: string, timezone: string, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day >= localDay(new Date(now), timezone)) throw new RangeError("Choose a past date");
  const stamp = fromZonedTime(day + "T12:00:00", timezone).getTime();
  if (!Number.isFinite(stamp) || localDay(new Date(stamp), timezone) !== day) throw new RangeError("Invalid practice date");
  return stamp;
}

async function verifyAyat(householdId: string, memberId: number, surah: number, range: AssignmentRange, previouslyMemorized: boolean, date?: string) {
  summarizeAssignment(surah, [], 1, range);
  const { timezone } = await getHousehold(householdId);
  const where = scope(householdId, memberId, surah);
  const now = Date.now();
  const verifiedAt = date === undefined ? now : backfillTimestamp(date, timezone, now);
  return db.transaction(async tx => {
    const [goal] = await tx.select().from(quranGoals).where(where.goal);
    if (!goal) throw new QuranNotFound("Quran goal not found");
    // Earlier assignments may differ from today's. Only an explicit historical entry
    // can bypass the current assignment; surah bounds are always validated.
    if (date === undefined) {
      const target = todayRange(goal, timezone, now);
      const allowed = target ?? { startAyah: goal.startAyah ?? 1, endAyah: goal.endAyah ?? ayahCount(surah) };
      if (range.startAyah < allowed.startAyah || range.endAyah > allowed.endAyah)
        throw new QuranConflict(target ? "Today's target changed. Refresh the journey." : "This ayah is outside the current assignment. Refresh the journey.");
    }
    let awardedXp = 0, verifiedCount = 0;
    // Chunk the inserts to stay within SQLite bind limits and avoid two remote
    // database round trips per ayah for a longer historical assignment.
    for (let start = range.startAyah; start <= range.endAyah; start += 100) {
      const end = Math.min(start + 99, range.endAyah);
      const values = Array.from({ length: end - start + 1 }, (_, i) => ({
        householdId, memberId, surah, ayah: start + i, verifiedAt,
      }));
      const inserted = await tx.insert(quranAyahProgress).values(values).onConflictDoNothing().returning({ ayah: quranAyahProgress.ayah });
      if (!inserted.length) continue;
      verifiedCount += inserted.length;
      const awards = await tx.insert(xpTransactions).values(inserted.map(({ayah}) => ({
        householdId, memberId, eventKey: `quran:ayah:${surah}:${ayah}`,
        points: previouslyMemorized ? 0 : verificationAward(surah, ayah, [], goal), createdAt: verifiedAt,
      }))).onConflictDoNothing().returning({ points: xpTransactions.points });
      awardedXp += awards.reduce((sum, award) => sum + award.points, 0);
    }
    return { awardedXp, verifiedCount, alreadyVerified: verifiedCount === 0 };
  });
}

export async function verifyQuranAyah(householdId: string, memberId: number, surah: number, ayah: number, previouslyMemorized = false) {
  const { awardedXp, alreadyVerified } = await verifyAyat(householdId, memberId, surah, { startAyah: ayah, endAyah: ayah }, previouslyMemorized);
  return { awardedXp, alreadyVerified };
}

export async function backfillQuranAyat(householdId: string, memberId: number, surah: number, date: string, range: AssignmentRange, previouslyMemorized = false) {
  return verifyAyat(householdId, memberId, surah, range, previouslyMemorized, date);
}

export async function verifyFullSurah(householdId: string, memberId: number, surah: number) {
  ayahCount(surah);
  const where = scope(householdId, memberId, surah);
  return db.transaction(async tx => {
    const [goal] = await tx.select().from(quranGoals).where(where.goal);
    if (!goal) throw new QuranNotFound("Quran goal not found");
    const rows = await tx.select({ ayah: quranAyahProgress.ayah }).from(quranAyahProgress).where(where.ayat);
    const verified = rows.map(r => r.ayah);
    if (!summarizeProgress(surah, verified, goal.dailyTarget).complete) throw new QuranConflict("Verify every ayah first");
    const now = Date.now();
    const inserted = await tx.insert(quranSurahProgress).values({ householdId, memberId, surah, verifiedAt: now }).onConflictDoNothing().returning({ surah: quranSurahProgress.surah });
    if (!inserted.length) return { awardedXp: 0, alreadyVerified: true };
    const points = completionAward(surah, verified, false, goal);
    const award = await tx.insert(xpTransactions).values({ householdId, memberId, eventKey: `quran:surah:${surah}`, points, createdAt: now }).onConflictDoNothing().returning({ points: xpTransactions.points });
    return { awardedXp: award[0]?.points ?? 0, alreadyVerified: false };
  });
}

/** Parent-confirmed reviews are due-only. Sequence compare and ledger insert are atomic. */
export async function recordQuranReview(householdId: string, memberId: number, surah: number, outcome: ReviewOutcome, expectedReviewCount: number, now = Date.now()) {
  ayahCount(surah);
  const { timezone } = await getHousehold(householdId);
  const where = scope(householdId, memberId, surah);
  const reviewWhere = and(eq(quranReviews.householdId,householdId),eq(quranReviews.memberId,memberId),eq(quranReviews.surah,surah));
  return db.transaction(async tx=>{
    const [completed] = await tx.select().from(quranSurahProgress).where(where.completion);
    if(!completed) throw new QuranNotFound("Complete and verify the surah before reviewing it.");
    const [latest] = await tx.select().from(quranReviews).where(reviewWhere).orderBy(desc(quranReviews.reviewNumber)).limit(1);
    const schedule = revisionSchedule(completed.verifiedAt,latest,timezone,now);
    if(expectedReviewCount!==schedule.reviewCount){
      if(latest && latest.reviewNumber===expectedReviewCount+1 && latest.outcome===outcome)
        return { awardedXp:0, alreadyRecorded:true, revision:schedule };
      throw new QuranConflict("The revision schedule changed. Refresh and try again.");
    }
    if(!schedule.due) throw new QuranConflict("This surah is not due for revision yet.");
    const reviewNumber = schedule.reviewCount+1;
    const intervalDays = nextReviewInterval(schedule.intervalDays,outcome);
    const review = { householdId,memberId,surah,reviewNumber,reviewedAt:now,outcome,intervalDays };
    const inserted = await tx.insert(quranReviews).values(review).onConflictDoNothing().returning({reviewNumber:quranReviews.reviewNumber});
    if(!inserted.length) throw new QuranConflict("This revision was already recorded. Refresh.");
    const points = reviewAward(surah,outcome);
    const award = points ? await tx.insert(xpTransactions).values({householdId,memberId,eventKey:`quran:review:${surah}:${reviewNumber}`,points,createdAt:now}).onConflictDoNothing().returning({points:xpTransactions.points}) : [];
    return { awardedXp:award[0]?.points ?? 0, alreadyRecorded:false, revision:revisionSchedule(completed.verifiedAt,review,timezone,now) };
  });
}

export async function getQuranProgress(householdId: string, memberId: number) {
  const [member] = await db.select({ id: members.id }).from(members).where(and(eq(members.householdId, householdId), eq(members.id, memberId)));
  if (!member) throw new QuranNotFound("Family member not found");
  const goals = await db.select().from(quranGoals).where(and(eq(quranGoals.householdId, householdId), eq(quranGoals.memberId, memberId)));
  const ayat = await db.select().from(quranAyahProgress).where(and(eq(quranAyahProgress.householdId, householdId), eq(quranAyahProgress.memberId, memberId)));
  const completed = await db.select().from(quranSurahProgress).where(and(eq(quranSurahProgress.householdId, householdId), eq(quranSurahProgress.memberId, memberId)));
  const reviews = await db.select().from(quranReviews).where(and(eq(quranReviews.householdId,householdId),eq(quranReviews.memberId,memberId))).orderBy(desc(quranReviews.reviewNumber));
  const [balance] = await db.select({ lifetimeXp: sql<number>`coalesce(sum(case when ${xpTransactions.points} > 0 then ${xpTransactions.points} else 0 end), 0)`, spendableXp: sql<number>`coalesce(sum(${xpTransactions.points}), 0)` }).from(xpTransactions).where(and(eq(xpTransactions.householdId, householdId), eq(xpTransactions.memberId, memberId)));
  const { timezone } = await getHousehold(householdId);
  const activity = await db.select({createdAt:xpTransactions.createdAt}).from(xpTransactions).where(and(eq(xpTransactions.householdId,householdId),eq(xpTransactions.memberId,memberId),sql`${xpTransactions.eventKey} like 'quran:ayah:%' and ${xpTransactions.points} > 0`));
  const achievements = quranAchievements({ayat:ayat.length,surahs:completed.length,activity:activity.map(a=>a.createdAt),timezone});
  return { memberId, ...balance, achievements, goals: goals.map(goal => {
    const verifiedAyat = ayat.filter(a => a.surah === goal.surah).map(a => a.ayah).sort((a,b)=>a-b);
    const summary = summarizeAssignment(goal.surah, verifiedAyat, goal.dailyTarget, {
      startAyah: goal.startAyah ?? 1,
      endAyah: goal.endAyah ?? ayahCount(goal.surah),
    });
    const today = todayRange(goal, timezone);
    const target = today && summarizeAssignment(goal.surah, verifiedAyat, 1, today);
    const completion = completed.find(c=>c.surah===goal.surah);
    const revision = completion ? revisionSchedule(completion.verifiedAt,reviews.find(r=>r.surah===goal.surah),timezone) : null;
    return { ...goal, ...summary, today, revision,
      nextAyat: target?.nextAyat ?? summary.nextAyat,
      verifiedAyat, fullSurahVerified: completed.some(c => c.surah === goal.surah) };
  }) };
}
