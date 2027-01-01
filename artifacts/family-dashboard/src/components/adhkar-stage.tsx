import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Moon, Square, Sunrise } from "lucide-react";
import type { AdhkarPlaying } from "@/lib/adhkar";
import { AdhkarMedia } from "./adhkar-media";
import { azanPriority } from "@/lib/playback-priority";
import { cn } from "@/lib/utils";

/** After this much actual playback (ads not counted), the adhkar take over the screen. */
export const EXPAND_AFTER_MS = 30_000;
const ANIM_MS = 800;
const EASE = "cubic-bezier(.2,.7,.2,1)";

type Phase = "inline" | "expanding" | "expanded" | "collapsing";
type Box = { top: number; left: number; width: number; height: number };

/** Where the player sits when it fills the screen: a large 16:9 frame, centered under the title. */
function stageBox(): Box {
  const vw = window.innerWidth, vh = window.innerHeight;
  const top = 230; // below the title and its line
  const width = Math.min(vw * 0.84, ((vh - top - 90) * 16) / 9);
  return { width, height: (width * 9) / 16, left: (vw - width) / 2, top };
}
const boxOf = (el: HTMLElement): Box => {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
};

/**
 * The adhkar player. It starts in its slot on the Adhkar card; after 30 seconds of playback it grows
 * to fill the screen over a calm backdrop, and when the recording ends it shrinks back into the card
 * before closing. The player is rendered once, at the top of the page, and only its position animates,
 * so the video never restarts (cards use blur and transforms, which would trap a fixed element).
 */
export function AdhkarStage({ playing, volume, subtitle, onStop }: {
  playing: AdhkarPlaying;
  volume: number;
  /** A line under the title, e.g. "Maghrib at 4:31 PM". */
  subtitle?: string;
  onStop: () => void;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("inline");
  const [box, setBox] = useState<Box | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishing = useRef(false);
  const remaining = useRef(EXPAND_AFTER_MS);
  const playingSince = useRef<number | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  // Follow the card slot while inline, so the player stays on it if the layout shifts.
  useLayoutEffect(() => {
    if (phase !== "inline") return;
    let raf = 0;
    const follow = () => {
      if (slot.current) {
        const b = boxOf(slot.current);
        setBox((old) => (old && old.top === b.top && old.left === b.left && old.width === b.width && old.height === b.height ? old : b));
      }
      raf = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  // Keep the full-screen frame right if the window changes size.
  useEffect(() => {
    if (phase !== "expanded") return;
    const onResize = () => setBox(stageBox());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [phase]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const expand = () => {
    if (phaseRef.current !== "inline" || finishing.current) return;
    setPhase("expanding");
    // Next frame: animate from the card slot to the full-screen frame.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      setBox(stageBox());
      timer.current = setTimeout(() => setPhase("expanded"), ANIM_MS);
    }));
  };

  /** Shrink back into the card, then close. Used when the recording ends and for Stop. */
  const finish = () => {
    if (finishing.current) return;
    finishing.current = true;
    playingSince.current = null;
    if (timer.current) clearTimeout(timer.current);
    if (phaseRef.current === "inline" || !slot.current) return onStop();
    setPhase("collapsing");
    setBox(boxOf(slot.current));
    timer.current = setTimeout(onStop, ANIM_MS);
  };

  const onPaused = () => {
    if (playingSince.current === null) return;
    remaining.current = Math.max(0, remaining.current - (Date.now() - playingSince.current));
    playingSince.current = null;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const onPlaying = () => {
    if (azanPriority.get() || timer.current || phaseRef.current !== "inline" || finishing.current) return;
    playingSince.current = Date.now();
    timer.current = setTimeout(() => {
      timer.current = null;
      playingSince.current = null;
      remaining.current = 0;
      if (!azanPriority.get()) expand();
    }, remaining.current);
  };

  const big = phase === "expanding" || phase === "expanded";
  const Icon = playing.kind === "morning" ? Sunrise : Moon;
  const title = playing.title ?? (playing.kind === "morning" ? "Morning adhkar" : "Evening adhkar");
  const animate = phase !== "inline";
  const style: CSSProperties = box
    ? { position: "fixed", ...box, transition: animate ? `top ${ANIM_MS}ms ${EASE}, left ${ANIM_MS}ms ${EASE}, width ${ANIM_MS}ms ${EASE}, height ${ANIM_MS}ms ${EASE}, border-radius ${ANIM_MS}ms ${EASE}` : "none" }
    : { position: "fixed", visibility: "hidden" };

  return (
    <>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-primary/10 p-4 text-primary" data-testid="adhkar-playing">
        <div className="space-y-3">
          <span className="flex items-center gap-3 text-xl font-semibold">
            <Icon className="h-5 w-5" /> {title}
          </span>
          <StopButton onClick={finish} testId="button-stop-adhkar" />
        </div>
        {/* The player is drawn over this slot (see below). YouTube asks for a visible player of at least 200x200. */}
        <div ref={slot} className="h-[200px] w-[356px] max-w-full rounded-xl" aria-hidden />
      </div>

      {createPortal(
        <>
          <div
            className={cn("fixed inset-0 z-50 overflow-hidden bg-background transition-opacity ease-out", big ? "opacity-100" : "pointer-events-none opacity-0")}
            style={{ transitionDuration: `${ANIM_MS}ms` }}
            data-testid="adhkar-fullscreen"
            data-open={big || undefined}
            aria-hidden={!big}
          >
            {/* Soft light behind the player. */}
            <div className="pointer-events-none absolute -left-1/4 -top-1/3 h-[80vh] w-[80vh] rounded-full bg-primary/15 blur-3xl breathe" />
            <div className="pointer-events-none absolute -bottom-1/3 -right-1/4 h-[70vh] w-[70vh] rounded-full bg-primary/10 blur-3xl breathe" style={{ animationDelay: "1.4s" }} />
            <header className={cn("absolute inset-x-0 top-10 flex flex-col items-center gap-2 text-center transition-all duration-700", big ? "translate-y-0 opacity-100 delay-300" : "-translate-y-4 opacity-0")}>
              <span className="flex items-center gap-3 text-primary"><Icon className="h-7 w-7" /><span className="eyebrow text-primary">Remembrance</span></span>
              <h2 className="font-display text-6xl">{title}</h2>
              {subtitle && <p className="text-lg text-muted-foreground">{subtitle}</p>}
            </header>
            <div className={cn("absolute bottom-8 right-10 transition-opacity duration-700", big ? "opacity-100 delay-500" : "opacity-0")}>
              <StopButton onClick={finish} testId="button-stop-adhkar-fullscreen" />
            </div>
          </div>

          <div
            className={cn("overflow-hidden bg-black shadow-2xl", big ? "rounded-3xl ring-1 ring-primary/30" : "rounded-xl", phase === "inline" ? "z-30" : "z-[60]")}
            style={style}
            data-testid="adhkar-stage"
          >
            {playing.source.kind === "audio" && <AudioVisual title={title} Icon={Icon} big={big} />}
            <AdhkarMedia source={playing.source} autoplay volume={volume} onPlaying={onPlaying} onPaused={onPaused} onEnded={finish} onError={onStop} className="h-full w-full" />
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

function StopButton({ onClick, testId }: { onClick: () => void; testId: string }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-background/40 px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/10" data-testid={testId}>
      <Square className="h-3.5 w-3.5 fill-current" /> Stop
    </button>
  );
}

/** A direct audio link has no picture: show slow, breathing rings instead. */
function AudioVisual({ title, Icon, big }: { title: string; Icon: typeof Moon; big: boolean }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary/25 via-background to-background">
      {[0, 1, 2].map((i) => (
        <span key={i} className="absolute rounded-full border border-primary/40 breathe"
          style={{ height: `${36 + i * 26}%`, aspectRatio: "1", animationDelay: `${i * 0.9}s`, animationDuration: "5s" }} />
      ))}
      <div className="relative flex flex-col items-center gap-2 text-primary">
        <Icon className={big ? "h-16 w-16" : "h-8 w-8"} />
        {!big && <span className="text-xs font-semibold">{title}</span>}
      </div>
    </div>
  );
}
