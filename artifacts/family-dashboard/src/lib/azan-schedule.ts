/** When the Azan is due. Kept free of browser APIs so it can be tested on its own. */

export interface TimedPrayer { name: string; time: string }

/**
 * A prayer this late (the page loaded, reloaded after a deploy, or the screen woke up late)
 * still gets its Azan. Later than that it is skipped, so the Azan never plays well after the time.
 */
export const AZAN_GRACE_MS = 3 * 60_000;

/**
 * The prayer whose Azan should start now, or null.
 * `lastPlayed` is the time (ISO) of the last prayer this device already played, so a reload
 * inside the grace window does not play it again.
 */
export function dueAzan(prayers: readonly TimedPrayer[], enabled: readonly string[], now: number, lastPlayed: string | null): TimedPrayer | null {
  const last = lastPlayed ? Date.parse(lastPlayed) : Number.NEGATIVE_INFINITY;
  let due: TimedPrayer | null = null;
  for (const p of prayers) {
    if (!enabled.includes(p.name)) continue;
    const t = Date.parse(p.time);
    if (!Number.isFinite(t) || t <= last || now < t || now - t > AZAN_GRACE_MS) continue;
    // If two were somehow due at once, play the most recent one.
    if (!due || t > Date.parse(due.time)) due = p;
  }
  return due;
}
