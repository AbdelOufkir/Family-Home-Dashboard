import { useRoutine } from "@/components/wall-routine";
import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { useEventsQ, useMembersQ, useNow, useTz, eventsOn } from "@/hooks/use-family";
import { ErrorState } from "@/components/bits";
import { addDays, dayKey, fmtTime } from "@/lib/time";
import type { PluginWidgetProps } from "../types";

const PREVIEW_LIMIT = 3;

export default function CalendarWidget({ variant, readOnly, compact }: PluginWidgetProps) {
  const wall = variant === "display";
  const { mode } = useRoutine();
  const windDown = wall && mode === "evening";
  const tz = useTz();
  const now = useNow(30000);
  const today = dayKey(now, tz);
  const events = useEventsQ();
  const { data: members = [] } = useMembersQ();
  // Keep ongoing events, then upcoming appointments, before all-day entries.
  const remaining = eventsOn(events.data, windDown ? addDays(today, 1) : today, tz)
    .filter(e => e.allDay || Date.parse(e.endAt) > now.getTime())
    .sort((a, b) => Number(a.allDay) - Number(b.allDay));
  const tomorrow = wall ? [] : eventsOn(events.data, addDays(today, 1), tz);
  const limit = compact ? 2 : PREVIEW_LIMIT;
  const extra = remaining.length - limit;

  return (
    <section className="panel px-4 py-3" data-testid="section-today-events">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="eyebrow">{windDown ? "Tomorrow together" : "Today together"}</h2>
        {!readOnly && !wall && (
          <Link href="/calendar" className="inline-flex items-center gap-1 py-1 text-sm font-semibold text-primary hover:underline" data-testid="link-calendar-more">
            Week <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
      {events.isLoading ? (
        <div className="h-10 animate-pulse rounded-lg bg-muted/40" />
      ) : events.error ? (
        <ErrorState message="Events could not be loaded." onRetry={() => events.refetch()} />
      ) : (
        <>
          {remaining.length === 0 && <p className="py-1 text-base text-muted-foreground">{windDown ? "Nothing scheduled tomorrow." : "Nothing else today."}</p>}
          <ul className="divide-y divide-border">
            {remaining.slice(0, limit).map(e => {
              const member = members.find(m => m.id === e.memberId);
              const ongoing = !windDown && !e.allDay && Date.parse(e.startAt) <= now.getTime();
              const title = member ? `${member.name} · ${e.title}` : e.title;
              return (
                <li key={e.id} className="flex items-center gap-2 py-2" data-testid={`row-event-${e.id}`}>
                  <span className={`tnum shrink-0 whitespace-nowrap font-semibold text-primary ${wall ? "text-base" : "w-20 text-sm"}`}>
                    {e.allDay ? "All day" : ongoing ? "Now" : fmtTime(e.startAt, tz)}
                  </span>
                  <span className="h-5 w-1 shrink-0 rounded-full" style={{ background: member?.color ?? "hsl(var(--chart-2))" }} />
                  <span dir="auto" title={title} className={`min-w-0 truncate font-semibold ${wall ? "text-xl" : "text-base"}`}>{title}</span>
                </li>
              );
            })}
          </ul>
          {(extra > 0 || tomorrow.length > 0) && (
            <p className="mt-1 flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
              {extra > 0 && <span>+{extra} more {windDown ? "tomorrow" : "today"}</span>}
              {tomorrow.length > 0 && <span>Tomorrow · {tomorrow.length} {tomorrow.length === 1 ? "event" : "events"}</span>}
            </p>
          )}
        </>
      )}
    </section>
  );
}
