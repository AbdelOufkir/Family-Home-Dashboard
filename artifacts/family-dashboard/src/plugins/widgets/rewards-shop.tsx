import { useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { Gift, Lock, Star, Check, Plus } from "lucide-react";
import { basePath } from "@/lib/base";
import "./rewards-shop.css";

type Reward = { id: string; title: string; cost: number; enabled: boolean };
type Wallet = { memberId: number; name: string; lifetimeXp: number; spendableXp: number };
type Receipt = { id:string; memberId:number; rewardId:string; title:string; cost:number; createdAt:number };
const key=["rewards","catalog"];
const historyKey=["rewards","history"];
async function request<T>(path:string,method="GET",body?:unknown):Promise<T>{
  const response=await fetch(basePath+"/api/rewards"+path,{method,credentials:"same-origin",...(body===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});
  if(!response.ok){const data=await response.json().catch(()=>null);throw new Error(data?.error??"Rewards could not be loaded.");}
  return response.json() as Promise<T>;
}
function RewardEditor({ reward, onClose }: { reward?:Reward; onClose:()=>void }) {
  const [id]=useState(()=>reward?.id??crypto.randomUUID());
  const [title,setTitle]=useState(reward?.title??"");
  const [cost,setCost]=useState(reward?.cost??150);
  const [enabled,setEnabled]=useState(reward?.enabled??true);
  const qc=useQueryClient();
  const save=useMutation({mutationFn:()=>request<Reward>("/"+id,"PUT",{title,cost,enabled}),onSuccess:async()=>{await qc.invalidateQueries({queryKey:key});onClose();}});
  return <form className="qj-form" onSubmit={e=>{e.preventDefault();save.mutate();}}>
    <label>Prize<input required maxLength={100} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Choose a reward"/></label>
    <label>XP cost<input type="number" required min={1} max={1000000} value={cost} onChange={e=>setCost(Number(e.target.value))}/></label>
    <label className="rs-toggle"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/>Available</label>
    <button className="qj-button" disabled={save.isPending||!title.trim()}>Save reward</button>
    <button type="button" className="rs-secondary" onClick={onClose} disabled={save.isPending}>Cancel</button>
    {save.isError&&<p role="alert">{save.error.message}</p>}
  </form>;
}
export function RewardsShop({journeys,readOnly}:{journeys:Wallet[];readOnly:boolean}){
  const qc=useQueryClient();
  const [memberId,setMemberId]=useState<number>();
  const [editing,setEditing]=useState<Reward|"new"|null>(null);
  const [confirm,setConfirm]=useState<{reward:Reward;member:Wallet;requestId:string}|null>(null);
  const [notice,setNotice]=useState("");
  const catalog=useQuery({queryKey:[...key,readOnly],queryFn:()=>request<Reward[]>("/"),refetchInterval:30000});
  const history=useQuery({queryKey:historyKey,queryFn:()=>request<Receipt[]>("/redemptions"),enabled:!readOnly});
  const wallet=journeys.find(j=>j.memberId===memberId)??journeys[0];
  const visible=(catalog.data??[]).filter(r=>r.enabled);
  const redeem=useMutation({
    mutationFn:(c:NonNullable<typeof confirm>)=>request<Receipt>("/"+c.reward.id+"/redeem","POST",{memberId:c.member.memberId,requestId:c.requestId}),
    onSuccess:async receipt=>{setNotice("MashaAllah! "+receipt.title+" unlocked.");setConfirm(null);await Promise.all([qc.invalidateQueries({queryKey:["quran-journey","progress"]}),qc.invalidateQueries({queryKey:historyKey})]);}
  });
  if(readOnly&&(!wallet||!visible.length))return null;
  return <section className="rs-shop" aria-label="Rewards shop">
    <header className="rs-header"><Gift size={28}/><div className="flex-1"><h3 className="font-display text-2xl">Rewards to look forward to</h3><p className="qj-subtitle">Celebrate dedication and consistent effort.</p></div>{!readOnly&&<button type="button" className="rs-secondary" onClick={()=>setEditing("new")}><Plus size={16}/> Add reward</button>}</header>
    {!readOnly&&editing&&<RewardEditor key={editing==="new"?"new":editing.id} reward={editing==="new"?undefined:editing} onClose={()=>setEditing(null)}/>}
    {!readOnly&&journeys.length>1&&<div className="rs-tabs" aria-label="Choose a family member">{journeys.map(j=><button key={j.memberId} type="button" aria-pressed={wallet?.memberId===j.memberId} onClick={()=>{setMemberId(j.memberId);setNotice("");setConfirm(null);}}>{j.name}</button>)}</div>}
    {wallet&&<div className="rs-wallet"><div><span>{wallet.name}'s spendable XP</span><strong><Star size={19}/>{wallet.spendableXp.toLocaleString()}</strong></div><div><span>Lifetime XP</span><strong>{wallet.lifetimeXp.toLocaleString()}</strong></div></div>}
    {catalog.isError?<p role="alert">Rewards could not be loaded. <button type="button" onClick={()=>catalog.refetch()}>Retry</button></p>:catalog.isLoading?<p>Loading rewards…</p>:!catalog.data?.length?<p className="qj-subtitle">Add your family's first reward to get started.</p>:<div className="rs-grid">
      {(readOnly?visible:catalog.data).map(r=>{
        const points=wallet?.spendableXp??0;
        const unlocked=!!wallet&&points>=r.cost&&r.enabled;
        return <article key={r.id} className={"rs-card "+(unlocked?"rs-unlocked":"")}>
          <div className="rs-header"><div className="rs-icon">{unlocked?<Gift size={23}/>:<Lock size={22}/>}</div><div className="min-w-0 flex-1"><strong>{r.title}</strong><p className="qj-subtitle">{r.cost.toLocaleString()} XP{r.enabled?"":" · Disabled"}</p></div></div>
          {wallet&&r.enabled&&<><div className="qj-track" role="progressbar" aria-label={r.title+" unlock progress"} aria-valuemin={0} aria-valuemax={r.cost} aria-valuenow={Math.max(0,Math.min(points,r.cost))}><div className="qj-fill" style={{width:Math.max(0,Math.min(100,100*points/r.cost))+"%"}}/></div><p className="rs-status">{unlocked?<><Check size={15}/> Ready to unlock!</>:(r.cost-points).toLocaleString()+" XP to go"}</p></>}
          {!readOnly&&<div className="rs-actions"><button type="button" className="rs-secondary" onClick={()=>setEditing(r)}>Edit</button><button type="button" className="qj-button" disabled={!unlocked||redeem.isPending||!!confirm} onClick={()=>{if(wallet){redeem.reset();setConfirm({reward:r,member:wallet,requestId:crypto.randomUUID()});}}}>Redeem</button></div>}
        </article>;
      })}
    </div>}
    {!readOnly&&confirm&&<div className="rs-confirm" role="group" aria-label="Confirm redemption"><strong>Approve {confirm.member.name}'s reward?</strong><p>{confirm.reward.title} will cost {confirm.reward.cost.toLocaleString()} XP. Lifetime XP stays unchanged.</p><div className="rs-actions"><button type="button" className="rs-secondary" disabled={redeem.isPending} onClick={()=>{setConfirm(null);redeem.reset();}}>Cancel</button><button type="button" className="qj-button" disabled={redeem.isPending} onClick={()=>redeem.mutate(confirm)}>{redeem.isPending?"Saving…":"Approve redemption"}</button></div>{redeem.isError&&<p role="alert">{redeem.error.message}</p>}</div>}
    {notice&&<p role="status" className="qj-notice">{notice}</p>}
    {!readOnly&&!!history.data?.length&&<details><summary className="rs-history">Redemption history</summary>{history.data.map(r=><div className="rs-history-row" key={r.id}><span>{journeys.find(j=>j.memberId===r.memberId)?.name??"Family member"} · {r.title}</span><span>{new Date(r.createdAt).toLocaleDateString()} · {r.cost} XP</span></div>)}</details>}
  </section>;
}
