import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeAssignment, ayahCount, summarizeProgress, verificationAward, completionAward } from "./quran-progress";

test("canonical Hafs/Kufan ayah counts cover all 114 surahs and 6236 ayat", () => {
  assert.equal(Array.from({length:114}, (_,i) => ayahCount(i+1)).reduce((a,b)=>a+b,0),6236);
  assert.equal(ayahCount(113),5);
  assert.equal(ayahCount(78),40);
  assert.throws(()=>ayahCount(115));
});
test("progress is deduplicated and next ayat fill gaps", () => {
  assert.deepEqual(summarizeProgress(113,[1,1,3],2),{total:5,memorized:2,percent:40,complete:false,nextAyat:[2,4]});
  assert.throws(()=>summarizeProgress(113,[6],1));
  assert.throws(()=>summarizeProgress(113,[],0));
});
test("weighted awards and repeated checks", () => {
  for(const [surah,total] of [[113,5],[78,40]] as const){
    const all=Array.from({length:total},(_,i)=>i+1);
    const xp=all.reduce((sum,a,i)=>sum+verificationAward(surah,a,all.slice(0,i)),0);
    assert.equal(xp+completionAward(surah,all,false),total*15);
    assert.equal(verificationAward(surah,1,all),0);
    assert.equal(completionAward(surah,all,true),0);
    assert.equal(completionAward(surah,all.slice(1),false),0);
  }
});
test("configurable rates and invalid inputs",()=>{
  assert.equal(verificationAward(113,1,[],{ayahXp:12,completionXpPerAyah:2}),12);
  assert.equal(completionAward(113,[1,2,3,4,5],false,{ayahXp:12,completionXpPerAyah:2}),10);
  assert.throws(()=>verificationAward(113,0,[]));
  assert.throws(()=>verificationAward(113,1,[],{ayahXp:-1,completionXpPerAyah:5}));
});


test("assignment bounds are inclusive and independent of surah completion", () => {
  const range = { startAyah: 5, endAyah: 8 };
  const summary = summarizeAssignment(78, [1, 5, 5, 7, 9], 10, range);
  assert.deepEqual(summary.nextAyat, [6, 8]);
  assert.equal(summary.assignmentMemorized, 2);
  assert.equal(summary.memorized, 4);
  const done = summarizeAssignment(78, [40], 1, { startAyah: 40, endAyah: 40 });
  assert.equal(done.assignmentComplete, true);
  assert.equal(done.complete, false);
  assert.deepEqual(done.nextAyat, []);
  for (const [startAyah,endAyah] of [[0,1],[5,4],[2,41],[1.5,3]] as const) {
    assert.throws(()=>summarizeAssignment(78, [], 1, {startAyah,endAyah}), RangeError);
  }
});
