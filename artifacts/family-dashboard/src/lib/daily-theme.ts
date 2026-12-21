import { dayKey, weekdayOf } from "./time";

// Sunday first. These are editorial pairings for the wall, not a devotional calendar.
export const week = [
  { id: "niyyah", name: "Intention", arabic: "النية", hue: 18, trim: 177, motif: "arches" },
  { id: "sabr", name: "Patience", arabic: "الصبر", hue: 223, trim: 39, motif: "zellige" },
  { id: "shukr", name: "Gratitude", arabic: "الشكر", hue: 339, trim: 99, motif: "tulips" },
  { id: "tawakkul", name: "Trust in Allah", arabic: "التوكل", hue: 187, trim: 217, motif: "lattice" },
  { id: "rahmah", name: "Mercy", arabic: "الرحمة", hue: 271, trim: 30, motif: "garden" },
  { id: "jumuah", name: "Jumu’ah", arabic: "الجمعة", hue: 158, trim: 42, motif: "rosette" },
  { id: "tafakkur", name: "Reflection", arabic: "التفكر", hue: 39, trim: 204, motif: "stars" },
] as const;

export type DailyTheme = (typeof week)[number];

export const defaultWeek = week.map(day => day.id);

export function dailyTheme(now: Date, tz: string, schedule: readonly string[] = defaultWeek): DailyTheme {
  const index = weekdayOf(dayKey(now, tz));
  return week.find(day => day.id === schedule[index]) ?? week[index]!;
}
