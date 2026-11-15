import { pgTable, serial, text, integer, date, boolean, index, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { members } from "./members";
import { classroomConnections } from "./classroom";
export const assignments = pgTable("assignments", {
  id: serial("id").primaryKey(),
  householdId: text("household_id").notNull().default("demo"),
  title: text("title").notNull(),
  subject: text("subject").notNull(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "restrict" }),
  dueDate: date("due_date", { mode: "string" }),
  kind: text("kind").notNull(),
  completed: boolean("completed").notNull().default(false),
  notes: text("notes").notNull().default(""),
  source: text("source").notNull().default("manual"),
  sourceUrl: text("source_url"),
  externalKey: text("external_key"),
  classroomConnectionId: text("classroom_connection_id").references(() => classroomConnections.id, { onDelete: "set null" }),
  submissionState: text("submission_state"),
  late: boolean("late").notNull().default(false),
  dueAt: timestamp("due_at", { withTimezone: true }),
}, t => [
  index("assignments_household_due_idx").on(t.householdId, t.dueDate),
  uniqueIndex("assignments_external_key").on(t.externalKey),
]);
