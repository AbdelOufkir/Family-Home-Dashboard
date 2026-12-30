import { useEffect, useRef } from "react";
import type { FamilyEvent } from "@workspace/api-client-react";
import { speak, stopAudio } from "@/lib/audio";
import type { SpeechPreferences } from "@/lib/speech-preferences";
import { fmtTime } from "@/lib/time";

const STORE = "sakina-reminded";
const WINDOW_MS = 60_000;
const TICK_MS = 15_000;

function load(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
}
function save(map: Record<string, number>) {
  const cutoff = Date.now() - 3 * 86400_000;
  const pruned = Object.fromEntries(Object.entries(map).filter(([, t]) => t > cutoff));
  localStorage.setItem(STORE, JSON.stringify(pruned));
}

export function reminderKey(household: string, e: FamilyEvent, lead: number) {
  return [household, e.id, e.startAt, lead].join("|");
}

/** Headless: announces timed events at (start - lead). Runs only while active; cleans up timers and speech. */
export function useEventReminders(opts: { active: boolean; events: FamilyEvent[] | undefined; household: string; leadMinutes: number; volume: number; language: string; tz: string; preferences?: SpeechPreferences }) {
  const ref = useRef(opts);
  ref.current = opts;
  const { active } = opts;

  useEffect(() => {
    if (!active) return;
    const check = () => {
      const { events, household, leadMinutes, volume, language, tz, preferences } = ref.current;
      const now = Date.now();
      const done = load();
      let changed = false;
      for (const e of events ?? []) {
        if (e.allDay) continue;
        const start = new Date(e.startAt).getTime();
        const target = start - leadMinutes * 60_000;
        if (!Number.isFinite(target) || now < target || now - target > WINDOW_MS) continue;
        const key = reminderKey(household, e, leadMinutes);
        if (done[key]) continue;
        done[key] = now;
        changed = true;
        const when = leadMinutes === 0 ? "now" : `in ${leadMinutes} minute${leadMinutes === 1 ? "" : "s"}, at ${fmtTime(e.startAt, tz)}`;
        speak(`Reminder. ${e.title}, ${when}.`, { volume, lang: language, preferences });
      }
      if (changed) save(done);
    };
    check();
    const id = setInterval(check, TICK_MS);
    return () => {
      clearInterval(id);
      stopAudio();
    };
  }, [active]);
}
