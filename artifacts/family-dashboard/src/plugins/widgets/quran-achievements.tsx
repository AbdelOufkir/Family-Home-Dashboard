import { Award, BookOpen, Flame, Sprout, Star, Lock, Check } from "lucide-react";
import { useState } from "react";
export type AchievementSummary={currentStreak:number;bestStreak:number;practicedToday:boolean;verifiedAyat:number;completedSurahs:number;badges:{id:string;title:string;description:string;icon:string;current:number;target:number;unlocked:boolean}[]};
type Journey={memberId:number;name:string;achievements?:AchievementSummary};
const icons={seedling:Sprout,book:BookOpen,flame:Flame,star:Star};
export function QuranAchievements({journeys,compact}:{journeys:Journey[];compact:boolean}){
  const [selected,setSelected]=useState<number>();
  const [expanded,setExpanded]=useState(false);
  const journey=journeys.find(j=>j.memberId===selected)??journeys[0];
  const a=journey?.achievements;
  if(!a||!journey)return null;
  const unlocked=a.badges.filter(b=>b.unlocked);
  const next=a.badges.find(b=>!b.unlocked);
  const show=compact?[...unlocked.slice(-2),...(next?[next]:[])]:expanded?a.badges:[...unlocked,...(next?[next]:[])];
  return <section className="qa-section" aria-label="Quran achievements">
    <header className="qj-card-top"><Award size={28}/><div className="flex-1"><h3 className="font-display text-2xl">Milestone garden</h3><p className="qj-subtitle">{journey.name} · {unlocked.length} of {a.badges.length} achievements</p></div></header>
    {!compact&&journeys.length>1&&<div className="rs-tabs">{journeys.map(j=><button key={j.memberId} type="button" aria-pressed={journey.memberId===j.memberId} onClick={()=>setSelected(j.memberId)}>{j.name}</button>)}</div>}
    <div className="qa-stats"><div><Flame size={22}/><strong>{a.currentStreak} days</strong><span>Current streak</span></div><div><Star size={22}/><strong>{a.bestStreak} days</strong><span>Personal best</span></div><div><BookOpen size={22}/><strong>{a.verifiedAyat}</strong><span>Ayat verified</span></div></div>
    <p className="qj-subtitle">{a.practicedToday?"MashaAllah — today's progress is recorded.":"A new opportunity to practice today. Every effort counts."}</p>
    <div className="qa-grid">{show.map(b=>{const Icon=icons[b.icon as keyof typeof icons]??Award;return <article key={b.id} className={"qa-badge "+(b.unlocked?"qa-earned":"")}><div className="qa-medal"><Icon size={26}/>{b.unlocked?<Check className="qa-mark" size={13}/>:<Lock className="qa-mark" size={12}/>}</div><strong>{b.title}</strong><p className="qj-subtitle">{b.description}</p>{!b.unlocked&&<><div className="qj-track"><div className="qj-fill" style={{width:100*b.current/b.target+"%"}}/></div><span className="qj-subtitle">{b.current} / {b.target}</span></>}</article>})}</div>
    {!compact&&<button className="rs-secondary" type="button" onClick={()=>setExpanded(x=>!x)}>{expanded?"Show earned and next":"Explore all milestones"}</button>}
  </section>;
}
