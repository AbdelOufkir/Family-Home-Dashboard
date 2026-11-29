import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";
export const settings = sqliteTable("household_settings", {
  id: integer("id").primaryKey().default(1),
  value: text("value", { mode: "json" }).notNull(),
});
