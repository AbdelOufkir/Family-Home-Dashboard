import { cn } from "@/lib/utils";

export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("h-8 w-8 text-primary", className)} fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="11" y="11" width="18" height="18" />
      <rect x="11" y="11" width="18" height="18" transform="rotate(45 20 20)" />
      <circle cx="20" cy="20" r="3.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function BootScreen() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center" data-testid="boot">
      <Mark className="h-12 w-12 animate-pulse" />
    </div>
  );
}
