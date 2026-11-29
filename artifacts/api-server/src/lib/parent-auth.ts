import { createHmac, timingSafeEqual } from "node:crypto";
import type { Request } from "express";

/** The single household on this device. Every row is scoped to it. */
export const HOUSEHOLD_ID = "home";
export const COOKIE = "sakina_parent";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export const pinConfigured = () => Boolean(process.env.PARENT_PIN);
const secret = () => process.env.SESSION_SECRET ?? process.env.PARENT_PIN ?? "sakina-dev";
const sign = (value: string) => createHmac("sha256", secret()).update(`sakina:parent:v1:${value}`).digest("base64url");
const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export const pinMatches = (candidate: unknown) =>
  typeof candidate === "string" && pinConfigured() && same(
    createHmac("sha256", "pin").update(candidate).digest("hex"),
    createHmac("sha256", "pin").update(process.env.PARENT_PIN!).digest("hex"),
  );

export function sessionCookie() {
  const expires = Date.now() + MAX_AGE_SECONDS * 1000;
  const body = `${expires}`;
  const value = `${body}.${sign(body)}`;
  return `${COOKIE}=${value}; Path=/; Max-Age=${MAX_AGE_SECONDS}; HttpOnly; SameSite=Lax`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`;

function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

/** With no PARENT_PIN configured the device is open to everyone on the network. */
export function isParent(req: Request): boolean {
  if (!pinConfigured()) return true;
  const value = readCookie(req, COOKIE);
  if (!value) return false;
  const [expires, mac] = value.split(".");
  if (!expires || !mac || Number(expires) < Date.now()) return false;
  return same(mac, sign(expires));
}

// Slow down PIN guessing: 5 failures per client per 15 minutes.
const failures = new Map<string, { count: number; first: number }>();
export function loginAllowed(ip: string): boolean {
  const f = failures.get(ip);
  if (!f) return true;
  if (Date.now() - f.first > 15 * 60_000) { failures.delete(ip); return true; }
  return f.count < 5;
}
export function recordFailure(ip: string) {
  const f = failures.get(ip);
  if (!f || Date.now() - f.first > 15 * 60_000) failures.set(ip, { count: 1, first: Date.now() });
  else f.count += 1;
}
export const recordSuccess = (ip: string) => void failures.delete(ip);
