import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, displayPlans, runMigrations } from "@workspace/db";
import {
  displayPlannerSettings,
  planDisplay,
  validatePriorities,
  type DisplayContext,
} from "./display-planner";

const context: DisplayContext = {
  modules: ["clock", "prayer-times", "weather"],
  localDay: "2026-12-23",
  timeBlock: 3,
  orientation: "portrait",
  heightClass: "tall",
  openTasks: 2,
  overdueTasks: 0,
  upcomingEvents: 1,
  nextEventMinutes: 60,
};
test("planner only accepts a complete permutation of enabled IDs", () => {
  assert.deepEqual(
    validatePriorities(
      { priorities: ["weather", "clock", "prayer-times"] },
      context.modules,
    ),
    ["weather", "clock", "prayer-times"],
  );
  for (const priorities of [
    ["weather"],
    ["clock", "clock", "weather"],
    ["clock", "weather", "invented"],
  ])
    assert.throws(() => validatePriorities({ priorities }, context.modules));
});
test("cached advice, failed calls, cooldown, concurrent clients and daily limits persist", async () => {
  await runMigrations();
  const id = randomUUID();
  const saved = {
    key: process.env.OPENAI_API_KEY,
    enabled: process.env.DISPLAY_AI_ENABLED,
    limit: process.env.DISPLAY_AI_DAILY_CALLS,
  };
  process.env.OPENAI_API_KEY = "test-display-key";
  process.env.DISPLAY_AI_ENABLED = "true";
  process.env.DISPLAY_AI_DAILY_CALLS = "2";
  let calls = 0;
  const rank = async () => {
    calls++;
    return { priorities: ["prayer-times", "weather", "clock"] };
  };
  const start = Date.parse("2026-12-23T09:00:00Z");
  try {
    assert.equal(displayPlannerSettings().enabled, true);
    const first = await Promise.all(
      Array.from({ length: 4 }, () => planDisplay(id, context, start, rank)),
    );
    assert.equal(calls, 1);
    assert.ok(first.some((p) => p.source === "ai"));
    assert.equal(
      (await planDisplay(id, context, start + 7200000, rank)).source,
      "cached",
    );
    assert.equal(calls, 1);
    await planDisplay(id, { ...context, timeBlock: 4 }, start + 1800000, rank);
    assert.equal(calls, 1);
    const failed = await planDisplay(
      id,
      { ...context, timeBlock: 4 },
      start + 3600000,
      async () => {
        calls++;
        throw new Error("timeout");
      },
    );
    assert.equal(failed.source, "cached");
    assert.equal(calls, 2);
    await planDisplay(id, { ...context, timeBlock: 5 }, start + 7200000, rank);
    assert.equal(calls, 2);
    await planDisplay(
      id,
      { ...context, localDay: "2026-12-24", timeBlock: 0 },
      start + 86400000,
      rank,
    );
    assert.equal(calls, 3);
    process.env.DISPLAY_AI_ENABLED = "false";
    assert.equal(
      (await planDisplay(id, context, start + 90000000, rank)).source,
      "rules",
    );
    assert.equal(calls, 3);
  } finally {
    await db.delete(displayPlans).where(eq(displayPlans.householdId, id));
    for (const [k, v] of Object.entries({
      OPENAI_API_KEY: saved.key,
      DISPLAY_AI_ENABLED: saved.enabled,
      DISPLAY_AI_DAILY_CALLS: saved.limit,
    })) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
test("AI adapter sends anonymous context and validates structured provider output", async () => {
  await runMigrations();
  const id = randomUUID(),
    original = globalThis.fetch,
    key = process.env.OPENAI_API_KEY,
    enabled = process.env.DISPLAY_AI_ENABLED;
  process.env.OPENAI_API_KEY = "test-display-key";
  process.env.DISPLAY_AI_ENABLED = "true";
  let requests = 0;
  globalThis.fetch = async (url, options) => {
    requests++;
    assert.equal(url, "https://api.openai.com/v1/responses");
    const body = JSON.parse(options!.body as string);
    assert.equal(body.store, false);
    assert.deepEqual(JSON.parse(body.input), context);
    assert.equal(body.text.format.strict, true);
    return new Response(
      JSON.stringify({
        status: "completed",
        output: [
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: JSON.stringify({ priorities: context.modules }),
              },
            ],
          },
        ],
      }),
      { status: 200 },
    );
  };
  try {
    assert.equal((await planDisplay(id, context)).source, "ai");
    assert.equal(requests, 1);
  } finally {
    globalThis.fetch = original;
    await db.delete(displayPlans).where(eq(displayPlans.householdId, id));
    if (key === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = key;
    if (enabled === undefined) delete process.env.DISPLAY_AI_ENABLED;
    else process.env.DISPLAY_AI_ENABLED = enabled;
  }
});
