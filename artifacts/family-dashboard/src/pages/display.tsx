import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { Maximize, Minimize, X } from "lucide-react";
import { useAssignmentsQ, useEventsQ, useMembersQ, usePrayersQ, useSettingsQ, useNow, useTz, eventsOn } from "@/hooks/use-family";
import { BigClock } from "@/components/clock";
import { PrayerBoard } from "@/components/prayer-board";
import { EventRow } from "@/components/event-row";
import { AssignmentRow, urgencyOf } from "@/components/assignment-row";
import { SetupNotice } from "@/components/notices";
import { dayKey } from "@/lib/time";
import { cn } from "@/lib/utils";

export default function Display() {
  const tz = useTz();
  const now = useNow();
  const today = dayKey(now, tz);
  const { data: settings } = useSettingsQ();
  const prayers = usePrayersQ();
  const { data: events } = useEventsQ();
  const { data: assignments } = useAssignmentsQ();
  const { data: members = [] } = useMembersQ();
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const [fs, setFs] = useState(!!document.fullscreenElement);
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    const onFs = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    let t: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 4000);
    };
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("touchstart", wake);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("touchstart", wake);
      clearTimeout(t);
    };
  }, []);

  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  const todays = eventsOn(events, today, tz);
  const due = (assignments ?? []).filter((a) => !a.completed && ["overdue", "today", "soon"].includes(urgencyOf(a, today))).sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return (
    <div className={cn("min-h-[100dvh] p-6 lg:p-10", idle && "cursor-none")} data-testid="page-display">
      <div className={cn("fixed right-5 top-5 z-40 flex gap-2 transition-opacity duration-500", idle ? "opacity-0" : "opacity-100")}>
        <button onClick={toggleFs} className="inline-flex items-center gap-2 rounded-full border border-border bg-card/90 px-4 py-2.5 text-sm font-semibold backdrop-blur hover:bg-muted" data-testid="button-fullscreen">
          {fs ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
          {fs ? "Exit full screen" : "Full screen"}
        </button>
        <Link href="/" className="inline-flex items-center gap-2 rounded-full border border-border bg-card/90 px-4 py-2.5 text-sm font-semibold backdrop-blur hover:bg-muted" data-testid="link-exit-display">
          <X className="h-4 w-4" /> Exit
        </Link>
      </div>

      <div className="grid min-h-[calc(100dvh-5rem)] gap-8 xl:grid-cols-[1.25fr_1fr]">
        <div className="flex flex-col justify-between gap-8">
          <div className="rise">
            <div className="eyebrow mb-4 text-base">{settings?.familyName ?? "Sakina"}</div>
            <BigClock now={now} tz={tz} size="xl" hijri={settings?.showHijri ? prayers.data?.hijriDate : undefined} />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="panel rise p-5" style={{ animationDelay: "120ms" }}>
              <div className="eyebrow mb-3 text-sm">Today together</div>
              {todays.length === 0 ? (
                <p className="font-display text-2xl text-muted-foreground">A quiet day.</p>
              ) : (
                todays.slice(0, 5).map((e) => <EventRow key={e.id} event={e} tz={tz} member={e.memberId ? byId.get(e.memberId) : undefined} large />)
              )}
            </section>
            <section className="panel rise border-t-4 border-t-[hsl(var(--chart-2))] p-5" style={{ animationDelay: "180ms" }}>
              <div className="eyebrow mb-3 text-sm">Schoolwork due</div>
              {due.length === 0 ? (
                <p className="font-display text-2xl text-muted-foreground">All caught up.</p>
              ) : (
                due.slice(0, 5).map((a) => <AssignmentRow key={a.id} a={a} today={today} member={byId.get(a.memberId)} readOnly large />)
              )}
            </section>
          </div>
        </div>
        <section className="panel rise flex flex-col justify-center p-6 lg:p-8" style={{ animationDelay: "60ms" }}>
          <PrayerBoard schedule={prayers.data} isLoading={prayers.isLoading} error={prayers.error} onRetry={() => prayers.refetch()} now={now} tz={tz} size="xl" />
          <div className="mt-5">
            <SetupNotice compact />
          </div>
        </section>
      </div>
    </div>
  );
}
