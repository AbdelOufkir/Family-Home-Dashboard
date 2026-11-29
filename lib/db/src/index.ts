import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as schema from "./schema";

// Default: one SQLite file, no database server. Set DATABASE_URL (libsql://...)
// and DATABASE_AUTH_TOKEN to use a hosted libsql database such as Turso instead.
const url = process.env.DATABASE_URL ?? "file:./data/dashboard.db";
if (url.startsWith("file:")) {
  const file = url.slice("file:".length);
  if (file && file !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
}

export const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });
export const db = drizzle(client, { schema });

/** Applies the committed SQL migrations. Safe to run on every start. */
export async function runMigrations(folder = process.env.MIGRATIONS_DIR
  ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../drizzle")) {
  if (url.startsWith("file:")) {
    await client.execute("PRAGMA journal_mode = WAL");
    await client.execute("PRAGMA foreign_keys = ON");
  }
  await migrate(db, { migrationsFolder: folder });
}

export * from "./schema";
