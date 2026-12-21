import { DayLabel, useWallStyle } from "./daily-theme";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Moon } from "lucide-react";
import type { Assignment, Member } from "@workspace/api-client-react";
import { usePrayersQ } from "@/hooks/use-family";
import { deadlineHasPassed, deadlineKey } from "@/lib/assignment";
import { focusOrder } from "@/lib/homework-focus";
import { dayKey, fmtLongDate, fmtTime, relativeDue } from "@/lib/time";
import { useAzanState } from "@/lib/azan";
import { cn } from "@/lib/utils";
import "./homework-focus.css";

type Props = {
  open: Assignment[];
  members: Map<number, Member>;
  now: Date;
  tz: string;
  activeIds: Set<string>;
};

export function HomeworkFocus({ open, members, now, tz, activeIds }: Props) {
  const wallStyle = useWallStyle();
  const prayer = activeIds.has("prayer-times");
  const { data: schedule } = usePrayersQ(prayer);
  const { playing } = useAzanState();
  const [index, setIndex] = useState(0);
  const [pauseUntil, setPauseUntil] = useState(0);
  const pages = Math.ceil(open.length / 3);
  const page = index % pages;
  useEffect(() => {
    if (pages <= 1) return;
    const timer = setInterval(() => setIndex(i => (i + 1) % pages), 18000);
    return () => clearInterval(timer);
  }, [pages]);
  if (playing || now.getTime() < pauseUntil) return null;

  const today = dayKey(now, tz);
  const tasks = focusOrder(open, now, tz).slice(page * 3, page * 3 + 3);
  // Keep the widgets mounted for scheduled audio and put the board below announcements and display controls.
  return createPortal(
    <section className="homework-focus fixed inset-0 z-[35] flex flex-col bg-background" style={wallStyle} data-testid="homework-focus">
      <header className="flex items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-2 font-semibold text-primary"><BookOpen size="1.2em" /> {fmtLongDate(now, tz)}</p>
          <div className="flex flex-wrap items-center gap-x-4">
            <h1 className="font-display">Homework</h1>
            <DayLabel />
          </div>
        </div>
        <div className="text-right">
          {activeIds.has("clock") && <div className="font-display tnum">{fmtTime(now, tz)}</div>}
          {prayer && schedule?.nextPrayerAt && <p className="flex items-center justify-end gap-2 text-primary">
            <Moon size="1em" /> {schedule.nextPrayer} · {fmtTime(schedule.nextPrayerAt, tz)}
          </p>}
        </div>
      </header>
      <div key={page} className="focus-tasks grid min-h-0 flex-1" data-count={tasks.length}>
        {tasks.map(a => {
          const member = members.get(a.memberId);
          const key = deadlineKey(a, tz);
          const late = key && (key < today || deadlineHasPassed(a, now.getTime()));
          const due = key ? relativeDue(key, today) : "No due date";
          return (
            <article key={a.id} className="flex min-h-0 min-w-0 flex-col justify-center rounded-3xl border border-card-border bg-card">
              <div className="flex items-center gap-2 font-semibold">
                <span className="size-[.7em] shrink-0 rounded-full bg-primary" style={{ backgroundColor: member?.color }} />
                <span className="truncate">{member?.name ?? "Student"}</span>
                <span className="text-muted-foreground">/</span>
                <span className="truncate text-muted-foreground">{a.subject || "School"}</span>
              </div>
              <h2 dir="auto" className="font-display [overflow-wrap:anywhere]">{a.title}</h2>
              <div className="flex flex-wrap items-center gap-x-3">
                <strong className={cn(late ? "text-destructive" : "text-primary")}>
                  {late && key === today ? "Overdue today" : due}
                  {a.dueAt && Number.isFinite(Date.parse(a.dueAt)) && " · " + fmtTime(a.dueAt, tz)}
                </strong>
                <span className="capitalize text-muted-foreground">{a.kind}</span>
              </div>
            </article>
          );
        })}
      </div>
      <footer className="flex items-center justify-between gap-2 text-muted-foreground">
        <span>{open.length} open{pages > 1 && ` · Page ${page + 1} of ${pages}`}</span>
        <button className="rounded-full border px-4 py-2 hover:bg-muted" onClick={() => setPauseUntil(Date.now() + 300000)}>
          Show dashboard for 5 min
        </button>
      </footer>
    </section>,
    document.getElementById("root")!,
  );
}
