import { clockParts, fmtLongDate } from "@/lib/time";
import { cn } from "@/lib/utils";

export function BigClock({ now, tz, hijri, size = "lg" }: { now: Date; tz: string; hijri?: string; size?: "lg" | "xl" }) {
  const { hm, s, period } = clockParts(now, tz);
  return (
    <div data-testid="clock">
      <div className="flex items-baseline gap-3">
        <span
          className={cn(
            "font-display tnum font-light leading-[0.85] tracking-tight",
            size === "xl" ? "text-[clamp(6rem,17vw,15rem)]" : "text-[clamp(4.5rem,11vw,9rem)]",
          )}
          data-testid="text-time"
        >
          {hm}
        </span>
        <span className="flex flex-col gap-1">
          <span className={cn("font-semibold uppercase tracking-widest text-primary", size === "xl" ? "text-3xl" : "text-xl")}>{period}</span>
          <span key={s} className={cn("tick font-mono tnum text-muted-foreground", size === "xl" ? "text-2xl" : "text-base")}>{s}</span>
        </span>
      </div>
      <div className={cn("mt-4 font-medium", size === "xl" ? "text-3xl" : "text-xl md:text-2xl")} data-testid="text-date">
        {fmtLongDate(now, tz)}
      </div>
      {hijri && (
        <div className={cn("mt-1 font-display italic text-primary/90", size === "xl" ? "text-2xl" : "text-lg")} data-testid="text-hijri">
          {hijri}
        </div>
      )}
    </div>
  );
}
