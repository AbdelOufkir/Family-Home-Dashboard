import { test } from "node:test";
import assert from "node:assert/strict";
import { createAzanRunner, startRecording } from "./azan-player.ts";
import { dueAzan, AZAN_GRACE_MS } from "./azan-schedule.ts";

const tracks = ["primary", "backup"];
function fake(play: (src: string) => Promise<void>) {
  const calls: string[] = [];
  const audio = {
    src: "", getAttribute: () => audio.src,
    play() { calls.push(audio.src); return play(audio.src); },
    pause() { calls.push("pause"); },
  };
  return { audio: audio as unknown as HTMLAudioElement, calls };
}

test("stalled primary is paused at five seconds before starting backup", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { audio, calls } = fake(src => src === "primary" ? new Promise<void>(() => {}) : Promise.resolve());
  const result = startRecording(audio, tracks, new AbortController().signal);
  t.mock.timers.tick(4999);
  assert.deepEqual(calls, ["primary"]);
  t.mock.timers.tick(1);
  assert.equal(await result, "started");
  assert.deepEqual(calls, ["primary", "pause", "backup"]);
});

test("autoplay denial waits for interaction and media errors try both sources", async () => {
  for (const blocked of [true, false]) {
    const { audio, calls } = fake(async () => { throw new DOMException("", blocked ? "NotAllowedError" : "NetworkError"); });
    assert.equal(await startRecording(audio, tracks, new AbortController().signal), blocked ? "blocked" : "failed");
    assert.deepEqual(calls, blocked ? ["primary"] : tracks);
  }
});

test("cancel during startup cannot restart on backup", async () => {
  const controller = new AbortController();
  const { audio, calls } = fake(async () => { throw new Error(); });
  const result = startRecording(audio, tracks, controller.signal);
  controller.abort();
  assert.equal(await result, "failed");
  assert.deepEqual(calls, ["primary", "pause"]);
});

test("only successful starts are remembered, with no concurrent or duplicate plays", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1000 });
  const run = createAzanRunner();
  const saved: string[] = [];
  let attempts = 0;
  const tick = () => run("time", async () => ++attempts === 2, time => saved.push(time));
  await Promise.all([tick(), tick()]);
  t.mock.timers.tick(9999);
  await tick();
  assert.equal(attempts, 1);
  assert.deepEqual(saved, []);
  t.mock.timers.tick(1);
  await tick();
  await tick();
  assert.equal(attempts, 2);
  assert.deepEqual(saved, ["time"]);
});

test("no late fallback or retry outside the prayer window", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: AZAN_GRACE_MS - 500 });
  const prayer = { name: "Isha", time: new Date(0).toISOString() };
  const { audio, calls } = fake(() => new Promise<void>(() => {}));
  const result = startRecording(audio, tracks, new AbortController().signal, AZAN_GRACE_MS);
  t.mock.timers.tick(501);
  assert.equal(await result, "failed");
  assert.deepEqual(calls, ["primary", "pause"]);
  assert.equal(dueAzan([prayer], ["Isha"], Date.now(), null), null);
});
