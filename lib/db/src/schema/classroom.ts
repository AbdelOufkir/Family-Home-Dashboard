import { sqliteTable, text, integer, uniqueIndex } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { members } from "./members";

export const classroomConnections = sqliteTable("classroom_connections", {
  id: text("id").primaryKey(),
  householdId: text("household_id").notNull(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "restrict" }),
  accountId: text("account_id").notNull(),
  accountLabel: text("account_label").notNull(),
  encryptedTokens: text("encrypted_tokens").notNull(),
  revision: text("revision").notNull(),
  lastSyncedAt: integer("last_synced_at", { mode: "timestamp_ms" }),
  lastError: text("last_error"),
  leaseUntil: integer("lease_until", { mode: "timestamp_ms" }),
}, t => [
  uniqueIndex("classroom_household_member_key").on(t.householdId, t.memberId),
  uniqueIndex("classroom_household_account_key").on(t.householdId, t.accountId),
]);
export const insertClassroomConnectionSchema = createInsertSchema(classroomConnections);
export type ClassroomConnectionRow = typeof classroomConnections.$inferSelect;

export const classroomOAuthStates = sqliteTable("classroom_oauth_states", {
  hash: text("hash").primaryKey(),
  householdId: text("household_id").notNull(),
  memberId: integer("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  encryptedVerifier: text("encrypted_verifier").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});
export const insertClassroomOAuthStateSchema = createInsertSchema(classroomOAuthStates);
export type ClassroomOAuthStateRow = typeof classroomOAuthStates.$inferSelect;
