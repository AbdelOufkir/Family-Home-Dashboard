import type { RequestHandler } from "express";

/**
 * A value the display polls. It changes when the server restarts (new deploy)
 * or when anything is saved through the API (settings, plugins, events...),
 * so the wall screen can reload itself. In memory only: that is enough because
 * a restart already changes `startedAt`.
 */
const startedAt = Date.now().toString(36);
let changes = 0;

export const currentRevision = () => `${startedAt}.${changes}`;

/** Counts successful writes. Sign-in and sign-out do not change what the display shows. */
export const trackChanges: RequestHandler = (req, res, next) => {
  // Transient messages update independently, without restarting wall media.
  if (/^\/announcement(?:\/|$)/i.test(req.path) || /^\/voice\/transcribe\/?$/i.test(req.path)) return next();
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS" && !req.path.startsWith("/auth/")) {
    res.on("finish", () => { if (res.statusCode < 400) changes += 1; });
  }
  next();
};
