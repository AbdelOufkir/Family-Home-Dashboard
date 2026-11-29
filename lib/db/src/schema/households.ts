import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
export const households = sqliteTable("households", {
  id: text("id").primaryKey(),
  preferences: text("preferences", { mode: "json" }).notNull(),
  onboarded: integer("onboarded", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
