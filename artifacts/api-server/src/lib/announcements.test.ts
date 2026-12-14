import { test } from "node:test";
import assert from "node:assert/strict";
import { current, dismiss, publish } from "./announcements";

const input = { message: "  Dinner   is ready! ", duration: 30, delay: 5, chime: false };

test("scope, schedule, replacement, stale dismissal and expiry", () => {
  const a = publish("a", input, 0)!;
  assert.equal(a.startsAt, 300000);
  assert.equal(a.message, "Dinner is ready!");
  assert.equal(current("b", 1), null);
  const b = publish("a", input, 100)!;
  dismiss("a", a.id);
  assert.equal(current("a", 330099)?.id, b.id);
  assert.equal(current("a", 330100), null);
  const c = publish("a", input, 0)!;
  dismiss("a", c.id);
  assert.equal(current("a", 1), null);
});

test("reject invalid messages and timing", () => {
  for (const change of [{message:" "}, {message:"x".repeat(181)}, {duration:0}, {delay:-1}, {chime:1}, {readAloud:"yes"}]) {
    assert.equal(publish("b", { ...input, ...change }), null);
  }
});

test("speech requires an explicit flag from the composer", () => {
  assert.equal(publish("c", input, 0)?.readAloud, false);
  assert.equal(publish("c", { ...input, readAloud: true }, 0)?.readAloud, true);
});

test("speech defaults to one play and supports a total count or the full timer", () => {
  const spoken = { ...input, readAloud: true, delay: 0 };
  assert.equal(publish("d", spoken, 0)?.playCount, 1);
  for (const playCount of [3, "until-expiry"]) {
    const item = publish("d", { ...spoken, playCount }, 0);
    assert.equal(item?.playCount, playCount);
    assert.equal(current("d", 30000), null);
  }
  for (const playCount of [0, -1, 1.2, Infinity, "3", null, false, "forever"]) {
    assert.equal(publish("d", { ...spoken, playCount }, 0), null);
  }
});
