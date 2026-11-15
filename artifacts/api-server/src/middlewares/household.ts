import { getAuth } from "@clerk/express";
import type { RequestHandler } from "express";
declare global {
  namespace Express {
    interface Request {
      householdId: string;
      isDemo: boolean;
    }
  }
}
// Identity always comes from Clerk's verified session, never a request-supplied ID.
export const householdScope: RequestHandler = (req, res, next) => {
  const { userId } = getAuth(req);
  req.householdId = userId ? `user:${userId}` : "demo";
  req.isDemo = !userId;
  res.setHeader("Cache-Control", "private, no-store");
  res.vary("Cookie");
  if (req.isDemo && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    res.status(401).json({ error: "Sign in to create or change your own household. The public demo is read-only." });
    return;
  }
  next();
};
