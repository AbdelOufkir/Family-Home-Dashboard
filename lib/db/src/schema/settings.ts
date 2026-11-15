import { pgTable, integer, jsonb } from "drizzle-orm/pg-core";
export const settings = pgTable("household_settings", {
  id: integer("id").primaryKey().default(1),
  value: jsonb("value").notNull(),
});
