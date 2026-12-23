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

type Live = NonNullable<ReturnType<typeof useCommuteQ>["data"]>["njtLive"];
type Train = Live["directions"][number]["trains"][number];

/** NJ TRANSIT's Northeast Corridor line color. */
const NEC_RED = "#EE3A43";
/** Columns shared by the column labels and every train row, so labels sit over the dots they name. */
const RUN_GRID = "grid grid-cols-[5rem_minmax(5rem,1fr)_5rem_4rem] items-center gap-x-3";
/** Northeast Corridor stations from south to north, to label a direction. */
const NEC_ORDER = ["TR", "HL", "PJ", "JA", "NB", "ED", "MU", "MP", "RH", "LI", "EZ", "NZ", "NA", "NP", "SE", "NY"];
function bound(from: string, to: string) {
  const a = NEC_ORDER.indexOf(from), b = NEC_ORDER.indexOf(to);
  return a < 0 || b < 0 ? null : b > a ? "Northbound" : "Southbound";
}

/** "1:30 PM" split so the digits can be large and "PM" small. */
function Time({ iso, clock, className, late }: { iso: string; clock: (iso: string) => string; className?: string; late?: boolean }) {
  const [hm, ap] = clock(iso).split(" ");
  return (
    <span className={cn("tnum whitespace-nowrap", late && "text-destructive", className)}>
      {hm}<span className="ml-0.5 text-[0.6em] font-medium uppercase opacity-70">{ap}</span>
    </span>
  );
}

/** One train drawn as a stretch of red line: departure dot, the train, arrival dot. */
function TrainRun({ t, now, clock, first }: { t: Train; now: Date; clock: (iso: string) => string; first: boolean }) {
  const leaves = minutesUntil(t.departAt, now) + t.delayMinutes;
  const departs = new Date(Date.parse(t.departAt) + t.delayMinutes * 60_000).toISOString();
  const ride = t.arriveAt ? Math.round((Date.parse(t.arriveAt) - Date.parse(departs)) / 60_000) : null;
  const cancelled = /cancel/i.test(t.status ?? "");
  const boarding = /board|all aboard/i.test(t.status ?? "");
  return (
    <li className={cn(RUN_GRID, "py-1", cancelled && "opacity-50")} data-testid="njt-train">
      <div>
        <Time iso={departs} clock={clock} late={t.delayMinutes > 0} className={first ? "text-2xl" : "text-lg"} />
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          {t.track && <span className="rounded border border-border px-1 font-semibold leading-4" title="Track">Trk {t.track}</span>}
          {t.delayMinutes > 0 && <span className="font-semibold text-destructive">+{t.delayMinutes}</span>}
        </div>
      </div>

      <div className="relative flex h-10 items-center px-1.5" aria-hidden>
        <div className={cn("h-[3px] w-full rounded-full", cancelled && "[background-image:repeating-linear-gradient(90deg,currentColor_0_6px,transparent_6px_10px)]")}
          style={cancelled ? { color: NEC_RED } : { backgroundColor: NEC_RED }} />
        <span className="absolute left-0 h-3 w-3 rounded-full" style={{ backgroundColor: NEC_RED }} />
        <span className="absolute right-0 h-3 w-3 rounded-full border-[3px] bg-card" style={{ borderColor: NEC_RED }} />
        <span className={cn("absolute left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full px-2 py-1 text-white shadow-md", boarding && "animate-pulse")}
          style={{ backgroundColor: NEC_RED }}>
          <TrainFront className={first ? "h-4 w-4" : "h-3.5 w-3.5"} />
          {ride !== null && ride > 0 && <span className="tnum text-[11px] font-semibold leading-none">{ride}m</span>}
        </span>
      </div>

      <div className="text-right">
        {t.arriveAt ? <Time iso={t.arriveAt} clock={clock} className={cn(first ? "text-2xl" : "text-lg", "text-muted-foreground")} /> : <span className="text-muted-foreground">—</span>}
      </div>

      <div className="text-right" data-testid={first ? "njt-next" : undefined}>
        {cancelled ? <span className="text-xs font-semibold text-destructive">Cancelled</span>
          : leaves <= 0 || boarding ? <span className="font-display text-2xl" style={{ color: NEC_RED }}>{boarding ? "Board" : "Due"}</span>
          : (
            <span className={cn("tnum font-display leading-none", first ? "text-4xl" : "text-2xl text-muted-foreground")}>
              {leaves}<span className="ml-0.5 text-sm">min</span>
            </span>
          )}
      </div>
    </li>
  );
}

/** Both directions of the household's NJ TRANSIT trip, next trains first. */
function NjtLive({ live, now, clock, readOnly, wide }: { live: Live; now: Date; clock: (iso: string) => string; readOnly?: boolean; wide: boolean }) {
  if (!live.configured) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="njt-live-unconfigured">
        Live NJ TRANSIT trains need the NJ TRANSIT developer credentials on the server (NJT_RAILDATA_USERNAME and NJT_RAILDATA_PASSWORD).
      </p>
    );
  }
  return (
    // Side by side only when the card itself is wide enough (container query), not merely the window.
    <div className="@container" data-testid="njt-live">
    <div className={cn("grid gap-3", wide && live.directions.length > 1 && "@[56rem]:grid-cols-2")}>
      {live.directions.map((d) => {
        const trains = d.trains.filter((t) => minutesUntil(t.departAt, now) + t.delayMinutes >= 0);
        return (
          <section key={`${d.from}-${d.to}`} className="rounded-xl border border-border bg-muted/20 p-4" aria-label={`${d.fromName} to ${d.toName}`}>
            <header className="mb-3 flex items-center gap-2">
              <span className="rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white" style={{ backgroundColor: NEC_RED }}>NEC</span>
              <h3 className="min-w-0 truncate text-base font-semibold">
                {d.fromName} <span style={{ color: NEC_RED }}>→</span> {d.toName}
              </h3>
              {bound(d.from, d.to) && <span className="ml-auto text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{bound(d.from, d.to)}</span>}
            </header>
            <div className={cn(RUN_GRID, "mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground")}>
              <span className="flex items-center gap-1.5 whitespace-nowrap"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: NEC_RED }} />Departs {d.fromName}</span>
              <span />
              <span className="flex items-center justify-end gap-1.5 whitespace-nowrap">Arrives {d.toName}<span className="h-2 w-2 shrink-0 rounded-full border-2" style={{ borderColor: NEC_RED }} /></span>
              <span className="text-right">Leaves in</span>
            </div>
            {!live.ok && <p className="text-sm text-muted-foreground" data-testid="njt-live-down">NJ TRANSIT train times are unavailable right now. They will retry automatically.</p>}
            {live.ok && trains.length === 0 && <p className="text-sm text-muted-foreground" data-testid="njt-live-none">No trains in the next departures.</p>}
            {trains.length > 0 && (
              <ul className="divide-y divide-border/50">
                {trains.map((t, i) => <TrainRun key={t.trainId} t={t} now={now} clock={clock} first={i === 0} />)}
              </ul>
            )}
          </section>
        );
      })}
      {!readOnly && live.ok && (
        <Link href="/settings#modules" className="text-xs font-semibold text-primary hover:underline @[56rem]:col-span-2">Change stations</Link>
      )}
    </div>
    </div>
  );
}

export default function CommuteWidget({ variant, readOnly, compact }: PluginWidgetProps) {
  const { data, error, isLoading, refetch } = useCommuteQ();
  const now = useNow(15_000);
  const tz = useTz();
  const xl = variant === "display";
  const path = data?.path;
  // Arrivals are absolute times, so the countdown stays right between refreshes.
  const arrivals = (path?.arrivals ?? []).filter((a) => minutesUntil(a.arrivalAt, now) >= 0);
  const clock = (iso: string) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz }).format(new Date(iso));

  if (compact && data && path) return <section className="panel" data-testid="commute-widget">
    <div className="eyebrow">Commute</div>
    {data.njtLive.directions.map(d=>{
      const t=d.trains.find(t=>minutesUntil(t.departAt,now)+t.delayMinutes>=0 && !/cancel/i.test(t.status??""));
      return <p key={d.from+":"+d.to}>{d.fromName} → {d.toName}: {data.njtLive.ok ? t ? wait(minutesUntil(t.departAt,now)+t.delayMinutes) : "No departures" : "Unavailable"}</p>;
    })}
    {!data.njtLive.configured && <p>NJ TRANSIT not connected</p>}
    <p>PATH · {path.stationName}: {path.ok ? arrivals[0] ? wait(minutesUntil(arrivals[0].arrivalAt,now)) : "No departures" : "Unavailable"}</p>
    <p className="text-sm text-muted-foreground">{data.njt.ok ? `${data.njt.advisories.length} transit advisories` : "Advisories unavailable"}</p>
    {data.njt.advisories[0] && <p className="text-sm">{data.njt.advisories[0].text}</p>}
    {error && <p className="text-sm">Showing the last update. Refresh failed.</p>}
  </section>;

  return (
    <section className={cn("panel h-full p-5 md:p-6", xl && "lg:p-8")} data-testid="commute-widget">
      {isLoading && <div className="h-32 animate-pulse rounded-xl bg-muted/40" />}
      {error && !data && <ErrorState message={errMsg(error)} onRetry={() => refetch()} />}
      {data && path && (
        <>
          <NjtLive live={data.njtLive} now={now} clock={clock} readOnly={readOnly} wide={xl} />
          <div className="eyebrow mb-3 mt-6 border-t border-border pt-5">PATH · {path.stationName} → {path.direction === "ToNY" ? "New York" : "New Jersey"}</div>
          {!path.ok && <p className="text-sm text-muted-foreground" data-testid="path-down">PATH times are unavailable right now. They will retry automatically.</p>}
          {path.ok && arrivals.length === 0 && <p className="text-sm text-muted-foreground" data-testid="path-none">No PATH trains listed right now.</p>}
          {arrivals.length > 0 && (
            <ul className="space-y-2" data-testid="path-arrivals">
              {arrivals.map((a, i) => (
                <li key={a.arrivalAt} className="flex items-center gap-3">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: `#${a.lineColor}` }} aria-hidden />
                  <span className={cn("min-w-0 flex-1 truncate", i === 0 && xl ? "text-xl" : "text-base")}>{a.headSign}</span>
                  <span className="tnum text-sm text-muted-foreground">{clock(a.arrivalAt)}</span>
                  <span className={cn("tnum min-w-16 shrink-0 whitespace-nowrap text-right font-display", i === 0 ? (xl ? "text-4xl" : "text-3xl") : "text-xl text-muted-foreground")} data-testid={i === 0 ? "path-next" : undefined}>
                    {wait(minutesUntil(a.arrivalAt, now))}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="eyebrow mb-3 mt-6 flex items-center gap-2 border-t border-border pt-5">
            NJ TRANSIT advisories
          </div>
          {!data.njt.ok && <p className="text-sm text-muted-foreground" data-testid="njt-down">NJ TRANSIT advisories are unavailable right now.</p>}
          {data.njt.ok && data.njt.advisories.length === 0 && (
            <p className="text-sm text-muted-foreground" data-testid="njt-clear">
              No advisories for your line.{" "}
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
