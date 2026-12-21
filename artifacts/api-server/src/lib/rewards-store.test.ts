import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db, members, xpTransactions, rewards, runMigrations } from "@workspace/db";
import { eq } from "drizzle-orm";
import { saveReward, redeemReward, listRewards, RewardConflict, RewardNotFound } from "./rewards-store";
import { getQuranProgress } from "./quran-store";
test("parent redemption deducts spendable XP once, leaves lifetime XP unchanged, and isolates households",async()=>{
  await runMigrations();
  const h="reward-test-"+randomUUID(),rewardId=randomUUID(),requestId=randomUUID();
  const [m]=await db.insert(members).values({householdId:h,name:"Test",color:"#000000",role:"child"}).returning();
  assert.ok(m);
  try{
    await db.insert(xpTransactions).values({householdId:h,memberId:m.id,eventKey:"test:earn",points:150,createdAt:Date.now()});
    await saveReward(h,rewardId,{title:"Choose dessert",cost:100,enabled:true});
    assert.equal((await listRewards(h)).length,1);
    assert.equal((await listRewards(h+"-other")).length,0);
    await assert.rejects(redeemReward(h+"-other",m.id,rewardId,requestId),RewardNotFound);
    const receipt=await redeemReward(h,m.id,rewardId,requestId);
    assert.deepEqual(await redeemReward(h,m.id,rewardId,requestId),receipt);
    await assert.rejects(redeemReward(h,m.id,rewardId,randomUUID()),RewardConflict);
    const progress=await getQuranProgress(h,m.id);
    assert.equal(progress.lifetimeXp,150);
    assert.equal(progress.spendableXp,50);
    await saveReward(h,rewardId,{title:"Choose dessert",cost:100,enabled:false});
    assert.equal((await listRewards(h)).length,0);
  }finally{
    await db.delete(members).where(eq(members.id,m.id));
    await db.delete(rewards).where(eq(rewards.householdId,h));
  }
});
