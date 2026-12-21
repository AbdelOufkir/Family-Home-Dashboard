import { useState } from "react";
import { useActivePlugins } from "@/hooks/use-plugins";
import { defaultRoutines, routines, validRoutines } from "@/lib/wall-routines";
import { Input } from "@/components/ui/input";

export function WallRoutines({ value, onChange }: { value?: string[][]; onChange: (rows: string[][]) => void }) {
  const { active } = useActivePlugins();
  const focus = active.find(p => p.id === "schoolwork")?.config;
  const rows = value ?? defaultRoutines;
  const [group, setGroup] = useState(0);
  const update = (index: number, time: string) =>
    onChange(rows.map((row, i) => i === group ? row.map((v, j) => j === index ? time : v) : row));
  return (
    <section id="routines" className="scroll-mt-24 space-y-3 border-t pt-5">
      <h2 className="font-display text-2xl">Daily modes</h2>
      <p className="text-sm text-muted-foreground">Times follow your household clock. Each mode runs until the next start. Turn all five off to keep your regular layout.</p>
      <div className="flex gap-2">
        {["Weekdays", "Weekends"].map((label, i) => (
          <button key={label} type="button" aria-pressed={group === i} onClick={() => setGroup(i)}
            className="flex-1 rounded-xl border py-2 text-sm font-semibold aria-pressed:bg-primary aria-pressed:text-primary-foreground">{label}</button>
        ))}
      </div>
      <div className="divide-y divide-border">
        {routines.map(({ id, label, hint, start }, i) => {
          const time = rows[group]![i]!;
          return (
            <div key={id} className="flex items-center gap-3 py-3">
              <label className="flex min-w-0 flex-1 items-center gap-2">
                <input type="checkbox" checked={!!time} aria-label={label} onChange={e => update(i, e.target.checked ? start : "")} />
                <span><span className="block font-semibold">{label}</span><span className="block text-xs text-muted-foreground">{hint}</span></span>
              </label>
              <Input className="w-32 min-w-0" type="time" aria-label={label + " start"} disabled={!time} value={time} onChange={e => update(i, e.target.value)} />
            </div>
          );
        })}
      </div>
      {!validRoutines(rows) && <p role="alert" className="text-sm text-destructive">Check {rows[0] && !validRoutines([rows[0], rows[0]]) ? "weekday" : "weekend"} times. Each start must be later than the one above it.</p>}
      <div className="rounded-xl bg-muted/60 p-3 text-sm">
        <strong>Homework Focus · {focus?.focusEnabled ? focus.focusStart + "–" + focus.focusEnd : "Off"}</strong>
        <p>Open work takes priority on scheduled days. Change those hours under Modules → Schoolwork → Configure. Announcements and Azan still run.</p>
      </div>
      <button type="button" className="text-sm font-semibold text-primary" onClick={() => onChange(defaultRoutines)}>Reset both schedules</button>
      <p className="text-sm text-muted-foreground">Use Save settings below to apply your changes.</p>
    </section>
  );
}
