import { test } from "node:test";
import assert from "node:assert/strict";
import { nextReviewInterval, revisionSchedule, reviewAward } from "./quran-review";
test("revision progresses through intervals, caps at 30 and resets when practice is needed",()=>{
  let interval=1;
  for(const next of [3,7,14,30,30]) { interval=nextReviewInterval(interval,"fluent"); assert.equal(interval,next); }
  assert.equal(nextReviewInterval(interval,"needs-practice"),1);
  assert.equal(reviewAward(112,"fluent"),4);
  assert.equal(reviewAward(78,"fluent"),40);
  assert.equal(reviewAward(78,"needs-practice"),0);
});
test("first revision is due on the following household calendar day, including DST",()=>{
  const tz="America/New_York";
  const verification=Date.parse("2026-03-07T23:00:00-05:00");
  const before=revisionSchedule(verification,undefined,tz,Date.parse("2026-03-07T23:59:00-05:00"));
  assert.equal(before.dueDay,"2026-03-08");
  assert.equal(before.due,false);
  const due=revisionSchedule(verification,undefined,tz,Date.parse("2026-03-08T00:00:00-05:00"));
  assert.equal(due.due,true);
  const review={reviewNumber:1,reviewedAt:Date.parse("2026-03-08T22:00:00-04:00"),outcome:"fluent" as const,intervalDays:3};
  assert.equal(revisionSchedule(verification,review,tz).dueDay,"2026-03-11");
  assert.equal(revisionSchedule(verification,review,tz,Date.parse("2026-03-12T01:00:00-04:00")).daysUntil,-1);
});
