import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
export const googleConnections = sqliteTable("google_connections", {
  householdId: text("household_id").primaryKey(),
  accountId: text("account_id").notNull(),
  accountLabel: text("account_label").notNull(),
  encryptedTokens: text("encrypted_tokens").notNull(),
  revision: text("revision").notNull(),
  scopes: text("scopes", { mode: "json" }).$type<string[]>().notNull(),
  summary: text("summary", { mode: "json" }).notNull(),
  lastSyncedAt: integer("last_synced_at", { mode: "timestamp_ms" }),
  lastError: text("last_error"),
  leaseUntil: integer("lease_until", { mode: "timestamp_ms" }),
});
export const googleOAuthStates = sqliteTable("google_oauth_states", {
  hash: text("hash").primaryKey(),
  householdId: text("household_id").notNull(),
  encryptedVerifier: text("encrypted_verifier").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

// The homework inbox is separate from the family's Calendar account.
export const homeworkInboxes = sqliteTable("homework_inboxes", {
  householdId: text("household_id").primaryKey(),
  email: text("email").notNull(),
  encryptedTokens: text("encrypted_tokens").notNull(),
  revision: text("revision").notNull(),
  recipients: text("recipients", { mode: "json" }).$type<Record<string, number>>().notNull(),
  synced: integer("synced"),
  lastError: text("last_error"),
  processed: text("processed", { mode: "json" }).$type<string[]>().notNull(),
});
