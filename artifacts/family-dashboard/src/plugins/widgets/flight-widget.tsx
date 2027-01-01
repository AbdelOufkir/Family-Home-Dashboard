import { Plane, ExternalLink, Sun } from "lucide-react";
import { useNow } from "@/hooks/use-family";
import { airportTime, flightCountdownParts, flightProgress, flightTrackingUrl, flightWait, selectedFlight } from "@/lib/flights";
import type { PluginWidgetProps } from "../types";

const MAX_VISIBLE_DAYS = 14;

function DepartureCountdown({ minutes, compact }: { minutes: number; compact?: boolean }) {
  const remaining = flightCountdownParts(minutes);
  const visibleDays = Math.min(remaining.days, MAX_VISIBLE_DAYS);
  const extraDays = remaining.days - visibleDays;
  return <div role="timer" aria-label="Time until scheduled departure" data-testid="flight-departure-countdown"
    className={`rounded-xl border border-primary/20 bg-primary/5 ${compact ? "p-2" : "p-3"}`}>
    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
      {remaining.days > 0 ? (
        <p className="flex items-baseline gap-2">
          <span className={`font-display font-semibold leading-none tabular-nums text-primary ${compact ? "text-3xl" : "text-5xl"}`}>{remaining.days}</span>
          <span className={`font-semibold ${compact ? "text-base" : "text-xl"}`}>{remaining.days === 1 ? "day" : "days"} to go!</span>
        </p>
      ) : <p className={`font-display font-semibold text-primary ${compact ? "text-xl" : "text-2xl"}`}>Almost time to fly!</p>}
      <span className="text-sm tabular-nums text-muted-foreground">{remaining.days > 0 ? "+ " : ""}{flightWait(remaining.hours * 60 + remaining.minutes)}{remaining.days === 0 ? " left" : ""}</span>
    </div>
    <div aria-hidden="true" className="mt-2 flex items-center gap-2">
      {visibleDays > 0 && <>
        <div className={`grid grid-cols-7 gap-1 ${compact ? "w-full max-w-56" : "w-full max-w-72"}`}>
          {Array.from({ length: visibleDays }, (_, index) => (
            <div key={index} data-testid="flight-countdown-day" className="flex aspect-square min-w-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-300">
              <Sun className="h-3/5 w-3/5" strokeWidth={2.5}/>
            </div>
          ))}
        </div>
        {extraDays > 0 && <span className="shrink-0 text-xs font-semibold text-muted-foreground">+{extraDays}</span>}
        <span className="h-px min-w-1 flex-1 border-t border-dashed border-primary/40"/>
      </>}
      <div className={`flex shrink-0 flex-col items-center gap-0.5 rounded-lg bg-primary px-2 py-1.5 text-primary-foreground ${visibleDays === 0 ? "w-full" : ""}`}>
        <Plane className={compact ? "h-5 w-5" : "h-7 w-7"}/>
        <span className="text-xs font-semibold">Flight!</span>
      </div>
    </div>
  </div>;
}

export default function FlightWidget({ plugin, compact }: PluginWidgetProps) {
  const now = useNow(15000);
  const flights = plugin.config.flights ?? [];
  const flight = selectedFlight(flights, now);
  if (!flight) return <section className="panel p-5"><div className="eyebrow">Flight tracker</div><p>{flights.length ? "No upcoming flights" : "Add your itinerary in Settings → Modules → Flight tracker."}</p></section>;
  const progress = flightProgress(flight, now);
  const next = [...flights].sort((a,b) => Date.parse(a.departAt)-Date.parse(b.departAt)).find(f => Date.parse(f.departAt) > Date.parse(flight.departAt));
  return <section className={`panel h-full ${compact ? "space-y-2 p-3" : "space-y-3 p-5"}`} data-testid="flight-widget">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div className="eyebrow flex items-center gap-2"><Plane className="h-5 w-5"/> Flight · {flight.flightNumber}</div>
      <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-semibold">Schedule-based</span>
    </header>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><h3 className="text-xl font-semibold break-words">{flight.from}</h3><p className="tnum">{airportTime(flight.departAt)}</p>{!compact && flight.departureTerminal && <p className="text-sm text-muted-foreground">Terminal {flight.departureTerminal}</p>}</div>
      <Plane className="mt-2 h-6 w-6 shrink-0 text-primary" aria-hidden/>
      <div className="min-w-0 text-right"><h3 className="text-xl font-semibold break-words">{flight.to}</h3><p className="tnum">{airportTime(flight.arriveAt)}</p>{!compact && flight.arrivalTerminal && <p className="text-sm text-muted-foreground">Terminal {flight.arrivalTerminal}</p>}</div>
    </div>
    {progress.phase === "upcoming" ? <DepartureCountdown minutes={progress.minutes} compact={compact}/> : <p className="font-display text-2xl">{progress.phase === "enroute" ? `Scheduled arrival in ${flightWait(progress.minutes)}` : "Scheduled arrival time passed"}</p>}
    {progress.phase === "enroute" && <div role="progressbar" aria-label="Elapsed scheduled flight time" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.percent)} className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress.percent}%` }}/></div>}
    <p className="text-xs text-muted-foreground">Airport-local times · Live status not connected{progress.phase === "past" ? " · Landing unconfirmed" : ""}</p>
    {!compact && next && <p className="border-t border-border pt-3 text-sm">Next · {next.flightNumber} · {next.from} → {next.to}<br/>{airportTime(next.departAt)}</p>}
    <a href={flightTrackingUrl(flight)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">Open live tracker <ExternalLink className="h-3 w-3"/></a>
    {!compact && <p className="text-xs text-muted-foreground">Select the flight date {flight.departAt.slice(0,10)} on the tracker.</p>}
  </section>;
}
