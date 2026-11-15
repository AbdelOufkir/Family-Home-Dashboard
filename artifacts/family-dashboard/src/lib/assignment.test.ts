import { test } from "node:test";
import assert from "node:assert/strict";
import type { Assignment } from "@workspace/api-client-react";
import { deadlineHasPassed, deadlineKey } from "./assignment";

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
