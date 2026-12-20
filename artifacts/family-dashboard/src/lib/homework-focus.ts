import type { Assignment, PluginConfig } from "@workspace/api-client-react";
import { compareDue, deadlineHasPassed, deadlineKey } from "./assignment";
import { addDays, dayKey, weekdayOf } from "./time";

export function inFocusWindow(config: PluginConfig, now: Date, tz: string) {
  const { focusEnabled, focusStart, focusEnd, focusDays } = config;
  if (!focusEnabled || !focusStart || !focusEnd || !focusDays?.includes(weekdayOf(dayKey(now, tz)))) return false;
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(now);
  return time >= focusStart && time < focusEnd;
}

export function focusOrder(open: Assignment[], now: Date, tz: string) {
  const today = dayKey(now, tz);
  const tomorrow = addDays(today, 1);
  const rank = (a: Assignment) => {
    const date = deadlineKey(a, tz);
    if (!date) return 4;
    if (date < today || deadlineHasPassed(a, now.getTime())) return 2;
    return date === today ? 0 : date === tomorrow ? 1 : 3;
  };
  const compare = compareDue(tz);
  return [...open].sort((a, b) => rank(a) - rank(b) || compare(a, b));
}
