import { test } from "node:test";
import assert from "node:assert/strict";
import { AZAN_SCENES, azanScenePrayer } from "./azan-scene.ts";

test("each daily prayer has a distinct scene, and only playing prayers show it", () => {
  for (const prayer of ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]) {
    assert.equal(azanScenePrayer(prayer, true), prayer);
    assert.equal(azanScenePrayer(prayer, false), null);
  }
  assert.equal(new Set(Object.values(AZAN_SCENES).map(scene => scene.arabic)).size, 5);
  for (const value of [null, "Test", "Sunrise", "constructor", "toString"]) {
    assert.equal(azanScenePrayer(value, true), null);
  }
});
