import assert from "node:assert/strict";
import { test } from "node:test";
import { pluginDefinitions, prayerConfig } from "./plugins";

test("prayer settings saved before the Azan existed load with the Azan on for all five", () => {
  assert.deepEqual(prayerConfig.parse({}), { azan: true, azanPrayers: ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"], volume: 0.8 });
});

test("chosen prayers keep the day's order and unknown names or extra fields are refused", () => {
  assert.deepEqual(prayerConfig.parse({ azan: true, azanPrayers: ["Isha", "Dhuhr"], volume: 0.5 }).azanPrayers, ["Dhuhr", "Isha"]);
  assert.throws(() => prayerConfig.parse({ azanPrayers: ["Sunrise"] }));
  assert.throws(() => prayerConfig.parse({ volume: 2 }));
  assert.throws(() => prayerConfig.parse({ items: [] }));
});

test("the prayer-times module is configurable and its defaults are valid", () => {
  const def = pluginDefinitions.find(d => d.id === "prayer-times")!;
  assert.equal(def.configKind, "prayer");
  assert.deepEqual(def.validateConfig(def.defaultConfig), def.defaultConfig);
});
