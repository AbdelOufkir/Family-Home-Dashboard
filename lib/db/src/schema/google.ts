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
export type HomeworkRun = {
  runId: string; started: number; durationMs: number;
  trigger: "manual" | "startup" | "scheduled";
  status: "ok" | "warning" | "failed" | "paused";
  stage: string; model: string | null;
  matched: number; seen: number; applied: number; reviews: number;
  counts: Record<string, number>;
};
export const homeworkInboxes = sqliteTable("homework_inboxes", {
  householdId: text("household_id").primaryKey(),
  email: text("email").notNull(),
  encryptedTokens: text("encrypted_tokens").notNull(),
  revision: text("revision").notNull(),
  recipients: text("recipients", { mode: "json" }).$type<Record<string, number>>().notNull(),
  synced: integer("synced"),
  lastError: text("last_error"),
  runs: text("runs", { mode: "json" }).$type<HomeworkRun[]>().notNull().default([]),
  processed: text("processed", { mode: "json" }).$type<string[]>().notNull(),
});

// Durable reservations prevent charging twice after a retry or a restart.
export const homeworkChecks = sqliteTable("homework_checks", {
  key: text("key").primaryKey(),
  householdId: text("household_id").notNull(),
  month: text("month").notNull(),
  result: text("result"), // encrypted, expires with the message lookback
  created: integer("created").notNull(),
});
export const homeworkReviews = sqliteTable("homework_reviews", {
  id: text("id").primaryKey(),
  householdId: text("household_id").notNull(),
  memberId: integer("member_id").notNull(),
  externalKey: text("external_key").notNull().unique(),
  payload: text("payload").notNull(), // encrypted suggestion and evidence
  sent: integer("sent").notNull(),
});
