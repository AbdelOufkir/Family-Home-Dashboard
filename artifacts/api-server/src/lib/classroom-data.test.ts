import { test } from "node:test";
import assert from "node:assert/strict";
import { classroomDeadline, classroomSourceUrl, classroomSubmission, classroomWorkSchema } from "./classroom-data";
import { googleApiError } from "./google-http";

test("no-deadline work remains undated instead of becoming overdue", () => {
  assert.deepEqual(classroomDeadline({ id: "w1", title: "Read" }, "America/New_York"), { dueAt: null, dueDate: null });
});
test("Classroom UTC deadlines use the household calendar date", () => {
  const result = classroomDeadline({
    id: "w1", title: "Read", dueDate: { year: 2026, month: 11, day: 15 }, dueTime: { hours: 2 },
  }, "America/New_York");
  assert.equal(result.dueAt?.toISOString(), "2026-11-15T02:00:00.000Z");
  assert.equal(result.dueDate, "2026-11-14");
  assert.throws(() => classroomDeadline({
    id: "bad", title: "Read", dueDate: { year: 2026, month: 2, day: 30 },
  }, "UTC"), /Invalid/);
  assert.equal(classroomWorkSchema.safeParse({ id: "w", title: "X", dueDate: { year: 2026, month: 13, day: 1 } }).success, false);
});
test("submission state is not confused with missing or manual completion", () => {
  assert.deepEqual(classroomSubmission("TURNED_IN"), { submissionState: "TURNED_IN", completed: true });
  assert.deepEqual(classroomSubmission("RETURNED"), { submissionState: "RETURNED", completed: true });
  assert.deepEqual(classroomSubmission("NEW"), { submissionState: "NEW", completed: false });
  assert.equal(classroomSubmission("RECLAIMED_BY_STUDENT").completed, false);
  assert.deepEqual(classroomSubmission(undefined), { submissionState: "UNKNOWN", completed: false });
});
test("only safe Google Classroom links are preserved", () => {
  assert.equal(classroomSourceUrl("https://classroom.google.com/c/123"), "https://classroom.google.com/c/123");
  for (const value of ["javascript:alert(1)", "https://classroom.google.com.evil.test/c", "http://classroom.google.com/c", "https://user:pass@classroom.google.com/c"]) {
    assert.equal(classroomSourceUrl(value), null);
  }
});
test("Classroom failures do not incorrectly recommend Gmail access", () => {
  const disabled = googleApiError("Google Classroom", 403, { error: { details: [{ reason: "SERVICE_DISABLED" }] } });
  assert.match(disabled.message, /Google Classroom API is disabled/);
  const scope = googleApiError("Google Classroom", 403, { error: { details: [{ reason: "ACCESS_TOKEN_SCOPE_INSUFFICIENT" }] } });
  assert.match(scope.message, /school account/);
  assert.doesNotMatch(scope.message, /Gmail/);
});
