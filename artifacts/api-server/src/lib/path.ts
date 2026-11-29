import { z } from "zod";
import { cached, fetchPublicText } from "./external";

/**
 * Live PATH arrivals from the same JSON feed the Port Authority's own website uses.
 * It is public and needs no key, but it is not a documented API and may change.
 */
const RIDEPATH = "https://www.panynj.gov/bin/portauthority/ridepath.json";

export const PATH_STATIONS = {
  NWK: "Newark", HAR: "Harrison", JSQ: "Journal Square", GRV: "Grove Street", NEW: "Newport",
  EXP: "Exchange Place", HOB: "Hoboken", WTC: "World Trade Center", CHR: "Christopher Street",
  "09S": "9th Street", "14S": "14th Street", "23S": "23rd Street", "33S": "33rd Street",
} as const;
export type PathStation = keyof typeof PATH_STATIONS;
export type PathDirection = "ToNY" | "ToNJ";

const reply = z.object({
  results: z.array(z.object({
    consideredStation: z.string(),
    destinations: z.array(z.object({
      label: z.string(),
      messages: z.array(z.object({
        secondsToArrival: z.union([z.string(), z.number()]),
        headSign: z.string(),
        lineColor: z.string().optional(),
        lastUpdated: z.string().optional(),
      })),
    })),
  })),
});
export type PathFeed = z.infer<typeof reply>;

export function parsePathFeed(json: string): PathFeed { return reply.parse(JSON.parse(json)); }

export interface PathArrival { headSign: string; lineColor: string; arrivalAt: string }

/** Arrival instants come from the feed's own timestamp plus its countdown, so a cached answer stays accurate. */
export function arrivalsFor(feed: PathFeed, station: PathStation, direction: PathDirection, now: Date, limit = 4): PathArrival[] {
  const board = feed.results.find(r => r.consideredStation === station);
  const out: PathArrival[] = [];
  for (const dest of board?.destinations ?? []) {
    if (dest.label !== direction) continue;
    for (const m of dest.messages) {
      const seconds = Number(m.secondsToArrival);
      if (!Number.isFinite(seconds) || seconds < 0 || seconds > 3 * 3600) continue;
      const base = Date.parse(m.lastUpdated ?? "");
      const at = (Number.isFinite(base) ? base : now.getTime()) + seconds * 1000;
      if (at < now.getTime() - 30_000) continue;
      out.push({ headSign: m.headSign, lineColor: /^[0-9a-f]{6}$/i.test(m.lineColor ?? "") ? m.lineColor! : "888888", arrivalAt: new Date(at).toISOString() });
    }
  }
  return out.sort((a, b) => Date.parse(a.arrivalAt) - Date.parse(b.arrivalAt)).slice(0, limit);
}

export async function getPathBoard(station: PathStation, direction: PathDirection) {
  const base = { station, stationName: PATH_STATIONS[station], direction };
  try {
    const feed = await cached("path:ridepath", 20_000,
      async () => parsePathFeed(await fetchPublicText(RIDEPATH, { accept: "application/json", maxBytes: 500_000, timeoutMs: 8000 })),
      3 * 60_000);
    return { ...base, ok: true, arrivals: arrivalsFor(feed, station, direction, new Date()) };
  } catch { return { ...base, ok: false, arrivals: [] as PathArrival[] }; }
}
