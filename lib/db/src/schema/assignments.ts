import { pgTable, serial, text, integer, date, boolean, index } from "drizzle-orm/pg-core";
import { members } from "./members";
export const assignments = pgTable("assignments", {
  id: serial("id").primaryKey(),
  householdId: text("household_id").notNull().default("demo"),
  title: text("title").notNull(),
  subject: text("subject").notNull(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "restrict" }),
  dueDate: date("due_date", { mode: "string" }).notNull(),
  kind: text("kind").notNull(),
  completed: boolean("completed").notNull().default(false),
  notes: text("notes").notNull().default(""),
}, t => [index("assignments_household_due_idx").on(t.householdId, t.dueDate)]);
