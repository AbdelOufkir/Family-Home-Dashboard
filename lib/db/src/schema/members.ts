import { pgTable, serial, text } from "drizzle-orm/pg-core";
export const members = pgTable("family_members", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color").notNull(),
  role: text("role").notNull(),
});
