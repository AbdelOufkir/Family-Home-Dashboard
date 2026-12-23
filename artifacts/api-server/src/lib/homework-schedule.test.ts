import test from "node:test";
import assert from "node:assert/strict";
import { homeworkPollMinutes } from "./homework-schedule";
test("homework defaults to hourly; valid overrides and invalid configuration are safe", () => {
  for (const v of [undefined, "", "NaN", "0", "-1", "1", "1441"])
    assert.equal(homeworkPollMinutes(v), 60);
  assert.equal(homeworkPollMinutes("15"), 15);
  assert.equal(homeworkPollMinutes("120"), 120);
});
