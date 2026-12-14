import { test } from "node:test";
import assert from "node:assert/strict";
import { finalizeWave, voiceFor } from "./speech";

test("selects English and Arabic voices", () => {
  assert.equal(voiceFor("Dinner is ready!"), "en-us");
  assert.equal(voiceFor("📢 حان وقت الصلاة"), "ar");
});

test("rejects invalid audio and fixes streaming WAV lengths", () => {
  assert.equal(finalizeWave(Buffer.alloc(10)), null);
  assert.equal(finalizeWave(Buffer.alloc(80)), null);
  const wav = Buffer.alloc(100);
  wav.write("RIFF", 0);
  wav.write("WAVE", 8);
  wav.write("data", 36);
  assert.equal(finalizeWave(wav), wav);
  assert.equal(wav.readUInt32LE(4), 92);
  assert.equal(wav.readUInt32LE(40), 56);
});
