import { pgTable, text, jsonb, boolean, integer, primaryKey } from "drizzle-orm/pg-core";
export const householdPlugins = pgTable("household_plugins", {
  householdId: text("household_id").notNull(),
  pluginId: text("plugin_id").notNull(),
  enabled: boolean("enabled").notNull().default(false),
  config: jsonb("config").notNull(),
  configVersion: integer("config_version").notNull().default(1),
  position: integer("position").notNull(),
}, t => [primaryKey({ columns: [t.householdId, t.pluginId] })]);
