import { TrainFront } from "lucide-react";
import { Link } from "wouter";
import { ErrorState } from "@/components/bits";
import { errMsg, useCommuteQ, useNow, useTz } from "@/hooks/use-family";
import { cn } from "@/lib/utils";
import type { PluginWidgetProps } from "../types";

function minutesUntil(iso: string, now: Date) {
  return Math.ceil((Date.parse(iso) - now.getTime()) / 60000);
}
const wait = (m: number) => (m <= 0 ? "Due" : `${m} min`);

function ago(iso: string | null | undefined, now: Date) {
  if (!iso) return "";
  const m = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60000));
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
}

export default function CommuteWidget({ variant, readOnly }: PluginWidgetProps) {
  const { data, error, isLoading, refetch } = useCommuteQ();
  const now = useNow(15_000);
  const tz = useTz();
  const xl = variant === "display";
  const path = data?.path;
  // Arrivals are absolute times, so the countdown stays right between refreshes.
  const arrivals = (path?.arrivals ?? []).filter((a) => minutesUntil(a.arrivalAt, now) >= 0);
  const clock = (iso: string) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz }).format(new Date(iso));

  return (
    <section className={cn("panel h-full p-5 md:p-6", xl && "lg:p-8")} data-testid="commute-widget">
      {isLoading && <div className="h-32 animate-pulse rounded-xl bg-muted/40" />}
      {error && !data && <ErrorState message={errMsg(error)} onRetry={() => refetch()} />}
      {data && path && (
        <>
          <div className="eyebrow mb-3">PATH · {path.stationName} → {path.direction === "ToNY" ? "New York" : "New Jersey"}</div>
          {!path.ok && <p className="text-sm text-muted-foreground" data-testid="path-down">PATH times are unavailable right now. They will retry automatically.</p>}
          {path.ok && arrivals.length === 0 && <p className="text-sm text-muted-foreground" data-testid="path-none">No PATH trains listed right now.</p>}
          {arrivals.length > 0 && (
            <ul className="space-y-2" data-testid="path-arrivals">
              {arrivals.map((a, i) => (
                <li key={a.arrivalAt} className="flex items-center gap-3">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: `#${a.lineColor}` }} aria-hidden />
                  <span className={cn("min-w-0 flex-1 truncate", i === 0 && xl ? "text-xl" : "text-base")}>{a.headSign}</span>
                  <span className="tnum text-sm text-muted-foreground">{clock(a.arrivalAt)}</span>
                  <span className={cn("tnum w-16 text-right font-display", i === 0 ? (xl ? "text-4xl" : "text-3xl") : "text-xl text-muted-foreground")} data-testid={i === 0 ? "path-next" : undefined}>
                    {wait(minutesUntil(a.arrivalAt, now))}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="eyebrow mb-3 mt-6 flex items-center gap-2 border-t border-border pt-5">
            <TrainFront className="h-4 w-4" aria-hidden /> NJ TRANSIT · Northeast Corridor
          </div>
          {!data.njt.ok && <p className="text-sm text-muted-foreground" data-testid="njt-down">NJ TRANSIT advisories are unavailable right now.</p>}
          {data.njt.ok && data.njt.advisories.length === 0 && (
            <p className="text-sm text-muted-foreground" data-testid="njt-clear">
              No advisories for your line. Live train times are not available here.{" "}
              {!readOnly && <Link href="/settings#modules" className="font-semibold text-primary hover:underline">Change keywords</Link>}
            </p>
          )}
          <ul className="space-y-2.5">
            {data.njt.advisories.map((a) => (
              <li key={a.link} data-testid="njt-item">
                {/* Advisory text is plain text; the link opens NJ TRANSIT in a new tab. */}
                <a href={a.link} target="_blank" rel="noopener noreferrer" className={cn("block leading-snug hover:text-primary", xl ? "text-base" : "text-sm")}>{a.text}</a>
                {a.publishedAt && <div className="mt-0.5 text-xs text-muted-foreground">{ago(a.publishedAt, now)}</div>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
