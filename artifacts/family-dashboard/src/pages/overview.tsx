import { useMemo } from "react";
import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { useAssignmentsQ, useDashboardQ, useEventsQ, useMembersQ, usePrayersQ, useSettingsQ, useNow, useTz, eventsOn } from "@/hooks/use-family";
import { BigClock } from "@/components/clock";
import { PrayerBoard } from "@/components/prayer-board";
import { EventRow } from "@/components/event-row";
import { AssignmentRow, urgencyOf } from "@/components/assignment-row";
import { Empty, ErrorState, SectionHead, SkeletonRows } from "@/components/bits";
import { PrivacyNotice, SetupNotice } from "@/components/notices";
import { addDays, dayKey } from "@/lib/time";

function Stat({ label, value, tone }: { label: string; value?: number; tone?: string }) {
  return (
    <div className="panel px-4 py-3" data-testid={`stat-${label.toLowerCase().replace(/\s/g, "-")}`}>
      <div className={`font-display tnum text-4xl ${tone ?? ""}`}>{value ?? "–"}</div>
      <div className="eyebrow mt-1">{label}</div>
    </div>
  );
}

export default function Overview() {
  const tz = useTz();
  const now = useNow();
  const today = dayKey(now, tz);
  const { data: settings } = useSettingsQ();
  const prayers = usePrayersQ();
  const events = useEventsQ();
  const assignments = useAssignmentsQ();
  const { data: members = [] } = useMembersQ();
  const { data: dash } = useDashboardQ();
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const todays = eventsOn(events.data, today, tz);
  const tomorrow = eventsOn(events.data, addDays(today, 1), tz);
  const urgent = (assignments.data ?? [])
    .filter((a) => !a.completed && ["overdue", "today", "soon"].includes(urgencyOf(a, today)))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return (
    <div className="space-y-6">
      <SetupNotice />
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="panel rise p-6 md:p-8 lg:col-span-7">
          <BigClock now={now} tz={tz} hijri={settings?.showHijri ? prayers.data?.hijriDate : undefined} />
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Today" value={dash?.eventsToday} />
            <Stat label="Open work" value={dash?.openAssignments} />
            <Stat label="Overdue" value={dash?.overdueAssignments} tone={dash?.overdueAssignments ? "text-destructive" : ""} />
            <Stat label="Finished" value={dash?.completedAssignments} tone="text-[hsl(var(--chart-2))]" />
          </div>
        </section>
        <section className="panel rise p-5 md:p-6 lg:col-span-5" style={{ animationDelay: "80ms" }}>
          <div className="eyebrow mb-3">Salah · {prayers.data?.date ?? today}</div>
          <PrayerBoard schedule={prayers.data} isLoading={prayers.isLoading} error={prayers.error} onRetry={() => prayers.refetch()} now={now} tz={tz} />
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel rise p-5 md:p-6" style={{ animationDelay: "140ms" }} data-testid="section-today-events">
          <SectionHead
            eyebrow="Family calendar"
            title="Today together"
            action={
              <Link href="/calendar" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline" data-testid="link-calendar-more">
                Week <ArrowRight className="h-4 w-4" />
              </Link>
            }
          />
          {events.isLoading ? (
            <SkeletonRows />
          ) : events.error ? (
            <ErrorState message="Events could not be loaded." onRetry={() => events.refetch()} />
          ) : todays.length === 0 ? (
            <Empty title="A quiet day" hint="Nothing on the calendar today." />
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

        <section className="panel rise border-t-4 border-t-[hsl(var(--chart-2))] p-5 md:p-6" style={{ animationDelay: "200ms" }} data-testid="section-schoolwork">
          <SectionHead
            eyebrow="Schoolwork"
            title="Due soon"
            action={
              <Link href="/schoolwork" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline" data-testid="link-schoolwork-more">
                All work <ArrowRight className="h-4 w-4" />
              </Link>
            }
          />
          {assignments.isLoading ? (
            <SkeletonRows />
          ) : assignments.error ? (
            <ErrorState message="Schoolwork could not be loaded." onRetry={() => assignments.refetch()} />
          ) : urgent.length === 0 ? (
            <Empty title="All caught up" hint="Nothing due in the next three days." />
          ) : (
            <div className="space-y-0.5">{urgent.slice(0, 7).map((a) => <AssignmentRow key={a.id} a={a} today={today} member={byId.get(a.memberId)} />)}</div>
          )}
        </section>
      </div>
      <PrivacyNotice />
    </div>
  );
}
