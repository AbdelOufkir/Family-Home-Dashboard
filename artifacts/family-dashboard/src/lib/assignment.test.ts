import { test } from "node:test";
import assert from "node:assert/strict";
import type { Assignment } from "@workspace/api-client-react";
import { deadlineHasPassed, deadlineKey } from "./assignment";
import { inFocusWindow, focusOrder } from "./homework-focus";

const assignment = (overrides: Partial<Assignment>): Assignment => ({
  id: -1, memberId: -1, title: "Fixture", subject: "Reading",
  kind: "homework", completed: false, notes: "", dueDate: null, ...overrides,
});
test("same-day Classroom deadlines become overdue at the actual instant", () => {
  const now = new Date("2026-11-15T20:00:00.000Z").getTime();
  assert.equal(deadlineHasPassed(assignment({ dueAt: "2026-11-15T19:00:00.000Z" }), now), true);
  assert.equal(deadlineHasPassed(assignment({ dueAt: "2026-11-15T21:00:00.000Z" }), now), false);
  assert.equal(deadlineHasPassed(assignment({ dueAt: "2026-11-15T19:00:00.000Z", completed: true }), now), false);
});
test("undated work never becomes overdue or acquires an epoch date", () => {
  assert.equal(deadlineHasPassed(assignment({})), false);
  assert.equal(deadlineKey(assignment({}), "America/New_York"), null);
  assert.equal(deadlineHasPassed(assignment({ dueAt: "invalid" })), false);
});


test("wall focus follows household weekdays and 4–9 PM across daylight saving changes", () => {
  const config = { focusEnabled: true, focusStart: "16:00", focusEnd: "21:00", focusDays: [1] };
  const active = (iso: string, enabled = true) =>
    inFocusWindow({ ...config, focusEnabled: enabled }, new Date(iso), "America/New_York");
  assert.equal(active("2026-12-21T20:59Z"), false);
  assert.equal(active("2026-12-21T21:00Z"), true);
  assert.equal(active("2026-12-22T01:59Z"), true);
  assert.equal(active("2026-12-22T02:00Z"), false);
  assert.equal(active("2026-12-22T21:00Z"), false);
  assert.equal(active("2026-07-06T20:00Z"), true);
  assert.equal(active("2026-07-06T20:00Z", false), false);
});

test("today and tomorrow precede older, later and undated work", () => {
  const work = [null, "2026-12-23", "2026-12-20", "2026-12-22", "2026-12-21"].map((dueDate, id) => assignment({ id, dueDate }));
  assert.deepEqual(focusOrder(work, new Date("2026-12-21T22:00Z"), "America/New_York").map(a => a.id), [4,3,2,1,0]);
});
