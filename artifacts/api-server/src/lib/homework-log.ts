import { randomUUID } from "node:crypto";
import type { HomeworkRun } from "@workspace/db";
import { logger } from "./logger";

export function startRun(trigger: HomeworkRun["trigger"], model: string | null): HomeworkRun {
  const run: HomeworkRun = { trigger, model, runId: randomUUID(), started: Date.now(), durationMs: 0,
    status: "ok", stage: "setup", matched: 0, seen: 0, applied: 0, reviews: 0, counts: {} };
  logger.info({ runId: run.runId, trigger }, "homework.sync.started");
  return run;
}

// Only aggregate counters and fixed reason codes. Never pass provider data or caught errors.
export function countReason(run: HomeworkRun, reason: string, amount = 1) {
  if (amount > 0) run.counts[reason] = (run.counts[reason] ?? 0) + amount;
}

export function history(run: HomeworkRun, previous: HomeworkRun[]) {
  run.durationMs = Date.now() - run.started;
  // Coalesce consecutive empty timer runs so they don't displace useful diagnostics overnight.
  const idle = (r: HomeworkRun) => r.trigger === "scheduled" && r.status === "ok" && r.matched === r.seen;
  const replace = idle(run) && previous[0] && idle(previous[0]);
  return [run, ...previous.slice(replace ? 1 : 0)].slice(0, 30);
}

export function finishRun(run: HomeworkRun) {
  run.durationMs = Date.now() - run.started;
  if (run.status === "failed" || run.status === "warning") logger.warn(run, "homework.sync.finished");
  else logger.info(run, "homework.sync.finished");
}
