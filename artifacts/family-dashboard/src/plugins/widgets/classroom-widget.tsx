import { useMemo } from "react";
import { Link } from "wouter";
import { GraduationCap } from "lucide-react";
import { useMembersQ } from "@/hooks/use-family";
import { useClassroomQ } from "@/components/settings/classroom-card";
import { ErrorState, MemberDot, SectionHead, SkeletonRows } from "@/components/bits";
import { cn } from "@/lib/utils";
import type { PluginWidgetProps } from "../types";

const ago = (iso: string | null) => {
  if (!iso) return "Never synced";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "Synced just now";
  if (mins < 60) return `Synced ${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `Synced ${h} h ago`;
  return `Synced ${Math.round(h / 24)} days ago`;
};

/** Connection summary only. Homework itself appears in the Schoolwork widget. */
export default function ClassroomWidget({ variant, readOnly, compact }: PluginWidgetProps) {
  const q = useClassroomQ();
  const { data: members = [] } = useMembersQ();
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const display = variant === "display";
  const conns = q.data?.connections ?? [];

  if (compact && q.data && !q.error) return <section className="panel" data-testid="section-classroom">
    <div className="eyebrow">Google Classroom</div>
    <p>{conns.length} accounts · {conns.filter(c=>c.status==="error").length} need attention</p>
    <p className="text-sm text-muted-foreground">{conns.map(c=>byId.get(c.memberId)?.name ?? "Family member").join(" · ") || "No accounts connected"}</p>
  </section>;

  return (
    <section className={cn("panel h-full p-5", !display && "md:p-6")} data-testid="section-classroom">
      {display ? (
        <div className="eyebrow mb-3 flex items-center gap-2 text-sm"><GraduationCap className="h-4 w-4" /> Google Classroom</div>
      ) : (
        <SectionHead
          eyebrow="Google Classroom"
          title="School accounts"
          action={!readOnly && <Link href="/settings#classroom" className="text-sm font-semibold text-primary hover:underline" data-testid="link-classroom-settings">Manage</Link>}
        />
      )}
      {q.isLoading ? (
        <SkeletonRows n={2} />
      ) : q.error || !q.data ? (
        <ErrorState message="Classroom status could not be loaded." onRetry={() => q.refetch()} />
      ) : conns.length === 0 ? (
        <p className={cn("text-muted-foreground", display ? "font-display text-xl" : "text-sm")} data-testid="text-classroom-empty">
          {!q.data.configured ? "Waiting for administrator setup." : "No school accounts connected yet."}
          {!readOnly && !display && " Connect one in Settings."}
        </p>
      ) : (
        <ul className="space-y-2">
          {conns.map((c) => {
            const m = byId.get(c.memberId);
            return (
              <li key={c.memberId} className="flex items-center gap-3 rounded-xl px-1 py-1.5" data-testid={`row-classroom-summary-${c.memberId}`}>
                <MemberDot member={m} />
                <div className="min-w-0 flex-1">
                  <div className={cn("truncate font-semibold", display && "text-lg")}>{m?.name ?? "Family member"}</div>
                  <div className="truncate text-xs text-muted-foreground">{ago(c.lastSyncedAt)}</div>
                </div>
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", c.status === "error" ? "bg-destructive/15 text-destructive" : "bg-[hsl(var(--chart-2))]/15 text-[hsl(var(--chart-2))]")} data-testid={`status-classroom-summary-${c.memberId}`}>
                  {c.status === "error" ? "Needs attention" : "Connected"}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {!q.data?.enabled && q.data && <p className="mt-2 text-xs text-muted-foreground">Module is off; syncing is paused.</p>}
    </section>
  );
}
