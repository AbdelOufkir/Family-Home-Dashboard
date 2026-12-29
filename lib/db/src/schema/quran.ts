import { sqliteTable, integer, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { members } from "./members";

export const quranGoals = sqliteTable("quran_goals", {
  householdId: text("household_id").notNull(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  surah: integer("surah").notNull(),
  paused: integer("paused", { mode: "boolean" }).notNull().default(false),
  dailyTarget: integer("daily_target").notNull().default(1),
  ayahXp: integer("ayah_xp").notNull().default(10),
  completionXpPerAyah: integer("completion_xp_per_ayah").notNull().default(5),
  startAyah: integer("start_ayah"),
  targetStart: integer("target_start"),
  targetEnd: integer("target_end"),
  targetSetAt: integer("target_set_at"),
  endAyah: integer("end_ayah"),
}, t => [uniqueIndex("quran_goals_key").on(t.householdId, t.memberId, t.surah)]);

export const quranAyahProgress = sqliteTable("quran_ayah_progress", {
  householdId: text("household_id").notNull(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  surah: integer("surah").notNull(),
  ayah: integer("ayah").notNull(),
  verifiedAt: integer("verified_at").notNull(),
}, t => [uniqueIndex("quran_ayah_progress_key").on(t.householdId, t.memberId, t.surah, t.ayah)]);

export const quranSurahProgress = sqliteTable("quran_surah_progress", {
  householdId: text("household_id").notNull(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  surah: integer("surah").notNull(),
  verifiedAt: integer("verified_at").notNull(),
}, t => [uniqueIndex("quran_surah_progress_key").on(t.householdId, t.memberId, t.surah)]);

export const xpTransactions = sqliteTable("xp_transactions", {
  householdId: text("household_id").notNull(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  eventKey: text("event_key").notNull(),
  points: integer("points").notNull(),
  createdAt: integer("created_at").notNull(),
}, t => [uniqueIndex("xp_transactions_key").on(t.householdId, t.memberId, t.eventKey)]);

/** One verified, due Muraja'ah session per sequence; the history drives the next date. */
export const quranReviews = sqliteTable("quran_reviews", {
  householdId: text("household_id").notNull(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  surah: integer("surah").notNull(),
  reviewNumber: integer("review_number").notNull(),
  reviewedAt: integer("reviewed_at").notNull(),
  outcome: text("outcome", { enum: ["fluent", "needs-practice"] }).notNull(),
  intervalDays: integer("interval_days").notNull(),
}, t => [uniqueIndex("quran_reviews_key").on(t.householdId, t.memberId, t.surah, t.reviewNumber)]);
