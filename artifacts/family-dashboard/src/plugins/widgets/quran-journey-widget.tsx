import { useEffect, useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { BookOpen, Check, Sparkles, Flag, Star } from "lucide-react";
import { basePath } from "@/lib/base";
import { useMembersQ } from "@/hooks/use-family";
import type { PluginWidgetProps } from "../types";
import "./quran-journey.css";
import { QuranAchievements, type AchievementSummary } from "./quran-achievements";
import { RewardsShop } from "./rewards-shop";

type Goal = { targetAyah: number | null; startAyah:number; endAyah:number; assignmentMemorized:number; assignmentComplete:boolean; ayahXp:number; completionXpPerAyah:number; surah: number; total: number; memorized: number; percent: number; dailyTarget: number; nextAyat: number[]; verifiedAyat: number[]; fullSurahVerified: boolean; complete: boolean };
type Journey = { memberId: number; name: string; lifetimeXp: number; spendableXp: number; achievements?: AchievementSummary; goals: Goal[] };
type Chapter = { number: number; englishName: string; name: string; numberOfAyahs: number; ayahs: { numberInSurah: number; text: string }[] };
type Catalog = Omit<Chapter,"ayahs">[];
async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(basePath + "/api/quran" + path, { method, credentials:"same-origin", ...(body !== undefined ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  if (!response.ok) { const data = await response.json().catch(()=>null); throw new Error(data?.error ?? "Quran Journey could not be loaded."); }
  return response.json() as Promise<T>;
}
const progressKey = ["quran-journey","progress"];
const catalogKey = ["quran-journey","catalog"];
const chapterKey = (surah:number) => ["quran-journey","chapter",surah];
function TodayTarget({memberId, goal}: {memberId: number; goal: Goal}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (ayah: number | null) => request("/members/"+memberId+"/goals/"+goal.surah+"/today", "PUT", {ayah}),
    onSuccess: async () => {
      await qc.invalidateQueries({queryKey: progressKey});
      setEditing(false);
    },
  });
  if (!editing) return <button type="button" className="qj-button" onClick={()=>{
    setValue(String(goal.targetAyah ?? goal.nextAyat[0] ?? goal.startAyah));
    save.reset();
    setEditing(true);
  }}>{goal.targetAyah == null ? "Set today’s target" : "Change today’s target · Ayah " + goal.targetAyah}</button>;
  return <form className="qj-form" onSubmit={e=>{e.preventDefault(); save.mutate(Number(value));}}>
    <label>Today’s ayah (1–{goal.total})
      <input autoFocus type="number" inputMode="numeric" required min={1} max={goal.total}
        value={value} onChange={e=>setValue(e.target.value)} disabled={save.isPending}/>
    </label>
    <button className="qj-button" disabled={save.isPending}>Save target</button>
    {goal.targetAyah != null && <button type="button" disabled={save.isPending} onClick={()=>save.mutate(null)}>Clear target</button>}
    <button type="button" disabled={save.isPending} onClick={()=>setEditing(false)}>Cancel</button>
    <p className="qj-subtitle">Until midnight. Your assignment stays saved.
      {goal.verifiedAyat.includes(Number(value)) && " Already verified · review only."}</p>
    {save.isError && <p role="alert">{save.error.message}</p>}
  </form>;
}

function JourneyCard({ journey, goal, readOnly, name, focused }: { focused: boolean; journey: Journey; goal: Goal; readOnly: boolean; name: string }) {
  const [notice,setNotice] = useState("");
  const [imported,setImported] = useState(false);
  const [hideText,setHideText] = useState(false);
  const qc = useQueryClient();
  const chapter = useQuery({queryKey:chapterKey(goal.surah),queryFn:()=>request<Chapter>("/surahs/"+goal.surah),enabled:goal.nextAyat.length>0,staleTime:86400000});
  const verify = useMutation({
    mutationFn: (ayah: number | null) => request<{awardedXp:number;alreadyVerified:boolean}>("/members/"+journey.memberId+"/goals/"+goal.surah+(ayah === null ? "/verify" : "/ayat/"+ayah+"/verify"),"POST",ayah === null ? {} : {previouslyMemorized:imported}),
    onSuccess: async result => { setImported(false); setHideText(false); setNotice(result.alreadyVerified ? "Already verified" : result.awardedXp ? "MashaAllah! +" + result.awardedXp + " XP" : "Progress saved. MashaAllah!"); await qc.invalidateQueries({queryKey:progressKey}); },
    onError: err=>setNotice(err.message),
  });
  const size = goal.endAyah - goal.startAyah + 1;
  const partial = size < goal.total;
  const today = goal.targetAyah != null;
  const next = goal.nextAyat[0];
  const review = today && next !== undefined && goal.verifiedAyat.includes(next);
  const text = chapter.data?.ayahs.find(a=>a.numberInSurah===next)?.text;
  const milestones = [25,50,75,100];
  const nextMilestone = milestones.find(m=>goal.percent<m);
  return <article className="qj-card" data-focused={focused}>
    <div className="qj-card-top">
      <div className="qj-avatar" aria-hidden="true">{journey.name.slice(0,1)}</div>
      <div className="min-w-0 flex-1"><h3 className="qj-name">{journey.name}</h3><div className="qj-subtitle">{name}</div></div>
      <div className="qj-xp"><Star size={17} aria-hidden="true"/>{journey.lifetimeXp.toLocaleString()} XP</div>
    </div>
    {!readOnly && <TodayTarget memberId={journey.memberId} goal={goal}/>}
    <div className="qj-progress-head"><span>Surah · {goal.memorized} of {goal.total} ayat</span><strong>{goal.percent}%</strong></div>
    <div className="qj-track" role="progressbar" aria-label={name+" memorization"} aria-valuenow={goal.memorized} aria-valuemax={goal.total} aria-valuemin={0}><div className="qj-fill" style={{width:(100*goal.memorized/goal.total)+"%"}}/></div>
    <div className="qj-milestones">{milestones.map(m=><span key={m} className={goal.percent>=m?"qj-reached":""}>{goal.percent>=m?<Check size={14}/>:<Flag size={14}/>} {m}%</span>)}</div>
    {partial && <div className="qj-progress-head">
      <strong>{size === 1 ? "Ayah " + goal.startAyah : "Ayat " + goal.startAyah + "–" + goal.endAyah}</strong>
      <span>{goal.assignmentMemorized} of {size} verified</span>
    </div>}
    <div className="qj-tiles" aria-label="Assignment progress">
      {Array.from({length:size},(_,i)=>i+goal.startAyah).map(a=><span key={a} title={"Ayah "+a} className={goal.verifiedAyat.includes(a)?"qj-tile qj-done":goal.nextAyat.includes(a)?"qj-tile qj-next":"qj-tile"} aria-label={"Ayah "+a+(goal.verifiedAyat.includes(a)?" memorized":goal.nextAyat.includes(a)?" up next":" not yet memorized")}>{size<=40?a:""}</span>)}
    </div>
    {!today && goal.fullSurahVerified ? <div className="qj-ayah"><Sparkles className="mx-auto"/><strong>MashaAllah — surah completed!</strong><p>Keep it fresh with regular revision.</p></div> : !today && goal.complete ? <div className="qj-ayah"><strong>Ready for the full-surah recitation!</strong>{!readOnly&&<button className="qj-button" disabled={verify.isPending} onClick={()=>verify.mutate(null)}>Verify full surah</button>}</div> : !today && goal.assignmentComplete ? <div className="qj-ayah">
      <strong>MashaAllah! Assignment complete.</strong>
      <p>Review these ayat until your next assignment.</p>
    </div> : <div className="qj-ayah">
      <div className="qj-kicker">{today ? "Today’s target" : "Up next"} · Ayah {next}</div>
      {text?<p lang={hideText?undefined:"ar"} dir={hideText?"ltr":"rtl"} className={hideText?"qj-subtitle":"qj-arabic"}>{hideText?"Recite from memory, then reveal to check.":text}</p>:<p className="qj-subtitle">{chapter.isError?"Quran text temporarily unavailable.": "Loading ayah…"}</p>}
      {review && <strong>Verified · Review only</strong>}
      {!today && !partial && <p className="qj-subtitle">{nextMilestone? "Next milestone: "+nextMilestone+"% · ":""}Target: {goal.dailyTarget} ayat/day</p>}
      {!readOnly&&<><button type="button" className="qj-subtitle underline" onClick={()=>setHideText(v=>!v)}>{hideText?"Reveal ayah":"Practice from memory"}</button>{!review && <><label className="qj-subtitle flex items-center justify-center gap-2"><input type="checkbox" checked={imported} onChange={e=>setImported(e.target.checked)}/>Already memorized (no ayah XP)</label><button className="qj-button" disabled={verify.isPending||next===undefined} onClick={()=>next!==undefined&&verify.mutate(next)}>Verify ayah {next}</button></>}</>}
    </div>}
    {notice&&<p role="status" className="qj-notice">{notice}</p>}
  </article>;
}
function GoalForm({ catalog, journeys }: { catalog: Catalog; journeys: Journey[] }) {
  const {data:members=[]}=useMembersQ();
  const [member,setMember]=useState("");
  const [surah,setSurah]=useState("");
  const [target,setTarget]=useState(1);
  const [ayahXp,setAyahXp]=useState(10);
  const [completionXp,setCompletionXp]=useState(5);
  const [start,setStart]=useState("1");
  const [end,setEnd]=useState("");
  const total=catalog.find(s=>s.number===Number(surah))?.numberOfAyahs;
  function selectGoal(memberId:string, chapter:string) {
    setMember(memberId);
    setSurah(chapter);
    const goal=journeys.find(j=>j.memberId===Number(memberId))?.goals.find(g=>g.surah===Number(chapter));
    setStart(String(goal?.startAyah ?? 1));
    setEnd(String(goal?.endAyah ?? catalog.find(s=>s.number===Number(chapter))?.numberOfAyahs ?? ""));
    setTarget(goal?.dailyTarget ?? 1);
    setAyahXp(goal?.ayahXp ?? 10);
    setCompletionXp(goal?.completionXpPerAyah ?? 5);
  }
  const qc=useQueryClient();
  const save=useMutation({mutationFn:()=>request("/members/"+member+"/goals/"+surah,"PUT",{assignment:{startAyah:Number(start),endAyah:Number(end)},dailyTarget:target,scoring:{ayahXp,completionXpPerAyah:completionXp}}),onSuccess:()=>qc.invalidateQueries({queryKey:progressKey})});
  return <form className="qj-form" onChange={()=>{if(save.isSuccess||save.isError) save.reset();}} onSubmit={e=>{e.preventDefault();save.mutate();}}>
    <label>Family member<select required value={member} onChange={e=>selectGoal(e.target.value,surah)}><option value="">Choose member</option>{members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
    <label>Surah<select required value={surah} onChange={e=>selectGoal(member,e.target.value)}><option value="">Choose surah</option>{catalog.map(s=><option key={s.number} value={s.number}>{s.number}. {s.englishName} ({s.numberOfAyahs})</option>)}</select></label>
    <label>Start ayah<input type="number" min={1} max={total} disabled={!total} required value={start} onChange={e=>setStart(e.target.value)}/></label>
    <label>End ayah<input type="number" min={Number(start)||1} max={total} disabled={!total} required value={end} onChange={e=>setEnd(e.target.value)}/></label>
    {Number(start)===1 && Number(end)===total && <label>Ayat per day<input type="number" min={1} max={286} required value={target} onChange={e=>setTarget(Number(e.target.value))}/></label>}
    <label>XP per ayah<input type="number" min={0} max={10000} required value={ayahXp} onChange={e=>setAyahXp(Number(e.target.value))}/></label>
    <label>Completion XP per ayah<input type="number" min={0} max={10000} required value={completionXp} onChange={e=>setCompletionXp(Number(e.target.value))}/></label>
    <button className="qj-button" disabled={save.isPending||!member||!surah}>Save assignment</button>
    {save.isError&&<p role="alert">{save.error.message}</p>}
    {save.isSuccess&&<p role="status">Assignment saved.</p>}
  </form>;
}
export default function QuranJourneyWidget({variant,readOnly}:PluginWidgetProps) {
  const progress=useQuery({queryKey:progressKey,queryFn:()=>request<Journey[]>("/progress"),refetchInterval:30000});
  const catalog=useQuery({queryKey:catalogKey,queryFn:()=>request<Catalog>("/catalog"),staleTime:86400000});
  const [index,setIndex]=useState(0);
  const [paused,setPaused]=useState(false);
  const all=(progress.data??[]).flatMap(j=>j.goals.map(g=>({journey:j,goal:g})));
  const active=all.filter(x=>!x.goal.fullSurahVerified || x.goal.targetAyah != null);
  const wall = variant === "display";
  const slides = wall && active.length ? active : all;
  useEffect(()=>{if(variant!=="display"||paused||slides.length<=1)return; const timer=setInterval(()=>setIndex(i=>(i+1)%slides.length),25000); return()=>clearInterval(timer);},[variant,paused,slides.length]);
  const focus = index % Math.max(1, slides.length);
  const current = slides[focus];
  // Keep each pair in place while the spotlight and rewards rotate.
  const start = focus - focus % 2;
  const cards = wall ? slides.slice(start, start + 2) : slides;
  if(variant==="display"&&!progress.isLoading&&!progress.isError&&!all.length)return null;
  return <section className={"panel qj-panel "+(variant==="display"?"qj-wall":"")} data-testid="quran-journey">
    <header className="qj-header"><BookOpen size={32}/><div className="flex-1"><div className="eyebrow">Quran Journey · رحلة القرآن</div><h2 className="font-display text-3xl">One ayah at a time</h2><p className="qj-subtitle">For the sake of Allah, small steps every day.</p></div><div className="qj-family"><strong>{all.filter(x=>x.goal.fullSurahVerified).length}</strong><span>surahs completed together</span></div></header>
    {!readOnly&&progress.isSuccess&&<GoalForm journeys={progress.data??[]} catalog={catalog.data??[]}/>}
    {slides.length > 1 && (
      <div className="qj-rotation">
        <button type="button" onClick={()=>setIndex((focus+slides.length-1)%slides.length)} aria-label="Previous journey">‹</button>
        <span>{current?.journey.name} · {focus+1} / {slides.length}</span>
        {wall && <button type="button" onClick={()=>setPaused(p=>!p)}>{paused?"Resume":"Pause"}</button>}
        <button type="button" onClick={()=>setIndex((focus+1)%slides.length)} aria-label="Next journey">›</button>
      </div>
    )}
    {progress.isError?<p role="alert">Progress could not be loaded. <button onClick={()=>progress.refetch()}>Retry</button></p>:progress.isLoading?<p>Loading your journey…</p>:!all.length?<p>Assign a surah to begin your Quran journey.</p>:<div className="qj-grid">{cards.map(({journey,goal})=><JourneyCard focused={goal===current?.goal} key={journey.memberId+":"+goal.surah+":"+goal.startAyah+":"+goal.endAyah+":"+goal.targetAyah} journey={journey} goal={goal} readOnly={readOnly} name={catalog.data?.find(s=>s.number===goal.surah)?.englishName??"Surah "+goal.surah}/>)}</div>}
    {!progress.isError&&<QuranAchievements journeys={variant==="display"?(current?[current.journey]:[]):progress.data??[]} compact={variant==="display"}/>}
    {!progress.isError&&<RewardsShop journeys={variant==="display"?(current?[current.journey]:[]):progress.data??[]} readOnly={readOnly||variant==="display"}/>}
  </section>;
}
