import { useMemo } from "react";
import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { useAssignmentsQ, useMembersQ, useNow, useTz } from "@/hooks/use-family";
import { AssignmentRow, urgencyOf } from "@/components/assignment-row";
import { Empty, ErrorState, SectionHead, SkeletonRows } from "@/components/bits";
import { dayKey } from "@/lib/time";
import { compareDue } from "@/lib/assignment";
import type { PluginWidgetProps } from "../types";

export default function SchoolworkWidget({ variant, readOnly }: PluginWidgetProps) {
  const tz = useTz();
  const now = useNow(30000);
  const today = dayKey(now, tz);
  const assignments = useAssignmentsQ();
  const { data: members = [] } = useMembersQ();
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const urgent = (assignments.data ?? [])
    .filter((a) => !a.completed && ["overdue", "today", "soon"].includes(urgencyOf(a, today, tz)))
    .sort(compareDue(tz));

  if (variant === "display")
    return (
      <section className="panel h-full border-t-4 border-t-[hsl(var(--chart-2))] p-5">
        <div className="eyebrow mb-3 text-sm">Schoolwork due</div>
        {urgent.length === 0 ? (
          <p className="font-display text-2xl text-muted-foreground">All caught up.</p>
        ) : (
          urgent.slice(0, 5).map((a) => <AssignmentRow key={a.id} a={a} today={today} member={byId.get(a.memberId)} readOnly large />)
        )}
      </section>
    );

  return (
    <section className="panel h-full border-t-4 border-t-[hsl(var(--chart-2))] p-5 md:p-6" data-testid="section-schoolwork">
      <SectionHead
        eyebrow="Schoolwork"
        title="Due soon"
        action={
          !readOnly && (
            <Link href="/schoolwork" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline" data-testid="link-schoolwork-more">
              All work <ArrowRight className="h-4 w-4" />
            </Link>
          )
        }
      />
      {assignments.isLoading ? (
        <SkeletonRows />
      ) : assignments.error ? (
        <ErrorState message="Schoolwork could not be loaded." onRetry={() => assignments.refetch()} />
      ) : urgent.length === 0 ? (
        <Empty title="All caught up" hint="Nothing due in the next three days." />
      ) : (
        <div className="space-y-0.5">{urgent.slice(0, 7).map((a) => <AssignmentRow key={a.id} a={a} today={today} member={byId.get(a.memberId)} readOnly={readOnly} />)}</div>
      )}
    </section>
  );
}
