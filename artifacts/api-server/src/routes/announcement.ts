import { Router, type IRouter } from "express";
import { current, dismiss, publish } from "../lib/announcements";

// Mounted after householdScope for parent-only writes and uncached reads.
const router: IRouter = Router();

router.get("/announcement", (req, res) => {
  const now = Date.now();
  const item = current(req.householdId, now);
  res.json({ now, item: item && req.isDemo && item.startsAt > now ? null : item });
});

router.post("/announcement", (req, res) => {
  const now = Date.now();
  const item = publish(req.householdId, req.body, now);
  if (!item) {
    res.status(400).json({ error: "Check the message, duration and delivery time." });
    return;
  }
  res.json({ now, item });
});

router.delete("/announcement/:id", (req, res) => {
  dismiss(req.householdId, req.params.id);
  res.json({ now: Date.now(), item: current(req.householdId) });
});

export default router;
