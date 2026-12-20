import { Router, type IRouter } from "express";
import { ConnectGoogleResponse, SyncGoogleResponse } from "@workspace/api-zod";
import { CalendarPermissionError, beginGoogleConsent, finishGoogleConsent, removeGoogleConnection } from "../lib/google-auth";
import { getGoogleSummary, syncGoogleHousehold } from "../lib/google-sync";
const router: IRouter = Router();
router.post("/integrations/google/connect", async (req, res): Promise<void> => {
  res.json(ConnectGoogleResponse.parse({ authorizationUrl: await beginGoogleConsent(req.householdId) }));
});
router.get("/integrations/google/callback", async (req, res): Promise<void> => {
  if (req.isDemo) {
    res.status(401).send("Sign in to the same Sakina account before completing Google authorization.");
    return;
  }
  const { code, state, error } = req.query;
  const mail = typeof state === "string" && state.startsWith("mail.");
  if (error || typeof code !== "string" || code.length > 5000 ||
      typeof state !== "string" || state.length > 200) {
    res.redirect(mail ? "/settings?inbox=error#connections" : "/settings?google=error"); return;
  }
  try {
    await finishGoogleConsent(req.householdId, state, code);
    res.redirect(mail ? "/settings?inbox=connected#connections" : "/settings?google=connected");
  } catch (cause) {
    if (cause instanceof CalendarPermissionError) {
      res.redirect("/settings?google=calendar_required"); return;
    }
    // Do not log OAuth callback details, authorization codes, or provider payloads.
    req.log.warn("Google authorization did not complete");
    res.redirect(mail ? "/settings?inbox=error#connections" : "/settings?google=error");
  }
});
router.post("/integrations/google/sync", async (req, res): Promise<void> => {
  res.json(SyncGoogleResponse.parse(await syncGoogleHousehold(req.householdId)));
});
router.delete("/integrations/google", async (req, res): Promise<void> => {
  await removeGoogleConnection(req.householdId);
  res.sendStatus(204);
});
router.get("/integrations/google/summary", async (req, res): Promise<void> => {
  res.json(await getGoogleSummary(req.householdId));
});
export default router;
