import { sqliteTable, integer, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { members } from "./members";
import { classroomConnections } from "./classroom";
export const assignments = sqliteTable("assignments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  householdId: text("household_id").notNull().default("home"),
  title: text("title").notNull(),
  subject: text("subject").notNull(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "restrict" }),
  dueDate: text("due_date"), // calendar-only date, always "YYYY-MM-DD"
  kind: text("kind").notNull(),
  completed: integer("completed", { mode: "boolean" }).notNull().default(false),
  notes: text("notes").notNull().default(""),
  source: text("source").notNull().default("manual"),
  sourceUrl: text("source_url"),
  externalKey: text("external_key"),
  classroomConnectionId: text("classroom_connection_id").references(() => classroomConnections.id, { onDelete: "set null" }),
  submissionState: text("submission_state"),
  late: integer("late", { mode: "boolean" }).notNull().default(false),
  dueAt: integer("due_at", { mode: "timestamp_ms" }),
}, t => [
  index("assignments_household_due_idx").on(t.householdId, t.dueDate),
  uniqueIndex("assignments_external_key").on(t.externalKey),
]);
