import type { RequestHandler } from "express";
import { HOUSEHOLD_ID, isParent } from "../lib/parent-auth";
declare global {
  namespace Express {
    interface Request {
      householdId: string;
      /** True when the caller is not signed in as a parent: read-only. */
      isDemo: boolean;
    }
  }
}
// This device serves one family. Anyone on the network can view; changes need the parent PIN.
export const householdScope: RequestHandler = (req, res, next) => {
  req.householdId = HOUSEHOLD_ID;
  req.isDemo = !isParent(req);
  res.setHeader("Cache-Control", "private, no-store");
  res.vary("Cookie");
  if (req.isDemo && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    res.status(401).json({ error: "Enter the parent PIN to change the dashboard." });
    return;
  }
  next();
};
