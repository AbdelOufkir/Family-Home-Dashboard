import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { FamilyEvent } from "@workspace/api-client-react";
import { useEventsQ, useMembersQ, useNow, useTz, eventsOn } from "@/hooks/use-family";
import { EventRow } from "@/components/event-row";
import { EventDialog } from "@/components/forms";
import { Empty, ErrorState, SkeletonRows } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { addDays, dayKey, fmtKey, weekdayOf } from "@/lib/time";
import { cn } from "@/lib/utils";

export default function CalendarPage() {
  const tz = useTz();
  const now = useNow(30000);
  const today = dayKey(now, tz);
  const [cursor, setCursor] = useState<string | null>(null);
  const [view, setView] = useState<"day" | "week">("week");
  const [editing, setEditing] = useState<FamilyEvent | null>(null);
  const [open, setOpen] = useState(false);
  const events = useEventsQ();
  const { data: members = [] } = useMembersQ();
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const sel = cursor ?? today;

  const weekStart = addDays(sel, -weekdayOf(sel));
  const days = view === "day" ? [sel] : Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const step = view === "day" ? 1 : 7;

  const openNew = () => {
    setEditing(null);
    setOpen(true);
  };
  const openEdit = (e: FamilyEvent) => {
    setEditing(e);
    setOpen(true);
  };

  const label =
    view === "day"
      ? fmtKey(sel, { weekday: "long", month: "long", day: "numeric", year: "numeric" })
      : `${fmtKey(days[0], { month: "short", day: "numeric" })} – ${fmtKey(days[6], { month: "short", day: "numeric", year: "numeric" })}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Family calendar</div>
          <h1 className="font-display text-4xl md:text-5xl" data-testid="text-range">{label}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full border border-border bg-card p-1">
            {(["day", "week"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={cn("rounded-full px-4 py-1.5 text-sm font-semibold capitalize transition", view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
                data-testid={`button-view-${v}`}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="flex items-center rounded-full border border-border bg-card p-1">
            <button onClick={() => setCursor(addDays(sel, -step))} className="rounded-full p-1.5 hover:bg-muted" aria-label="Previous" data-testid="button-prev">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button onClick={() => setCursor(null)} className="px-3 text-sm font-semibold" data-testid="button-today">
              Today
            </button>
            <button onClick={() => setCursor(addDays(sel, step))} className="rounded-full p-1.5 hover:bg-muted" aria-label="Next" data-testid="button-next">
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
          <input type="date" value={sel} onChange={(e) => e.target.value && setCursor(e.target.value)} className="rounded-full border border-border bg-card px-3 py-1.5 text-sm" data-testid="input-jump-date" />
          <Button onClick={openNew} className="rounded-full" data-testid="button-add-event">
            <Plus className="mr-1 h-4 w-4" /> Event
          </Button>
        </div>
      </div>

      {events.isLoading ? (
        <SkeletonRows n={5} />
      ) : events.error ? (
        <ErrorState message="Events could not be loaded." onRetry={() => events.refetch()} />
      ) : (
        <div className={cn("grid gap-3", view === "week" && "md:grid-cols-2 xl:grid-cols-7")}>
          {days.map((k, i) => {
            const list = eventsOn(events.data, k, tz);
            const isToday = k === today;
            return (
              <section
                key={k}
                className={cn("panel rise flex min-h-40 flex-col p-3", isToday && "ring-2 ring-primary/60", view === "day" && "p-5")}
                style={{ animationDelay: `${i * 40}ms` }}
                data-testid={`day-${k}`}
              >
                <button onClick={() => { setCursor(k); setView("day"); }} className="mb-2 flex items-baseline gap-2 px-1 text-left" data-testid={`button-day-${k}`}>
                  <span className={cn("font-display tnum text-3xl", isToday && "text-primary")}>{fmtKey(k, { day: "numeric" })}</span>
                  <span className="eyebrow">{fmtKey(k, { weekday: "short" })}</span>
                  {isToday && <span className="ml-auto h-2 w-2 rounded-full bg-primary breathe" />}
                </button>
                {list.length === 0 ? (
                  view === "day" ? (
                    <Empty title="Nothing planned" hint="A free day for the family." action={<Button variant="outline" onClick={openNew}>Add an event</Button>} />
                  ) : (
                    <p className="px-1 text-sm text-muted-foreground/70">Free</p>
                  )
                ) : (
                  <div className="space-y-1">
                    {list.map((e) => (
                      <EventRow key={e.id} event={e} tz={tz} member={e.memberId ? byId.get(e.memberId) : undefined} onClick={() => openEdit(e)} large={view === "day"} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <EventDialog open={open} onOpenChange={setOpen} event={editing} members={members} defaultDate={sel} />
    </div>
  );
}
