import { createContext, useContext, type CSSProperties } from "react";
import { week } from "@/lib/daily-theme";
import { tile } from "@/lib/wall-pattern";

export const WallDay = createContext<(typeof week)[number]>(week[0]);

const styles = new Map(week.map(day => [day.id, {
  "--wall-hue": day.hue,
  "--wall-trim": day.trim,
  "--wall-pattern": `url("data:image/svg+xml,${encodeURIComponent(tile(day))}")`,
} as CSSProperties]));

export function useWallStyle() {
  return styles.get(useContext(WallDay).id);
}

export function DayLabel() {
  const day = useContext(WallDay);
  return (
    <span className="wall-day-label">
      <span aria-hidden="true">✧</span>
      <span>{day.name}</span>
      <span lang="ar" dir="rtl">{day.arabic}</span>
    </span>
  );
}
