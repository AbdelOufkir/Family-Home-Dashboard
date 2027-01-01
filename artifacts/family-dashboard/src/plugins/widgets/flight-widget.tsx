import { Plane, ExternalLink } from "lucide-react";
import { useNow } from "@/hooks/use-family";
import { airportTime, flightCountdownParts, flightProgress, flightTrackingUrl, flightWait, selectedFlight } from "@/lib/flights";
import type { PluginWidgetProps } from "../types";

const MAX_VISIBLE_DAYS = 14;

function DepartureCountdown({ minutes, compact }: { minutes: number; compact?: boolean }) {
  const remaining = flightCountdownParts(minutes);
  const visibleDays = Math.min(remaining.days, MAX_VISIBLE_DAYS);
  const extraDays = remaining.days - visibleDays;
  return <div role="timer" aria-label="Time until scheduled departure" data-testid="flight-departure-countdown">
    {remaining.days > 0 ? <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <p className={`font-display font-semibold ${compact ? "text-lg" : "text-xl"}`}>
          <span className="tabular-nums text-primary">{remaining.days}</span> {remaining.days === 1 ? "day" : "days"} to go
        </p>
        {(remaining.hours > 0 || remaining.minutes > 0) && <span className="text-xs tabular-nums text-muted-foreground">+ {flightWait(remaining.hours * 60 + remaining.minutes)}</span>}
      </div>
      <div aria-hidden="true" className={`mt-1.5 flex min-w-0 items-center ${compact ? "gap-1.5" : "gap-2"}`}>
        {Array.from({ length: visibleDays }, (_, index) => (
          <span key={index} data-testid="flight-countdown-day"
            className={`aspect-square min-w-0 rounded-full bg-primary ${compact ? "flex-[0_1_1.375rem]" : "flex-[0_1_1.625rem]"}`}/>
        ))}
        {extraDays > 0 && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">+{extraDays}</span>}
        <Plane className={`ml-1 shrink-0 text-primary ${compact ? "h-5 w-5" : "h-6 w-6"}`}/>
      </div>
    </> : <p className="font-display text-xl">Departs in {flightWait(minutes)}</p>}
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
