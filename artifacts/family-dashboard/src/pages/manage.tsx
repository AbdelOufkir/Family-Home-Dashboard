import { useMemo, useState, type ReactNode } from "react";
import { Pencil, Plus } from "lucide-react";
import { useDeleteAssignment, useDeleteEvent } from "@workspace/api-client-react";
import type { Assignment, FamilyEvent, Member } from "@workspace/api-client-react";
import { useAssignmentsQ, useEventsQ, useMembersQ, useNow, useTz, useInvalidate, errMsg } from "@/hooks/use-family";
import { AssignmentDialog, EventDialog, MemberDialog } from "@/components/forms";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Empty, ErrorState, MemberDot, SkeletonRows } from "@/components/bits";
import { AccountNotice } from "@/components/notices";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { dayKey, fmtKey, fmtTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { canDelete, compareDue, deadlineKey, isImported, submissionLabel } from "@/lib/assignment";

type Tab = "events" | "schoolwork" | "family";

function Row({ title, sub, color, onEdit, del, testId }: { title: string; sub: string; color?: string; onEdit?: () => void; del: ReactNode; testId: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-3" data-testid={testId}>
      <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: color ?? "hsl(var(--chart-2))" }} />
      {onEdit ? (
        <button onClick={onEdit} className="min-w-0 flex-1 text-left" data-testid={`${testId}-open`}>
          <div dir="auto" className="truncate font-semibold">{title}</div>
          <div className="truncate text-xs text-muted-foreground">{sub}</div>
        </button>
      ) : (
        <div className="min-w-0 flex-1" data-testid={`${testId}-readonly`}>
          <div dir="auto" className="truncate font-semibold">{title}</div>
          <div className="truncate text-xs text-muted-foreground">{sub}</div>
        </div>
      )}
      {onEdit && (
        <button onClick={onEdit} aria-label="Edit" className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground" data-testid={`${testId}-edit`}>
          <Pencil className="h-4 w-4" />
        </button>
      )}
      {del}
    </div>
  );
}

export default function Manage() {
  const tz = useTz();
  const today = dayKey(useNow(60000), tz);
  const [tab, setTab] = useState<Tab>("events");
  const events = useEventsQ();
  const assignments = useAssignmentsQ();
  const members = useMembersQ();
  const mList = members.data ?? [];
  const byId = useMemo(() => new Map(mList.map((m) => [m.id, m])), [mList]);
  const delEvent = useDeleteEvent();
  const delAssignment = useDeleteAssignment();
  const invalidate = useInvalidate();
  const { toast } = useToast();

  const [ev, setEv] = useState<{ open: boolean; item: FamilyEvent | null }>({ open: false, item: null });
  const [as, setAs] = useState<{ open: boolean; item: Assignment | null }>({ open: false, item: null });
  const [mem, setMem] = useState<{ open: boolean; item: Member | null }>({ open: false, item: null });

  const onErr = (e: unknown) => toast({ title: "Delete failed", description: errMsg(e), variant: "destructive" });

  const upcoming = (events.data ?? []).filter((e) => e.endAt.slice(0, 10) >= today).sort((a, b) => a.startAt.localeCompare(b.startAt));
  const past = (events.data ?? []).length - upcoming.length;

  const add = () => {
    if (tab === "events") setEv({ open: true, item: null });
    if (tab === "schoolwork") setAs({ open: true, item: null });
    if (tab === "family") setMem({ open: true, item: null });
  };

  const current = tab === "events" ? events : tab === "schoolwork" ? assignments : members;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <div className="eyebrow">Parents</div>
        <h1 className="font-display text-4xl">Manage the household</h1>
        <p className="mt-1 text-sm text-muted-foreground">Add, edit and remove what shows on the wall display.</p>
      </div>
      <AccountNotice />

      <div className="sticky top-[68px] z-20 -mx-1 flex items-center gap-2 bg-background/85 px-1 py-2 backdrop-blur">
        <div className="flex flex-1 rounded-full border border-border bg-card p-1">
          {(["events", "schoolwork", "family"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn("flex-1 rounded-full py-2 text-sm font-semibold capitalize transition", tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
              data-testid={`tab-${t}`}
            >
              {t}
            </button>
          ))}
        </div>
        <Button onClick={add} size="icon" className="h-11 w-11 shrink-0 rounded-full" aria-label="Add" data-testid="button-add">
          <Plus className="h-5 w-5" />
        </Button>
      </div>

      {current.isLoading ? (
        <SkeletonRows n={5} />
      ) : current.error ? (
        <ErrorState message="Could not load this list." onRetry={() => current.refetch()} />
      ) : tab === "events" ? (
        upcoming.length === 0 ? (
          <Empty title="No upcoming events" hint={past ? `${past} past events are hidden.` : "Add one, or import an .ics file in Settings."} />
        ) : (
          <div className="space-y-2">
            {upcoming.map((e) => (
              <Row
                key={e.id}
                testId={`manage-event-${e.id}`}
                title={e.title}
                color={e.memberId ? byId.get(e.memberId)?.color : undefined}
                sub={`${e.allDay ? fmtKey(e.startAt.slice(0, 10), { weekday: "short", month: "short", day: "numeric" }) + " · All day" : `${fmtKey(dayKey(e.startAt, tz), { weekday: "short", month: "short", day: "numeric" })} · ${fmtTime(e.startAt, tz)}`}${e.memberId && byId.get(e.memberId) ? ` · ${byId.get(e.memberId)!.name}` : ""}`}
                onEdit={() => setEv({ open: true, item: e })}
                del={<ConfirmDelete label={e.title} testId={`button-delete-event-${e.id}`} onConfirm={() => delEvent.mutate({ id: e.id }, { onSuccess: () => invalidate(["events"]), onError: onErr })} />}
              />
            ))}
          </div>
        )
      ) : tab === "schoolwork" ? (
        (assignments.data ?? []).length === 0 ? (
          <Empty title="No schoolwork" hint="Tap + to add an assignment." />
        ) : (
          <div className="space-y-2">
            {[...(assignments.data ?? [])]
              .sort((a, b) => Number(a.completed) - Number(b.completed) || compareDue(tz)(a, b))
              .map((a) => (
                <Row
                  key={a.id}
                  testId={`manage-assignment-${a.id}`}
                  title={`${a.completed ? (isImported(a) ? `${submissionLabel(a)} · ` : "Done · ") : ""}${a.title}`}
                  color={byId.get(a.memberId)?.color}
                  sub={(() => {
                    const k = deadlineKey(a, tz);
                    const due = k ? `due ${fmtKey(k, { month: "short", day: "numeric" })}` : "no deadline";
                    const src = isImported(a) ? (a.classroomConnectionId == null ? " · Classroom (disconnected)" : " · Classroom, read-only") : "";
                    return `${byId.get(a.memberId)?.name ?? "Unassigned"} · ${a.subject} · ${a.kind} · ${due}${src}`;
                  })()}
                  onEdit={isImported(a) ? undefined : () => setAs({ open: true, item: a })}
                  del={
                    canDelete(a) ? (
                      <ConfirmDelete label={a.title} testId={`button-delete-assignment-${a.id}`} onConfirm={() => delAssignment.mutate({ id: a.id }, { onSuccess: () => invalidate(["assignments"]), onError: onErr })} />
                    ) : (
                      <span className="hidden text-[0.7rem] font-semibold text-muted-foreground sm:inline" title="Disconnect this child's Classroom account in Settings to remove imported work" data-testid={`text-locked-assignment-${a.id}`}>Synced</span>
                    )
                  }
                />
              ))}
          </div>
        )
      ) : mList.length === 0 ? (
        <Empty title="No family members" hint="Add parents and children so events and schoolwork can be tagged." />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {mList.map((m) => (
            <button key={m.id} onClick={() => setMem({ open: true, item: m })} className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-4 text-left transition hover:border-primary/50 active:scale-[0.99]" data-testid={`manage-member-${m.id}`}>
              <span className="flex h-11 w-11 items-center justify-center rounded-full font-display text-xl text-white" style={{ background: m.color }}>
                {m.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="flex-1">
                <div className="font-semibold">{m.name}</div>
                <div className="flex items-center gap-1.5 text-xs capitalize text-muted-foreground">
                  <MemberDot member={m} /> {m.role}
                </div>
              </div>
              <Pencil className="h-4 w-4 text-muted-foreground" />
            </button>
          ))}
        </div>
      )}

      <EventDialog open={ev.open} onOpenChange={(o) => setEv((s) => ({ ...s, open: o }))} event={ev.item} members={mList} defaultDate={today} />
      <AssignmentDialog open={as.open} onOpenChange={(o) => setAs((s) => ({ ...s, open: o }))} assignment={as.item} members={mList} defaultDate={today} />
      <MemberDialog open={mem.open} onOpenChange={(o) => setMem((s) => ({ ...s, open: o }))} member={mem.item} />
    </div>
  );
}

