import { db, members, quranGoals, quranAyahProgress, quranSurahProgress, xpTransactions } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { ayahCount, summarizeProgress, summarizeAssignment, type AssignmentRange, verificationAward, completionAward, defaultScoring, type Scoring } from "./quran-progress";

import { getHousehold, localDay } from "./household";
import { quranAchievements } from "./quran-achievements";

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

export async function verifyQuranAyah(householdId: string, memberId: number, surah: number, ayah: number, previouslyMemorized = false) {
  verificationAward(surah, ayah, []);
  const { timezone } = await getHousehold(householdId);
  const where = scope(householdId, memberId, surah);
  return db.transaction(async tx => {
    const [goal] = await tx.select().from(quranGoals).where(where.goal);
    if (!goal) throw new QuranNotFound("Quran goal not found");
    const target = todayRange(goal, timezone);
    if (target !== null && (ayah < target.startAyah || ayah > target.endAyah)) throw new QuranConflict("Today's target changed. Refresh the journey.");
    if (target === null && (ayah < (goal.startAyah ?? 1) || ayah > (goal.endAyah ?? ayahCount(surah)))) {
      throw new QuranConflict("This ayah is outside the current assignment. Refresh the journey.");
    }
    const now = Date.now();
    const inserted = await tx.insert(quranAyahProgress).values({ householdId, memberId, surah, ayah, verifiedAt: now }).onConflictDoNothing().returning({ ayah: quranAyahProgress.ayah });
    if (!inserted.length) return { awardedXp: 0, alreadyVerified: true };
    const points = previouslyMemorized ? 0 : verificationAward(surah, ayah, [], goal);
    const award = await tx.insert(xpTransactions).values({ householdId, memberId, eventKey: `quran:ayah:${surah}:${ayah}`, points, createdAt: now }).onConflictDoNothing().returning({ points: xpTransactions.points });
    return { awardedXp: award[0]?.points ?? 0, alreadyVerified: false };
  });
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

export async function getQuranProgress(householdId: string, memberId: number) {
  const [member] = await db.select({ id: members.id }).from(members).where(and(eq(members.householdId, householdId), eq(members.id, memberId)));
  if (!member) throw new QuranNotFound("Family member not found");
  const goals = await db.select().from(quranGoals).where(and(eq(quranGoals.householdId, householdId), eq(quranGoals.memberId, memberId)));
  const ayat = await db.select().from(quranAyahProgress).where(and(eq(quranAyahProgress.householdId, householdId), eq(quranAyahProgress.memberId, memberId)));
  const completed = await db.select().from(quranSurahProgress).where(and(eq(quranSurahProgress.householdId, householdId), eq(quranSurahProgress.memberId, memberId)));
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
    return { ...goal, ...summary, today,
      nextAyat: target?.nextAyat ?? summary.nextAyat,
      verifiedAyat, fullSurahVerified: completed.some(c => c.surah === goal.surah) };
  }) };
}
