import { pgTable, serial, text, index } from "drizzle-orm/pg-core";
export const members = pgTable("family_members", {
  id: serial("id").primaryKey(),
  householdId: text("household_id").notNull().default("demo"),
  name: text("name").notNull(),
  color: text("color").notNull(),
  role: text("role").notNull(),
}, t => [index("members_household_idx").on(t.householdId)]);
