import { useEffect, useRef } from "react";
import type { PrayerSchedule } from "@workspace/api-client-react";
import { fmtCountdown, fmtTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { ErrorState, SkeletonRows } from "./bits";

export function PrayerBoard({
  schedule,
  isLoading,
  error,
  onRetry,
  now,
  tz,
  size = "lg",
  compact = false,
}: {
  schedule?: PrayerSchedule;
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
  now: Date;
  tz: string;
  size?: "lg" | "xl";
  compact?: boolean;
}) {
  const target = schedule?.nextPrayerAt;
  const passed = !!target && new Date(target).getTime() <= now.getTime();
  const onRetryRef = useRef(onRetry);
  onRetryRef.current = onRetry;
  // Refetch the moment the countdown hits zero, then retry every 5s until the server advances nextPrayerAt.
  const bucket = Math.floor(now.getTime() / 5000);
  useEffect(() => {
    if (passed) onRetryRef.current();
  }, [passed, target, bucket]);

  if (isLoading) return <SkeletonRows n={6} />;
  if (error || !schedule) return <ErrorState message="Prayer times could not be loaded." onRetry={onRetry} />;
  const remaining = new Date(schedule.nextPrayerAt).getTime() - now.getTime();
  const nextIdx = schedule.prayers.findIndex((p) => p.name === schedule.nextPrayer && Math.abs(new Date(p.time).getTime() - new Date(schedule.nextPrayerAt).getTime()) < 60000);
  const xl = size === "xl";
  const soon = remaining > 0 && remaining < 15 * 60000;

  return (
    <div data-testid="panel-prayers">
      <div className="relative overflow-hidden rounded-2xl bg-primary px-5 py-4 text-primary-foreground">
        <svg className="pointer-events-none absolute -right-6 -top-6 h-32 w-32 opacity-20" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="0.8">
          <rect x="10" y="10" width="20" height="20" />
          <rect x="10" y="10" width="20" height="20" transform="rotate(45 20 20)" />
        </svg>
        <div className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] opacity-75">Next prayer</div>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4">
          <span className={cn("font-display", xl ? "text-6xl" : "text-4xl md:text-5xl")} data-testid="text-next-prayer">
            {schedule.nextPrayer}
          </span>
          <span className={cn("font-mono tnum", xl ? "text-5xl" : "text-3xl md:text-4xl", soon && "breathe")} data-testid="text-countdown">
            {remaining > 0 ? `in ${fmtCountdown(remaining)}` : "now"}
          </span>
        </div>
        <div className="mt-1 text-sm opacity-80">at {fmtTime(schedule.nextPrayerAt, tz)}</div>
      </div>

      {!compact && <ul className="mt-3 divide-y divide-border">
        {schedule.prayers.map((p, i) => {
          const past = new Date(p.time).getTime() < now.getTime() && i !== nextIdx;
          const isNext = i === nextIdx;
          return (
            <li
              key={`${p.name}-${i}`}
              className={cn(
                "flex items-center justify-between px-2 transition-colors",
                xl ? "py-3.5" : "py-2.5",
                past && "opacity-45",
                isNext && "rounded-lg bg-primary/10",
              )}
              data-testid={`row-prayer-${p.name.toLowerCase()}`}
            >
              <span className={cn("flex items-center gap-3 font-semibold", xl ? "text-3xl" : "text-lg md:text-xl")}>
                <span className={cn("h-2 w-2 rounded-full", isNext ? "bg-primary breathe" : "bg-border")} />
                {p.name}
              </span>
              <span className={cn("font-mono tnum", xl ? "text-3xl" : "text-lg md:text-xl", isNext && "text-primary")}>{fmtTime(p.time, tz)}</span>
            </li>
          );
        })}
      </ul>}
      <div className="mt-2 flex justify-between px-2 text-xs text-muted-foreground">
        <span>Sunrise {fmtTime(schedule.sunrise, tz)}</span>
        <span className="truncate pl-3">{schedule.location}</span>
      </div>
    </div>
  );
}
