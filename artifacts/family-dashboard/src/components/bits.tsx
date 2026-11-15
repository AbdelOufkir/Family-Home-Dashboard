import type { ReactNode } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import type { Member } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

export function MemberDot({ member, className }: { member?: Member | null; className?: string }) {
  return (
    <span
      className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-background", className)}
      style={{ background: member?.color ?? "hsl(var(--muted-foreground))" }}
    />
  );
}

export function MemberChip({ member }: { member?: Member | null }) {
  if (!member) return <span className="text-xs text-muted-foreground">Whole family</span>;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <MemberDot member={member} />
      {member.name}
    </span>
  );
}

export function SectionHead({ eyebrow, title, action }: { eyebrow: string; title: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h2 className="font-display text-2xl leading-tight md:text-3xl">{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function SkeletonRows({ n = 3 }: { n?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-xl bg-muted/70" style={{ animationDelay: `${i * 120}ms` }} />
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm" data-testid="status-error">
      <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
      <span className="flex-1">{message}</span>
      {onRetry && (
        <button onClick={onRetry} className="inline-flex items-center gap-1 font-semibold text-destructive hover:underline" data-testid="button-retry">
          <RotateCw className="h-3.5 w-3.5" /> Retry
        </button>
      )}
    </div>
  );
}

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-border px-6 py-10 text-center">
      <svg viewBox="0 0 40 40" className="mb-3 h-10 w-10 text-primary/60" fill="none" stroke="currentColor" strokeWidth="1.2">
        <rect x="10" y="10" width="20" height="20" />
        <rect x="10" y="10" width="20" height="20" transform="rotate(45 20 20)" />
        <circle cx="20" cy="20" r="3" />
      </svg>
      <div className="font-display text-lg">{title}</div>
      {hint && <p className="mt-1 max-w-xs text-sm text-muted-foreground">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
