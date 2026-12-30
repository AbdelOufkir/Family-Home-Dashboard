import { useSyncExternalStore } from "react";
import { generateSpeech } from "./neural-speech";
import { neuralModel, type SpeechPreferences } from "./speech-preferences";
import { SpeechQueue, awaitBrowserSpeech } from "./speech-queue";

/** Device-local audio capability layer. Speech today; recitation playback can plug in here later. */
export const speechSupported = typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";

let unlocked = false;
const queue = new SpeechQueue();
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
  queue.stop();
  if (speechSupported) window.speechSynthesis.cancel();
}

type SpeechOptions = { volume?: number; lang?: string; preferences?: SpeechPreferences };

function browserSpeak(text: string, opts: SpeechOptions, signal: AbortSignal) {
  const u = new SpeechSynthesisUtterance(text);
  u.volume = Math.min(1, Math.max(0, opts.volume ?? 0.8));
  if (opts.lang) u.lang = opts.lang;
  return awaitBrowserSpeech(window.speechSynthesis, u, signal);
}

async function playNeural(wav: Blob, volume: number, signal: AbortSignal) {
  if (signal.aborted) return;
  const url = URL.createObjectURL(wav);
  const player = new Audio(url);
  player.volume = Math.min(1, Math.max(0, volume));
  try {
    await new Promise<void>((resolve, reject) => {
      const finish = () => { player.pause(); signal.removeEventListener("abort", finish); resolve(); };
      player.onended = finish;
      player.onerror = () => { signal.removeEventListener("abort", finish); reject(new Error("Audio failed")); };
      signal.addEventListener("abort", finish, { once: true });
      void player.play().catch(error => { signal.removeEventListener("abort", finish); reject(error); });
    });
  } finally { player.pause(); URL.revokeObjectURL(url); }
}

export function speak(text: string, opts: SpeechOptions = {}) {
  if (!speechSupported || !unlocked) return false;
  const preferences = opts.preferences ?? {};
  const neural = neuralModel(preferences, text, opts.lang)
    ? async (signal: AbortSignal) => {
      const wav = await generateSpeech(text, preferences, { signal, language: opts.lang });
      if (!signal.aborted) await playNeural(wav, opts.volume ?? 0.8, signal);
    }
    : undefined;
  void queue.enqueue(signal => browserSpeak(text, opts, signal), neural);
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
