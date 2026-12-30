import { test } from "node:test";
import assert from "node:assert/strict";
import { SpeechQueue, awaitBrowserSpeech } from "./speech-queue.ts";

const tick = () => new Promise<void>(resolve => setImmediate(resolve));
function deferred() {
  let done!: () => void;
  const promise = new Promise<void>(resolve => { done = resolve; });
  return { promise, done };
}
function browserPlayback(events: string[], label: string) {
  const utterance = { onend: null, onerror: null } as unknown as SpeechSynthesisUtterance;
  return {
    utterance,
    play: (signal: AbortSignal) => awaitBrowserSpeech({ speak: () => { events.push(label); } }, utterance, signal),
    end: () => utterance.onend?.call(utterance, {} as SpeechSynthesisEvent),
    error: () => utterance.onerror?.call(utterance, {} as SpeechSynthesisErrorEvent),
  };
}

test("neural and Arabic browser speech share one FIFO in either order", async () => {
  const queue = new SpeechQueue();
  const events: string[] = [];
  const english = deferred();
  const arabic = browserPlayback(events, "Arabic");
  const first = queue.enqueue(async () => assert.fail("unexpected fallback"), async () => {
    events.push("English"); await english.promise;
  });
  const second = queue.enqueue(arabic.play);
  const third = queue.enqueue(async () => assert.fail("unexpected fallback"), async () => { events.push("English again"); });
  await tick();
  assert.deepEqual(events, ["English"]);
  english.done();
  await first;
  await tick();
  assert.deepEqual(events, ["English", "Arabic"]);
  arabic.end();
  await Promise.all([second, third]);
  assert.deepEqual(events, ["English", "Arabic", "English again"]);
});

test("neural failure waits for browser fallback to finish before the next reminder", async () => {
  const queue = new SpeechQueue();
  const events: string[] = [];
  const fallback = browserPlayback(events, "fallback");
  const first = queue.enqueue(fallback.play, async () => { throw new Error("model failed"); });
  const second = queue.enqueue(async () => { events.push("next"); });
  await tick();
  assert.deepEqual(events, ["fallback"]);
  fallback.error(); // Native playback errors also release the queue.
  await Promise.all([first, second]);
  assert.deepEqual(events, ["fallback", "next"]);
});

test("stop releases browser playback, discards old queued jobs and permits new speech", async () => {
  const queue = new SpeechQueue();
  const events: string[] = [];
  const active = browserPlayback(events, "active");
  const first = queue.enqueue(active.play);
  const discarded = queue.enqueue(async () => { events.push("discarded"); });
  await tick();
  queue.stop();
  const next = queue.enqueue(async () => { events.push("new"); });
  await Promise.all([first, discarded, next]);
  assert.deepEqual(events, ["active", "new"]);
  assert.equal(active.utterance.onend, null);
  assert.equal(active.utterance.onerror, null);
});

test("cancelled neural generation never starts fallback even if it rejects later", async () => {
  const queue = new SpeechQueue();
  const events: string[] = [];
  const generating = deferred();
  const first = queue.enqueue(async () => { events.push("fallback"); }, async () => {
    events.push("generating");
    await generating.promise;
    throw new Error("generation aborted");
  });
  await tick();
  queue.stop();
  const next = queue.enqueue(async () => { events.push("new"); });
  generating.done();
  await Promise.all([first, next]);
  assert.deepEqual(events, ["generating", "new"]);
});
