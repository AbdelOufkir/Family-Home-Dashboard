import assert from "node:assert/strict";
import { test } from "node:test";
import { db, householdPlugins, households, runMigrations } from "@workspace/db";
import { defaultSettings, getHousehold } from "./household";
import { adhkarConfig, listHouseholdPlugins, pluginDefinitions, prayerConfig, validatePluginUpdate } from "./plugins";

test("prayer settings saved before the Azan existed load with the Azan on for all five", () => {
  assert.deepEqual(prayerConfig.parse({}), { azan: true, azanVisual: true, azanPrayers: ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"], volume: 0.8 });
});

test("chosen prayers keep the day's order and unknown names or extra fields are refused", () => {
  assert.deepEqual(prayerConfig.parse({ azan: true, azanVisual: true, azanPrayers: ["Isha", "Dhuhr"], volume: 0.5 }).azanPrayers, ["Dhuhr", "Isha"]);
  assert.throws(() => prayerConfig.parse({ azanPrayers: ["Sunrise"] }));
  assert.throws(() => prayerConfig.parse({ volume: 2 }));
  assert.throws(() => prayerConfig.parse({ items: [] }));
  assert.equal(prayerConfig.parse({ azanVisual: false }).azanVisual, false);
  assert.throws(() => prayerConfig.parse({ azanVisual: "false" }));
});

test("adhkar links saved in the prayer settings for a while no longer break them", () => {
  assert.deepEqual(prayerConfig.parse({ azan: true, azanPrayers: ["Asr"], volume: 0.7, morningAdhkarUrl: "https://example.org/m.mp3", eveningAdhkarSeconds: 600, adhkarVolume: 0.5 }),
    { azan: true, azanVisual: true, azanPrayers: ["Asr"], volume: 0.7 });
});

test("adhkar texts saved before audio existed load with audio off; links must be https", () => {
  const old = { items: [{ text: "سبحان الله", source: "" }], rotationSeconds: 30 };
  assert.deepEqual(adhkarConfig.parse(old), { ...old, morningAdhkarUrl: "", eveningAdhkarUrl: "", morningAdhkarSeconds: 0, eveningAdhkarSeconds: 0, adhkarVolume: 0.6, customAdhkar: [] });
  assert.equal(adhkarConfig.parse({ ...old, morningAdhkarUrl: " https://www.youtube.com/watch?v=abc123DEF45 " }).morningAdhkarUrl, "https://www.youtube.com/watch?v=abc123DEF45");
  assert.throws(() => adhkarConfig.parse({ ...old, eveningAdhkarUrl: "http://example.com/a.mp3" }));
  assert.throws(() => adhkarConfig.parse({ ...old, eveningAdhkarUrl: "javascript:alert(1)" }));
});

test("Adhkar can be switched on with only a link, but not with nothing", () => {
  const def = pluginDefinitions.find(d => d.id === "adhkar")!;
  assert.equal(def.configKind, "adhkar");
  assert.throws(() => validatePluginUpdate(def, def.defaultConfig, true), /Add at least one text, or a morning or evening adhkar link/);
  assert.equal(validatePluginUpdate(def, { ...def.defaultConfig, eveningAdhkarUrl: "https://example.org/e.mp3" }, true).eveningAdhkarUrl, "https://example.org/e.mp3");
  // Book quotes and the other text modules still need an entry.
  const quotes = pluginDefinitions.find(d => d.id === "book-quotes")!;
  assert.throws(() => validatePluginUpdate(quotes, { ...quotes.defaultConfig, eveningAdhkarUrl: "https://example.org/e.mp3" }, true));
});

test("links saved under prayer times move to the Adhkar module, which then plays them", async () => {
  await runMigrations();
  const householdId = "legacy-adhkar";
  await db.insert(households).values({ id: householdId, preferences: defaultSettings, onboarded: true });
  await db.insert(householdPlugins).values({ householdId, pluginId: "prayer-times", enabled: true, configVersion: 1, position: 1,
    config: { azan: true, azanPrayers: ["Maghrib"], volume: 0.8, morningAdhkarUrl: "", eveningAdhkarUrl: "https://example.org/evening.mp3", morningAdhkarSeconds: 0, eveningAdhkarSeconds: 900, adhkarVolume: 0.4 } });
  let list = await listHouseholdPlugins(householdId);
  const adhkar = list.find(p => p.id === "adhkar")!;
  assert.equal(adhkar.enabled, true);
  assert.equal(adhkar.config.eveningAdhkarUrl, "https://example.org/evening.mp3");
  assert.equal(adhkar.config.eveningAdhkarSeconds, 900);
  assert.equal(adhkar.config.adhkarVolume, 0.4);
  assert.deepEqual(adhkar.config.items, []);
  assert.deepEqual(list.find(p => p.id === "prayer-times")!.config, { azan: true, azanVisual: true, azanPrayers: ["Maghrib"], volume: 0.8 });

  // Once the Adhkar module is saved (here: link cleared, switched off), its own settings win.
  await db.insert(householdPlugins).values({ householdId, pluginId: "adhkar", enabled: false, configVersion: 1, position: 5,
    config: { items: [], rotationSeconds: 30, morningAdhkarUrl: "", eveningAdhkarUrl: "", morningAdhkarSeconds: 0, eveningAdhkarSeconds: 0, adhkarVolume: 0.6 } });
  list = await listHouseholdPlugins(householdId);
  assert.equal(list.find(p => p.id === "adhkar")!.enabled, false);
  assert.equal(list.find(p => p.id === "adhkar")!.config.eveningAdhkarUrl, "");
});

test("custom adhkar can enable the module and invalid schedules are rejected", () => {
  const def = pluginDefinitions.find(d => d.id === "adhkar")!;
  const entry = { id: "after-school", title: "After school", url: "https://example.org/a.mp3", time: "16:30" };
  const config = { ...def.defaultConfig, customAdhkar: [entry] };
  assert.deepEqual(validatePluginUpdate(def, config, true).customAdhkar, [{ ...entry, days: [0,1,2,3,4,5,6], enabled: true }]);
  const scheduled = { ...entry, days: [1,5], enabled: false };
  assert.deepEqual(validatePluginUpdate(def, { ...config, customAdhkar: [scheduled] }, true).customAdhkar, [scheduled]);
  for (const days of [[], [5,5], [7], [-1], [1.5]]) {
    assert.throws(() => adhkarConfig.parse({ ...config, customAdhkar: [{ ...entry, days }] }));
  }
  assert.throws(() => adhkarConfig.parse({ ...config, customAdhkar: [{ ...entry, time: "25:00" }] }));
  assert.throws(() => adhkarConfig.parse({ ...config, customAdhkar: [entry, entry] }));
});

test("schoolwork defaults to 4–9 PM and validates custom wall hours and weekdays", () => {
  const def = pluginDefinitions.find(d => d.id === "schoolwork")!;
  const config = (values: object) => validatePluginUpdate(def, values, true);
  assert.deepEqual(config({}), { focusEnabled: true, focusStart: "16:00", focusEnd: "21:00", focusDays: [0,1,2,3,4,5,6] });
  assert.equal(config({ focusEnabled: false }).focusEnabled, false);
  assert.deepEqual(config({ focusDays: [1,3] }).focusDays, [1,3]);
  for (const invalid of [{ focusStart: "25:00" }, { focusEnd: "16:00" }, { focusEnd: "09:00" },
    { focusDays: [0,0] }, { focusDays: [] }, { focusDays: [7] }]) assert.throws(() => config(invalid));
});

test("household wall preferences survive validation and require a complete week", async () => {
  const { GetSettingsResponse, SaveSettingsBody } = await import("@workspace/api-zod");
  const prefs = { ...defaultSettings, wallMode: "dark", wallWeek: Array(7).fill("shukr"), speechEngine: "kitten-nano", speechVoice: "jasper" };
  assert.deepEqual(GetSettingsResponse.parse(SaveSettingsBody.parse(prefs)), prefs);
  await runMigrations();
  await db.insert(households).values({ id: "wall-preferences", preferences: SaveSettingsBody.parse(prefs), onboarded: true });
  assert.deepEqual(await getHousehold("wall-preferences"), prefs);
  assert.throws(() => SaveSettingsBody.parse({ ...prefs, wallMode: "other" }));
  assert.throws(() => SaveSettingsBody.parse({ ...prefs, speechEngine: "unknown" }));
  assert.throws(() => SaveSettingsBody.parse({ ...prefs, speechVoice: "unknown" }));
  assert.throws(() => SaveSettingsBody.parse({ ...prefs, wallWeek: ["sabr"] }));
  assert.throws(() => SaveSettingsBody.parse({ ...prefs, wallWeek: Array(7).fill("bad") }));
  assert.deepEqual(GetSettingsResponse.parse(defaultSettings), defaultSettings);
});

test("weekdays and weekends persist separately while incomplete or invalid schedules are rejected", async () => {
  await runMigrations();
  const { SaveSettingsBody } = await import("@workspace/api-zod");
  const weekday = ["05:00", "08:00", "15:00", "21:00", "23:00"];
  const weekend = ["07:00", "10:00", "", "21:30", "23:30"];
  const prefs = { ...defaultSettings, wallRoutines: [weekday, weekend] };
  await db.insert(households).values({ id: "routines", preferences: SaveSettingsBody.parse(prefs), onboarded: true });
  assert.deepEqual(await getHousehold("routines"), prefs);
  for (const wallRoutines of [[weekday], [weekday, []], [weekday, ["25:00", "", "", "", ""]]]) {
    assert.throws(() => SaveSettingsBody.parse({ ...prefs, wallRoutines }));
  }
});

test("Quran wall audio is opt-in and validates time, repetitions and volume", () => {
  const def = pluginDefinitions.find(d => d.id === "quran-journey")!;
  assert.equal(def.configKind, "quran");
  const config = (value: unknown) => def.validateConfig(value);
  assert.deepEqual(config({}), { quranAutoPlay: false, quranStart: "17:00", quranEnd: "17:30", quranRepeats: 3, volume: 0.6 });
  assert.equal(config({ quranAutoPlay: true, quranRepeats: 5 }).quranAutoPlay, true);
  for (const value of [{ quranStart: "25:00" }, { quranEnd: "16:00" }, { quranRepeats: 2 }, { volume: 2 }])
    assert.throws(() => config(value));
});

test("custom adhkar weekdays and enabled state survive API request and response parsing", async () => {
  const { UpdatePluginBody, UpdatePluginResponse, ListPluginsResponse, ReorderPluginsResponse } = await import("@workspace/api-zod");
  const def = pluginDefinitions.find(d => d.id === "adhkar")!;
  const customAdhkar = [{ id: "friday", title: "Al-Kahf", url: "https://example.org/a.mp3", time: "08:00", days: [5], enabled: false }];
  const config = { ...def.defaultConfig, customAdhkar };
  const request = UpdatePluginBody.parse({ enabled: true, config });
  assert.deepEqual(request.config.customAdhkar, customAdhkar);
  const validated = validatePluginUpdate(def, request.config, true);
  const { defaultConfig, defaultEnabled, validateConfig, ...manifest } = def;
  const response = { ...manifest, enabled: true, order: 0, config: validated };
  assert.deepEqual(UpdatePluginResponse.parse(response).config.customAdhkar, customAdhkar);
  assert.deepEqual(ListPluginsResponse.parse([response])[0]!.config.customAdhkar, customAdhkar);
  assert.deepEqual(ReorderPluginsResponse.parse([response])[0]!.config.customAdhkar, customAdhkar);
});

test("flight itineraries validate chronology, unique IDs, offsets and unknown fields", () => {
  const def = pluginDefinitions.find(d => d.id === "flights")!;
  const leg = { id: "a", flightNumber: "AT203", from: "JFK", to: "CMN", departAt: "2026-12-26T10:15:00-05:00", arriveAt: "2026-12-26T22:05:00+00:00" };
  assert.equal(validatePluginUpdate(def, { flights: [leg] }, true).flights?.length, 1);
  for (const bad of [{...leg, arriveAt: leg.departAt}, {...leg, departAt: "2026-12-26T10:15:00"}, {...leg, flightNumber: "<script>"}, {...leg, bookingReference: "private"}]) {
    assert.throws(() => def.validateConfig({ flights: [bad] }));
  }
  assert.throws(() => def.validateConfig({ flights: [leg, leg] }));
  assert.throws(() => def.validateConfig({ flights: Array.from({length:21}, (_,i) => ({...leg,id:String(i)})) }));
  assert.equal(def.defaultEnabled, false);
});
