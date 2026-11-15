import { useSyncExternalStore } from "react";

/** Device-local audio capability layer. Speech today; recitation playback can plug in here later. */
export const speechSupported = typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";

let unlocked = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function unlockAudio() {
  if (!speechSupported) return false;
  // Must run inside a user gesture; a silent utterance primes the speech engine for this page session.
  const u = new SpeechSynthesisUtterance(" ");
  u.volume = 0;
  window.speechSynthesis.speak(u);
  unlocked = true;
  emit();
  return true;
}

export function lockAudio() {
  stopAudio();
  if (unlocked) {
    unlocked = false;
    emit();
  }
}

export function stopAudio() {
  if (speechSupported) window.speechSynthesis.cancel();
}

export function speak(text: string, opts: { volume?: number; lang?: string } = {}) {
  if (!speechSupported || !unlocked) return false;
  const u = new SpeechSynthesisUtterance(text);
  u.volume = Math.min(1, Math.max(0, opts.volume ?? 0.8));
  if (opts.lang) u.lang = opts.lang;
  window.speechSynthesis.speak(u);
  return true;
}

export function useAudioDevice() {
  const isUnlocked = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => unlocked,
    () => false,
  );
  return { supported: speechSupported, unlocked: isUnlocked };
}
