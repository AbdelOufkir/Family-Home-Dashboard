import type { FlightLeg } from "@workspace/api-client-react";

export function flightProgress(flight: FlightLeg, now: Date) {
  const departure = Date.parse(flight.departAt), arrival = Date.parse(flight.arriveAt);
  const time = now.getTime();
  return {
    phase: time < departure ? "upcoming" : time < arrival ? "enroute" : "past",
    percent: Math.min(100, Math.max(0, (time - departure) / (arrival - departure) * 100)),
    minutes: Math.max(0, Math.ceil(((time < departure ? departure : arrival) - time) / 60000)),
  };
}
export function selectedFlight(flights: FlightLeg[], now: Date) {
  const sorted = [...flights].sort((a, b) => Date.parse(a.departAt) - Date.parse(b.departAt));
  // Keep the just-finished leg visible for two hours before switching to the next.
  return sorted.find(f => now.getTime() < Date.parse(f.arriveAt) + 2 * 3600000);
}
export function flightCountdownParts(minutes: number) {
  return { days: Math.floor(minutes / 1440), hours: Math.floor(minutes % 1440 / 60), minutes: minutes % 60 };
}
export function flightWait(minutes: number) {
  const { days, hours, minutes: mins } = flightCountdownParts(minutes);
  return days ? `${days}d ${hours}h` : hours ? `${hours}h ${mins}m` : `${mins}m`;
}
// Preserve the itinerary's explicit airport-local offset; never use the display device's timezone.
export function airportTime(iso: string) {
  const local = new Date(iso.slice(0, 19) + "Z");
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(local);
}
export const flightTrackingUrl = (flight: FlightLeg) =>
  `https://www.flightradar24.com/data/flights/${encodeURIComponent(flight.flightNumber.toLowerCase())}`;
