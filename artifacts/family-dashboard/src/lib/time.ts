import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
export const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;

export function safeTz(tz?: string) {
  if (!tz) return browserTz;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return browserTz;
  }
}

export function dayKey(date: Date | string, tz: string) {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function fmtTime(date: Date | string, tz: string, opts: Intl.DateTimeFormatOptions = {}) {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", ...opts }).format(d);
}

export function clockParts(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { hm: `${get("hour")}:${get("minute")}`, s: get("second"), period: get("dayPeriod") };
}

export function fmtLongDate(date: Date, tz: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", month: "long", day: "numeric" }).format(date);
}

function keyToUtc(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(key: string, n: number) {
  const d = keyToUtc(key);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekdayOf(key: string) {
  return keyToUtc(key).getUTCDay();
}

export function fmtKey(key: string, opts: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...opts }).format(keyToUtc(key));
}

export function diffDays(a: string, b: string) {
  return Math.round((keyToUtc(a).getTime() - keyToUtc(b).getTime()) / 86400000);
}

export function fmtCountdown(ms: number) {
  if (ms <= 0) return "now";
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** ISO -> <input type="datetime-local"> value in the household timezone */
export function toZonedInput(iso: string, tz: string) {
  return formatInTimeZone(new Date(iso), tz, "yyyy-MM-dd'T'HH:mm");
}

/** datetime-local value interpreted in the household timezone -> ISO */
export function fromZonedInput(value: string, tz: string) {
  return fromZonedTime(value, tz).toISOString();
}

export function relativeDue(due: string, today: string) {
  const n = diffDays(due, today);
  if (n < -1) return `${-n} days late`;
  if (n === -1) return "Due yesterday";
  if (n === 0) return "Due today";
  if (n === 1) return "Tomorrow";
  if (n < 7) return fmtKey(due, { weekday: "long" });
  return fmtKey(due, { month: "short", day: "numeric" });
}
