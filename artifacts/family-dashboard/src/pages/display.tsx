import { WallDay, useWallStyle } from "@/components/daily-theme";
import { dailyTheme } from "@/lib/daily-theme";
import { useNow, useTz } from "@/hooks/use-family";
import { AnnouncementOverlay } from "@/components/announcement";
import { useEffect, useLayoutEffect, useState } from "react";
import { Link } from "wouter";
import { useAuth } from "@/lib/auth";
import { Maximize, Minimize, X } from "lucide-react";
import { PluginHost } from "@/plugins/plugin-host";
import { cn } from "@/lib/utils";
import { followWallTheme, readWallTheme, wallThemeKey, type WallTheme } from "@/lib/wall-theme";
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
  const tz = useTz();
  return <WallDay.Provider value={dailyTheme(now, tz)}><WallDisplay /></WallDay.Provider>;
}

function WallDisplay() {
  const wallStyle = useWallStyle();
  const { isSignedIn } = useAuth();
  useAutoReload();
  const [theme, setTheme] = useState(readWallTheme);
  useLayoutEffect(() => followWallTheme(
    theme, window.matchMedia("(prefers-color-scheme: dark)"), document.documentElement,
  ), [theme]);

  const chooseTheme = (mode: WallTheme) => {
    setTheme(mode);
    try { localStorage.setItem(wallThemeKey, mode); } catch { /* Keep the in-memory choice. */ }
  };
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
    <div className={cn("min-h-[100dvh] p-6 lg:p-10", idle && "cursor-none")} style={wallStyle} data-testid="page-display">
      <div className={cn("fixed right-5 top-5 z-40 flex max-w-[calc(100vw-2.5rem)] flex-wrap justify-end gap-2 transition-opacity duration-500", idle ? "pointer-events-none opacity-0" : "opacity-100")}>
        {!isSignedIn && <span className={cn(pill, "pointer-events-none text-primary")} data-testid="badge-demo">View only</span>}
        <select aria-label="Wall display theme" data-testid="wall-theme" className={pill}
          value={theme} onChange={e => chooseTheme(e.target.value as WallTheme)}>
          <option value="system">System</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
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
      <PluginHost variant="display" readOnly />
    </div>
  );
}
