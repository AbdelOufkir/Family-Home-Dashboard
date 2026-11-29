import { XMLParser } from "fast-xml-parser";
import { cached, fetchPublicText } from "./external";

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", textNodeName: "#text", processEntities: true });

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
/** Feed text becomes plain text: tags removed, entities decoded, whitespace collapsed. Never HTML. */
export function plainText(value: unknown, max = 300): string {
  const raw = typeof value === "string" ? value : value && typeof value === "object" && "#text" in value ? String((value as Record<string, unknown>)["#text"]) : "";
  return raw.replace(/<[^>]*>/g, " ")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const code = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, " ").trim().slice(0, max);
}
const asArray = <T,>(v: T | T[] | undefined): T[] => v === undefined ? [] : Array.isArray(v) ? v : [v];
export function safeLink(value: unknown): string {
  const raw = typeof value === "string" ? value : value && typeof value === "object" && "@_href" in value ? String((value as Record<string, unknown>)["@_href"]) : "";
  try { const u = new URL(raw.trim()); return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : ""; } catch { return ""; }
}
export function isoOrNull(value: unknown): string | null {
  const t = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

export interface FeedItem { title: string; source: string; link: string; publishedAt: string | null }

/** Parses RSS 2.0 and Atom. Entries without a title or a safe web link are dropped. */
export function parseFeed(xml: string, feedName: string): FeedItem[] {
  const doc = parser.parse(xml) as Record<string, any>;
  const out: FeedItem[] = [];
  for (const item of asArray(doc.rss?.channel?.item)) {
    const title = plainText(item.title, 240), link = safeLink(item.link);
    if (title && link) out.push({ title, link, source: plainText(item.source, 60) || feedName, publishedAt: isoOrNull(item.pubDate) });
  }
  for (const entry of asArray(doc.feed?.entry)) {
    const link = safeLink(asArray(entry.link).find((l: any) => !l?.["@_rel"] || l["@_rel"] === "alternate") ?? entry.link);
    const title = plainText(entry.title, 240);
    if (title && link) out.push({ title, link, source: feedName, publishedAt: isoOrNull(entry.published ?? entry.updated) });
  }
  return out;
}

export interface NewsRequest { feeds: { name: string; url: string }[]; maxItems: number }

export async function getNews({ feeds, maxItems }: NewsRequest) {
  const results = await Promise.all(feeds.map(async feed => {
    try {
      const xml = await cached(`news:${feed.url}`, 10 * 60_000, () => fetchPublicText(feed.url, { accept: "application/rss+xml, application/atom+xml, application/xml, text/xml", maxBytes: 2_000_000 }));
      return { name: feed.name, ok: true, items: parseFeed(xml, feed.name) };
    } catch { return { name: feed.name, ok: false, items: [] as FeedItem[] }; }
  }));
  const seen = new Set<string>();
  const items = results.flatMap(r => r.items)
    .sort((a, b) => Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? "") || 0)
    .filter(i => { const k = i.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, maxItems);
  return { items, feeds: results.map(r => ({ name: r.name, ok: r.ok })), updatedAt: new Date().toISOString() };
}
