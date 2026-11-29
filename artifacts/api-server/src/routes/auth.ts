import { Router, type IRouter } from "express";
import { z } from "zod";
import { clearCookie, isParent, loginAllowed, pinConfigured, pinMatches, recordFailure, recordSuccess, sessionCookie } from "../lib/parent-auth";

const router: IRouter = Router();
const body = z.object({ pin: z.string().min(1).max(64) });

router.post("/auth/login", (req, res): void => {
  const ip = req.ip ?? "unknown";
  if (!pinConfigured()) { res.json({ authenticated: true, pinRequired: false }); return; }
  if (!loginAllowed(ip)) { res.status(429).json({ error: "Too many attempts. Try again in 15 minutes." }); return; }
  const parsed = body.safeParse(req.body);
  if (!parsed.success || !pinMatches(parsed.data.pin)) {
    recordFailure(ip);
    res.status(401).json({ error: "That PIN is not correct." });
    return;
  }
  recordSuccess(ip);
  res.setHeader("Set-Cookie", sessionCookie());
  res.json({ authenticated: true, pinRequired: true });
});
router.post("/auth/logout", (_req, res): void => {
  res.setHeader("Set-Cookie", clearCookie());
  res.json({ authenticated: !pinConfigured(), pinRequired: pinConfigured() });
});
router.get("/auth/status", (req, res): void => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ authenticated: isParent(req), pinRequired: pinConfigured() });
});
export default router;
