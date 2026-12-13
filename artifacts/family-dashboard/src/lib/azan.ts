import { useEffect, useSyncExternalStore } from "react";
import { basePath } from "./base";
import { dueAzan, type TimedPrayer } from "./azan-schedule";

/** Bundled fallback by Aaqib Azeez (CC0); preferred Madinah recording credited in public/audio/CREDITS.md. */
export const AZAN_SRC = `${basePath}/audio/azan.mp3`;
const PREFERRED_AZAN_SRC = "https://upload.wikimedia.org/wikipedia/commons/7/7c/33937_ejaz215_call-to-prayer-from-the-prophet-s-mo.ogg";
const LAST_KEY = "sakina:azan:last";

interface AzanState {
  /** The browser will not start sound until someone taps the page (no kiosk autoplay flag). */
  blocked: boolean;
  /** The prayer whose Azan is playing, or "Test". */
  playing: string | null;
}
let state: AzanState = { blocked: false, playing: null };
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
      if (audio && audio.getAttribute("src") === PREFERRED_AZAN_SRC) audio.src = AZAN_SRC;
      else set({ playing: null });
    });
    audio.preload = "auto";
    audio.addEventListener("ended", () => set({ playing: null }));
  }
  return audio;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Read outside React (the adhkar scheduler waits while the Azan plays or sound is blocked). */
export const azanState = () => state;

const startHandlers = new Set<() => void>();
/** Runs just before an Azan starts, so anything else playing (adhkar) can stop for it. */
export function onAzanStart(handler: () => void) {
  startHandlers.add(handler);
  return () => { startHandlers.delete(handler); };
}

export async function playAzan(label: string, volume: number): Promise<boolean> {
  startHandlers.forEach((h) => h());
  const a = element();
  a.muted = false;
  a.volume = clamp(volume);
  a.currentTime = 0;
  try {
    await a.play();
    set({ playing: label, blocked: false });
    return true;
  } catch (err) {
    if ((err as DOMException)?.name !== "NotAllowedError" && a.getAttribute("src") !== AZAN_SRC) {
      a.src = AZAN_SRC;
      try {
        await a.play();
        set({ playing: label, blocked: false });
        return true;
      } catch (fallbackError) { err = fallbackError; }
    } else if ((err as DOMException)?.name === "AbortError" && a.getAttribute("src") === AZAN_SRC) {
      try {
        await a.play();
        set({ playing: label, blocked: false });
        return true;
      } catch (fallbackError) { err = fallbackError; }
    }
    set({ playing: null, blocked: (err as DOMException)?.name === "NotAllowedError" || state.blocked });
    return false;
  }
}

export function stopAzan() {
  if (audio) {
    audio.pause();
    audio.currentTime = 0;
  }
  set({ playing: null });
}

/** A tap on the page lets this tab play sound from then on; the Pi kiosk never needs it. */
export function unlockAzan() {
  const a = element();
  a.muted = true;
  void a.play().then(() => {
    a.pause();
    a.currentTime = 0;
    a.muted = false;
    set({ blocked: false });
  }).catch(() => undefined);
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
      if (!due || state.blocked) return;
      writeLast(due.time);
      void playAzan(due.name, volume);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [active, prayers, enabledKey, volume]);

  // Turning the module or the Azan off stops it mid-way.
  useEffect(() => () => { if (active) stopAzan(); }, [active]);
}
