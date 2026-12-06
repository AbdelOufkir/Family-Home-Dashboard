import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

/** App-wide tokens for third-party services, such as NJ TRANSIT's RailData API. Values are encrypted. */
export const serviceTokens = sqliteTable("service_tokens", {
  name: text("name").primaryKey(),
  encryptedValue: text("encrypted_value").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});
