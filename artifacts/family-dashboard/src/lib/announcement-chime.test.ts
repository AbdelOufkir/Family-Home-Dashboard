import { test } from "node:test";
import assert from "node:assert/strict";
import { createPlaybackPriority } from "./playback-priority.ts";
import { scheduleChime } from "./announcement-chime.ts";

function fixture(interrupted = false) {
  const priority = createPlaybackPriority();
  priority.set(interrupted);
  const calls: string[] = [];
  let complete = () => {};
  const cancel = scheduleChime(priority, finished => {
    complete = finished;
    calls.push("start");
    return {
      pause: () => calls.push("pause"),
      resume: () => calls.push("resume"),
      close: () => calls.push("close"),
    };
  });
  return { priority, calls, cancel, finish: () => complete() };
}

test("a still-active chime resumes after Adhan", () => {
  const { priority, calls, cancel } = fixture();
  priority.set(true);
  priority.set(false);
  cancel();
  assert.deepEqual(calls, ["start", "pause", "resume", "close"]);
});

test("expiry, dismissal or replacement cancels a suspended chime", () => {
  const { priority, calls, cancel } = fixture();
  priority.set(true);
  cancel();
  priority.set(false);
  assert.deepEqual(calls, ["start", "pause", "close"]);
});

test("an announcement that expires before Adhan ends never starts its chime", () => {
  const { priority, calls, cancel } = fixture(true);
  cancel();
  priority.set(false);
  assert.deepEqual(calls, []);
});

test("a new announcement during Adhan defers its chime until release", () => {
  const { priority, calls } = fixture(true);
  assert.deepEqual(calls, []);
  priority.set(false);
  assert.deepEqual(calls, ["start"]);
});

test("a completed chime releases its resources once and cannot replay", () => {
  const { priority, calls, cancel, finish } = fixture();
  finish();
  cancel();
  priority.set(true);
  priority.set(false);
  assert.deepEqual(calls, ["start", "close"]);
});
