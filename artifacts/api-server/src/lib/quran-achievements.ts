// Achievements are projections of durable verified progress, never client-side awards.
export type Achievement = { id:string; title:string; description:string; icon:string; current:number; target:number; unlocked:boolean };
const definitions = [
  {id:"first-ayah",title:"First Steps",description:"Verify your first ayah",icon:"seedling",metric:"ayat",target:1},
  {id:"first-surah",title:"First Surah",description:"Recite a complete surah",icon:"book",metric:"surahs",target:1},
  {id:"twenty-five",title:"Growing Roots",description:"Memorize 25 ayat",icon:"seedling",metric:"ayat",target:25},
  {id:"hundred",title:"Dedicated",description:"Memorize 100 ayat",icon:"star",metric:"ayat",target:100},
  {id:"five-surahs",title:"Five Surahs",description:"Complete five surahs",icon:"book",metric:"surahs",target:5},
  {id:"week",title:"Steady Steps",description:"Verify new ayat on seven consecutive days",icon:"flame",metric:"bestStreak",target:7},
  {id:"month",title:"Patience & Practice",description:"Verify new ayat on 30 consecutive days",icon:"flame",metric:"bestStreak",target:30},
  {id:"thousand",title:"A Thousand Ayat",description:"Memorize 1,000 ayat",icon:"star",metric:"ayat",target:1000},
] as const;
export function activityStreaks(timestamps: readonly number[],timezone:string,now=Date.now()){
  const format=new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit"});
  const ordinal=(ms:number)=>{
    const parts=format.formatToParts(new Date(ms));
    const part=(type:string)=>Number(parts.find(p=>p.type===type)?.value);
    return Math.floor(Date.UTC(part("year"),part("month")-1,part("day"))/86400000);
  };
  const today=ordinal(now);
  const days=[...new Set(timestamps.filter(t=>Number.isFinite(t)&&t<=now).map(ordinal))].sort((a,b)=>a-b);
  let best=0,run=0,last:number|undefined;
  for(const day of days){run=last!==undefined&&day===last+1?run+1:1;best=Math.max(best,run);last=day;}
  return {currentStreak:last===today||last===today-1?run:0,bestStreak:best,practicedToday:last===today};
}
export function quranAchievements(input:{ayat:number;surahs:number;activity:readonly number[];timezone:string;now?:number}){
  const streaks=activityStreaks(input.activity,input.timezone,input.now);
  const metrics={ayat:input.ayat,surahs:input.surahs,bestStreak:streaks.bestStreak};
  const badges:Achievement[]=definitions.map(({metric,...d})=>({...d,current:Math.min(d.target,metrics[metric]),unlocked:metrics[metric]>=d.target}));
  return {...streaks,verifiedAyat:input.ayat,completedSurahs:input.surahs,badges};
}
