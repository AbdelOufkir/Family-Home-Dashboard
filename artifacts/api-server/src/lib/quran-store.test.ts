import { test } from "node:test";
import assert from "node:assert/strict";
import { db, members, runMigrations } from "@workspace/db";
import { eq } from "drizzle-orm";
import { todayRange, setTodayTarget, saveQuranGoal, verifyQuranAyah, verifyFullSurah, getQuranProgress, QuranConflict, QuranNotFound } from "./quran-store";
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
