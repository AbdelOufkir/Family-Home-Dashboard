import { and, eq } from "drizzle-orm";
import { db, displayPlans } from "@workspace/db";
import { z } from "zod";

export type DisplayContext = {
  modules: string[];
  localDay: string;
  timeBlock: number;
  orientation: "portrait" | "landscape";
  heightClass: "short" | "tall";
  openTasks: number;
  overdueTasks: number;
  upcomingEvents: number;
  nextEventMinutes: number | null;
};
export type DisplayPlan = {
  source: "ai" | "cached" | "rules";
  priorities: string[];
  plannedAt: number | null;
};
const key = () =>
  process.env.AGENT_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
export function displayPlannerSettings() {
  const model = process.env.DISPLAY_AI_MODEL || "gpt-5.4-mini";
  const limit = Number(process.env.DISPLAY_AI_DAILY_CALLS ?? 8);
  return {
    enabled:
      process.env.DISPLAY_AI_ENABLED !== "false" &&
      !!key() &&
      ["gpt-5.4-mini", "gpt-5.4-nano"].includes(model) &&
      Number.isInteger(limit) &&
      limit >= 1 &&
      limit <= 24,
    model,
    limit,
  };
}
export function validatePriorities(
  value: unknown,
  modules: string[],
): string[] {
  const priorities = z
    .object({ priorities: z.array(z.string()).max(32) })
    .strict()
    .parse(value).priorities;
  if (
    priorities.length !== modules.length ||
    new Set(priorities).size !== modules.length ||
    priorities.some((id) => !modules.includes(id))
  )
    throw new Error("Planner must rank each enabled widget exactly once");
  return priorities;
}
export type DisplayRanker = (context: DisplayContext) => Promise<unknown>;
const rankWithAI: DisplayRanker = async (context) => {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: "Bearer " + key(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: displayPlannerSettings().model,
      store: false,
      max_output_tokens: 600,
      reasoning: { effort: "none" },
      instructions:
        "Rank every enabled dashboard module once, most useful to expand first. This is a family wall display. Consider local three-hour time block, upcoming events, overdue homework and screen shape. Keep prayer, Quran and time useful; prefer commute/weather before travel, homework after school, Quran/adhkar in the evening. You only choose priority. The browser must measure and fit panels, and clock/prayer stay available. Favor revealing extra prayer times, forecasts and assignments over enlarging the clock, whose compact version already contains the same information. Return module IDs only. Do not invent content, commands or dimensions.",
      input: JSON.stringify(context),
      text: {
        format: {
          type: "json_schema",
          name: "display_priorities",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["priorities"],
            properties: {
              priorities: {
                type: "array",
                items: { type: "string", enum: context.modules },
              },
            },
          },
        },
      },
    }),
  });
  if (!response.ok) throw new Error("Display planner unavailable");
  const body = z
    .object({
      status: z.literal("completed"),
      output: z.array(
        z.object({
          type: z.string(),
          content: z
            .array(z.object({ type: z.string(), text: z.string().optional() }))
            .optional(),
        }),
      ),
    })
    .parse(await response.json());
  const text = body.output
    .find((o) => o.type === "message")
    ?.content?.find((c) => c.type === "output_text")?.text;
  return JSON.parse(text ?? "");
};

/** Called by wall clients; only context changes can request a new plan, at most once
 * an hour and eight attempts/day by default. Failed attempts count too. */
export async function planDisplay(
  householdId: string,
  context: DisplayContext,
  now = Date.now(),
  ranker: DisplayRanker = rankWithAI,
): Promise<DisplayPlan> {
  const settings = displayPlannerSettings();
  const fallback: DisplayPlan = {
    source: "rules",
    priorities: [],
    plannedAt: null,
  };
  if (!settings.enabled || !context.modules.length) return fallback;
  await db.insert(displayPlans).values({ householdId }).onConflictDoNothing();
  const [row] = await db
    .select()
    .from(displayPlans)
    .where(eq(displayPlans.householdId, householdId));
  if (!row) return fallback;
  const cached: DisplayPlan = row.priorities.length
    ? {
        source: "cached",
        priorities: row.priorities.filter((id) => context.modules.includes(id)),
        plannedAt: row.plannedAt,
      }
    : fallback;
  const contextKey = JSON.stringify(context);
  if (
    row.context === contextKey ||
    now - row.attemptedAt < 3600000 ||
    (row.day === context.localDay && row.calls >= settings.limit)
  )
    return cached;
  // A compare-and-swap reservation permits one request across concurrent clients/processes.
  const reserved = await db
    .update(displayPlans)
    .set({
      attemptedAt: now,
      day: context.localDay,
      calls: row.day === context.localDay ? row.calls + 1 : 1,
    })
    .where(
      and(
        eq(displayPlans.householdId, householdId),
        eq(displayPlans.attemptedAt, row.attemptedAt),
        eq(displayPlans.day, row.day),
        eq(displayPlans.calls, row.calls),
      ),
    )
    .returning();
  if (!reserved.length) return cached;
  try {
    const priorities = validatePriorities(
      await ranker(context),
      context.modules,
    );
    const saved = await db
      .update(displayPlans)
      .set({ context: contextKey, priorities, plannedAt: now })
      .where(
        and(
          eq(displayPlans.householdId, householdId),
          eq(displayPlans.attemptedAt, now),
        ),
      )
      .returning();
    return saved.length ? { source: "ai", priorities, plannedAt: now } : cached;
  } catch {
    return cached;
  }
}
