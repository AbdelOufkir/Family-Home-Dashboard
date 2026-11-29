import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";
import { members } from "./members";
// start/end are always stored as UTC ISO-8601 strings ("...Z") so text ordering is chronological.
export const events = sqliteTable("family_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  householdId: text("household_id").notNull().default("home"),
  title: text("title").notNull(),
  startAt: text("start_at").notNull(),
  endAt: text("end_at").notNull(),
  allDay: integer("all_day", { mode: "boolean" }).notNull().default(false),
  memberId: integer("member_id").references(() => members.id, { onDelete: "set null" }),
  location: text("location").notNull().default(""),
  notes: text("notes").notNull().default(""),
  source: text("source").notNull().default("manual"),
  importKey: text("import_key").unique(),
}, t => [index("events_household_start_idx").on(t.householdId, t.startAt)]);
