import assert from "node:assert/strict";
import { test } from "node:test";
import { assertPublicUrl, cached, clearCache, isPrivateAddress } from "./external";
import { parseFeed, plainText } from "./news";
import { filterAdvisories, parseAdvisories, parseNjtDate } from "./transit";
import { describeWeather } from "./weather";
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
