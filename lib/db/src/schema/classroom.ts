import { pgTable, text, integer, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { members } from "./members";

export const classroomConnections = pgTable("classroom_connections", {
  id: text("id").primaryKey(),
  householdId: text("household_id").notNull(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "restrict" }),
  accountId: text("account_id").notNull(),
  accountLabel: text("account_label").notNull(),
  encryptedTokens: text("encrypted_tokens").notNull(),
  revision: text("revision").notNull(),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  lastError: text("last_error"),
  leaseUntil: timestamp("lease_until", { withTimezone: true }),
}, t => [
  uniqueIndex("classroom_household_member_key").on(t.householdId, t.memberId),
  uniqueIndex("classroom_household_account_key").on(t.householdId, t.accountId),
]);
export const insertClassroomConnectionSchema = createInsertSchema(classroomConnections);
export type ClassroomConnectionRow = typeof classroomConnections.$inferSelect;

export const classroomOAuthStates = pgTable("classroom_oauth_states", {
  hash: text("hash").primaryKey(),
  householdId: text("household_id").notNull(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  encryptedVerifier: text("encrypted_verifier").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
export const insertClassroomOAuthStateSchema = createInsertSchema(classroomOAuthStates);
export type ClassroomOAuthStateRow = typeof classroomOAuthStates.$inferSelect;
