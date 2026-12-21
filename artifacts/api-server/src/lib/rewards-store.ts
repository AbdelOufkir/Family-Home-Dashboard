import { db, rewards, rewardRedemptions, xpTransactions, members } from "@workspace/db";
import { and, eq, sql, desc } from "drizzle-orm";
import { z } from "zod";
export class RewardNotFound extends Error {}
export class RewardConflict extends Error {}
export const rewardInput = z.object({title:z.string().trim().min(1).max(100),cost:z.number().int().min(1).max(1000000),enabled:z.boolean().default(true)}).strict();
const idSchema=z.string().uuid();
export async function saveReward(householdId:string,id:string,input:unknown){
  idSchema.parse(id);
  const values=rewardInput.parse(input);
  await db.insert(rewards).values({householdId,id,...values}).onConflictDoUpdate({target:[rewards.householdId,rewards.id],set:values});
  return {id,...values};
}
export async function listRewards(householdId:string,includeDisabled=false){
  return db.select({id:rewards.id,title:rewards.title,cost:rewards.cost,enabled:rewards.enabled}).from(rewards).where(and(eq(rewards.householdId,householdId),includeDisabled?undefined:eq(rewards.enabled,true))).orderBy(rewards.cost);
}
export async function listRedemptions(householdId:string){
  return db.select().from(rewardRedemptions).where(eq(rewardRedemptions.householdId,householdId)).orderBy(desc(rewardRedemptions.createdAt)).limit(100);
}
// This endpoint represents a parent-approved redemption. All debits and receipt
// writes occur inside the same write transaction; a retry reuses the receipt.
export async function redeemReward(householdId:string,memberId:number,rewardId:string,requestId:string){
  idSchema.parse(rewardId);idSchema.parse(requestId);
  return db.transaction(async tx=>{
    const [member]=await tx.select({id:members.id}).from(members).where(and(eq(members.householdId,householdId),eq(members.id,memberId)));
    if(!member)throw new RewardNotFound("Family member not found.");
    const [existing]=await tx.select().from(rewardRedemptions).where(and(eq(rewardRedemptions.householdId,householdId),eq(rewardRedemptions.id,requestId)));
    if(existing){
      if(existing.memberId!==memberId||existing.rewardId!==rewardId)throw new RewardConflict("Redemption ID already used.");
      return existing;
    }
    const [reward]=await tx.select().from(rewards).where(and(eq(rewards.householdId,householdId),eq(rewards.id,rewardId),eq(rewards.enabled,true)));
    if(!reward)throw new RewardNotFound("Reward unavailable.");
    const [balance]=await tx.select({points:sql<number>`coalesce(sum(${xpTransactions.points}),0)`}).from(xpTransactions).where(and(eq(xpTransactions.householdId,householdId),eq(xpTransactions.memberId,memberId)));
    if((balance?.points??0)<reward.cost)throw new RewardConflict("Not enough XP yet.");
    const receipt={householdId,id:requestId,memberId,rewardId,title:reward.title,cost:reward.cost,createdAt:Date.now()};
    await tx.insert(rewardRedemptions).values(receipt);
    await tx.insert(xpTransactions).values({householdId,memberId,eventKey:"reward:redeem:"+requestId,points:-reward.cost,createdAt:receipt.createdAt});
    return receipt;
  });
}
