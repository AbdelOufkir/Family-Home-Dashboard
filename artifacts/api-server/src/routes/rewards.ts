import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { listRewards, listRedemptions, saveReward, redeemReward, RewardNotFound, RewardConflict } from "../lib/rewards-store";
const router:IRouter=Router();
const handle=(fn:(req:Request,res:Response)=>Promise<void>)=>async(req:Request,res:Response,next:NextFunction)=>{
  try{await fn(req,res);}catch(e){
    if(e instanceof z.ZodError){res.status(400).json({error:"Invalid reward request."});return;}
    if(e instanceof RewardNotFound){res.status(404).json({error:e.message});return;}
    if(e instanceof RewardConflict){res.status(409).json({error:e.message});return;}
    next(e);
  }
};
router.get("/",handle(async(req,res)=>{res.json(await listRewards(req.householdId,!req.isDemo));}));
router.get("/redemptions",handle(async(req,res)=>{
  if(req.isDemo){res.sendStatus(401);return;}
  res.json(await listRedemptions(req.householdId));
}));
router.put("/:id",handle(async(req,res)=>{res.json(await saveReward(req.householdId,z.string().uuid().parse(req.params.id),req.body));}));
router.post("/:id/redeem",handle(async(req,res)=>{
  const id=z.string().uuid().parse(req.params.id);
  const {memberId,requestId}=z.object({memberId:z.number().int().positive(),requestId:z.string().uuid()}).strict().parse(req.body);
  res.json(await redeemReward(req.householdId,memberId,id,requestId));
}));
export default router;
