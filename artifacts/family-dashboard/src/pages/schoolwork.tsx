import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import type { Assignment } from "@workspace/api-client-react";
import { useAssignmentsQ, useMembersQ, useNow, useTz } from "@/hooks/use-family";
import { AssignmentRow, urgencyOf } from "@/components/assignment-row";
import { AssignmentDialog } from "@/components/forms";
import { Empty, ErrorState, MemberDot, SkeletonRows } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { dayKey } from "@/lib/time";
import { compareDue, isImported } from "@/lib/assignment";
import { cn } from "@/lib/utils";

const GROUPS = [
  { key: "overdue", label: "Overdue", cls: "text-destructive" },
  { key: "today", label: "Due today", cls: "text-primary" },
  { key: "soon", label: "Next few days", cls: "text-[hsl(var(--chart-2))]" },
  { key: "later", label: "Later", cls: "text-muted-foreground" },
  { key: "nodate", label: "No deadline", cls: "text-muted-foreground" },
  { key: "done", label: "Completed", cls: "text-muted-foreground" },
] as const;

export default function Schoolwork() {
  const tz = useTz();
  const today = dayKey(useNow(60000), tz);
  const assignments = useAssignmentsQ();
  const { data: members = [] } = useMembersQ();
  const [filter, setFilter] = useState<number | "all">("all");
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<Assignment | null>(null);
  const [open, setOpen] = useState(false);
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const kids = members.filter((m) => m.role === "child");
  const list = (assignments.data ?? []).filter((a) => filter === "all" || a.memberId === filter).sort(compareDue(tz));
  const edit = (a: Assignment | null) => {
    setEditing(a);
    setOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Schoolwork</div>
          <h1 className="font-display text-4xl md:text-5xl">What's due, by whom</h1>
        </div>
        <Button onClick={() => edit(null)} className="rounded-full" data-testid="button-add-assignment">
          <Plus className="mr-1 h-4 w-4" /> Schoolwork
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => setFilter("all")} className={cn("rounded-full border px-4 py-2 text-sm font-semibold transition", filter === "all" ? "border-primary bg-primary/10" : "border-border text-muted-foreground hover:bg-muted")} data-testid="button-filter-all">
          Everyone
        </button>
        {(kids.length ? kids : members).map((m) => {
          const open = (assignments.data ?? []).filter((a) => a.memberId === m.id && !a.completed).length;
          return (
            <button
              key={m.id}
              onClick={() => setFilter(m.id)}
              className={cn("inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition", filter === m.id ? "border-primary bg-primary/10" : "border-border text-muted-foreground hover:bg-muted")}
              data-testid={`button-filter-${m.id}`}
            >
              <MemberDot member={m} /> {m.name}
              <span className="tnum rounded-full bg-muted px-1.5 text-xs">{open}</span>
            </button>
          );
        })}
        <button onClick={() => setShowDone((s) => !s)} className="ml-auto rounded-full px-3 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground" data-testid="button-toggle-done">
          {showDone ? "Hide completed" : "Show completed"}
        </button>
      </div>

      {assignments.isLoading ? (
        <SkeletonRows n={6} />
      ) : assignments.error ? (
        <ErrorState message="Schoolwork could not be loaded." onRetry={() => assignments.refetch()} />
      ) : list.length === 0 ? (
        <Empty title="No schoolwork yet" hint="Add homework, quizzes or projects to keep everyone on track." action={<Button onClick={() => edit(null)}>Add schoolwork</Button>} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {GROUPS.filter((g) => g.key !== "done" || showDone).map((g, i) => {
            const items = list.filter((a) => urgencyOf(a, today, tz) === g.key);
            if (!items.length) return null;
            return (
              <section key={g.key} className="panel rise p-4 md:p-5" style={{ animationDelay: `${i * 60}ms` }} data-testid={`group-${g.key}`}>
                <div className="mb-2 flex items-baseline justify-between px-2">
                  <h2 className={cn("font-display text-2xl", g.cls)}>{g.label}</h2>
                  <span className="tnum text-sm text-muted-foreground">{items.length}</span>
                </div>
                <div className="space-y-0.5">
                  {items.map((a) => (
                    <AssignmentRow key={a.id} a={a} today={today} member={byId.get(a.memberId)} onEdit={isImported(a) ? undefined : () => edit(a)} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <AssignmentDialog open={open} onOpenChange={setOpen} assignment={editing} members={members} defaultDate={today} />
    </div>
  );
}
