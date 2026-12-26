import { test } from "node:test";
import assert from "node:assert/strict";
import { ADHKAR_FALLBACK_SECONDS, customAdhkarPlans, adhkarPlans, dueAdhkar, parseMediaUrl } from "./adhkar-schedule.ts";

test("YouTube video links in their usual shapes are recognized, with a start time", () => {
  const id = "dQw4w9WgXcQ";
  for (const url of [`https://www.youtube.com/watch?v=${id}`, `https://youtu.be/${id}`, `https://m.youtube.com/watch?v=${id}&list=PL1`,
    `https://www.youtube.com/shorts/${id}`, `https://www.youtube.com/live/${id}`, `https://www.youtube.com/embed/${id}`, `https://music.youtube.com/watch?v=${id}`]) {
    assert.deepEqual(parseMediaUrl(url), { kind: "youtube", id, start: 0 }, url);
  }
  assert.deepEqual(parseMediaUrl(`https://youtu.be/${id}?t=95`), { kind: "youtube", id, start: 95 });
  assert.deepEqual(parseMediaUrl(`https://www.youtube.com/watch?v=${id}&t=1m30s`), { kind: "youtube", id, start: 90 });
});

test("other https links are played as audio files; unplayable links are refused", () => {
  assert.deepEqual(parseMediaUrl("https://example.org/adhkar/morning.mp3"), { kind: "audio", url: "https://example.org/adhkar/morning.mp3" });
  assert.equal(parseMediaUrl("http://example.org/a.mp3"), null);
  assert.equal(parseMediaUrl("https://www.youtube.com/@somechannel"), null);
  assert.equal(parseMediaUrl("https://www.youtube.com/playlist?list=PL123"), null);
  assert.equal(parseMediaUrl("not a link"), null);
});

const sunrise = "2026-12-13T12:11:00.000Z";
const maghrib = "2026-12-13T21:29:00.000Z";

test("morning adhkar start at sunrise; evening adhkar end a minute before Maghrib", () => {
  const [morning, evening] = adhkarPlans(sunrise, maghrib, 15 * 60);
  assert.equal(new Date(morning!.startAt).toISOString(), sunrise);
  assert.equal(new Date(evening!.startAt).toISOString(), "2026-12-13T21:13:00.000Z"); // 15 min + 1 min gap before 21:29
  const [, unknown] = adhkarPlans(sunrise, maghrib, 0);
  assert.equal(Date.parse(maghrib) - unknown!.startAt, (ADHKAR_FALLBACK_SECONDS + 60) * 1000);
});

test("adhkar start on time, a little late, never well late, and only once", () => {
  const plans = adhkarPlans(sunrise, maghrib, 15 * 60);
  const both = ["morning", "evening"] as const;
  const start = Date.parse("2026-12-13T21:13:00.000Z");
  assert.equal(dueAdhkar(plans, both, start - 1000, []), null);
  assert.equal(dueAdhkar(plans, both, start, [])?.kind, "evening");
  assert.equal(dueAdhkar(plans, both, start + 2 * 60_000, [])?.kind, "evening");
  assert.equal(dueAdhkar(plans, both, start + 4 * 60_000, []), null);
  assert.equal(dueAdhkar(plans, both, start + 10_000, [plans[1]!.key]), null);
  assert.equal(dueAdhkar(plans, ["evening"], Date.parse(sunrise) + 5000, []), null);
  assert.equal(dueAdhkar(plans, ["morning"], Date.parse(sunrise) + 5000, [])?.kind, "morning");
});

test("custom schedules follow household time and daylight saving and play once", () => {
  const entries = [{ id: "a", title: "After school", url: "https://example.org/a.mp3", time: "16:30" }];
  const winter = customAdhkarPlans(entries, Date.parse("2026-12-13T12:00:00Z"), "America/New_York");
  const summer = customAdhkarPlans(entries, Date.parse("2026-07-13T12:00:00Z"), "America/New_York");
  assert.equal(new Date(winter[0]!.startAt).toISOString(), "2026-12-13T21:30:00.000Z");
  assert.equal(new Date(summer[0]!.startAt).toISOString(), "2026-07-13T20:30:00.000Z");
  assert.equal(dueAdhkar(winter, ["custom"], winter[0]!.startAt, [winter[0]!.key]), null);
});

test("custom schedules honor household weekdays, disabled state and independent playback times", () => {
  const entry = { id: "a", title: "Al-Kahf", url: "https://example.org/a.mp3", time: "20:00", days: [5] };
  const tz = "America/New_York";
  // Saturday in UTC, but still Friday in the household.
  const now = Date.parse("2026-12-26T01:00:00Z");
  const plans = customAdhkarPlans([entry, { ...entry, id: "b", time: "21:00" }, { ...entry, id: "c", enabled: false }, { ...entry, id: "d", days: [6] }], now, tz);
  assert.deepEqual(plans.map(p => new Date(p.startAt).toISOString()), ["2026-12-26T01:00:00.000Z", "2026-12-26T02:00:00.000Z"]);
  assert.equal(dueAdhkar(plans, ["custom"], now, [])?.key, "custom:a@2026-12-25");
  assert.equal(dueAdhkar(plans, ["custom"], now, [plans[0]!.key]), null);
  assert.equal(dueAdhkar(plans, ["custom"], now + 3600_000, [plans[0]!.key])?.key, "custom:b@2026-12-25");
  assert.equal(customAdhkarPlans([entry], Date.parse("2026-12-26T15:00:00Z"), tz).length, 0);
});
