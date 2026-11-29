import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { currentRevision } from "../lib/revision";

const router: IRouter = Router();

router.get("/healthz", (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json(data);
});

router.get("/display/version", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ revision: currentRevision() });
});

export default router;
