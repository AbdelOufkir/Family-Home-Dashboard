import { test } from "node:test";
import assert from "node:assert/strict";
import { db, members, quranSurahProgress, quranAyahProgress, xpTransactions, runMigrations } from "@workspace/db";
import { eq } from "drizzle-orm";
import { todayRange, setTodayTarget, saveQuranGoal, setQuranGoalPaused, backfillQuranAyat, backfillTimestamp, verifyQuranAyah, verifyFullSurah, recordQuranReview, getQuranProgress, QuranConflict, QuranNotFound } from "./quran-store";
test("persists weighted progress and isolates household records",async()=>{
  await runMigrations();
  const householdId="quran-test-a";
  const [member]=await db.insert(members).values({householdId,name:"Test",color:"#000000",role:"child"}).returning();
  assert.ok(member);
  try {
    await saveQuranGoal(householdId,member.id,113,2);
    await assert.rejects(saveQuranGoal("quran-test-b",member.id,113,2),QuranNotFound);
    await assert.rejects(getQuranProgress("quran-test-b",member.id),QuranNotFound);
    await assert.rejects(verifyQuranAyah("quran-test-b",member.id,113,1),QuranNotFound);
    await assert.rejects(verifyFullSurah(householdId,member.id,113),QuranConflict);
    for(let a=1;a<=5;a++) assert.equal((await verifyQuranAyah(householdId,member.id,113,a)).awardedXp,10);
    assert.equal((await verifyQuranAyah(householdId,member.id,113,1)).awardedXp,0);
    assert.equal((await verifyFullSurah(householdId,member.id,113)).awardedXp,25);
    assert.equal((await verifyFullSurah(householdId,member.id,113)).awardedXp,0);
    await saveQuranGoal(householdId,member.id,114,1);
    assert.equal((await verifyQuranAyah(householdId,member.id,114,1,true)).awardedXp,0);
    const progress=await getQuranProgress(householdId,member.id);
    assert.equal(progress.lifetimeXp,75);
    assert.equal(progress.spendableXp,75);
    assert.equal(progress.goals.find(g=>g.surah===113)?.fullSurahVerified,true);

    const assign = (startAyah:number, endAyah:number) =>
      saveQuranGoal(householdId, member.id, 78, 1, undefined, { startAyah, endAyah });
    const read = async () => (await getQuranProgress(householdId, member.id)).goals.find(g=>g.surah===78);
    await assign(5,6);
    assert.deepEqual((await read())?.nextAyat,[5]);
    await assert.rejects(verifyQuranAyah(householdId, member.id, 78, 4), QuranConflict);
    await assert.rejects(verifyQuranAyah(householdId, member.id, 78, 7), QuranConflict);
    for (const ayah of [5,6]) await verifyQuranAyah(householdId, member.id, 78, ayah);
    assert.equal((await read())?.assignmentComplete,true);
    await assert.rejects(verifyFullSurah(householdId, member.id, 78), QuranConflict);
    await assign(6,8);
    assert.deepEqual((await read())?.nextAyat,[7]);
    assert.equal((await read())?.assignmentMemorized,1);
    assert.equal((await verifyQuranAyah(householdId,member.id,78,6)).awardedXp,0);
    assert.equal((await getQuranProgress(householdId, member.id)).lifetimeXp,95);
    const target = (startAyah:number, endAyah=startAyah) => setTodayTarget(householdId, member.id, 78, {startAyah,endAyah});
    await assert.rejects(target(41), RangeError);
    await assert.rejects(setTodayTarget("quran-test-b", member.id, 78, {startAyah:7,endAyah:8}), QuranNotFound);
    await target(8);
    assert.deepEqual((await read())?.nextAyat,[8]);
    await assert.rejects(verifyQuranAyah(householdId, member.id, 78, 7), QuranConflict);
    await assert.rejects(target(10,9),RangeError);
    await target(10,11);
    assert.equal((await verifyQuranAyah(householdId, member.id, 78, 10)).awardedXp,10);
    assert.equal((await verifyQuranAyah(householdId, member.id, 78, 10)).awardedXp,0);
    assert.deepEqual((await read())?.nextAyat,[11]);
    await verifyQuranAyah(householdId,member.id,78,11);
    assert.deepEqual((await read())?.nextAyat,[]);
    await setTodayTarget(householdId,member.id,78,null);
    assert.deepEqual((await read())?.nextAyat,[7]);
    assert.equal((await read())?.endAyah,8);
  } finally { await db.delete(members).where(eq(members.id,member.id)); }
});


test("today's target expires at household midnight", () => {
  const goal = {targetStart: 5, targetEnd: 8, targetSetAt: Date.parse("2026-12-21T23:00:00Z")};
  assert.deepEqual(todayRange(goal, "America/New_York", Date.parse("2026-12-22T04:59:59Z")),{startAyah:5,endAyah:8});
  assert.equal(todayRange(goal, "America/New_York", Date.parse("2026-12-22T05:00:00Z")),null);
});

test("Muraja’ah persists schedule and weighted points, rejects early reviews and duplicate awards",async()=>{
  await runMigrations();
  const householdId="quran-review-test";
  const [member]=await db.insert(members).values({householdId,name:"Review",color:"#000000",role:"child"}).returning();
  assert.ok(member);
  try {
    await saveQuranGoal(householdId,member.id,112,1);
    const at=Date.parse("2026-12-01T17:00:00-05:00");
    const tomorrow=at+86400000;
    await assert.rejects(recordQuranReview(householdId,member.id,112,"fluent",0,tomorrow),QuranNotFound);
    for(let a=1;a<=4;a++) await verifyQuranAyah(householdId,member.id,112,a);
    await verifyFullSurah(householdId,member.id,112);
    await db.update(quranSurahProgress).set({verifiedAt:at}).where(eq(quranSurahProgress.memberId,member.id));
    await assert.rejects(recordQuranReview("other-household",member.id,112,"fluent",0,tomorrow),QuranNotFound);
    await assert.rejects(recordQuranReview(householdId,member.id,112,"fluent",0,at),QuranConflict);
    const first=await recordQuranReview(householdId,member.id,112,"fluent",0,tomorrow);
    assert.equal(first.awardedXp,4);
    assert.equal(first.revision.intervalDays,3);
    assert.equal(first.revision.dueDay,"2026-12-05");
    const duplicate=await recordQuranReview(householdId,member.id,112,"fluent",0,tomorrow);
    assert.equal(duplicate.alreadyRecorded,true);
    assert.equal(duplicate.awardedXp,0);
    await assert.rejects(recordQuranReview(householdId,member.id,112,"needs-practice",0,tomorrow),QuranConflict);
    await assert.rejects(recordQuranReview(householdId,member.id,112,"fluent",1,tomorrow),QuranConflict);
    const next=await recordQuranReview(householdId,member.id,112,"needs-practice",1,tomorrow+3*86400000);
    assert.equal(next.awardedXp,0);
    assert.equal(next.revision.intervalDays,1);
    const progress=await getQuranProgress(householdId,member.id);
    assert.equal(progress.lifetimeXp,64);
    assert.equal(progress.goals[0]?.revision?.reviewCount,2);
    assert.equal(progress.goals[0]?.revision?.lastOutcome,"needs-practice");
    assert.equal(progress.goals[0]?.fullSurahVerified,true);
  } finally { await db.delete(members).where(eq(members.id,member.id)); }
});

test("pause and resume preserve the assignment, verification history and XP", async () => {
  await runMigrations();
  const householdId = "quran-pause-test";
  const [member] = await db.insert(members).values({householdId,name:"Pause",color:"#000000",role:"child"}).returning();
  assert.ok(member);
  try {
    await saveQuranGoal(householdId, member.id, 78, 2, undefined, {startAyah: 5, endAyah: 8});
    await verifyQuranAyah(householdId, member.id, 78, 5);
    await setTodayTarget(householdId, member.id, 78, {startAyah: 6, endAyah: 7});
    assert.equal((await getQuranProgress(householdId, member.id)).goals[0]?.paused, false);
    await assert.rejects(setQuranGoalPaused("other-household", member.id, 78, true), QuranNotFound);
    await setQuranGoalPaused(householdId, member.id, 78, true);
    await saveQuranGoal(householdId, member.id, 78, 2, undefined, {startAyah: 5, endAyah: 8});
    const paused = await getQuranProgress(householdId, member.id);
    assert.equal(paused.goals[0]?.paused, true);
    assert.equal(paused.lifetimeXp, 10);
    assert.deepEqual(paused.goals[0]?.verifiedAyat, [5]);
    assert.deepEqual(paused.goals[0]?.today, {startAyah: 6, endAyah: 7});
    await setQuranGoalPaused(householdId, member.id, 78, false);
    const resumed = await getQuranProgress(householdId, member.id);
    assert.equal(resumed.goals[0]?.paused, false);
    assert.deepEqual(resumed.goals[0]?.nextAyat, [6]);
    assert.equal(resumed.lifetimeXp, 10);
  } finally { await db.delete(members).where(eq(members.id,member.id)); }
});

test("historical range uses the household calendar date, supports paused journeys, and does not duplicate XP", async () => {
  await runMigrations();
  const householdId = "quran-backfill-test";
  const [member] = await db.insert(members).values({householdId,name:"Backfill",color:"#000000",role:"child"}).returning();
  assert.ok(member);
  try {
    const today = new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    const yesterday = new Date(Date.parse(today+"T00:00:00Z")-86400000).toISOString().slice(0,10);
    await saveQuranGoal(householdId,member.id,78,1,undefined,{startAyah:10,endAyah:12});
    await setTodayTarget(householdId,member.id,78,{startAyah:10,endAyah:11});
    await verifyQuranAyah(householdId,member.id,78,10);
    await setQuranGoalPaused(householdId,member.id,78,true);
    const log = (date:string,startAyah:number,endAyah:number,imported=false) => backfillQuranAyat(householdId,member.id,78,date,{startAyah,endAyah},imported);
    await assert.rejects(log(today,5,6),RangeError);
    await assert.rejects(log("2026-02-30",5,6),RangeError);
    await assert.rejects(log(yesterday,0,6),RangeError);
    await assert.rejects(log(yesterday,7,6),RangeError);
    await assert.rejects(log(yesterday,40,41),RangeError);
    await assert.rejects(backfillQuranAyat("other-household",member.id,78,yesterday,{startAyah:5,endAyah:6}),QuranNotFound);
    assert.deepEqual(await log(yesterday,5,6),{awardedXp:20,verifiedCount:2,alreadyVerified:false});
    assert.deepEqual(await log(yesterday,6,7),{awardedXp:10,verifiedCount:1,alreadyVerified:false});
    assert.deepEqual(await log(yesterday,5,7),{awardedXp:0,verifiedCount:0,alreadyVerified:true});
    assert.deepEqual(await log(yesterday,8,8,true),{awardedXp:0,verifiedCount:1,alreadyVerified:false});
    const progress = await getQuranProgress(householdId,member.id);
    assert.equal(progress.lifetimeXp,40);
    assert.equal(progress.achievements.currentStreak,2);
    assert.equal(progress.goals[0]?.paused,true);
    assert.deepEqual(progress.goals[0]?.today,{startAyah:10,endAyah:11});
    assert.deepEqual(progress.goals[0]?.verifiedAyat,[5,6,7,8,10]);
    const stamp = backfillTimestamp(yesterday,"America/New_York");
    const ayat = await db.select().from(quranAyahProgress).where(eq(quranAyahProgress.memberId,member.id));
    const xp = await db.select().from(xpTransactions).where(eq(xpTransactions.memberId,member.id));
    assert.equal(ayat.find(a=>a.ayah===5)?.verifiedAt,stamp);
    assert.equal(xp.find(a=>a.eventKey==="quran:ayah:78:5")?.createdAt,stamp);
    assert.notEqual(ayat.find(a=>a.ayah===10)?.verifiedAt,stamp);
  } finally { await db.delete(members).where(eq(members.id,member.id)); }
});

test("backfill timestamp respects DST and rejects future and impossible dates", () => {
  const now = Date.parse("2026-03-10T00:00:00Z");
  assert.equal(backfillTimestamp("2026-03-07","America/New_York",now),Date.parse("2026-03-07T17:00:00Z"));
  assert.equal(backfillTimestamp("2026-03-08","America/New_York",now),Date.parse("2026-03-08T16:00:00Z"));
  assert.throws(()=>backfillTimestamp("2026-03-09","America/New_York",now),RangeError);
  assert.throws(()=>backfillTimestamp("2026-02-30","America/New_York",now),RangeError);
});
