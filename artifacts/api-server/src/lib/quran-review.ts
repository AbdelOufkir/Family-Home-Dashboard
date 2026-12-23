import { ayahCount } from "./quran-progress";

export type ReviewOutcome = "fluent" | "needs-practice";
export type ReviewEvent = { reviewNumber: number; reviewedAt: number; outcome: ReviewOutcome; intervalDays: number };
const intervals = [1,3,7,14,30] as const;

/** Compare household calendar days, not 24-hour durations (including DST changes). */
function dayOrdinal(ms: number, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(ms));
  const n = (type:string) => Number(parts.find(p=>p.type===type)?.value);
  return Math.floor(Date.UTC(n("year"),n("month")-1,n("day")) / 86400000);
}
export function nextReviewInterval(current: number, outcome: ReviewOutcome): number {
  const index = intervals.findIndex(n=>n===current);
  if(index<0) throw new RangeError("Invalid review interval");
  return outcome === "needs-practice" ? 1 : intervals[Math.min(index+1,intervals.length-1)]!;
}
export function revisionSchedule(verifiedAt: number, latest: ReviewEvent | undefined, timezone: string, now = Date.now()) {
  const intervalDays = latest?.intervalDays ?? 1;
  const target = dayOrdinal(latest?.reviewedAt ?? verifiedAt,timezone)+intervalDays;
  const daysUntil = target-dayOrdinal(now,timezone);
  return { reviewCount: latest?.reviewNumber ?? 0, intervalDays, dueDay: new Date(target*86400000).toISOString().slice(0,10),
    daysUntil, due: daysUntil<=0, lastOutcome:latest?.outcome ?? null };
}
/** A small length-weighted award for a due, fluent full-surah review. */
export function reviewAward(surah: number, outcome: ReviewOutcome) {
  const total = ayahCount(surah);
  return outcome === "fluent" ? total : 0;
}
