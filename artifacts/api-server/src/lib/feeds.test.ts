import assert from "node:assert/strict";
import { test } from "node:test";
import { assertPublicUrl, cached, clearCache, isPrivateAddress } from "./external";
import { parseFeed, plainText } from "./news";
import { filterAdvisories, parseAdvisories, parseNjtDate } from "./transit";
import { describeWeather, metSymbolToWmo, parseMetNorway, type WeatherQuery } from "./weather";
import { arrivalsFor, parsePathFeed } from "./path";

test("private, loopback and link-local addresses are refused; public ones are not", () => {
  for (const a of ["127.0.0.1", "10.1.2.3", "192.168.1.49", "172.16.0.1", "172.31.255.255", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd12::1", "fe80::1", "::ffff:192.168.1.1", "not-an-ip"]) {
    assert.equal(isPrivateAddress(a), true, a);
  }
  for (const a of ["8.8.8.8", "172.32.0.1", "1.1.1.1", "2606:4700:4700::1111"]) assert.equal(isPrivateAddress(a), false, a);
});

test("only public http(s) addresses without credentials can be fetched", async () => {
  await assert.rejects(assertPublicUrl("http://127.0.0.1:5000/api/settings"), /private network/);
  await assert.rejects(assertPublicUrl("http://192.168.1.1/"), /private network/);
  await assert.rejects(assertPublicUrl("http://[::1]/"), /private network/);
  await assert.rejects(assertPublicUrl("file:///etc/passwd"), /http and https/);
  await assert.rejects(assertPublicUrl("https://user:pw@8.8.8.8/"), /username or password/);
  await assert.rejects(assertPublicUrl("nonsense"), /not valid/);
  assert.equal((await assertPublicUrl("https://8.8.8.8/feed")).hostname, "8.8.8.8");
});

test("feed text is reduced to plain text and unsafe links are dropped", () => {
  assert.equal(plainText("<p>Road &amp; bridge <b>closed</b>&nbsp;today</p>"), "Road & bridge closed today");
  assert.equal(plainText("5 &#38; 6 &#x26; 7"), "5 & 6 & 7");
  const xml = `<rss version="2.0"><channel>
    <item><title>Good story - Example</title><link>https://example.com/a</link><pubDate>Sat, 28 Nov 2026 15:00:00 GMT</pubDate><source url="https://example.com">Example</source></item>
    <item><title>&lt;script&gt;alert(1)&lt;/script&gt;Hijack</title><link>javascript:alert(1)</link></item>
    <item><title></title><link>https://example.com/empty</link></item>
  </channel></rss>`;
  const items = parseFeed(xml, "Fallback");
  assert.equal(items.length, 1);
  assert.deepEqual(items[0], { title: "Good story - Example", link: "https://example.com/a", source: "Example", publishedAt: "2026-11-28T15:00:00.000Z" });
});

test("Atom feeds are read, including a single entry", () => {
  const xml = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Atom headline</title>
    <link rel="alternate" href="https://example.com/atom"/><updated>2026-11-28T12:00:00Z</updated></entry></feed>`;
  assert.deepEqual(parseFeed(xml, "Atom Feed"), [{ title: "Atom headline", link: "https://example.com/atom", source: "Atom Feed", publishedAt: "2026-11-28T12:00:00.000Z" }]);
});

test("NJ TRANSIT times are Eastern, including across daylight saving", () => {
  assert.equal(parseNjtDate("Nov 28, 2026 11:44:17 AM"), "2026-11-28T16:44:17.000Z"); // EST, UTC-5
  assert.equal(parseNjtDate("Jul 4, 2026 12:05:00 PM"), "2026-07-04T16:05:00.000Z"); // EDT, UTC-4
  assert.equal(parseNjtDate("Nov 27, 2026 12:19:00 AM"), "2026-11-27T05:19:00.000Z"); // 12 AM is hour 0
  assert.equal(parseNjtDate("garbage"), null);
});

const advisoryXml = `<?xml version="1.0"?><rss version="2.0"><channel>
  <item><title>Nov 28, 2026 11:44:17 AM</title><description>UPDATE: Penn Station New York: Tracks 3 &amp; 4 Elevator Returned to Service</description><link>https://www.njtransit.com/node/1</link><pubDate>Nov 28, 2026 11:44:17 AM</pubDate></item>
  <item><title>Nov 28, 2026 09:00:00 AM</title><description>Northeast Corridor: 20 minute delays due to signal problems</description><link>https://www.njtransit.com/node/2</link><pubDate>Nov 28, 2026 09:00:00 AM</pubDate></item>
  <item><title>Nov 28, 2026 10:00:00 AM</title><description>Hoboken Terminal: Track 5 closed</description><link>https://www.njtransit.com/node/3</link><pubDate>Nov 28, 2026 10:00:00 AM</pubDate></item>
</channel></rss>`;

test("advisories hide elevator notices, filter by keyword, and sort newest first", () => {
  const all = parseAdvisories(advisoryXml);
  assert.equal(all.length, 3);
  const quiet = filterAdvisories(all, { keywords: [], hideElevator: true, maxItems: 10 });
  assert.deepEqual(quiet.map(a => a.link), ["https://www.njtransit.com/node/3", "https://www.njtransit.com/node/2"]);
  assert.equal(filterAdvisories(all, { keywords: [], hideElevator: false, maxItems: 10 }).length, 3);
  assert.deepEqual(filterAdvisories(all, { keywords: ["hoboken"], hideElevator: true, maxItems: 10 }).map(a => a.link), ["https://www.njtransit.com/node/3"]);
  assert.equal(filterAdvisories(all, { keywords: [], hideElevator: false, maxItems: 1 }).length, 1);
});

test("weather codes have readable names", () => {
  assert.equal(describeWeather(0), "Clear");
  assert.equal(describeWeather(95), "Thunderstorm");
  assert.equal(describeWeather(12345), "Unknown");
});

test("cache shares concurrent lookups and serves a stale answer when the upstream fails", async () => {
  clearCache();
  let calls = 0;
  const load = async () => { calls++; await new Promise(r => setTimeout(r, 10)); return calls; };
  const [a, b] = await Promise.all([cached("k", 1000, load), cached("k", 1000, load)]);
  assert.equal(a, 1); assert.equal(b, 1); assert.equal(calls, 1);
  assert.equal(await cached("k", 1000, load), 1);
  assert.equal(await cached("k", 0, async () => { throw new Error("down"); }), 1); // stale fallback
  await assert.rejects(cached("never-loaded", 0, async () => { throw new Error("down"); }), /down/);
});

const pathJson = JSON.stringify({ results: [
  { consideredStation: "NWK", destinations: [{ label: "ToNY", messages: [
    { target: "WTC", secondsToArrival: "1581", lineColor: "D93A30", headSign: "World Trade Center", lastUpdated: "2026-11-28T16:03:39.14896-05:00" },
    { target: "WTC", secondsToArrival: "381", lineColor: "D93A30", headSign: "World Trade Center", lastUpdated: "2026-11-28T16:03:39.14896-05:00" },
    { target: "WTC", secondsToArrival: "-5", lineColor: "D93A30", headSign: "World Trade Center", lastUpdated: "2026-11-28T16:03:39-05:00" },
    { target: "WTC", secondsToArrival: "oops", lineColor: "not-a-color", headSign: "Broken", lastUpdated: "2026-11-28T16:03:39-05:00" },
  ] }, { label: "ToNJ", messages: [{ target: "NWK", secondsToArrival: "60", lineColor: "D93A30", headSign: "Newark", lastUpdated: "2026-11-28T16:03:39-05:00" }] }] },
  { consideredStation: "HOB", destinations: [{ label: "ToNY", messages: [{ target: "33S", secondsToArrival: "120", lineColor: "4D92FB", headSign: "33rd Street", lastUpdated: "2026-11-28T16:03:39-05:00" }] }] },
] });

test("PATH arrivals are for the chosen station and direction, soonest first, from the feed's own clock", () => {
  const feed = parsePathFeed(pathJson);
  const now = new Date("2026-11-28T21:04:00.000Z"); // 16:04 Eastern, 21 s after the feed was written
  const toNY = arrivalsFor(feed, "NWK", "ToNY", now);
  assert.deepEqual(toNY.map(a => a.headSign), ["World Trade Center", "World Trade Center"]);
  assert.equal(toNY[0]!.arrivalAt, "2026-11-28T21:10:00.148Z"); // 16:03:39.149 + 381 s (21:03:39.148 + 6:21)
  assert.ok(Date.parse(toNY[0]!.arrivalAt) < Date.parse(toNY[1]!.arrivalAt));
  assert.equal(arrivalsFor(feed, "NWK", "ToNJ", now).length, 1);
  assert.equal(arrivalsFor(feed, "HOB", "ToNY", now)[0]!.headSign, "33rd Street");
  assert.deepEqual(arrivalsFor(feed, "JSQ", "ToNY", now), []);
});

test("PATH arrivals that have already left or have unreadable times are dropped", () => {
  const feed = parsePathFeed(pathJson);
  const later = new Date("2026-11-28T21:31:00.000Z"); // both real trains left over 30 s ago
  assert.deepEqual(arrivalsFor(feed, "NWK", "ToNY", later), []);
  assert.equal(arrivalsFor(feed, "NWK", "ToNY", new Date("2026-11-28T21:04:00.000Z"), 1).length, 1);
});

test("an unexpected PATH payload is rejected instead of shown", () => {
  assert.throws(() => parsePathFeed(JSON.stringify({ results: "nope" })));
  assert.throws(() => parsePathFeed("<html>maintenance</html>"));
});

// MET Norway fallback. 36 hourly entries from 10:00 New York time on 1 Dec 2026 (15:00 UTC, UTC-5).
function metFixture(first1h = "lightrain_day") {
  const start = Date.parse("2026-12-01T15:00:00Z");
  const timeseries = Array.from({ length: 36 }, (_, i) => ({
    time: new Date(start + i * 3_600_000).toISOString(),
    data: {
      instant: { details: { air_temperature: i, relative_humidity: 80, wind_speed: 5 } },
      ...(i === 0 ? { next_1_hours: { summary: { symbol_code: first1h } } } : {}),
      next_6_hours: { summary: { symbol_code: i === 26 ? "snow" : "clearsky_day" }, details: { probability_of_precipitation: i === 26 ? 70 : 10 } },
    },
  }));
  return { properties: { timeseries } };
}
const nj: WeatherQuery = { latitude: 40.54, longitude: -74.42, timezone: "America/New_York", units: "imperial", days: 5, city: "Piscataway" };

test("MET Norway fallback: current conditions and unit conversion", () => {
  const w = parseMetNorway(metFixture(), nj);
  assert.equal(w.current.temperature, 32);          // 0 C
  assert.equal(w.current.code, 61);
  assert.equal(w.current.description, "Light rain");
  assert.equal(w.current.windSpeed, 11);            // 5 m/s in mph
  assert.equal(w.current.humidity, 80);
  assert.equal(w.current.isDay, true);
  const metric = parseMetNorway(metFixture(), { ...nj, units: "metric" });
  assert.equal(metric.current.temperature, 0);
  assert.equal(metric.current.windSpeed, 18);       // 5 m/s in km/h
  assert.equal(parseMetNorway(metFixture("cloudy_night"), nj).current.isDay, false);
});

test("MET Norway fallback: days are split by the household's local date", () => {
  const w = parseMetNorway(metFixture(), nj);
  assert.deepEqual(w.daily.map(d => d.date), ["2026-12-01", "2026-12-02"]);
  assert.deepEqual([w.daily[0]!.low, w.daily[0]!.high], [32, 55]);   // entries 0..13 = 0..13 C
  assert.deepEqual([w.daily[1]!.low, w.daily[1]!.high], [57, 95]);   // entries 14..35 = 14..35 C
  assert.equal(w.daily[0]!.description, "Clear");
  assert.equal(w.daily[1]!.code, 73);               // the midday entry says snow
  assert.equal(w.daily[1]!.precipitationChance, 70);
  assert.equal(parseMetNorway(metFixture(), { ...nj, days: 1 }).daily.length, 1);
});

test("MET Norway symbols map to readable weather", () => {
  const cases: Record<string, number> = {
    clearsky_day: 0, fair_night: 1, partlycloudy_day: 2, cloudy: 3, fog: 45,
    lightrain: 61, rain: 63, heavyrain: 65, lightrainshowers_day: 80, heavyrainshowers_night: 82,
    lightsnow: 71, snow: 73, heavysnow: 75, snowshowers_day: 85, sleet: 67,
    rainandthunder: 95, heavysnowandthunder: 95, somethingnew: 3,
  };
  for (const [symbol, code] of Object.entries(cases)) assert.equal(metSymbolToWmo(symbol), code, symbol);
});

test("an unexpected MET Norway payload is rejected", () => {
  assert.throws(() => parseMetNorway({ properties: { timeseries: [] } }, nj));
  assert.throws(() => parseMetNorway({ nope: true }, nj));
});
