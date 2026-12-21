import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyTheme, week } from "./daily-theme";
import { tile } from "./wall-pattern";

test("all seven designs have distinct identifiers, colors and motifs", () => {
  assert.equal(week.length, 7);
  for (const key of ["id", "hue", "motif"] as const) {
    assert.equal(new Set(week.map(theme => theme[key])).size, 7);
  }
  for (const day of week) assert.ok(tile(day).includes("<path"));
});

test("themes advance at household midnight and wrap after Saturday", () => {
  const at = (date: string) => dailyTheme(new Date(date), "America/New_York").id;
  assert.equal(at("2026-12-18T04:59:59Z"), "rahmah");
  assert.equal(at("2026-12-18T05:00:00Z"), "jumuah");
  assert.equal(at("2026-07-03T04:00:00Z"), "jumuah");
  assert.equal(at("2026-12-20T04:59:59Z"), "tafakkur");
  assert.equal(at("2026-12-20T05:00:00Z"), "niyyah");
});

test("a custom week can repeat designs and falls back for missing entries", () => {
  const sunday = new Date("2026-12-20T17:00:00Z");
  assert.equal(dailyTheme(sunday, "UTC", Array(7).fill("sabr")).id, "sabr");
  assert.equal(dailyTheme(sunday, "UTC", []).id, "niyyah");
  assert.equal(dailyTheme(sunday, "UTC", ["unknown"]).id, "niyyah");
});
