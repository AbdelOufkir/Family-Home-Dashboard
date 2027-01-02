import { test } from "node:test";
import assert from "node:assert/strict";
import { authorizedDevice, createVoiceLimiter, MAX_AUDIO_BYTES, openAITranscriber, validCommandWave, voiceConfig } from "./voice-transcription";

function wave(size = 32000) {
  const wav = Buffer.alloc(size + 44);
  wav.write("RIFF", 0); wav.writeUInt32LE(size + 36, 4);
  wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write("data", 36); wav.writeUInt32LE(size, 40);
  return wav;
}

test("accepts only bounded canonical 16 kHz mono WAV", () => {
  assert.ok(validCommandWave(wave()));
  assert.ok(validCommandWave(wave(MAX_AUDIO_BYTES - 44)));
  assert.equal(validCommandWave(wave(MAX_AUDIO_BYTES - 42)), false);
  assert.equal(validCommandWave(wave(0)), false);
  assert.equal(validCommandWave(wave(1)), false);
  const stereo = wave(); stereo.writeUInt16LE(2, 22);
  assert.equal(validCommandWave(stereo), false);
  const otherRate = wave(); otherRate.writeUInt32LE(48000, 24);
  assert.equal(validCommandWave(otherRate), false);
  const truncated = wave().subarray(0, 100);
  assert.equal(validCommandWave(truncated), false);
  assert.equal(validCommandWave({}), false);
});

test("voice configuration is explicit and requires separate credentials", () => {
  const token = "ab".repeat(32);
  assert.equal(voiceConfig({ OPENAI_API_KEY: "key", VOICE_DEVICE_TOKEN: token }), null);
  assert.equal(voiceConfig({ VOICE_TRANSCRIPTION_ENABLED: "true", OPENAI_API_KEY: "key", VOICE_DEVICE_TOKEN: "1234" }), null);
  const configured = voiceConfig({ VOICE_TRANSCRIPTION_ENABLED: "true", OPENAI_API_KEY: "key", VOICE_DEVICE_TOKEN: token });
  assert.equal(configured?.model, "gpt-transcribe");
  assert.equal(authorizedDevice(`Bearer ${token}`, token), true);
  assert.equal(authorizedDevice(`Bearer ${"cd".repeat(32)}`, token), false);
  assert.equal(authorizedDevice("Bearer 1234", token), false);
  assert.equal(authorizedDevice(undefined, token), false);
});

test("one in-flight request and rolling rate limits", () => {
  let current = 0;
  const limiter = createVoiceLimiter(2, 3, () => current);
  const done = limiter.acquire()!;
  assert.equal(limiter.acquire(), null);
  done(); const next = limiter.acquire()!; done();
  assert.equal(limiter.acquire(), null);
  next(); assert.equal(limiter.acquire(), null);
  current += 60001;
  limiter.acquire()!();
  assert.equal(limiter.acquire(), null);
  current += 86400000;
  assert.ok(limiter.acquire());
});

test("provider uses fixed HTTPS endpoint, multipart audio, server key, and returns text", async () => {
  const fake: typeof fetch = async (url, options) => {
    assert.equal(url, "https://api.openai.com/v1/audio/transcriptions");
    assert.equal(options?.redirect, "error");
    assert.equal(new Headers(options?.headers).get("authorization"), "Bearer secret");
    const form = options?.body as FormData;
    assert.equal(form.get("model"), "gpt-transcribe");
    assert.equal((form.get("file") as Blob).size, wave().length);
    return Response.json({ text: " what time is it " });
  };
  assert.equal(await openAITranscriber("secret", "gpt-transcribe", fake).transcribe(wave()), "what time is it");
});

test("invalid audio and malformed or failing upstream results fail closed", async () => {
  const bad: typeof fetch = async () => Response.json({ error: "not a transcript" });
  await assert.rejects(openAITranscriber("key", "model", bad).transcribe(wave()), /Invalid speech provider/);
  await assert.rejects(openAITranscriber("key", "model", bad).transcribe(Buffer.alloc(20)), /Invalid command audio/);
  const failure: typeof fetch = async () => new Response("secret error", { status: 500 });
  await assert.rejects(openAITranscriber("key", "model", failure).transcribe(wave()), /Speech provider unavailable/);
});

test("voice POST does not change the wall revision", async () => {
  const { currentRevision, trackChanges } = await import("./revision");
  const initial = currentRevision();
  let callback: (() => void) | undefined;
  const response = { statusCode: 200, on: (_: string, next: () => void) => { callback = next; } };
  trackChanges({ path: "/voice/transcribe", method: "POST" } as Parameters<typeof trackChanges>[0],
    response as unknown as Parameters<typeof trackChanges>[1], () => {});
  callback?.();
  assert.equal(currentRevision(), initial);
});
