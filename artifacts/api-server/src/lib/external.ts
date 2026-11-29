import { lookup } from "node:dns/promises";
import net from "node:net";
import { inputError } from "./plugins";

/** True for loopback, private, link-local, CGNAT, multicast and other non-public addresses. */
export function isPrivateAddress(address: string): boolean {
  if (net.isIPv6(address)) {
    const a = address.toLowerCase();
    const mapped = a.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]!);
    return a === "::" || a === "::1" || a.startsWith("fc") || a.startsWith("fd") ||
      /^fe[89ab]/.test(a) || a.startsWith("ff");
  }
  const p = address.split(".").map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p as [number, number, number, number];
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
    (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
}

/** Only public http(s) hosts may be fetched on behalf of a household's configuration. */
export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try { url = new URL(raw); } catch { throw inputError("That web address is not valid."); }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw inputError("Only http and https addresses are supported.");
  if (url.username || url.password) throw inputError("Web addresses cannot contain a username or password.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  try {
    addresses = net.isIP(host) ? [host] : (await lookup(host, { all: true })).map(a => a.address);
  } catch { throw inputError("That web address could not be found. Check the spelling."); }
  if (!addresses.length || addresses.some(isPrivateAddress)) {
    throw inputError("That address points to a private network and cannot be used.");
  }
  return url;
}

export interface FetchOptions { timeoutMs?: number; maxBytes?: number; accept?: string; userAgent?: string }

/** Fetches public text with a timeout, a size cap and revalidation on every redirect hop. */
export async function fetchPublicText(raw: string, opts: FetchOptions = {}): Promise<string> {
  const { timeoutMs = 10_000, maxBytes = 2_000_000, accept = "*/*", userAgent = "Mozilla/5.0 (Sakina family dashboard)" } = opts;
  let url = await assertPublicUrl(raw);
  for (let hop = 0; hop <= 3; hop++) {
    const res = await fetch(url, {
      redirect: "manual", signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: accept, "User-Agent": userAgent },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = await assertPublicUrl(new URL(res.headers.get("location")!, url).toString());
      continue;
    }
    if (!res.ok) throw new Error(`Upstream responded ${res.status}`);
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > maxBytes) throw new Error("Upstream response too large");
    const chunks: Uint8Array[] = [];
    let total = 0;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      total += chunk.length;
      if (total > maxBytes) throw new Error("Upstream response too large");
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
  }
  throw new Error("Too many redirects");
}

interface Entry<T> { at: number; value: T }
const store = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

/**
 * Caches an upstream lookup. Concurrent callers share one request, and when the
 * upstream fails a previous answer up to `staleMs` old is served instead of an error.
 */
export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>, staleMs = 60 * 60_000): Promise<T> {
  const hit = store.get(key) as Entry<T> | undefined;
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) return pending;
  const run = load().then(value => { store.set(key, { at: Date.now(), value }); return value; })
    .catch(err => {
      if (hit && Date.now() - hit.at < staleMs) return hit.value;
      throw err;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, run);
  return run;
}
export const clearCache = () => { store.clear(); inflight.clear(); };
