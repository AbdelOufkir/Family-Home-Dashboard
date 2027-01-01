import { useEffect, useSyncExternalStore } from "react";
import { adhkarPlans, customAdhkarPlans, dueAdhkar, parseMediaUrl, type AdhkarKind, type MediaSource, type CustomAdhkar } from "./adhkar-schedule";
import { azanState, azanIsBusy, checkAutoplay } from "./azan";

export interface AdhkarPlaying { kind: AdhkarKind; source: MediaSource; title?: string }

let playing: AdhkarPlaying | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const startHandlers = new Set<() => void>();
export const adhkarIsPlaying = () => !!playing;
export function onAdhkarStart(handler: () => void) {
  startHandlers.add(handler);
  return () => { startHandlers.delete(handler); };
}

/** The display renders the player for whatever is set here (see AdhkarBar). */
export function startAdhkar(kind: AdhkarKind, source: MediaSource, title?: string) {
  startHandlers.forEach(handler => handler());
  playing = { kind, source, title };
  emit();
}
export function stopAdhkar() {
  if (!playing) return;
  playing = null;
  emit();
}
// Adhan pauses the mounted player; only an explicit stop or completion clears the session.
export function subscribeAdhkar(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useAdhkarPlaying() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => playing,
    () => playing,
  );
}

const PLAYED_KEY = "sakina:adhkar:played";
function readPlayed(): string[] {
  try { return JSON.parse(localStorage.getItem(PLAYED_KEY) ?? "[]") as string[]; } catch { return []; }
}
function markPlayed(key: string) {
  try { localStorage.setItem(PLAYED_KEY, JSON.stringify([...readPlayed(), key].slice(-100))); } catch { /* private mode */ }
}

export interface AdhkarSettings { morningUrl: string; eveningUrl: string; eveningSeconds: number; custom: CustomAdhkar[]; tz: string }

/** Starts the morning adhkar at sunrise and the evening adhkar so they end just before Maghrib. */
export function useAdhkar({ active, sunrise, maghrib, settings }: { active: boolean; sunrise?: string; maghrib?: string; settings: AdhkarSettings }) {
  const { morningUrl, eveningUrl, eveningSeconds, tz } = settings;
  const customJson = JSON.stringify(settings.custom);
  useEffect(() => {
    if (!active) return;
    const custom = JSON.parse(customJson) as CustomAdhkar[];
    const sources: Partial<Record<AdhkarKind, MediaSource>> = {};
    const m = morningUrl ? parseMediaUrl(morningUrl) : null;
    const e = eveningUrl ? parseMediaUrl(eveningUrl) : null;
    if (m) sources.morning = m;
    if (e) sources.evening = e;
    const enabled = Object.keys(sources) as AdhkarKind[];
    if (custom.length) enabled.push("custom");
    if (!enabled.length) return;
    checkAutoplay();
    const plans = adhkarPlans(sunrise ?? "", maghrib ?? "", eveningSeconds);
    const tick = () => {
      const azan = azanState();
      // Wait while sound is blocked (a tap inside the grace window still starts it) or the Azan plays.
      if (playing || azan.blocked || azanIsBusy()) return;
      const now = Date.now();
      const customPlans = customAdhkarPlans(custom, now, tz);
      const due = dueAdhkar([...plans, ...customPlans].sort((a,b) => a.startAt - b.startAt), enabled, now, readPlayed());
      if (!due) return;
      markPlayed(due.key);
      const recording = customPlans.find(p => p.key === due.key);
      if (recording) startAdhkar("custom", recording.source, recording.title);
      else if (sources[due.kind]) startAdhkar(due.kind, sources[due.kind]!);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [active, sunrise, maghrib, morningUrl, eveningUrl, eveningSeconds, customJson, tz]);

  useEffect(() => () => { if (active) stopAdhkar(); }, [active]);
}
