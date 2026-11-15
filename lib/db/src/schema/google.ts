import { pgTable, text, timestamp, jsonb } from "drizzle-orm/pg-core";
export const googleConnections = pgTable("google_connections", {
  householdId: text("household_id").primaryKey(),
  accountId: text("account_id").notNull(),
  accountLabel: text("account_label").notNull(),
  encryptedTokens: text("encrypted_tokens").notNull(),
  revision: text("revision").notNull(),
  scopes: text("scopes").array().notNull(),
  summary: jsonb("summary").notNull(),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  lastError: text("last_error"),
  leaseUntil: timestamp("lease_until", { withTimezone: true }),
});
export const googleOAuthStates = pgTable("google_oauth_states", {
  hash: text("hash").primaryKey(),
  householdId: text("household_id").notNull(),
  encryptedVerifier: text("encrypted_verifier").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
