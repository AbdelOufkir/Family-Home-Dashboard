import { useEffect, useSyncExternalStore } from "react";
import { azanPriority } from "./playback-priority";
import { basePath } from "./base";
import { createAzanRunner, startRecording } from "./azan-player";
import { AZAN_GRACE_MS, dueAzan, type TimedPrayer } from "./azan-schedule";

/** Bundled fallback by Aaqib Azeez (CC0); preferred Madinah recording credited in public/audio/CREDITS.md. */
export const AZAN_SRC = `${basePath}/audio/azan.mp3`;
const PREFERRED_AZAN_SRC = `${basePath}/audio/madinah.ogg`;
const LAST_KEY = "sakina:azan:last";

interface AzanState {
  /** The browser will not start sound until someone taps the page (no kiosk autoplay flag). */
  blocked: boolean;
  /** The prayer whose Azan is playing, or "Test". */
  playing: string | null;
  /** Scheduled prayer time, not the possibly late audio start. */
  scheduledAt: string | null;
}
let state: AzanState = { blocked: false, playing: null, scheduledAt: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<AzanState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

let audio: HTMLAudioElement | null = null;
function element() {
  if (!audio) {
    audio = new Audio(PREFERRED_AZAN_SRC);
    audio.addEventListener("error", () => {
      if (!attempt) finishAzan(); // A failed primary may still fall back during startup.
    });
    audio.preload = "auto";
    audio.addEventListener("ended", finishAzan);
  }
  return audio;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Read outside React (the adhkar scheduler waits while the Azan plays or sound is blocked). */
export const azanState = () => state;

const startHandlers = new Set<() => void>();
/** Runs just before an Azan starts. Prefer azanPriority for resumable playback. */
export function onAzanStart(handler: () => void) {
  startHandlers.add(handler);
  return () => { startHandlers.delete(handler); };
}

const runScheduled = createAzanRunner();
let attempt: AbortController | undefined;
export const azanIsBusy = () => !!attempt || !!state.playing;

export async function playAzan(label: string, volume: number, deadline = Infinity, scheduledAt: string | null = null): Promise<boolean> {
  azanPriority.set(true);
  startHandlers.forEach((h) => h());
  attempt?.abort();
  const current = new AbortController();
  attempt = current;
  const a = element();
  a.muted = false;
  a.volume = clamp(volume);
  const result = await startRecording(a, [PREFERRED_AZAN_SRC, AZAN_SRC], current.signal, deadline);
  if (current.signal.aborted) return false;
  attempt = undefined;
  const started = result === "started";
  set({ playing: started ? label : null, scheduledAt: started ? scheduledAt : null, blocked: result === "blocked" });
  if (!started) azanPriority.set(false);
  return started;
}

function finishAzan() {
  set({ playing: null, scheduledAt: null });
  if (!attempt) azanPriority.set(false);
}

export function stopAzan() {
  attempt?.abort();
  attempt = undefined;
  if (audio) {
    audio.pause();
    audio.currentTime = 0;
  }
  finishAzan();
}

/** A tap on the page lets this tab play sound from then on; the Pi kiosk never needs it. */
export function unlockAzan() {
  if (attempt || state.playing) return;
  const a = element();
  a.muted = true;
  const current = new AbortController();
  attempt = current;
  void startRecording(a, [PREFERRED_AZAN_SRC, AZAN_SRC], current.signal).then((result) => {
    if (current.signal.aborted) return;
    attempt = undefined;
    a.pause();
    a.currentTime = 0;
    a.muted = false;
    set({ blocked: result !== "started" });
  });
}

/**
 * Whether this browser may start sound on its own. An AudioContext starts "running" only when
 * autoplay is allowed: on the Pi kiosk (--autoplay-policy=no-user-gesture-required) or after a tap.
 */
export function checkAutoplay() {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  try {
    const ctx = new Ctx();
    set({ blocked: ctx.state !== "running" });
    void ctx.close();
  } catch {
    /* no Web Audio: find out on the first play instead */
  }
}

export function useAzanState() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

function readLast() {
  try { return localStorage.getItem(LAST_KEY); } catch { return null; }
}
function writeLast(iso: string) {
  try { localStorage.setItem(LAST_KEY, iso); } catch { /* private mode: a reload may repeat it */ }
}

/** Plays the Azan when each chosen prayer time arrives, while this page is open. */
export function useAzan({ active, prayers, enabled, volume }: { active: boolean; prayers: readonly TimedPrayer[] | undefined; enabled: readonly string[]; volume: number }) {
  const enabledKey = enabled.join(",");
  useEffect(() => {
    if (!active) return;
    checkAutoplay();
    element(); // start loading the file so it plays on time
  }, [active]);

  useEffect(() => {
    if (!active || !prayers?.length) return;
    const list = enabledKey ? enabledKey.split(",") : [];
    const tick = () => {
      const due = dueAzan(prayers, list, Date.now(), readLast());
      // While sound is blocked, wait: a tap inside the grace window still gets this prayer's Azan.
      if (!due || state.blocked || attempt) return;
      const deadline = Date.parse(due.time) + AZAN_GRACE_MS;
      void runScheduled(due.time, () => playAzan(due.name, volume, deadline, due.time), writeLast);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [active, prayers, enabledKey, volume]);

  // Turning the module or the Azan off stops it mid-way.
  useEffect(() => () => { if (active) stopAzan(); }, [active]);
}
