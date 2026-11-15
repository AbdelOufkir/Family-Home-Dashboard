import { useMemo } from "react";
import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { useEventsQ, useMembersQ, useNow, useTz, eventsOn } from "@/hooks/use-family";
import { EventRow } from "@/components/event-row";
import { Empty, ErrorState, SectionHead, SkeletonRows } from "@/components/bits";
import { addDays, dayKey } from "@/lib/time";
import type { PluginWidgetProps } from "../types";

export default function CalendarWidget({ variant, readOnly }: PluginWidgetProps) {
  const tz = useTz();
  const now = useNow(30000);
  const today = dayKey(now, tz);
  const events = useEventsQ();
  const { data: members = [] } = useMembersQ();
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const todays = eventsOn(events.data, today, tz);
  const tomorrow = eventsOn(events.data, addDays(today, 1), tz);

  if (variant === "display")
    return (
      <section className="panel h-full p-5">
        <div className="eyebrow mb-3 text-sm">Today together</div>
        {todays.length === 0 ? (
          <p className="font-display text-2xl text-muted-foreground">A quiet day.</p>
        ) : (
          todays.slice(0, 5).map((e) => <EventRow key={e.id} event={e} tz={tz} member={e.memberId ? byId.get(e.memberId) : undefined} large />)
        )}
      </section>
    );

  return (
    <section className="panel h-full p-5 md:p-6" data-testid="section-today-events">
      <SectionHead
        eyebrow="Family calendar"
        title="Today together"
        action={
          !readOnly && (
            <Link href="/calendar" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline" data-testid="link-calendar-more">
              Week <ArrowRight className="h-4 w-4" />
            </Link>
          )
        }
      />
      {events.isLoading ? (
        <SkeletonRows />
      ) : events.error ? (
        <ErrorState message="Events could not be loaded." onRetry={() => events.refetch()} />
      ) : todays.length === 0 ? (
        <Empty title="A quiet day" hint={readOnly ? "Nothing on the calendar today." : "Nothing today. Add events in Manage or import an .ics file in Settings."} />
      ) : (
        <div className="space-y-1">{todays.map((e) => <EventRow key={e.id} event={e} tz={tz} member={e.memberId ? byId.get(e.memberId) : undefined} />)}</div>
      )}
      {tomorrow.length > 0 && (
        <div className="mt-5 border-t border-border pt-4">
          <div className="eyebrow mb-2">Tomorrow</div>
          {tomorrow.slice(0, 3).map((e) => (
            <EventRow key={e.id} event={e} tz={tz} member={e.memberId ? byId.get(e.memberId) : undefined} />
          ))}
        </div>
      )}
    </section>
  );
}
