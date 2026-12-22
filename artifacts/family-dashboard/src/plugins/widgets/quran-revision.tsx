import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { BookOpenCheck, CalendarClock, CheckCircle2, RotateCcw } from "lucide-react";

export type RevisionSchedule = { reviewCount:number; intervalDays:number; dueDay:string; daysUntil:number; due:boolean; lastOutcome:"fluent"|"needs-practice"|null };
type Outcome = "fluent"|"needs-practice";
type Item = { memberId:number; memberName:string; surah:number; surahName:string; total:number; revision:RevisionSchedule };
type Receipt = { awardedXp:number; alreadyRecorded:boolean };
const key = (item:Item) => item.memberId+":"+item.surah;
function timing(r:RevisionSchedule) {
  return r.daysUntil<0 ? Math.abs(r.daysUntil)+"d overdue" : r.daysUntil===0 ? "Due today" : r.daysUntil===1 ? "Tomorrow" : "In "+r.daysUntil+" days";
}
export function QuranRevision({items,readOnly,compact,record,onSaved}:{
  items:Item[];readOnly:boolean;compact:boolean;
  record:(item:Item,outcome:Outcome)=>Promise<Receipt>;onSaved:()=>Promise<unknown>;
}) {
  const [expanded,setExpanded]=useState(false);
  const [confirm,setConfirm]=useState<{item:Item;outcome:Outcome}|null>(null);
  const [notice,setNotice]=useState("");
  const mutation=useMutation({
    mutationFn:({item,outcome}:{item:Item;outcome:Outcome})=>record(item,outcome),
    onSuccess:async (result,variables)=>{
      setNotice(result.alreadyRecorded?"Revision already saved.":variables.outcome==="fluent"?"MashaAllah! +"+result.awardedXp+" XP · next review scheduled.":"More practice tomorrow. Keep going!");
      setConfirm(null);
      await onSaved();
    },
    onError:async()=>{setConfirm(null);await onSaved();},
  });
  if(!items.length)return null;
  const ordered=[...items].sort((a,b)=>a.revision.daysUntil-b.revision.daysUntil||a.memberName.localeCompare(b.memberName)||a.surah-b.surah);
  const due=ordered.filter(i=>i.revision.due).length;
  const limit=compact?3:6;
  const shown=expanded&&!compact?ordered:ordered.slice(0,limit);
  return <section className="qjr-section">
    <header className="qjr-header"><BookOpenCheck size={26}/><div className="flex-1"><h3 className="font-display text-2xl">Muraja’ah · المراجعة</h3><p className="qj-subtitle">Keep memorized surahs fresh.</p></div><strong className="qjr-count">{due} due</strong></header>
    {!due && <p className="qj-subtitle">MashaAllah! All revision is up to date.</p>}
    <div className="qjr-grid">{shown.map(item=><article key={key(item)} className={"qjr-card"+(item.revision.due?" qjr-due":"")}>
      <div className="qjr-row"><strong>{item.memberName} · {item.surahName}</strong><span className="qjr-timing"><CalendarClock size={15}/>{timing(item.revision)}</span></div>
      <p className="qj-subtitle">{item.total} ayat · {item.revision.reviewCount} reviews · every {item.revision.intervalDays} day{item.revision.intervalDays===1?"":"s"}</p>
      {item.revision.lastOutcome==="needs-practice"&&<p className="qj-subtitle">Extra practice recommended</p>}
      {!readOnly&&item.revision.due&&<div className="qjr-actions">
        <button type="button" className="qj-button" disabled={mutation.isPending} onClick={()=>{setNotice("");mutation.reset();setConfirm({item,outcome:"fluent"});}}><CheckCircle2 size={16}/> Recited confidently</button>
        <button type="button" className="qj-practice-toggle" disabled={mutation.isPending} onClick={()=>{setNotice("");mutation.reset();setConfirm({item,outcome:"needs-practice"});}}><RotateCcw size={16}/> More practice</button>
      </div>}
      {!readOnly&&confirm&&key(confirm.item)===key(item)&&<div className="qjr-confirm">
        <p>Confirm that you listened to the full surah. {confirm.outcome==="fluent"?"Award "+item.total+" XP and schedule the next review.":"Schedule another review tomorrow, with no XP award."}</p>
        <div className="qjr-actions"><button type="button" className="qj-button" disabled={mutation.isPending} onClick={()=>mutation.mutate(confirm)}>Confirm review</button><button type="button" disabled={mutation.isPending} onClick={()=>setConfirm(null)}>Cancel</button></div>
      </div>}
    </article>)}</div>
    {!compact&&ordered.length>limit&&<button type="button" className="qj-practice-toggle" onClick={()=>setExpanded(v=>!v)}>{expanded?"Show fewer":"Show all "+ordered.length+" surahs"}</button>}
    {compact&&ordered.length>limit&&<p className="qj-subtitle">+{ordered.length-limit} more in Quran Journey</p>}
    {notice&&<p role="status" className="qj-notice">{notice}</p>}
    {mutation.isError&&<p role="alert">{mutation.error.message}</p>}
  </section>;
}
