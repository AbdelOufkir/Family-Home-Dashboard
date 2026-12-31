import { NightDisplay, WallRoutine, useRoutine } from "@/components/wall-routine";
import { routineAt, routines, type Routine } from "@/lib/wall-routines";
import { WallDay, useWallStyle } from "@/components/daily-theme";
import { safeTz } from "@/lib/time";
import { dailyTheme } from "@/lib/daily-theme";
import { useNow, useSettingsQ } from "@/hooks/use-family";
import { AzanWallOverlay } from "@/components/azan-scene";
import { AnnouncementOverlay } from "@/components/announcement";
import { useEffect, useLayoutEffect, useState } from "react";
import { Link } from "wouter";
import { useAuth } from "@/lib/auth";
import { Maximize, Minimize, X } from "lucide-react";
import { PluginHost } from "@/plugins/plugin-host";
import { cn } from "@/lib/utils";
import { followWallTheme, resolveWallMode, type WallTheme } from "@/lib/wall-theme";
import { basePath } from "@/lib/base";

/** Reloads the page when the server reports a new revision (a deploy or a saved change). */
function useAutoReload(everyMs = 30_000) {
  useEffect(() => {
    let known: string | null = null;
    const check = async () => {
      try {
        const r = await fetch(`${basePath}/api/display/version`, { cache: "no-store" });
        if (!r.ok) return;
        const { revision } = (await r.json()) as { revision: string };
        if (known === null) known = revision;
        else if (revision !== known) window.location.reload();
      } catch {
        /* offline: keep showing what we have and try again */
      }
    };
    void check();
    const id = setInterval(check, everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
}

export default function Display() {
  const now = useNow(10000);
  const { data } = useSettingsQ();
  const tz = safeTz(data?.timezone);
  const day = dailyTheme(now, tz, data?.wallWeek);
  const [previewMode, setPreviewMode] = useState<Routine>();
  useEffect(() => {
    if (!previewMode) return;
    const timer = setTimeout(() => setPreviewMode(undefined), 5 * 60_000);
    return () => clearTimeout(timer);
  }, [previewMode]);
  const scheduled = data ? routineAt(now, tz, data.wallRoutines) : "standard";
  return (
    <WallDay.Provider value={day}>
      <WallRoutine.Provider value={{ mode: previewMode ?? scheduled, preview: !!previewMode }}>
        <WallDisplay saved={resolveWallMode(data?.wallMode)} setMode={setPreviewMode} />
      </WallRoutine.Provider>
    </WallDay.Provider>
  );
}

function WallDisplay({ saved, setMode }: { saved: WallTheme; setMode: (mode?: Routine) => void }) {
  const { mode, preview: previewing } = useRoutine();
  const wallStyle = useWallStyle();
  const { isSignedIn } = useAuth();
  useAutoReload();
  const [preview, setPreview] = useState<WallTheme>();
  const theme = resolveWallMode(saved, preview);
  useEffect(() => setPreview(undefined), [saved]);
  useLayoutEffect(() => followWallTheme(
    theme, window.matchMedia("(prefers-color-scheme: dark)"), document.documentElement,
  ), [theme]);

  const [fs, setFs] = useState(!!document.fullscreenElement);
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    const onFs = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    let t: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 4000);
    };
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("keydown", wake);
    window.addEventListener("touchstart", wake);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("keydown", wake);
      window.removeEventListener("touchstart", wake);
      clearTimeout(t);
    };
  }, []);

  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  const pill = "inline-flex items-center gap-2 rounded-full border border-border bg-card/90 px-4 py-2.5 text-sm font-semibold backdrop-blur hover:bg-muted";

  return (
    <div className={cn("wall-display min-h-[100dvh] p-6 lg:p-10", idle && "cursor-none")} style={wallStyle} data-routine={mode} data-testid="page-display">
      <div className={cn("fixed right-5 top-5 z-40 flex max-w-[calc(100vw-2.5rem)] flex-wrap justify-end gap-2 transition-opacity duration-500", idle ? "pointer-events-none opacity-0" : "opacity-100")}>
        {!isSignedIn && <span className={cn(pill, "pointer-events-none text-primary")} data-testid="badge-demo">View only</span>}
        <select aria-label="Preview daily mode for five minutes" className={pill} value={previewing ? mode : ""}
          onChange={e => setMode((e.target.value || undefined) as Routine | undefined)}>
          <option value="">Automatic</option>
          <option value="standard">Regular · 5 min</option>
          {routines.map(r => <option key={r.id} value={r.id}>{r.label} · 5 min</option>)}
        </select>
        <select aria-label="Wall display theme" data-testid="wall-theme" className={pill}
          value={preview ?? ""} onChange={e => setPreview((e.target.value || undefined) as WallTheme | undefined)}>
          <option value="">Household · {saved}</option>
          <option value="system">Preview system</option>
          <option value="light">Preview light</option>
          <option value="dark">Preview dark</option>
        </select>
        <button onClick={toggleFs} className={pill} data-testid="button-fullscreen">
          {fs ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
          {fs ? "Exit full screen" : "Full screen"}
        </button>
        <Link href={isSignedIn ? "/app" : "/"} className={pill} data-testid="link-exit-display">
          <X className="h-4 w-4" /> Exit
        </Link>
      </div>
      <AnnouncementOverlay />
      <AzanWallOverlay />
      {mode === "night" && <NightDisplay />}
      <PluginHost variant="display" readOnly />
    </div>
  );
}
