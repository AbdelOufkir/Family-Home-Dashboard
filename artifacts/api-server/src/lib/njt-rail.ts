import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { fromZonedTime } from "date-fns-tz";
import { eq } from "drizzle-orm";
import { db, serviceTokens } from "@workspace/db";
import { z } from "zod";
import { cached } from "./external";

/**
 * Live NJ TRANSIT rail departures from the RailData API (developer.njtransit.com).
 * It needs the household's own developer account, set as NJT_RAILDATA_USERNAME and
 * NJT_RAILDATA_PASSWORD. NJ TRANSIT allows only 10 logins (getToken) a day, so the
 * token is kept in the database and reused across restarts and deploys.
 */
const BASE = (process.env.NJT_RAILDATA_URL ?? "https://raildata.njtransit.com/api/TrainData").replace(/\/+$/, "");
const TOKEN_NAME = "njt-raildata";
/** At most one new login every three hours, so a bad token can never use up the daily limit. */
const MIN_LOGIN_GAP_MS = 3 * 60 * 60_000;

export const njtConfigured = () => Boolean(process.env.NJT_RAILDATA_USERNAME && process.env.NJT_RAILDATA_PASSWORD);

// ---------------------------------------------------------------- parsing

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** RailData times look like "06-Dec-2026 12:53:00 PM" and are Eastern time. */
export function parseRailTime(text: unknown): number | null {
  const m = typeof text === "string" ? text.trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4}) (\d{1,2}):(\d{2})(?::(\d{2}))? ?([AP]M)$/i) : null;
  if (!m) return null;
  const month = MONTHS.indexOf(m[2]!.toLowerCase());
  if (month < 0) return null;
  let hour = Number(m[4]) % 12;
  if (m[7]!.toUpperCase() === "PM") hour += 12;
  const local = `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[1]!.padStart(2, "0")}T${String(hour).padStart(2, "0")}:${m[5]}:${m[6] ?? "00"}`;
  const t = fromZonedTime(local, "America/New_York").getTime();
  return Number.isNaN(t) ? null : t;
}

/** "New York -SEC &#9992" becomes "New York": drops the airport glyph and the Secaucus marker. */
export function cleanDestination(text: string): string {
  return text.replace(/&#\d+;?/g, "").replace(/\s+-\s*SEC\b/i, "").replace(/\s+/g, " ").trim();
}

const stop = z.object({
  // Amtrak trains list some stops (Alexandria, New Haven) with no NJ TRANSIT code.
  STATION_2CHAR: z.string().nullable(),
  TIME: z.string().optional().nullable(),
  DEPARTED: z.string().optional().nullable(),
}).passthrough();
const item = z.object({
  SCHED_DEP_DATE: z.string(),
  DESTINATION: z.string(),
  TRACK: z.string().optional().nullable(),
  LINE: z.string().optional().nullable(),
  TRAIN_ID: z.string(),
  STATUS: z.string().optional().nullable(),
  SEC_LATE: z.union([z.string(), z.number()]).optional().nullable(),
  LINECODE: z.string().optional().nullable(),
  LINEABBREVIATION: z.string().optional().nullable(),
  STOPS: z.array(stop).optional().nullable(),
}).passthrough();
const schedule = z.object({
  STATION_2CHAR: z.string(),
  STATIONNAME: z.string().optional().nullable(),
  ITEMS: z.array(item).optional().nullable(),
}).passthrough();
export type RailSchedule = z.infer<typeof schedule>;
export const parseRailSchedule = (json: unknown) => schedule.parse(json);

export interface NjtTrain {
  trainId: string;
  line: string;
  destination: string;
  track: string | null;
  status: string | null;
  departAt: string;
  delayMinutes: number;
  arriveAt: string | null;
}

/**
 * Trains leaving `from` that stop at `to` later on the same run. NJ TRANSIT fares are not
 * valid on Amtrak, so Amtrak trains are left out.
 */
export function trainsBetween(board: RailSchedule, from: string, to: string, now: number, limit = 3): NjtTrain[] {
  const out: NjtTrain[] = [];
  for (const it of board.ITEMS ?? []) {
    if (it.LINECODE === "AM" || it.LINEABBREVIATION === "AMTK") continue;
    const stops = it.STOPS ?? [];
    const iFrom = stops.findIndex(s => s.STATION_2CHAR === from);
    const iTo = stops.findIndex(s => s.STATION_2CHAR === to);
    if (iFrom < 0 || iTo <= iFrom) continue;
    if (stops[iFrom]!.DEPARTED === "YES") continue;
    const sched = parseRailTime(it.SCHED_DEP_DATE);
    if (sched === null) continue;
    const late = Math.max(0, Number(it.SEC_LATE) || 0);
    const depart = sched + late * 1000;
    if (depart < now - 60_000) continue;
    const arrive = parseRailTime(stops[iTo]!.TIME);
    const text = (s: string | null | undefined) => (s ?? "").trim() || null;
    out.push({
      trainId: it.TRAIN_ID,
      line: text(it.LINEABBREVIATION) ?? text(it.LINE) ?? "NJT",
      destination: cleanDestination(it.DESTINATION),
      track: text(it.TRACK),
      status: text(it.STATUS),
      departAt: new Date(sched).toISOString(),
      delayMinutes: Math.round(late / 60),
      arriveAt: arrive === null ? null : new Date(arrive + late * 1000).toISOString(),
    });
  }
  return out.sort((a, b) => Date.parse(a.departAt) - Date.parse(b.departAt)).slice(0, limit);
}

// ---------------------------------------------------------------- token

const key = () => createHash("sha256").update(`sakina:service-token:v1:${process.env.SESSION_SECRET ?? ""}`).digest();
function seal(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(TOKEN_NAME));
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map(b => b.toString("base64url")).join(".");
}
function unseal(value: string): string | null {
  try {
    const [iv, tag, ciphertext] = value.split(".").map(v => Buffer.from(v, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", key(), iv!);
    decipher.setAAD(Buffer.from(TOKEN_NAME));
    decipher.setAuthTag(tag!);
    return Buffer.concat([decipher.update(ciphertext!), decipher.final()]).toString("utf8");
  } catch { return null; } // SESSION_SECRET changed: the stored token is unreadable, log in again.
}

let memory: { token: string; createdAt: number } | null = null;

async function storedToken() {
  if (memory) return memory;
  const [row] = await db.select().from(serviceTokens).where(eq(serviceTokens.name, TOKEN_NAME));
  const token = row ? unseal(row.encryptedValue) : null;
  memory = row ? { token: token ?? "", createdAt: row.createdAt.getTime() } : null;
  return memory;
}

async function post(method: string, fields: Record<string, string>): Promise<unknown> {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  const res = await fetch(`${BASE}/${method}`, { method: "POST", body, headers: { accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`NJ TRANSIT ${method} responded ${res.status}`);
  const text = await res.text();
  if (text.length > 1_000_000) throw new Error("NJ TRANSIT response too large");
  return text.trim() ? JSON.parse(text) : null;
}

let loginInflight: Promise<string> | null = null;
async function login(): Promise<string> {
  const previous = await storedToken();
  if (previous && Date.now() - previous.createdAt < MIN_LOGIN_GAP_MS) {
    throw new Error("NJ TRANSIT token was rejected and the last login was too recent to try again");
  }
  const reply = await post("getToken", { username: process.env.NJT_RAILDATA_USERNAME!, password: process.env.NJT_RAILDATA_PASSWORD! }) as
    { Authenticated?: string; UserToken?: string; errorMessage?: string } | null;
  if (!reply || String(reply.Authenticated).toLowerCase() !== "true" || !reply.UserToken) {
    // Record the attempt so a wrong password does not burn through the daily limit.
    await saveToken("");
    throw new Error(reply?.errorMessage ? `NJ TRANSIT login failed: ${reply.errorMessage}` : "NJ TRANSIT login failed. Check NJT_RAILDATA_USERNAME and NJT_RAILDATA_PASSWORD.");
  }
  await saveToken(reply.UserToken);
  return reply.UserToken;
}
async function saveToken(token: string) {
  const createdAt = new Date();
  await db.insert(serviceTokens).values({ name: TOKEN_NAME, encryptedValue: seal(token), createdAt })
    .onConflictDoUpdate({ target: serviceTokens.name, set: { encryptedValue: seal(token), createdAt } });
  memory = { token, createdAt: createdAt.getTime() };
}

async function token(): Promise<string> {
  const saved = await storedToken();
  if (saved?.token) return saved.token;
  loginInflight ??= login().finally(() => { loginInflight = null; });
  return loginInflight;
}

const looksLikeTokenError = (reply: unknown) =>
  !!reply && typeof reply === "object" && "errorMessage" in reply && /token/i.test(String((reply as { errorMessage: unknown }).errorMessage));

/** One station's next 19 departures, with each train's stop list. */
async function fetchSchedule(station: string): Promise<RailSchedule> {
  let reply = await post("getTrainSchedule", { token: await token(), station });
  if (looksLikeTokenError(reply)) {
    if (memory) memory.token = "";
    loginInflight ??= login().finally(() => { loginInflight = null; });
    reply = await post("getTrainSchedule", { token: await loginInflight, station });
  }
  const parsed = schedule.safeParse(reply);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const msg = reply && typeof reply === "object" && "errorMessage" in reply
      ? String((reply as { errorMessage: unknown }).errorMessage)
      : `unexpected reply at ${issue?.path.join(".") || "top level"}: ${issue?.message ?? ""}`;
    throw new Error(`NJ TRANSIT schedule for ${station}: ${msg}`);
  }
  return parsed.data;
}

// ---------------------------------------------------------------- board

export interface NjtDirection { from: string; fromName: string; to: string; toName: string; trains: NjtTrain[] }
export interface NjtLiveBoard { configured: boolean; ok: boolean; directions: NjtDirection[] }

export const NJT_STATION_NAMES: Record<string, string> = {
  TR: "Trenton", HL: "Hamilton", PJ: "Princeton Jct", JA: "Jersey Ave", NB: "New Brunswick", ED: "Edison",
  MU: "Metuchen", MP: "Metropark", RH: "Rahway", LI: "Linden", EZ: "Elizabeth", NZ: "North Elizabeth",
  NA: "Newark Airport", NP: "Newark Penn", SE: "Secaucus", NY: "New York Penn",
};

/** Live trains both ways between two stations. Two API calls a minute at most, well under the daily limit. */
/** Which way to show: both, only `from` → `to`, or only the return trip `to` → `from`. */
export type NjtDirections = "both" | "outbound" | "return";

/** Live trains between two stations. One API call per shown direction a minute at most, well under the daily limit. */
export async function getNjtLive(a: string, b: string, count: number, which: NjtDirections = "both", log?: { warn: (o: object, m: string) => void }): Promise<NjtLiveBoard> {
  const names = (c: string) => NJT_STATION_NAMES[c] ?? c;
  const legs: [string, string][] = which === "outbound" ? [[a, b]] : which === "return" ? [[b, a]] : [[a, b], [b, a]];
  const direction = (from: string, to: string, trains: NjtTrain[]): NjtDirection => ({ from, fromName: names(from), to, toName: names(to), trains });
  const empty = (ok: boolean): NjtLiveBoard => ({ configured: njtConfigured(), ok, directions: legs.map(([f, t]) => direction(f, t, [])) });
  if (!njtConfigured()) return empty(false);
  try {
    // Only the departure station of each shown direction is fetched.
    const boards = await Promise.all(legs.map(([f]) => cached(`njt:live:${f}`, 60_000, () => fetchSchedule(f), 10 * 60_000)));
    const now = Date.now();
    return { configured: true, ok: true, directions: legs.map(([f, t], i) => direction(f, t, trainsBetween(boards[i]!, f, t, now, count))) };
  } catch (err) {
    log?.warn({ err }, "NJ TRANSIT live trains failed");
    return empty(false);
  }
}
