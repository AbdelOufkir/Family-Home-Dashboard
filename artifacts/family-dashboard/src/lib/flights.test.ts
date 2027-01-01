import test from "node:test";
import assert from "node:assert/strict";
import { airportTime, flightCountdownParts, flightProgress, flightWait, selectedFlight } from "./flights.ts";
const outbound = { id: "one", flightNumber: "AT203", from: "JFK", to: "CMN", departAt: "2026-12-26T10:15:00-05:00", arriveAt: "2026-12-26T22:05:00+00:00" };
const inbound = { id: "two", flightNumber: "AT200", from: "CMN", to: "JFK", departAt: "2027-01-13T14:50:00+00:00", arriveAt: "2027-01-13T17:55:00-05:00" };
test("countdowns respect offsets and never infer actual takeoff or landing", () => {
  assert.equal(flightProgress(outbound, new Date("2026-12-26T14:15:00Z")).minutes, 60);
  assert.deepEqual(flightProgress(outbound, new Date("2026-12-26T15:15:00Z")), { phase: "enroute", percent: 0, minutes: 410 });
  assert.equal(flightProgress(inbound, new Date(inbound.departAt)).minutes, 485);
  assert.equal(flightProgress(outbound, new Date(outbound.arriveAt)).phase, "past");
  assert.equal(flightProgress(outbound, new Date("2027-01-01T00:00:00Z")).percent, 100);
});
test("keeps arrival visible briefly, switches to return, then hides", () => {
  assert.equal(selectedFlight([inbound, outbound], new Date("2026-12-26T23:00:00Z"))?.id, "one");
  assert.equal(selectedFlight([inbound, outbound], new Date("2026-12-27T00:05:00Z"))?.id, "two");
  assert.equal(selectedFlight([inbound, outbound], new Date("2027-01-14T00:55:00Z")), undefined);
  assert.equal(selectedFlight([], new Date()), undefined);
});
test("airport-local labels preserve the supplied itinerary", () => {
  assert.match(airportTime(outbound.departAt), /10:15 AM/);
  assert.match(airportTime(outbound.arriveAt), /10:05 PM/);
  assert.match(airportTime(inbound.arriveAt), /5:55 PM/);
});

test("departure countdown splits remaining time into days, hours and minutes", () => {
  assert.deepEqual(flightCountdownParts(12 * 1440 + 8 * 60 + 34), { days: 12, hours: 8, minutes: 34 });
  assert.deepEqual(flightCountdownParts(1440), { days: 1, hours: 0, minutes: 0 });
  assert.deepEqual(flightCountdownParts(1439), { days: 0, hours: 23, minutes: 59 });
  assert.deepEqual(flightCountdownParts(1), { days: 0, hours: 0, minutes: 1 });
  assert.deepEqual(flightCountdownParts(0), { days: 0, hours: 0, minutes: 0 });
  assert.equal(flightWait(1530), "1d 1h");
  assert.equal(flightWait(90), "1h 30m");
});
