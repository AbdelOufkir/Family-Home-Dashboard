import { useEffect, useState } from "react";
import { adhkarIsPlaying, subscribeAdhkar } from "./adhkar";
import { azanPriority } from "./playback-priority";

/** One wall audio element at a time. Keep the current ayah and repeat count
 * intact across Adhan/adhkar interruptions. */
export function useQuranWallAudio({ enabled, url, repeats, volume, advance, fail, cycle }: {
  enabled: boolean; url?: string; repeats: number; volume: number;
  advance: () => void; fail: () => void; cycle: number;
}) {
  const [busy, setBusy] = useState(false);
  const [listens, setListens] = useState(0);
  useEffect(() => {
    setListens(0);
    if (!enabled || !url) { setBusy(false); return; }
    const audio = new Audio(url);
    audio.volume = Math.max(0, Math.min(1,volume));
    let cancelled = false, count = 0, generation = 0;
    let interrupted = false;
    let startup: ReturnType<typeof setTimeout> | undefined;
    const clearStartup = () => { clearTimeout(startup); };
    const pause = () => { ++generation; clearStartup(); audio.pause(); };
    const stop = () => { cancelled = true; pause(); };
    const error = () => { if (!cancelled && !interrupted) { stop(); fail(); } };
    const play = () => {
      if (cancelled || interrupted) return;
      const request = ++generation;
      clearStartup();
      startup = setTimeout(error, 20000);
      void audio.play().then(() => {
        if (request === generation) clearStartup();
      }).catch(() => { if (request === generation) error(); });
    };
    const sync = () => {
      const next = azanPriority.get() || adhkarIsPlaying();
      setBusy(next);
      if (next === interrupted) return;
      interrupted = next;
      if (next) pause();
      else play();
    };
    const offAzan = azanPriority.subscribe(sync);
    const offAdhkar = subscribeAdhkar(sync);
    const ended = () => {
      if (cancelled) return;
      count++;
      setListens(count);
      if (count >= repeats) { stop(); advance(); }
      else { audio.currentTime = 0; play(); }
    };
    audio.addEventListener("ended",ended);
    audio.addEventListener("error",error);
    sync();
    if (!interrupted) play();
    return () => {
      stop();
      offAzan(); offAdhkar();
      audio.removeEventListener("ended",ended);
      audio.removeEventListener("error",error);
      audio.removeAttribute("src");
      audio.load();
    };
  }, [enabled,url,repeats,volume,advance,fail,cycle]);
  return { busy, listens };
}
