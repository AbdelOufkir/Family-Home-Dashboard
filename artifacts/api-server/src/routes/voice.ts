import express, { Router, type IRouter, type RequestHandler, type ErrorRequestHandler } from "express";
import { authorizedDevice, createVoiceLimiter, MAX_AUDIO_BYTES, openAITranscriber, validCommandWave, voiceConfig } from "../lib/voice-transcription";

const router: IRouter = Router();
const limiter = createVoiceLimiter();

const authenticate: RequestHandler = (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  const config = voiceConfig();
  if (!config) { res.status(503).json({ error: "Voice transcription is disabled." }); return; }
  if (!authorizedDevice(req.get("Authorization"), config.token)) {
    res.status(401).json({ error: "Invalid device credentials." }); return;
  }
  if (!req.is("audio/wav")) { res.status(415).json({ error: "Expected audio/wav." }); return; }
  const release = limiter.acquire();
  if (!release) { res.status(429).json({ error: "Voice request limit reached." }); return; }
  // Hold the slot through upload and provider processing, including if the client disconnects.
  // On abort during upload the raw-body parser forwards its error to the handler below.
  res.locals.releaseVoiceSlot = release;
  res.once("finish", release);
  next();
};

const handleVoiceError: ErrorRequestHandler = (err, _req, res, _next) => {
  res.locals.releaseVoiceSlot?.();
  if (res.headersSent || res.destroyed) return;
  res.status(err.status === 413 ? 413 : 400).json({ error: "Invalid command audio." });
};

// Deliberately mounted outside parent-session middleware: a voice-only device token
// authorizes this one endpoint, never dashboard mutations or household reads.
router.post("/voice/transcribe", authenticate,
  express.raw({ type: "audio/wav", limit: MAX_AUDIO_BYTES, inflate: false }),
  async (req, res) => {
    try {
      if (!validCommandWave(req.body)) { res.status(400).json({ error: "Invalid command audio." }); return; }
      const config = voiceConfig();
      if (!config) { res.status(503).json({ error: "Voice transcription is disabled." }); return; }
      const transcript = await openAITranscriber(config.apiKey, config.model).transcribe(req.body);
      if (!res.destroyed) res.json({ transcript });
    } catch {
      // Provider errors may contain request metadata; never log or return them.
      if (!res.destroyed) res.status(502).json({ error: "Speech provider unavailable." });
    } finally {
      res.locals.releaseVoiceSlot?.();
    }
  }, handleVoiceError);

export default router;
