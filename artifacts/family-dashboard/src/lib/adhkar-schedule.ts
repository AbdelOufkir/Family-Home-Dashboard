/** Morning and evening adhkar: which link to play and when. No browser APIs, so it can be tested on its own. */
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { AZAN_GRACE_MS } from "./azan-schedule.ts";

export type MediaSource = { kind: "youtube"; id: string; start: number } | { kind: "audio"; url: string };

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** "90", "90s", "1m30s" or "1h2m3s" as seconds. */
function seconds(text: string | null): number {
  if (!text) return 0;
  if (/^\d+$/.test(text)) return Number(text);
  const m = text.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

/**
 * A YouTube video link (watch, youtu.be, shorts, live, embed) or a direct https audio file.
 * YouTube links without a single video (a channel or playlist page) are not playable, so they give null.
 */
export function parseMediaUrl(raw: string): MediaSource | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.toLowerCase();
  const start = seconds(u.searchParams.get("t") ?? u.searchParams.get("start"));
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.split("/")[1] ?? null;
  else if (YOUTUBE_HOSTS.has(host)) {
    const [first, second] = u.pathname.split("/").filter(Boolean);
    id = first === "watch" ? u.searchParams.get("v") : first && ["shorts", "live", "embed", "v"].includes(first) ? second ?? null : null;
  } else return { kind: "audio", url: u.toString() };
  return id && VIDEO_ID.test(id) ? { kind: "youtube", id, start } : null;
}

export type AdhkarKind = "morning" | "evening" | "custom";
export interface CustomAdhkar { id: string; title: string; url: string; time: string; days?: number[]; enabled?: boolean }
export interface CustomAdhkarPlan extends AdhkarPlan { kind: "custom"; title: string; source: MediaSource }

/** Weekly wall-clock schedules follow the household timezone, not the device timezone. */
export function customAdhkarPlans(entries: readonly CustomAdhkar[], now: number, tz: string): CustomAdhkarPlan[] {
  const day = formatInTimeZone(now, tz, "yyyy-MM-dd");
  // Derive the weekday from the household calendar date, not the device or UTC weekday.
  const weekday = new Date(day + "T00:00:00Z").getUTCDay();
  return entries.flatMap((entry): CustomAdhkarPlan[] => {
    if (entry.enabled === false || (entry.days !== undefined && !entry.days.includes(weekday))) return [];
    const source = parseMediaUrl(entry.url);
    if (!source || !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(entry.time)) return [];
    const local = day + "T" + entry.time;
    const date = fromZonedTime(local, tz);
    if (!Number.isFinite(date.getTime()) || formatInTimeZone(date, tz, "yyyy-MM-dd'T'HH:mm") !== local) return [];
    return [{ kind: "custom", title: entry.title, source, startAt: date.getTime(), key: "custom:" + entry.id + "@" + day }];
  }).sort((a, b) => a.startAt - b.startAt);
}
export interface AdhkarPlan { kind: AdhkarKind; startAt: number; key: string }

/** When the length of the evening recording is unknown, start this long before Maghrib. */
export const ADHKAR_FALLBACK_SECONDS = 20 * 60;
/** The evening adhkar ends this long before the Maghrib Azan. */
export const ADHKAR_GAP_MS = 60_000;

/** Morning adhkar start at sunrise; evening adhkar start so they end a minute before Maghrib. */
export function adhkarPlans(sunrise: string, maghrib: string, eveningSeconds: number): AdhkarPlan[] {
  const sun = Date.parse(sunrise), mag = Date.parse(maghrib);
  const plans: AdhkarPlan[] = [];
  if (Number.isFinite(sun)) plans.push({ kind: "morning", startAt: sun, key: `morning@${sunrise}` });
  if (Number.isFinite(mag)) {
    const length = (eveningSeconds > 0 ? eveningSeconds : ADHKAR_FALLBACK_SECONDS) * 1000;
    plans.push({ kind: "evening", startAt: mag - ADHKAR_GAP_MS - length, key: `evening@${maghrib}` });
  }
  return plans;
}

/**
 * The adhkar that should start now, or null. Like the Azan, a page that opens up to three minutes
 * late still starts it, and `played` (keys already played on this device) stops a reload repeating it.
 */
export function dueAdhkar(plans: readonly AdhkarPlan[], enabled: readonly AdhkarKind[], now: number, played: readonly string[]): AdhkarPlan | null {
  return plans.find((p) => enabled.includes(p.kind) && !played.includes(p.key) && now >= p.startAt && now - p.startAt <= AZAN_GRACE_MS) ?? null;
}
