import { pgTable, text, jsonb, boolean, timestamp } from "drizzle-orm/pg-core";
export const households = pgTable("households", {
  id: text("id").primaryKey(),
  preferences: jsonb("preferences").notNull(),
  onboarded: boolean("onboarded").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
