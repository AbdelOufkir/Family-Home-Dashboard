import { dayKey, weekdayOf } from "./time";

export const routines = [
  { id: "morning", label: "Morning", start: "05:00", hint: "Weather, prayer times and today’s plans" },
  { id: "home", label: "Home", start: "08:00", hint: "Family calendar, prayer times and news" },
  { id: "afternoon", label: "After school", start: "15:00", hint: "Schoolwork and remaining activities" },
  { id: "evening", label: "Wind down", start: "21:00", hint: "Adhkar and tomorrow’s calendar" },
  { id: "night", label: "Night", start: "23:00", hint: "Dim clock and next prayer until morning" },
] as const;
export type Routine = typeof routines[number]["id"] | "standard";
export const defaultRoutines: string[][] = [0, 1].map(() => routines.map(r => r.start));

export function validRoutines(rows: string[][]) {
  return rows.length === 2 && rows.every(row => {
    const starts = row.filter(Boolean);
    return row.length === routines.length && starts.every((time, i) =>
      /^([01]\d|2[0-3]):[0-5]\d$/.test(time) && (!i || time > starts[i-1]!));
  });
}

export function routineAt(now: Date, tz: string, rows = defaultRoutines): Routine {
  if (!validRoutines(rows)) return "standard";
  const day = weekdayOf(dayKey(now, tz));
  const group = (d: number) => d === 0 || d === 6 ? 1 : 0;
  const row = rows[group(day)]!;
  if (!row.some(Boolean)) return "standard";
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(now);
  for (let i = row.length - 1; i >= 0; i--) {
    if (row[i] && row[i]! <= time) return routines[i]!.id;
  }
  // Friday night's choice carries over until Saturday's first active start.
  const previousNight = rows[group((day + 6) % 7)]![4];
  // A night-only routine still needs to end in the morning.
  const end = row.slice(0, 4).find(Boolean) ?? routines[0].start;
  return previousNight && time < end ? "night" : "standard";
}

const priorities: Record<Routine, string[]> = {
  standard: [],
  morning: ["clock", "prayer-times", "weather", "family-calendar", "schoolwork", "commute"],
  home: ["clock", "prayer-times", "family-calendar", "local-news", "weather"],
  afternoon: ["clock", "prayer-times", "schoolwork", "quran-journey", "family-calendar", "weather"],
  evening: ["clock", "prayer-times", "adhkar", "quran-journey", "family-calendar", "islamic-texts", "schoolwork"],
  night: ["clock", "prayer-times"],
};

export function wallOrder(mode: Routine, id: string) {
  const order = priorities[mode].indexOf(id);
  return order < 0 ? 0 : order - priorities[mode].length;
}
