import { test } from "node:test";
import assert from "node:assert/strict";
import { activityStreaks,quranAchievements } from "./quran-achievements";
const at=(s:string)=>Date.parse(s);
test("streaks deduplicate days and handle local midnight and DST",()=>{
  const activity=["2026-03-06T23:00:00-05:00","2026-03-07T23:59:00-05:00","2026-03-08T00:01:00-05:00","2026-03-08T23:00:00-04:00"].map(at);
  const now=at("2026-03-09T12:00:00-04:00");
  assert.deepEqual(activityStreaks(activity,"America/New_York",now),{currentStreak:3,bestStreak:3,practicedToday:false});
  assert.equal(activityStreaks(activity,"America/New_York",at("2026-03-10T12:00:00-04:00")).currentStreak,0);
});
test("earned milestones use verified counts and best streak survives a break",()=>{
  const activity=Array.from({length:7},(_,i)=>Date.UTC(2026,0,i+1,12));
  const a=quranAchievements({ayat:100,surahs:1,activity,timezone:"UTC",now:Date.UTC(2026,0,20)});
  assert.equal(a.currentStreak,0);assert.equal(a.bestStreak,7);
  assert.equal(a.badges.find(b=>b.id==="week")?.unlocked,true);
  assert.equal(a.badges.find(b=>b.id==="hundred")?.unlocked,true);
  assert.equal(a.badges.find(b=>b.id==="thousand")?.unlocked,false);
});
