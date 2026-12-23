import { useRoutine } from "@/components/wall-routine";
import { HomeworkFocus } from "@/components/homework-focus";
import { inFocusWindow } from "@/lib/homework-focus";
import { useMemo } from "react";
import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { useAssignmentsQ, useMembersQ, useNow, useTz } from "@/hooks/use-family";
import { AssignmentRow, urgencyOf } from "@/components/assignment-row";
import { Empty, ErrorState, SectionHead, SkeletonRows } from "@/components/bits";
import { dayKey } from "@/lib/time";
import { compareDue } from "@/lib/assignment";
import type { PluginWidgetProps } from "../types";

export default function SchoolworkWidget({ variant, readOnly, plugin, activeIds, compact, managedLayout }: PluginWidgetProps) {
  const { preview: previewMode } = useRoutine();
  const tz = useTz();
  const now = useNow(variant === "display" ? 5000 : 30000);
  const today = dayKey(now, tz);
  const assignments = useAssignmentsQ();
  const { data: members = [] } = useMembersQ();
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const open = (assignments.data ?? []).filter(a => !a.completed).sort(compareDue(tz));
  const urgent = open.filter(a => ["overdue", "today", "soon"].includes(urgencyOf(a, today, tz)));
  const preview = urgent.length ? urgent : open.slice(0, 3);
  const heading = urgent.length ? "Due soon" : "Up next";

  if (variant === "display")
    return (
      <section className="panel h-full border-t-4 border-t-[hsl(var(--chart-2))] p-5">
        {!managedLayout && !previewMode && open.length > 0 && !assignments.error && inFocusWindow(plugin.config, now, tz) &&
          <HomeworkFocus open={open} members={byId} now={now} tz={tz} activeIds={activeIds} />}
        <div className="eyebrow mb-3 text-sm">Schoolwork · {heading}</div>
        {preview.length === 0 ? (
          <p className="font-display text-2xl text-muted-foreground">{assignments.isLoading ? "Loading…" : assignments.error ? "Could not load schoolwork." : "No open items."}</p>
        ) : (
          preview.slice(0, compact ? 2 : 5).map((a) => <AssignmentRow key={a.id} a={a} today={today} member={byId.get(a.memberId)} readOnly large={!compact} />)
        )}
        {compact && open.length > 2 && <p className="text-sm text-muted-foreground">{open.length} open tasks · details in Schoolwork</p>}
      </section>
    );

  return (
    <section className="panel h-full border-t-4 border-t-[hsl(var(--chart-2))] p-5 md:p-6" data-testid="section-schoolwork">
      <SectionHead
        eyebrow="Schoolwork"
        title={heading}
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
      ) : preview.length === 0 ? (
        <Empty title="No open items" hint="No open schoolwork in Sakina." />
      ) : (
        <div className="space-y-0.5">{preview.slice(0, 7).map((a) => <AssignmentRow key={a.id} a={a} today={today} member={byId.get(a.memberId)} readOnly={readOnly} />)}</div>
      )}
    </section>
  );
}
