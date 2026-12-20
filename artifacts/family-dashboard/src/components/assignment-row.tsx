import { Check, ExternalLink, GraduationCap, Loader2, Pencil } from "lucide-react";
import { useUpdateAssignment } from "@workspace/api-client-react";
import type { Assignment, Member } from "@workspace/api-client-react";
import { useInvalidate, useTz, errMsg } from "@/hooks/use-family";
import { useToast } from "@/hooks/use-toast";
import { diffDays, fmtTime, relativeDue } from "@/lib/time";
import { deadlineKey, deadlineHasPassed, isImported, safeClassroomUrl, submissionLabel } from "@/lib/assignment";
import { cn } from "@/lib/utils";
import { MemberChip } from "./bits";

export type Urgency = "overdue" | "today" | "soon" | "later" | "nodate" | "done";

export function urgencyOf(a: Assignment, today: string, tz: string): Urgency {
  if (a.completed) return "done";
  const key = deadlineKey(a, tz);
  if (!key) return "nodate";
  if (deadlineHasPassed(a)) return "overdue";
  const n = diffDays(key, today);
  if (n < 0) return "overdue";
  if (n === 0) return "today";
  if (n <= 3) return "soon";
  return "later";
}

const tone: Record<Urgency, string> = {
  overdue: "text-destructive",
  today: "text-primary",
  soon: "text-[hsl(var(--chart-2))]",
  later: "text-muted-foreground",
  nodate: "text-muted-foreground",
  done: "text-muted-foreground",
};

export function AssignmentRow({
  a,
  member,
  today,
  onEdit,
  readOnly,
  large,
}: {
  a: Assignment;
  member?: Member;
  today: string;
  onEdit?: () => void;
  readOnly?: boolean;
  large?: boolean;
}) {
  const update = useUpdateAssignment();
  const invalidate = useInvalidate();
  const tz = useTz();
  const { toast } = useToast();
  const imported = isImported(a);
  const u = urgencyOf(a, today, tz);
  const key = deadlineKey(a, tz);
  const link = imported || a.source === "classroom-email" ? safeClassroomUrl(a.sourceUrl) : null;

  const toggle = () => {
    const { id, title, subject, memberId, dueDate, kind, completed, notes } = a;
    update.mutate(
      { id, data: { title, subject, memberId, dueDate, kind, completed: !completed, notes } },
      {
        onSuccess: () => invalidate(["assignments"]),
        onError: (e) => toast({ title: "Could not update", description: errMsg(e), variant: "destructive" }),
      },
    );
  };

  const dueText = a.completed
    ? imported ? submissionLabel(a) : "Done"
    : key
      ? relativeDue(key, today) + (imported && a.dueAt && key === today ? ` ${fmtTime(a.dueAt, tz)}` : "")
      : "No deadline";

  return (
    <div className={cn("group flex items-center gap-3 rounded-xl px-2 transition-colors hover:bg-muted/50", large ? "py-3" : "py-2.5")} data-testid={`row-assignment-${a.id}`}>
      {!readOnly && !imported && (
        <button
          onClick={toggle}
          disabled={update.isPending}
          aria-label={a.completed ? "Mark not done" : "Mark done"}
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all active:scale-90",
            a.completed ? "border-[hsl(var(--chart-2))] bg-[hsl(var(--chart-2))] text-background" : "border-input hover:border-primary",
          )}
          data-testid={`button-toggle-assignment-${a.id}`}
        >
          {update.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : a.completed && <Check className="h-4 w-4" strokeWidth={3} />}
        </button>
      )}
      {!readOnly && imported && (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--chart-2))]/12 text-[hsl(var(--chart-2))]" title="Imported from Google Classroom, read-only" data-testid={`icon-classroom-assignment-${a.id}`}>
          <GraduationCap className="h-4 w-4" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div dir="auto" className={cn("font-semibold leading-snug", large ? "text-xl" : "text-[0.95rem]", a.completed && "text-muted-foreground line-through decoration-1")}>{a.title}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          <MemberChip member={member} />
          <span className="truncate">{a.subject}</span>
          {a.source === "classroom-email" && <span>Via email</span>}
          <span className="rounded-full bg-muted px-1.5 py-px font-semibold uppercase tracking-wider">{a.kind}</span>
          {imported && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[hsl(var(--chart-2))]/40 px-1.5 py-px font-semibold text-[hsl(var(--chart-2))]" data-testid={`status-submission-${a.id}`}>
              Classroom · {submissionLabel(a)}{a.late ? " · late" : ""}
            </span>
          )}
          {link && !readOnly && (
            <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-semibold text-primary hover:underline" data-testid={`link-classroom-assignment-${a.id}`}>
              Open <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>
      <div className={cn("shrink-0 text-right text-sm font-semibold", tone[u])} data-testid={`text-due-assignment-${a.id}`}>{dueText}</div>
      {onEdit && !imported && (
        <button onClick={onEdit} aria-label="Edit" className="rounded-lg p-1.5 text-muted-foreground opacity-60 transition hover:bg-muted hover:text-foreground group-hover:opacity-100" data-testid={`button-edit-assignment-${a.id}`}>
          <Pencil className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
