import { useEffect, useRef } from "react";
import type { MediaSource } from "@/lib/adhkar-schedule";

/** The small part of YouTube's IFrame Player API that Sakina uses. */
interface YTPlayer {
  playVideo(): void;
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

const ENDED = 0, PLAYING = 1, CUED = 5;

/**
 * Plays an adhkar link. YouTube videos play in YouTube's own visible player (their terms do not
 * allow pulling the audio out); direct audio files play in an audio element.
 * `onDuration` reports the playable length in seconds, after any start offset in the link.
 */
export function AdhkarMedia({ source, autoplay, volume, onEnded, onPlaying, onDuration, onError, className }: {
  source: MediaSource;
  autoplay: boolean;
  volume: number;
  onEnded?: () => void;
  /** The recording itself started playing (after any YouTube ad). */
  onPlaying?: () => void;
  onDuration?: (seconds: number) => void;
  onError?: (message: string) => void;
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  // Latest callbacks without re-creating the player.
  const cb = useRef({ onEnded, onPlaying, onDuration, onError });
  cb.current = { onEnded, onPlaying, onDuration, onError };
  const vol = Math.round(Math.min(1, Math.max(0, volume)) * 100);
  const ytId = source.kind === "youtube" ? source.id : null;
  const ytStart = source.kind === "youtube" ? source.start : 0;

  useEffect(() => {
    if (!ytId || !host.current) return;
    let cancelled = false;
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
        playerVars: { autoplay: autoplay ? 1 : 0, start: ytStart, rel: 0, playsinline: 1, modestbranding: 1 },
        events: {
          onReady: (e) => { e.target.setVolume(vol); if (autoplay) e.target.playVideo(); report(e.target); },
          onStateChange: (e) => {
            if (e.data === PLAYING || e.data === CUED) report(e.target);
            if (e.data === PLAYING) cb.current.onPlaying?.();
            if (e.data === ENDED) cb.current.onEnded?.();
          },
          // 2: bad id, 5: player error, 100: removed or private, 101/150: the owner does not allow embedding.
          onError: (e) => cb.current.onError?.(e.data === 101 || e.data === 150 ? "The owner of this video does not allow it to play on other sites." : e.data === 100 ? "This video was removed or is private." : "This video could not be played."),
        },
      });
    }).catch((err: Error) => cb.current.onError?.(err.message));
    return () => {
      cancelled = true;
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

  if (source.kind === "youtube") return <div ref={host} className={className ?? "aspect-video w-full overflow-hidden rounded-xl bg-black"} />;
  return (
    <audio
      ref={audio}
      src={source.url}
      autoPlay={autoplay}
      controls={!autoplay}
      preload="metadata"
      className={autoplay ? "hidden" : "w-full"}
      onLoadedMetadata={(e) => {
        e.currentTarget.volume = vol / 100;
        const d = Math.round(e.currentTarget.duration);
        if (Number.isFinite(d) && d > 0) cb.current.onDuration?.(d);
      }}
      onEnded={() => cb.current.onEnded?.()}
      onPlaying={() => cb.current.onPlaying?.()}
      onError={() => cb.current.onError?.("This audio link could not be played. Use a direct link to an audio file.")}
    />
  );
}
