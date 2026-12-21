import { sqliteTable, text, integer, uniqueIndex } from "drizzle-orm/sqlite-core";
import { members } from "./members";
export const rewards = sqliteTable("rewards", {
  householdId: text("household_id").notNull(),
  id: text("id").notNull(),
  title: text("title").notNull(),
  cost: integer("cost").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
}, t => [uniqueIndex("rewards_key").on(t.householdId,t.id)]);
export const rewardRedemptions = sqliteTable("reward_redemptions", {
  householdId: text("household_id").notNull(),
  id: text("id").notNull(),
  memberId: integer("member_id").notNull().references(()=>members.id,{onDelete:"cascade"}),
  rewardId: text("reward_id").notNull(),
  title: text("title").notNull(),
  cost: integer("cost").notNull(),
  createdAt: integer("created_at").notNull(),
},t=>[uniqueIndex("reward_redemptions_key").on(t.householdId,t.id)]);
