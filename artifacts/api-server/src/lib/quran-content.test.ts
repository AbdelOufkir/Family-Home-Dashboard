import { test } from "node:test";
import assert from "node:assert/strict";
import { parseQuranChapter, parseQuranCatalog } from "./quran-content";
import { ayahCount } from "./quran-progress";
const sample = { code: 200, data: { number: 112, name: "الإخلاص", englishName: "Al-Ikhlas", numberOfAyahs: 4, edition: { identifier: "quran-uthmani", language: "ar" }, ayahs: Array.from({length:4},(_,i)=>({numberInSurah:i+1,text:"اختبار"})) } };
test("validates edition, chapter identity and verse sequence", () => {
  assert.equal(parseQuranChapter(sample,112).ayahs.length,4);
  assert.throws(()=>parseQuranChapter(sample,113));
  assert.throws(()=>parseQuranChapter({...sample,data:{...sample.data,ayahs:sample.data.ayahs.slice(1)}},112));
  assert.throws(()=>parseQuranChapter({...sample,data:{...sample.data,edition:{identifier:"other",language:"ar"}}},112));
});
test("rejects missing, duplicate or misnumbered chapters",()=>{
  const data=Array.from({length:114},(_,i)=>({number:i+1,name:"اسم",englishName:"Test",numberOfAyahs:ayahCount(i+1)}));
  assert.equal(parseQuranCatalog({code:200,data}).length,114);
  assert.throws(()=>parseQuranCatalog({code:200,data:data.slice(1)}));
  assert.throws(()=>parseQuranCatalog({code:200,data:[data[1],...data.slice(1)]}));
});

test("practice audio uses canonical absolute ayah numbers and the trusted reciter", () => {
  const chapter = parseQuranChapter(sample,112);
  assert.equal(chapter.reciter, "Mishary Rashid Alafasy");
  assert.equal(chapter.ayahs[0]?.audioUrl, "https://cdn.islamic.network/quran/audio/128/ar.alafasy/6222.mp3");
  assert.equal(chapter.ayahs[3]?.audioUrl, "https://cdn.islamic.network/quran/audio/128/ar.alafasy/6225.mp3");
  const first = { ...sample, data: { ...sample.data, number: 1, numberOfAyahs: 7, ayahs: Array.from({length:7},(_,i)=>({numberInSurah:i+1,text:"اختبار"})) } };
  assert.match(parseQuranChapter(first,1).ayahs[0]!.audioUrl, /\/1\.mp3$/);
  const last = { ...sample, data: { ...sample.data, number: 114, numberOfAyahs: 6, ayahs: Array.from({length:6},(_,i)=>({numberInSurah:i+1,text:"اختبار"})) } };
  assert.match(parseQuranChapter(last,114).ayahs[5]!.audioUrl, /\/6236\.mp3$/);
});
