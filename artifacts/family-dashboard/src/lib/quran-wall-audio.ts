import { useEffect, useState } from "react";
import { azanIsBusy, onAzanStart } from "./azan";
import { adhkarIsPlaying, onAdhkarStart } from "./adhkar";

/** One wall audio element at a time. Adhan and adhkar immediately pause it;
 * resume from the same ayah only after the higher priority recording finishes. */
export function useQuranWallAudio({ enabled, url, repeats, volume, advance, fail, cycle }: {
  enabled: boolean; url?: string; repeats: number; volume: number;
  advance: () => void; fail: () => void; cycle: number;
}) {
  const [busy, setBusy] = useState(false);
  const [listens, setListens] = useState(0);
  useEffect(() => {
    if (!enabled) { setBusy(false); return; }
    const tick = () => setBusy(azanIsBusy() || adhkarIsPlaying());
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [enabled]);
  useEffect(() => {
    setListens(0);
    if (!enabled || busy || !url || azanIsBusy() || adhkarIsPlaying()) return;
    const audio = new Audio(url);
    audio.volume = Math.max(0, Math.min(1,volume));
    let cancelled = false, count = 0;
    let startup: ReturnType<typeof setTimeout> | undefined;
    const clearStartup = () => { if (startup !== undefined) clearTimeout(startup); };
    const stop = () => { cancelled = true; clearStartup(); audio.pause(); };
    const priority = () => { stop(); setBusy(true); };
    const offAzan = onAzanStart(priority);
    const offAdhkar = onAdhkarStart(priority);
    const error = () => { if (!cancelled) { stop(); fail(); } };
    const play = () => {
      if (cancelled || azanIsBusy() || adhkarIsPlaying()) return;
      clearStartup();
      startup = setTimeout(error, 20000);
      void audio.play().then(clearStartup).catch(error);
    };
    const ended = () => {
      if (cancelled) return;
      count++;
      setListens(count);
      if (count >= repeats) { stop(); advance(); }
      else { audio.currentTime = 0; play(); }
    };
    audio.addEventListener("ended",ended);
    audio.addEventListener("error",error);
    play();
    return () => {
      stop();
      offAzan(); offAdhkar();
      audio.removeEventListener("ended",ended);
      audio.removeEventListener("error",error);
      audio.removeAttribute("src");
      audio.load();
    };
  }, [enabled,busy,url,repeats,volume,advance,fail,cycle]);
  return { busy, listens };
}
