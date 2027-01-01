import { test } from "node:test";
import assert from "node:assert/strict";
import { createPlaybackPriority, interruptiblePlayback } from "./playback-priority.ts";

function player(initiallyPlaying = true) {
  let playing = initiallyPlaying;
  let position = 42;
  const calls: string[] = [];
  return {
    calls,
    position: () => position,
    advance: (seconds: number) => { if (playing) position += seconds; },
    isPlaying: () => playing,
    pause: () => { calls.push("pause"); playing = false; },
    resume: () => { calls.push("resume"); playing = true; },
  };
}

test("Friday adhkar resumes on the same player at the same timestamp", () => {
  const priority = createPlaybackPriority();
  const media = player();
  const off = interruptiblePlayback(priority, media);
  priority.set(true);
  media.advance(180);
  assert.equal(media.position(), 42);
  assert.deepEqual(media.calls, ["pause"]);
  priority.set(false);
  assert.equal(media.position(), 42);
  media.advance(8);
  assert.equal(media.position(), 50);
  assert.deepEqual(media.calls, ["pause", "resume"]);
  off();
});

test("a player created during Adhan defers its start until release", () => {
  const priority = createPlaybackPriority();
  priority.set(true);
  const media = player();
  interruptiblePlayback(priority, media);
  assert.equal(media.isPlaying(), false);
  priority.set(false);
  assert.equal(media.isPlaying(), true);
});

test("a manually paused recording is not restarted", () => {
  const priority = createPlaybackPriority();
  const media = player(false);
  interruptiblePlayback(priority, media);
  priority.set(true);
  priority.set(false);
  assert.equal(media.isPlaying(), false);
  assert.deepEqual(media.calls, ["pause"]);
});

test("repeated priority signals do not lose the saved resume intent", () => {
  const priority = createPlaybackPriority();
  const media = player();
  interruptiblePlayback(priority, media);
  priority.set(true);
  priority.set(true);
  priority.set(false);
  priority.set(false);
  assert.deepEqual(media.calls, ["pause", "resume"]);
});

test("a recording stopped or unmounted during Adhan stays stopped", () => {
  const priority = createPlaybackPriority();
  const media = player();
  const off = interruptiblePlayback(priority, media);
  priority.set(true);
  off();
  priority.set(false);
  assert.deepEqual(media.calls, ["pause"]);
});
