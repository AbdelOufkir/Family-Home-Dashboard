import { pgTable, serial, text, integer, timestamp, boolean, index } from "drizzle-orm/pg-core";
import { members } from "./members";
export const events = pgTable("family_events", {
  id: serial("id").primaryKey(),
  householdId: text("household_id").notNull().default("demo"),
  title: text("title").notNull(),
  startAt: timestamp("start_at", { withTimezone: true, mode: "string" }).notNull(),
  endAt: timestamp("end_at", { withTimezone: true, mode: "string" }).notNull(),
  allDay: boolean("all_day").notNull().default(false),
  memberId: integer("member_id").references(() => members.id, { onDelete: "set null" }),
  location: text("location").notNull().default(""),
  notes: text("notes").notNull().default(""),
  source: text("source").notNull().default("manual"),
  importKey: text("import_key").unique(),
}, t => [index("events_household_start_idx").on(t.householdId, t.startAt)]);
