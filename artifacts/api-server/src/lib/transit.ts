import { fromZonedTime } from "date-fns-tz";
import { XMLParser } from "fast-xml-parser";
import { cached, fetchPublicText } from "./external";
import { plainText, safeLink } from "./news";

/** NJ TRANSIT publishes rail advisories as a public RSS feed. It carries advisories, not live train times. */
export const RAIL_ADVISORIES = "https://www.njtransit.com/rss/RailAdvisories_feed.xml";
const parser = new XMLParser({ ignoreAttributes: true, processEntities: true });
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** NJ TRANSIT dates look like "Nov 28, 2026 11:44:17 AM" and are Eastern time. */
export function parseNjtDate(text: unknown): string | null {
  const m = typeof text === "string" ? text.trim().match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2}), (\d{4}) (\d{1,2}):(\d{2})(?::(\d{2}))? ?([AP]M)$/i) : null;
  if (!m) return null;
  const month = MONTHS.indexOf(m[1]!.toLowerCase());
  if (month < 0) return null;
  let hour = Number(m[4]) % 12;
  if (m[7]!.toUpperCase() === "PM") hour += 12;
  const local = `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[2]!.padStart(2, "0")}T${String(hour).padStart(2, "0")}:${m[5]}:${m[6] ?? "00"}`;
  const date = fromZonedTime(local, "America/New_York");
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export interface Advisory { text: string; link: string; publishedAt: string | null }

export function parseAdvisories(xml: string): Advisory[] {
  const doc = parser.parse(xml) as Record<string, any>;
  const items = doc.rss?.channel?.item;
  const list: any[] = items === undefined ? [] : Array.isArray(items) ? items : [items];
  const out: Advisory[] = [];
  for (const item of list) {
    const text = plainText(item.description, 400), link = safeLink(item.link);
    if (text && link) out.push({ text, link, publishedAt: parseNjtDate(String(item.pubDate ?? item.title ?? "")) });
  }
  return out;
}

export interface AdvisoryFilter { keywords: string[]; hideElevator: boolean; maxItems: number }

export function filterAdvisories(all: Advisory[], { keywords, hideElevator, maxItems }: AdvisoryFilter): Advisory[] {
  const words = keywords.map(k => k.toLowerCase());
  return all
    .filter(a => !(hideElevator && /\b(elevator|escalator)s?\b/i.test(a.text)))
    .filter(a => !words.length || words.some(w => a.text.toLowerCase().includes(w)))
    .sort((a, b) => Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? "") || 0)
    .slice(0, maxItems);
}

export async function getNjtBoard(filter: AdvisoryFilter) {
  try {
    const xml = await cached("njt:rail", 5 * 60_000, () => fetchPublicText(RAIL_ADVISORIES, { accept: "application/xml", maxBytes: 2_000_000 }));
    return { ok: true, advisories: filterAdvisories(parseAdvisories(xml), filter) };
  } catch { return { ok: false, advisories: [] as Advisory[] }; }
}
