import { useEffect, useRef } from "react";
import { azanPriority, interruptiblePlayback } from "@/lib/playback-priority";
import type { MediaSource } from "@/lib/adhkar-schedule";

/** The small part of YouTube's IFrame Player API that Sakina uses. */
interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  getPlayerState(): number;
  setVolume(v: number): void;
  getDuration(): number;
  destroy(): void;
}
interface YTNamespace {
  Player: new (el: HTMLElement, opts: {
    videoId: string;
    width?: string; height?: string;
    playerVars?: Record<string, string | number>;
    events?: { onReady?: (e: { target: YTPlayer }) => void; onStateChange?: (e: { data: number; target: YTPlayer }) => void; onError?: (e: { data: number }) => void };
  }) => YTPlayer;
}
declare global {
  interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void }
}

let api: Promise<YTNamespace> | null = null;
/** Loads YouTube's player script once per page. */
function loadYouTube(): Promise<YTNamespace> {
  api ??= new Promise<YTNamespace>((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { previous?.(); resolve(window.YT!); };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => { api = null; reject(new Error("YouTube could not be reached.")); };
    document.head.appendChild(s);
  });
  return api;
}

const ENDED = 0, PLAYING = 1, PAUSED = 2, BUFFERING = 3, CUED = 5;

/**
 * Plays an adhkar link. YouTube videos play in YouTube's own visible player (their terms do not
 * allow pulling the audio out); direct audio files play in an audio element.
 * `onDuration` reports the playable length in seconds, after any start offset in the link.
 */
export function AdhkarMedia({ source, autoplay, volume, onEnded, onPlaying, onPaused, onDuration, onError, className }: {
  source: MediaSource;
  autoplay: boolean;
  volume: number;
  onEnded?: () => void;
  /** The recording itself started playing (after any YouTube ad). */
  onPlaying?: () => void;
  onPaused?: () => void;
  onDuration?: (seconds: number) => void;
  onError?: (message: string) => void;
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  // Latest callbacks without re-creating the player.
  const cb = useRef({ onEnded, onPlaying, onPaused, onDuration, onError });
  cb.current = { onEnded, onPlaying, onPaused, onDuration, onError };
  const vol = Math.round(Math.min(1, Math.max(0, volume)) * 100);
  const ytId = source.kind === "youtube" ? source.id : null;
  const ytStart = source.kind === "youtube" ? source.start : 0;

  useEffect(() => {
    if (!ytId || !host.current) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    let starting = false;
    const mount = document.createElement("div");
    host.current.replaceChildren(mount);
    const report = (p: YTPlayer) => {
      const d = Math.round(p.getDuration() - ytStart);
      if (d > 0) cb.current.onDuration?.(d);
    };
    loadYouTube().then((YT) => {
      if (cancelled) return;
      player.current = new YT.Player(mount, {
        videoId: ytId, width: "100%", height: "100%",
        playerVars: { autoplay: 0, start: ytStart, rel: 0, playsinline: 1, modestbranding: 1 },
        events: {
          onReady: (e) => {
            if (cancelled) return;
            e.target.setVolume(vol);
            if (autoplay) {
              starting = true;
              const play = () => { starting = true; e.target.playVideo(); };
              unsubscribe = interruptiblePlayback(azanPriority, {
                isPlaying: () => starting || [PLAYING, BUFFERING].includes(e.target.getPlayerState()),
                pause: () => { starting = false; e.target.pauseVideo(); cb.current.onPaused?.(); },
                resume: play,
              });
              if (!azanPriority.get()) play();
            }
            report(e.target);
          },
          onStateChange: (e) => {
            if (e.data === PLAYING || e.data === CUED) report(e.target);
            if (e.data === PLAYING) {
              starting = false;
              if (autoplay && azanPriority.get()) e.target.pauseVideo();
              else cb.current.onPlaying?.();
            }
            if (e.data === PAUSED || e.data === BUFFERING) cb.current.onPaused?.();
            if (e.data === ENDED) cb.current.onEnded?.();
          },
          // 2: bad id, 5: player error, 100: removed or private, 101/150: the owner does not allow embedding.
          onError: (e) => cb.current.onError?.(e.data === 101 || e.data === 150 ? "The owner of this video does not allow it to play on other sites." : e.data === 100 ? "This video was removed or is private." : "This video could not be played."),
        },
      });
    }).catch((err: Error) => cb.current.onError?.(err.message));
    return () => {
      cancelled = true;
      unsubscribe?.();
      player.current?.destroy();
      player.current = null;
    };
    // The volume is applied separately below, so a change does not restart the video.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ytId, ytStart, autoplay]);

  useEffect(() => {
    try { player.current?.setVolume(vol); } catch { /* not ready yet: onReady sets it */ }
    if (audio.current) audio.current.volume = vol / 100;
  }, [vol]);

  const audioUrl = source.kind === "audio" ? source.url : null;
  useEffect(() => {
    const element = audio.current;
    if (!audioUrl || !autoplay || !element) return;
    let starting = true;
    let generation = 0;
    const play = () => {
      starting = true;
      const request = ++generation;
      void element.play().then(() => { if (request === generation) starting = false; }).catch(() => {
        if (request === generation) starting = false;
      });
    };
    const unsubscribe = interruptiblePlayback(azanPriority, {
      isPlaying: () => starting || (!element.paused && !element.ended),
      pause: () => { ++generation; starting = false; element.pause(); cb.current.onPaused?.(); },
      resume: play,
    });
    if (!azanPriority.get()) play();
    return () => { unsubscribe(); ++generation; element.pause(); };
  }, [audioUrl, autoplay]);

  if (source.kind === "youtube") return <div ref={host} className={className ?? "aspect-video w-full overflow-hidden rounded-xl bg-black"} />;
  return (
    <audio
      ref={audio}
      src={source.url}
      controls={!autoplay}
      preload="metadata"
      className={autoplay ? "hidden" : "w-full"}
      onLoadedMetadata={(e) => {
        e.currentTarget.volume = vol / 100;
        const d = Math.round(e.currentTarget.duration);
        if (Number.isFinite(d) && d > 0) cb.current.onDuration?.(d);
      }}
      onEnded={() => cb.current.onEnded?.()}
      onPlaying={(e) => {
        if (autoplay && azanPriority.get()) e.currentTarget.pause();
        else cb.current.onPlaying?.();
      }}
      onPause={() => cb.current.onPaused?.()}
      onWaiting={() => cb.current.onPaused?.()}
      onError={() => cb.current.onError?.("This audio link could not be played. Use a direct link to an audio file.")}
    />
  );
}
