import { test } from "node:test";
import assert from "node:assert/strict";
import { AZAN_GRACE_MS, dueAzan } from "./azan-schedule.ts";

const day = [
  { name: "Fajr", time: "2026-12-13T11:05:00.000Z" },
  { name: "Dhuhr", time: "2026-12-13T16:50:00.000Z" },
  { name: "Asr", time: "2026-12-13T19:25:00.000Z" },
  { name: "Maghrib", time: "2026-12-13T21:30:00.000Z" },
  { name: "Isha", time: "2026-12-13T23:00:00.000Z" },
];
const all = day.map((p) => p.name);
const at = (iso: string, ms = 0) => Date.parse(iso) + ms;

test("the Azan starts when the prayer time arrives, not before", () => {
  assert.equal(dueAzan(day, all, at(day[1]!.time, -1000), null), null);
  assert.equal(dueAzan(day, all, at(day[1]!.time), null)?.name, "Dhuhr");
  assert.equal(dueAzan(day, all, at(day[1]!.time, 30_000), null)?.name, "Dhuhr");
});

test("a page that opens a little late still plays it, a lot late does not", () => {
  assert.equal(dueAzan(day, all, at(day[3]!.time, AZAN_GRACE_MS), null)?.name, "Maghrib");
  assert.equal(dueAzan(day, all, at(day[3]!.time, AZAN_GRACE_MS + 1000), null), null);
});

test("a prayer already played on this device is not played again after a reload", () => {
  assert.equal(dueAzan(day, all, at(day[2]!.time, 20_000), day[2]!.time), null);
  // The next one still plays.
  assert.equal(dueAzan(day, all, at(day[3]!.time, 1000), day[2]!.time)?.name, "Maghrib");
});

test("prayers switched off in Settings stay silent", () => {
  const noFajr = all.filter((n) => n !== "Fajr");
  assert.equal(dueAzan(day, noFajr, at(day[0]!.time, 1000), null), null);
  assert.equal(dueAzan(day, noFajr, at(day[4]!.time, 1000), null)?.name, "Isha");
  assert.equal(dueAzan(day, [], at(day[4]!.time, 1000), null), null);
});
