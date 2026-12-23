import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

/** Persistent call reservations prevent refreshes/restarts from resetting the planner budget. */
export const displayPlans = sqliteTable("display_plans", {
  householdId: text("household_id").primaryKey(),
  context: text("context").notNull().default(""),
  priorities: text("priorities", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default([]),
  plannedAt: integer("planned_at").notNull().default(0),
  attemptedAt: integer("attempted_at").notNull().default(0),
  day: text("day").notNull().default(""),
  calls: integer("calls").notNull().default(0),
});
