import { test } from "node:test";
import assert from "node:assert/strict";
import { db, members, runMigrations } from "@workspace/db";
import { eq } from "drizzle-orm";
import { saveQuranGoal, verifyQuranAyah, verifyFullSurah, getQuranProgress, QuranConflict, QuranNotFound } from "./quran-store";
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
  } finally { await db.delete(members).where(eq(members.id,member.id)); }
});
