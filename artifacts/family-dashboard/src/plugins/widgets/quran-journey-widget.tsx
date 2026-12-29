import { useEffect, useRef, useState, useCallback, type Dispatch, type SetStateAction } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { BookOpen, Check, Sparkles, Flag, Star } from "lucide-react";
import { basePath } from "@/lib/base";
import { useMembersQ, useSettingsQ } from "@/hooks/use-family";
import { addDays, dayKey, safeTz } from "@/lib/time";
import { useQuranWallAudio } from "@/lib/quran-wall-audio";
import type { PluginWidgetProps } from "../types";
import "./quran-journey.css";
import { QuranAchievements, type AchievementSummary } from "./quran-achievements";
import { RewardsShop } from "./rewards-shop";
import { QuranListening, type PracticeVerse } from "./quran-listening";
import { QuranRevision, type RevisionSchedule } from "./quran-revision";

type Goal = { paused: boolean; revision?: RevisionSchedule | null; today: { startAyah:number; endAyah:number } | null; startAyah:number; endAyah:number; assignmentMemorized:number; assignmentComplete:boolean; ayahXp:number; completionXpPerAyah:number; surah: number; total: number; memorized: number; percent: number; dailyTarget: number; nextAyat: number[]; verifiedAyat: number[]; fullSurahVerified: boolean; complete: boolean };
type Journey = { memberId: number; name: string; lifetimeXp: number; spendableXp: number; achievements?: AchievementSummary; goals: Goal[] };
type Chapter = { number: number; englishName: string; name: string; numberOfAyahs: number; reciter: string; ayahs: PracticeVerse[] };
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
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (range: Goal["today"]) => request("/members/"+memberId+"/goals/"+goal.surah+"/today", "PUT", {range}),
    onSuccess: async () => {
      await qc.invalidateQueries({queryKey: progressKey});
      setEditing(false);
    },
  });
  if (!editing) return <button type="button" className="qj-button" onClick={()=>{
    setStart(String(goal.today?.startAyah ?? goal.nextAyat[0] ?? goal.startAyah));
    setEnd(String(goal.today?.endAyah ?? goal.endAyah));
    save.reset();
    setEditing(true);
  }}>{goal.today == null ? "Set today’s target" : "Change today’s target"}</button>;
  return <form className="qj-form" onSubmit={e=>{e.preventDefault(); save.mutate({startAyah:Number(start),endAyah:Number(end)});}}>
    <label>Start ayah
      <input autoFocus type="number" inputMode="numeric" required min={1} max={goal.total}
        value={start} onChange={e=>setStart(e.target.value)} disabled={save.isPending}/>
    </label>
    <label>End ayah
      <input type="number" inputMode="numeric" required min={Number(start)||1} max={goal.total}
        value={end} onChange={e=>setEnd(e.target.value)} disabled={save.isPending}/>
    </label>
    <button className="qj-button" disabled={save.isPending}>Save target</button>
    {goal.today != null && <button type="button" disabled={save.isPending} onClick={()=>save.mutate(null)}>Clear target</button>}
    <button type="button" disabled={save.isPending} onClick={()=>setEditing(false)}>Cancel</button>
    <p className="qj-subtitle">Until midnight. Your assignment stays saved.</p>
    {save.isError && <p role="alert">{save.error.message}</p>}
  </form>;
}

function JourneyActions({memberId, goal, timezone}: {memberId: number; goal: Goal; timezone: string}) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [imported, setImported] = useState(false);
  const path = "/members/"+memberId+"/goals/"+goal.surah;
  const yesterday = addDays(dayKey(new Date(), timezone), -1);
  const pause = useMutation({
    mutationFn: () => request(path+"/paused", "PUT", {paused: !goal.paused}),
    onSuccess: () => qc.invalidateQueries({queryKey:progressKey}),
  });
  const backfill = useMutation({
    mutationFn: () => request<{verifiedCount:number;awardedXp:number}>(path+"/backfill", "POST", {
      date, range:{startAyah:Number(start),endAyah:Number(end)}, previouslyMemorized:imported,
    }),
    onSuccess: async () => {
      await qc.invalidateQueries({queryKey:progressKey});
      setEditing(false);
    },
  });
  const open = () => {
    backfill.reset();
    setDate(yesterday);
    const next = goal.nextAyat[0] ?? goal.startAyah;
    setStart(String(next)); setEnd(String(next)); setImported(false);
    setEditing(true);
  };
  return <div className="qj-actions">
    <div className="qj-action-row">
      <button type="button" className="qj-practice-toggle" disabled={pause.isPending||backfill.isPending} onClick={()=>pause.mutate()}>
        {goal.paused ? "Resume journey" : "Pause journey"}
      </button>
      {!editing && <button type="button" className="qj-practice-toggle" disabled={pause.isPending} onClick={open}>Log past progress</button>}
    </div>
    {pause.isError && <p role="alert">{pause.error.message}</p>}
    {editing && <form className="qj-form" onSubmit={e=>{e.preventDefault();backfill.mutate();}}>
      <label>Practice date<input type="date" required max={yesterday} value={date} onChange={e=>setDate(e.target.value)} disabled={backfill.isPending}/></label>
      <label>Start ayah<input type="number" inputMode="numeric" required min={1} max={goal.total} value={start} onChange={e=>setStart(e.target.value)} disabled={backfill.isPending}/></label>
      <label>End ayah<input type="number" inputMode="numeric" required min={Number(start)||1} max={goal.total} value={end} onChange={e=>setEnd(e.target.value)} disabled={backfill.isPending}/></label>
      <label className="qj-backfill-import"><input type="checkbox" checked={imported} onChange={e=>setImported(e.target.checked)} disabled={backfill.isPending}/>Already memorized (no ayah XP)</label>
      <p className="qj-subtitle w-full">Confirm the ayat memorized on this date. Today's target stays unchanged; previously verified ayat are skipped.</p>
      <button className="qj-button" disabled={backfill.isPending||pause.isPending}>Save past progress</button>
      <button type="button" disabled={backfill.isPending} onClick={()=>setEditing(false)}>Cancel</button>
      {backfill.isError && <p role="alert">{backfill.error.message}</p>}
    </form>}
    {!editing && backfill.isSuccess && <p role="status" className="qj-notice">{backfill.data.verifiedCount ? "MashaAllah! "+backfill.data.verifiedCount+" ayat saved for "+date+" · +"+backfill.data.awardedXp+" XP" : "All selected ayat were already verified."}</p>}
  </div>;
}

const AYAH_INTERVAL_MS = 12_000;
type Positions = Record<string, { start: number; end: number; ayah: number }>;
type Playback = {
  paused: boolean;
  positions: Positions;
  setPositions: Dispatch<SetStateAction<Positions>>;
};

function JourneyCard({ journey, goal, readOnly, name, focused, playback, practiceOpen, onTogglePractice, timezone }: { timezone: string; practiceOpen: boolean; onTogglePractice: () => void; playback?: Playback; focused: boolean; journey: Journey; goal: Goal; readOnly: boolean; name: string }) {
  const [notice,setNotice] = useState("");
  const [imported,setImported] = useState(false);
  const [hideText,setHideText] = useState(false);
  const qc = useQueryClient();
  const chapter = useQuery({queryKey:chapterKey(goal.surah),queryFn:()=>request<Chapter>("/surahs/"+goal.surah),enabled:!!playback || practiceOpen || goal.nextAyat.length>0,staleTime:86400000});
  const verify = useMutation({
    mutationFn: (ayah: number | null) => request<{awardedXp:number;alreadyVerified:boolean}>("/members/"+journey.memberId+"/goals/"+goal.surah+(ayah === null ? "/verify" : "/ayat/"+ayah+"/verify"),"POST",ayah === null ? {} : {previouslyMemorized:imported}),
    onSuccess: async result => { setImported(false); setHideText(false); setNotice(result.alreadyVerified ? "Already verified" : result.awardedXp ? "MashaAllah! +" + result.awardedXp + " XP" : "Progress saved. MashaAllah!"); await qc.invalidateQueries({queryKey:progressKey}); },
    onError: err=>setNotice(err.message),
  });
  const {startAyah, endAyah} = goal.today ?? goal;
  const size = endAyah - startAyah + 1;
  const verified = goal.verifiedAyat.filter(a=>a>=startAyah && a<=endAyah).length;
  const partial = size < goal.total;
  const today = goal.today != null;
  const next = goal.nextAyat[0];
  const card = useRef<HTMLElement>(null);
  const id = journey.memberId + ":" + goal.surah;
  const position = playback?.positions[id];
  const currentAyah = position?.start === startAyah && position.end === endAyah
    ? position.ayah : startAyah;
  const shown = playback ? currentAyah : next;
  const text = chapter.data?.ayahs.find(a=>a.numberInSurah===shown)?.text;
  const setPositions = playback?.setPositions;
  const paused = playback?.paused;
  useEffect(() => {
    if (!setPositions || !position || (position.start === startAyah && position.end === endAyah)) return;
    setPositions(previous => ({...previous, [id]: {start:startAyah, end:endAyah, ayah:startAyah}}));
  }, [position, setPositions, id, startAyah, endAyah]);

  // Keep each cursor above the rotating card pair so longer ranges can finish.
  useEffect(() => {
    if (!setPositions || paused || !text || size <= 1) return;
    const timer = setInterval(() => {
      if (!card.current?.getClientRects().length) return;
      const ayah = currentAyah === endAyah ? startAyah : currentAyah + 1;
      setPositions(previous => ({ ...previous, [id]: { start: startAyah, end: endAyah, ayah } }));
    }, AYAH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [setPositions, paused, id, startAyah, endAyah, size, currentAyah, text]);
  const milestones = [25,50,75,100];
  const nextMilestone = milestones.find(m=>goal.percent<m);
  return <article ref={card} className="qj-card" data-focused={focused}>
    <div className="qj-card-top">
      <div className="qj-avatar" aria-hidden="true">{journey.name.slice(0,1)}</div>
      <div className="min-w-0 flex-1"><h3 className="qj-name">{journey.name}</h3><div className="qj-subtitle">{name}</div></div>
      <div className="qj-xp"><Star size={17} aria-hidden="true"/>{journey.lifetimeXp.toLocaleString()} XP</div>
    </div>
    {!readOnly && !playback && <><TodayTarget memberId={journey.memberId} goal={goal}/><JourneyActions memberId={journey.memberId} goal={goal} timezone={timezone}/></>}
    <div className="qj-progress-head"><span>Surah · {goal.memorized} of {goal.total} ayat</span><strong>{goal.percent}%</strong></div>
    <div className="qj-track" role="progressbar" aria-label={name+" memorization"} aria-valuenow={goal.memorized} aria-valuemax={goal.total} aria-valuemin={0}><div className="qj-fill" style={{width:(100*goal.memorized/goal.total)+"%"}}/></div>
    <div className="qj-milestones">{milestones.map(m=><span key={m} className={goal.percent>=m?"qj-reached":""}>{goal.percent>=m?<Check size={14}/>:<Flag size={14}/>} {m}%</span>)}</div>
    {(today || partial) && <div className="qj-progress-head">
      <strong>{today && "Today · "}{size === 1 ? "Ayah " + startAyah : "Ayat " + startAyah + "–" + endAyah}</strong>
      <span>{verified} of {size} verified</span>
    </div>}
    <div className="qj-tiles" aria-label="Assignment progress">
      {Array.from({length:size},(_,i)=>i+startAyah).map(a=>{
        const done = goal.verifiedAyat.includes(a);
        const highlighted = playback ? a === shown : goal.nextAyat.includes(a);
        return <span key={a} title={"Ayah "+a} aria-current={playback && highlighted ? "true" : undefined}
          className={"qj-tile"+(done?" qj-done":"")+(highlighted && !done?" qj-next":"")}
          style={highlighted && done ? {outline:"2px solid currentColor",outlineOffset:"-4px"} : undefined}
          aria-label={"Ayah "+a+(done?" memorized":" not yet memorized")+(highlighted?(playback?" showing":" up next"):"")}>{size<=40?a:""}</span>;
      })}
    </div>
    {!playback && goal.fullSurahVerified ? <div className="qj-ayah"><Sparkles className="mx-auto"/><strong>MashaAllah — surah completed!</strong><p>Keep it fresh with regular revision.</p></div> : !playback && goal.complete ? <div className="qj-ayah"><strong>Ready for the full-surah recitation!</strong>{!readOnly&&<button className="qj-button" disabled={verify.isPending} onClick={()=>verify.mutate(null)}>Verify full surah</button>}</div> : !playback && verified === size ? <div className="qj-ayah">
      <strong>MashaAllah! {today ? "Today’s target complete." : "Assignment complete."}</strong>
      <p>Review these ayat until your next assignment.</p>
    </div> : <div className="qj-ayah">
      <div className="qj-kicker">{today ? "Today’s target" : playback ? "Recitation" : "Up next"} · Ayah {shown}
        {playback && verified === size && " · Complete"}</div>
      {text?<p lang={hideText?undefined:"ar"} dir={hideText?"ltr":"rtl"} className={hideText?"qj-subtitle":"qj-arabic"}>{hideText?"Recite from memory, then reveal to check.":text}</p>:<p className="qj-subtitle">{chapter.isError?"Quran text temporarily unavailable.": "Loading ayah…"}</p>}
      {!today && !partial && <p className="qj-subtitle">{nextMilestone? "Next milestone: "+nextMilestone+"% · ":""}Target: {goal.dailyTarget} ayat/day</p>}
      {!readOnly&&<><button type="button" className="qj-subtitle underline" onClick={()=>setHideText(v=>!v)}>{hideText?"Reveal ayah":"Practice from memory"}</button><label className="qj-subtitle flex items-center justify-center gap-2"><input type="checkbox" checked={imported} onChange={e=>setImported(e.target.checked)}/>Already memorized (no ayah XP)</label><button className="qj-button" disabled={verify.isPending||next===undefined} onClick={()=>next!==undefined&&verify.mutate(next)}>Verify ayah {next}</button></>}
    </div>}
    {!readOnly && !playback && <div className="qj-practice">
      <button type="button" className="qj-practice-toggle" aria-expanded={practiceOpen} onClick={onTogglePractice}>
        {practiceOpen ? "Close listening practice" : "Listen & repeat"}
      </button>
      {practiceOpen && (chapter.isError ? <p role="alert">Practice audio could not be loaded. <button type="button" onClick={()=>chapter.refetch()}>Retry</button></p>
        : chapter.data ? <QuranListening key={id+":"+startAyah+":"+endAyah}
          verses={chapter.data.ayahs.filter(a=>a.numberInSurah>=startAyah && a.numberInSurah<=endAyah)}
          reciter={chapter.data.reciter} initialAyah={next ?? startAyah}/>
        : <p className="qj-subtitle">Loading listening practice…</p>)}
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
export default function QuranJourneyWidget({variant,readOnly,plugin,compact,wallDetail}:PluginWidgetProps) {
  const queryClient=useQueryClient();
  const progress=useQuery({queryKey:progressKey,queryFn:()=>request<Journey[]>("/progress"),refetchInterval:30000});
  const catalog=useQuery({queryKey:catalogKey,queryFn:()=>request<Catalog>("/catalog"),staleTime:86400000});
  const [index,setIndex]=useState(0);
  const [paused,setPaused]=useState(false);
  const [practiceId,setPracticeId]=useState<string | null>(null);
  const [positions,setPositions]=useState<Positions>({});
  const all=(progress.data??[]).flatMap(j=>j.goals.map(g=>({journey:j,goal:g})));
  const available=all.filter(x=>!x.goal.paused);
  const pausedJourneys=all.filter(x=>x.goal.paused);
  const active=available.filter(x=>!x.goal.fullSurahVerified || x.goal.today != null);
  const wall = variant === "display";
  const slides = wall && active.length ? active : available;

  const focus = index % Math.max(1, slides.length);
  const current = slides[focus];
  const settings = useSettingsQ();
  const tz = safeTz(settings.data?.timezone);
  const [scheduled,setScheduled] = useState(false);
  const [manual,setManual] = useState<boolean | null>(null);
  const [audioError,setAudioError] = useState(false);
  const [cycle,setCycle] = useState(0);
  const scheduleStart = plugin.config.quranStart ?? "17:00";
  const scheduleEnd = plugin.config.quranEnd ?? "17:30";
  const auto = plugin.config.quranAutoPlay === true;
  const repeats = plugin.config.quranRepeats ?? 3;
  const volume = plugin.config.volume ?? 0.6;
  useEffect(() => {
    if (!wall || !auto || !settings.data) { setScheduled(false); return; }
    const tick = () => {
      const time = new Intl.DateTimeFormat("en-GB",{timeZone:tz,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date());
      setScheduled(time >= scheduleStart && time < scheduleEnd);
    };
    tick();
    const timer = setInterval(tick,1000);
    return () => clearInterval(timer);
  },[wall,auto,tz,scheduleStart,scheduleEnd,!!settings.data]);
  useEffect(()=>{setManual(null);setAudioError(false);},[scheduled]);
  const audioMode = wall && slides.length>0 && (manual ?? scheduled);
  const currentSurah = current?.goal.surah;
  const currentId = current ? current.journey.memberId+":"+current.goal.surah : "";
  const rangeStart = current?.goal.today?.startAyah ?? current?.goal.startAyah ?? 1;
  const rangeEnd = current?.goal.today?.endAyah ?? current?.goal.endAyah ?? 1;
  const cursor = positions[currentId];
  const spokenAyah = cursor?.start === rangeStart && cursor.end === rangeEnd ? cursor.ayah : rangeStart;
  const audioChapter = useQuery({queryKey:chapterKey(currentSurah ?? 1), queryFn:()=>request<Chapter>("/surahs/"+currentSurah), enabled:audioMode && currentSurah!==undefined, staleTime:86400000});
  const audioUrl = audioChapter.data?.ayahs.find(a=>a.numberInSurah===spokenAyah)?.audioUrl;
  const advance = useCallback(()=>{
    if (!currentId) return;
    const last = spokenAyah === rangeEnd;
    setPositions(p=>({...p,[currentId]:{start:rangeStart,end:rangeEnd,ayah:last?rangeStart:spokenAyah+1}}));
    if(last) setIndex(i=>(i+1)%Math.max(1,slides.length));
    setCycle(n=>n+1); // single-ayah assignments and identical audio URLs still replay
  },[currentId,spokenAyah,rangeStart,rangeEnd,slides.length]);
  const fail = useCallback(()=>setAudioError(true),[]);
  const {busy,listens} = useQuranWallAudio({enabled:audioMode&&!paused&&!audioError&&!progress.isError, url:audioUrl, repeats, volume, advance, fail, cycle});
  useEffect(()=>{if(!wall||paused||audioMode||slides.length<=1)return; const timer=setInterval(()=>setIndex(i=>(i+1)%slides.length),25000); return()=>clearInterval(timer);},[wall,paused,audioMode,slides.length]);
  // Keep each pair in place while the spotlight and rewards rotate.
  const start = focus - focus % 2;
  const cards = wall ? slides.slice(start, start + 2) : slides;
  if(variant==="display"&&!progress.isLoading&&!progress.isError&&!slides.length)return null;
  return <section className={"panel qj-panel "+(variant==="display"?"qj-wall":"")} data-testid="quran-journey">
    <header className="qj-header"><BookOpen size={32}/><div className="flex-1"><div className="eyebrow">Quran Journey · رحلة القرآن</div><h2 className="font-display text-3xl">One ayah at a time</h2><p className="qj-subtitle">For the sake of Allah, small steps every day.</p></div><div className="qj-family"><strong>{all.filter(x=>x.goal.fullSurahVerified).length}</strong><span>surahs completed together</span></div></header>
    {!readOnly&&progress.isSuccess&&<GoalForm journeys={progress.data??[]} catalog={catalog.data??[]}/>}
    {slides.length > 1 && (
      <div className="qj-rotation">
        <button type="button" onClick={()=>{setPracticeId(null);setIndex((focus+slides.length-1)%slides.length);}} aria-label="Previous journey">‹</button>
        <span>{current?.journey.name} · {focus+1} / {slides.length}</span>
        {wall && <button type="button" onClick={()=>setPaused(p=>!p)}>{paused?"Resume":"Pause"}</button>}
        <button type="button" onClick={()=>{setPracticeId(null);setIndex((focus+1)%slides.length);}} aria-label="Next journey">›</button>
      </div>
    )}
    {wall && slides.length === 1 && <div className="qj-rotation">
      <button type="button" onClick={()=>setPaused(p=>!p)}>{paused?"Resume":"Pause"}</button>
    </div>}
    {wall && slides.length>0 && <div className="qj-rotation">
      <button type="button" onClick={()=>{setAudioError(false);setPaused(false);setManual(!audioMode);}}>{audioMode?"Stop recitation":"Start recitation"}</button>
      {audioMode && <span role="status">{audioError || audioChapter.isError ? "Audio unavailable · stop or retry" : paused ? "Recitation paused" : busy ? "Waiting for adhan or adhkar" : !audioUrl ? "Loading recitation…" : "Al-Husary · "+listens+"/"+repeats+" listens"}</span>}
      {audioMode && (audioError || audioChapter.isError) && <button type="button" onClick={()=>{setAudioError(false);setPaused(false);void audioChapter.refetch();}}>Retry audio</button>}
    </div>}
    {progress.isError?<p role="alert">Progress could not be loaded. <button onClick={()=>progress.refetch()}>Retry</button></p>:progress.isLoading?<p>Loading your journey…</p>:!all.length?<p>Assign a surah to begin your Quran journey.</p>:!slides.length?<p>All journeys are paused.</p>:<div className="qj-grid">{cards.map(({journey,goal})=><JourneyCard timezone={tz} practiceOpen={practiceId===journey.memberId+":"+goal.surah} onTogglePractice={()=>setPracticeId(previous=>{const id=journey.memberId+":"+goal.surah;return previous===id?null:id;})} playback={wall ? {paused:paused||audioMode,positions,setPositions} : undefined} focused={goal===current?.goal} key={journey.memberId+":"+goal.surah+":"+goal.startAyah+":"+goal.endAyah+":"+goal.today?.startAyah+":"+goal.today?.endAyah} journey={journey} goal={goal} readOnly={readOnly} name={catalog.data?.find(s=>s.number===goal.surah)?.englishName??"Surah "+goal.surah}/>)}</div>}
    {!wall && !readOnly && pausedJourneys.length>0 && <details className="qj-paused-list">
      <summary>Paused journeys ({pausedJourneys.length})</summary>
      <p className="qj-subtitle">Hidden from the wall until resumed. Progress and rewards are preserved.</p>
      {pausedJourneys.map(({journey,goal})=><article className="qj-paused-row" key={journey.memberId+":"+goal.surah}>
        <div><strong>{journey.name} · {catalog.data?.find(s=>s.number===goal.surah)?.englishName??"Surah "+goal.surah}</strong><p className="qj-subtitle">{goal.memorized} of {goal.total} ayat verified</p></div>
        <JourneyActions memberId={journey.memberId} goal={goal} timezone={tz}/>
      </article>)}
    </details>}
    {!compact&&!progress.isError&&<QuranRevision items={available.flatMap(({journey,goal})=>goal.revision?[{
      memberId:journey.memberId,memberName:journey.name,surah:goal.surah,surahName:catalog.data?.find(s=>s.number===goal.surah)?.englishName??"Surah "+goal.surah,total:goal.total,revision:goal.revision
    }]:[])} readOnly={readOnly||wall} compact={wall} record={(item,outcome)=>request("/members/"+item.memberId+"/goals/"+item.surah+"/review","POST",{outcome,expectedReviewCount:item.revision.reviewCount})} onSaved={()=>queryClient.invalidateQueries({queryKey:progressKey})}/>}
    {!compact&&wallDetail!=="standard"&&!progress.isError&&<QuranAchievements journeys={variant==="display"?(current?[current.journey]:[]):progress.data??[]} compact={variant==="display"}/>}
    {!compact&&wallDetail!=="standard"&&!progress.isError&&<RewardsShop journeys={variant==="display"?(current?[current.journey]:[]):progress.data??[]} readOnly={readOnly||variant==="display"}/>}
    {(compact || wallDetail==="standard") && !progress.isError && <div className="qj-compact-summary">{cards.map(({journey,goal})=><span key={journey.memberId+":"+goal.surah}>
      {journey.name} · {journey.spendableXp} XP · {journey.achievements?.currentStreak ?? 0} day streak
      {goal.revision?.dueDay ? " · Review "+goal.revision.dueDay : ""}
    </span>)}</div>}
  </section>;
}
