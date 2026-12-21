import { useState } from "react";
import type { Settings } from "@workspace/api-client-react";
import { defaultWeek, week } from "@/lib/daily-theme";
import { dayKey, safeTz, weekdayOf } from "@/lib/time";
import { resolveWallMode } from "@/lib/wall-theme";
import { wallStyles } from "../daily-theme";

const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
type Appearance = Pick<Settings, "wallMode" | "wallWeek">;

export function WallAppearance({ settings, onChange }: {
  settings: Settings;
  onChange: (patch: Appearance) => void;
}) {
  const today = weekdayOf(dayKey(new Date(), safeTz(settings.timezone)));
  const [selected, setSelected] = useState(today);
  const [sample, setSample] = useState<"light" | "dark">("dark");
  const schedule = settings.wallWeek ?? defaultWeek;
  const mode = resolveWallMode(settings.wallMode);
  const current = week.find(theme => theme.id === schedule[today]) ?? week[today]!;
  return (
    <section id="themes" className="scroll-mt-24 space-y-4 border-t pt-5">
      <div>
        <h2 className="font-display text-2xl">Wall themes</h2>
        <p className="text-sm text-muted-foreground">Today · {current.name} · {current.arabic}</p>
      </div>
      <div role="group" aria-label="Wall color mode" className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
        {(["dark", "light", "system"] as const).map(m => (
          <button type="button" key={m} aria-pressed={mode === m} onClick={() => onChange({ wallMode: m })}
            className="rounded-lg p-2 font-semibold capitalize aria-pressed:bg-primary aria-pressed:text-primary-foreground">
            {m}
          </button>
        ))}
      </div>
      {mode === "system" && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <p>The wall follows its own device’s color mode.</p>
          <button type="button" className="text-primary underline" onClick={() => setSample(sample === "dark" ? "light" : "dark")}>
            Preview {sample === "dark" ? "light" : "dark"}
          </button>
        </div>
      )}
      <p className="text-sm">Choose a day, then tap a design. The wall switches at midnight in your household time zone.</p>
      <div role="group" aria-label="Day to customize" className="grid grid-cols-7 gap-1">
        {days.map((day, i) => (
          <button key={day} type="button" aria-label={day} aria-pressed={selected === i}
            onClick={() => setSelected(i)}
            className="flex flex-col items-center gap-2 rounded-lg border py-2 text-xs font-semibold aria-pressed:border-primary aria-pressed:bg-primary/10">
            {day.slice(0, 3)}
            <span className="size-4 rounded-full" style={{ ...wallStyles.get(schedule[i]!), backgroundColor: "hsl(var(--wall-hue) 58% 48%)" }} />
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label={days[selected] + " theme"}>
        {week.map(theme => (
          <button type="button" key={theme.id} style={wallStyles.get(theme.id)}
            aria-pressed={schedule[selected] === theme.id}
            data-mode={mode === "system" ? sample : mode}
            onClick={() => onChange({ wallWeek: schedule.map((id, i) => i === selected ? theme.id : id) })}
            className="wall-sample relative overflow-hidden rounded-xl border p-3 text-left aria-pressed:ring-2 aria-pressed:ring-offset-1">
            <span className="wall-emblem" style={{ fontSize: "2rem" }} aria-hidden="true" />
            {schedule[selected] === theme.id && <span className="absolute right-2 top-2 rounded-full bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground">✓ {days[selected]?.slice(0,3)}</span>}
            <span className="block font-display text-lg">{theme.name}</span>
            <span className="block font-semibold text-primary" lang="ar" dir="rtl">{theme.arabic}</span>
            <span className="block text-xs capitalize">{theme.motif}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-3 text-sm font-semibold text-primary">
        <button type="button" onClick={() => onChange({ wallWeek: schedule.map(() => schedule[selected]!) })}>Use this design every day</button>
        <button type="button" onClick={() => onChange({ wallWeek: defaultWeek })}>Reset week</button>
      </div>
      <p className="text-sm text-muted-foreground">Save settings below to update all wall displays. Your phone’s theme stays the same.</p>
    </section>
  );
}
