import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";
export const members = sqliteTable("family_members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  householdId: text("household_id").notNull().default("home"),
  name: text("name").notNull(),
  color: text("color").notNull(),
  role: text("role").notNull(),
}, t => [index("members_household_idx").on(t.householdId)]);
