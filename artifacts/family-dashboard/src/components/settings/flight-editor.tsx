import { useState } from "react";
import type { DashboardPlugin, FlightLeg, PluginConfig } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { F } from "./household-form";

export function FlightEditor({ plugin, pending, onSave }: { plugin: DashboardPlugin; pending: boolean; onSave: (config: PluginConfig) => void }) {
  const [flights, setFlights] = useState<FlightLeg[]>(plugin.config.flights ?? []);
  const patch = (id: string, key: keyof FlightLeg, value: string) => setFlights(fs => fs.map(f => f.id === id ? { ...f, [key]: value } : f));
  const fields: [keyof FlightLeg, string, string][] = [
    ["flightNumber", "Flight number", "AT203"], ["from", "Departure airport", "JFK · New York"], ["to", "Arrival airport", "CMN · Casablanca"],
    ["departAt", "Departure with UTC offset", "2027-01-01T10:15:00-05:00"], ["arriveAt", "Arrival with UTC offset", "2027-01-01T22:05:00+00:00"],
    ["departureTerminal", "Departure terminal (optional)", "1"], ["arrivalTerminal", "Arrival terminal (optional)", "2"],
  ];
  const valid = flights.every(f => /^[A-Z0-9]{2,3}[0-9]{1,4}$/.test(f.flightNumber) && f.from.trim() && f.to.trim() && [f.departAt,f.arriveAt].every(t => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$/.test(t) && Number.isFinite(Date.parse(t))) && Date.parse(f.arriveAt) > Date.parse(f.departAt));
  return <div className="space-y-4">
    <p className="text-sm text-muted-foreground">Save each leg using its airport-local time and UTC offset. Progress follows the schedule; live positions and delays are available through the tracker link.</p>
    {flights.map((flight, index) => <fieldset key={flight.id} className="space-y-3 rounded-lg border p-3"><legend>Flight {index + 1}</legend><div className="grid gap-3 sm:grid-cols-2">{fields.map(([key,label,placeholder]) => <F key={key} label={label}><Input value={flight[key] ?? ""} placeholder={placeholder} onChange={e => patch(flight.id,key,key === "flightNumber" ? e.target.value.toUpperCase().replace(/\s/g, "") : e.target.value)}/></F>)}</div><Button type="button" variant="outline" onClick={() => setFlights(fs => fs.filter(f => f.id !== flight.id))}>Remove flight</Button></fieldset>)}
    {!valid && <p role="alert" className="text-sm text-destructive">Enter flight numbers, airports and valid times with offsets. Arrival must be after departure.</p>}
    <div className="flex gap-2"><Button type="button" variant="outline" disabled={flights.length >= 20} onClick={() => setFlights(fs => [...fs, { id: crypto.randomUUID(), flightNumber: "", from: "", to: "", departAt: "", arriveAt: "" }])}>Add flight</Button><Button type="button" disabled={pending || !valid} onClick={() => onSave({ flights })}>Save flights</Button></div>
  </div>;
}
