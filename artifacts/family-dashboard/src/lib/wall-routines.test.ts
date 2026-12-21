import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultRoutines, routineAt, validRoutines, wallOrder } from "./wall-routines";

const ny = (iso: string, rows?: string[][]) => routineAt(new Date(iso), "America/New_York", rows);

test("default daily modes switch at local starts, including midnight", () => {
  for (const [time, expected] of Object.entries({
    "00:00": "night", "04:59": "night", "05:00": "morning", "08:00": "home",
    "15:00": "afternoon", "20:59": "afternoon", "21:00": "evening", "23:00": "night",
  })) assert.equal(ny("2026-12-21T" + time + ":00-05:00"), expected);
});

test("weekend starts use household date and respect the prior night's choice", () => {
  const week = defaultRoutines[0]!;
  const weekend = ["07:00","10:00","","21:30","23:30"];
  const rows = [week, weekend];
  assert.equal(ny("2026-12-19T04:15Z", rows), "night");
  assert.equal(ny("2026-12-19T11:59Z", rows), "night");
  assert.equal(ny("2026-12-19T12:00Z", rows), "morning");
  assert.equal(ny("2026-12-19T22:00Z", rows), "home");
  assert.equal(ny("2026-12-21T04:15Z", rows), "evening");
  assert.equal(ny("2026-12-21T10:00Z", rows), "morning");
  assert.equal(ny("2026-07-06T09:00Z", rows), "morning");
});

test("disabled, malformed and night-only schedules fall back safely", () => {
  const off = ["","","","",""];
  assert.equal(ny("2026-12-19T06:00Z", [defaultRoutines[0]!, off]), "standard");
  for (const invalid of [[], ["07:00","07:00","","",""], ["24:00","","","",""], ["08:00","","07:00","",""]]) {
    assert.equal(validRoutines([off, invalid]), false);
    assert.equal(ny("2026-12-19T12:00Z", [off, invalid]), "standard");
  }
  const night = ["","","","","23:00"];
  assert.equal(ny("2026-12-19T06:00Z", [night, night]), "night");
  assert.equal(ny("2026-12-19T10:00Z", [night, night]), "standard");
});

test("modes prioritize different modules and leave unspecified modules in user order", () => {
  assert.ok(wallOrder("morning", "weather") < wallOrder("morning", "family-calendar"));
  assert.ok(wallOrder("home", "local-news") < wallOrder("home", "weather"));
  assert.ok(wallOrder("afternoon", "schoolwork") < wallOrder("afternoon", "family-calendar"));
  assert.ok(wallOrder("evening", "adhkar") < wallOrder("evening", "local-news"));
  assert.equal(wallOrder("standard", "clock"), 0);
  assert.equal(wallOrder("morning", "custom"), 0);
});
