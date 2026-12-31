import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Square, X } from "lucide-react";
import { useActivePlugins } from "@/hooks/use-plugins";
import { useTz } from "@/hooks/use-family";
import { stopAzan, useAzanState } from "@/lib/azan";
import { AZAN_SCENES, azanScenePrayer, type AzanPrayer } from "@/lib/azan-scene";
import { fmtTime } from "@/lib/time";
import "./azan-scene.css";

/** A silent visual layer; the Azan player remains the only source of sound. */
export function AzanScene({ prayer, time, preview = false, onClose }: {
  prayer: AzanPrayer; time?: string; preview?: boolean; onClose: () => void;
}) {
  const scene = AZAN_SCENES[prayer];
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!preview) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => previous?.focus();
  }, [preview]);
  useEffect(() => {
    if (!preview) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [preview, onClose]);

  return createPortal(
    <section className="azan-scene" data-prayer={prayer.toLowerCase()} data-testid="azan-scene"
      role={preview ? "dialog" : "region"} aria-label={preview ? `${prayer} animation preview` : `Azan · ${prayer}`}>
      <div className="azan-scene__sky" aria-hidden="true">
        <div className="azan-scene__glow" />
        <div className="azan-scene__stars" />
        <div className="azan-scene__orb" />
        <div className="azan-scene__clouds" />
        <div className="azan-scene__ridge azan-scene__ridge--far" />
        <div className="azan-scene__ridge azan-scene__ridge--near" />
        <div className="azan-scene__shade" />
      </div>
      <div className="azan-scene__text">
        <div className="azan-scene__kicker">{preview ? "Animation preview · silent" : "حان وقت الصلاة · Time for prayer"}</div>
        <div className="azan-scene__arabic" lang="ar" dir="rtl">{scene.arabic}</div>
        <h1 className="azan-scene__name">{prayer}{time && <span> · {time}</span>}</h1>
        <p className="azan-scene__subtitle">{scene.subtitle}</p>
      </div>
      <button ref={closeRef} className="azan-scene__close" type="button" onClick={onClose} data-testid={preview ? "close-azan-preview" : "stop-fullscreen-azan"}>
        {preview ? <X aria-hidden="true" size={18} /> : <Square aria-hidden="true" size={16} fill="currentColor" />}
        {preview ? "Close preview" : "Stop Azan"}
      </button>
    </section>,
    document.fullscreenElement && document.fullscreenElement !== document.documentElement
      ? document.fullscreenElement : document.body,
  );
}

/** Outside the adaptive layout so a hidden/compacted prayer card cannot hide the scene. */
export function AzanWallOverlay() {
  const { active } = useActivePlugins();
  const tz = useTz();
  const { playing, scheduledAt } = useAzanState();
  const config = active.find(p => p.id === "prayer-times")?.config;
  const prayer = azanScenePrayer(playing, !!config && (config.azan ?? true) && (config.azanVisual ?? true));
  if (!prayer) return null;
  return <AzanScene key={prayer} prayer={prayer} time={scheduledAt ? fmtTime(scheduledAt, tz) : undefined} onClose={stopAzan} />;
}
