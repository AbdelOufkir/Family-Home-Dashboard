import { sqliteTable, text, integer, primaryKey } from "drizzle-orm/sqlite-core";
export const householdPlugins = sqliteTable("household_plugins", {
  householdId: text("household_id").notNull(),
  pluginId: text("plugin_id").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(false),
  config: text("config", { mode: "json" }).notNull(),
  configVersion: integer("config_version").notNull().default(1),
  position: integer("position").notNull(),
}, t => [primaryKey({ columns: [t.householdId, t.pluginId] })]);
