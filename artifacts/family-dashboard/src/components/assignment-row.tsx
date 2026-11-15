import { Check, Loader2, Pencil } from "lucide-react";
import { useUpdateAssignment } from "@workspace/api-client-react";
import type { Assignment, Member } from "@workspace/api-client-react";
import { useInvalidate, errMsg } from "@/hooks/use-family";
import { useToast } from "@/hooks/use-toast";
import { diffDays, relativeDue } from "@/lib/time";
import { cn } from "@/lib/utils";
import { MemberChip } from "./bits";

export function urgencyOf(a: Assignment, today: string) {
  if (a.completed) return "done" as const;
  const n = diffDays(a.dueDate, today);
  if (n < 0) return "overdue" as const;
  if (n === 0) return "today" as const;
  if (n <= 3) return "soon" as const;
  return "later" as const;
}

const tone = {
  overdue: "text-destructive",
  today: "text-primary",
  soon: "text-[hsl(var(--chart-2))]",
  later: "text-muted-foreground",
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
  const { toast } = useToast();
  const u = urgencyOf(a, today);

  const toggle = () => {
    const { id, ...rest } = a;
    update.mutate(
      { id, data: { ...rest, completed: !a.completed } },
      {
        onSuccess: () => invalidate(["assignments"]),
        onError: (e) => toast({ title: "Could not update", description: errMsg(e), variant: "destructive" }),
      },
    );
  };

  return (
    <div className={cn("group flex items-center gap-3 rounded-xl px-2 transition-colors hover:bg-muted/50", large ? "py-3" : "py-2.5")} data-testid={`row-assignment-${a.id}`}>
      {!readOnly && (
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
      <div className="min-w-0 flex-1">
        <div className={cn("font-semibold leading-snug", large ? "text-xl" : "text-[0.95rem]", a.completed && "text-muted-foreground line-through decoration-1")}>{a.title}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          <MemberChip member={member} />
          <span>{a.subject}</span>
          <span className="rounded-full bg-muted px-1.5 py-px font-semibold uppercase tracking-wider">{a.kind}</span>
        </div>
      </div>
      <div className={cn("shrink-0 text-right text-sm font-semibold", tone[u])}>{a.completed ? "Done" : relativeDue(a.dueDate, today)}</div>
      {onEdit && (
        <button onClick={onEdit} aria-label="Edit" className="rounded-lg p-1.5 text-muted-foreground opacity-60 transition hover:bg-muted hover:text-foreground group-hover:opacity-100" data-testid={`button-edit-assignment-${a.id}`}>
          <Pencil className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
