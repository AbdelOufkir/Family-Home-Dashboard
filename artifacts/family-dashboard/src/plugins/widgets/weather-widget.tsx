import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudMoon, CloudSun, Droplets, Moon, Sun, Wind, type LucideIcon } from "lucide-react";
import { ErrorState } from "@/components/bits";
import { errMsg, useTz, useWeatherQ } from "@/hooks/use-family";
import { cn } from "@/lib/utils";
import type { PluginWidgetProps } from "../types";

export function weatherIcon(code: number, isDay = true): LucideIcon {
  if (code === 0 || code === 1) return isDay ? Sun : Moon;
  if (code === 2) return isDay ? CloudSun : CloudMoon;
  if (code === 3) return Cloud;
  if (code === 45 || code === 48) return CloudFog;
  if (code >= 51 && code <= 57) return CloudDrizzle;
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return CloudRain;
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return CloudSnow;
  if (code >= 95) return CloudLightning;
  return Cloud;
}

/** Solid silhouettes keep the forecast legible across the room. */
function WallWeatherIcon({ icon, label }: { icon: LucideIcon; label?: string }) {
  const clear = icon === Sun || icon === Moon;
  const partly = icon === CloudSun || icon === CloudMoon;
  const moon = icon === Moon || icon === CloudMoon;
  const wet = icon === CloudRain || icon === CloudDrizzle;
  return (
    <svg viewBox="0 0 64 64" className="weather-symbol" role={label ? "img" : undefined}
      aria-label={label} aria-hidden={!label} strokeLinecap="round" strokeLinejoin="round">
      {(clear || partly) && (
        <g transform={partly ? "translate(20 20) scale(.68)" : "translate(32 32)"}>
          {moon ? (
            <path d="M-4-25A25 25 0 1 0 25 5A22 22 0 0 1-4-25Z" fill="#ffe197" stroke="#b57920" strokeWidth="2" />
          ) : (
            <>
              <circle r="16" fill="#ffbe36" stroke="#dd8813" strokeWidth="2" />
              <path d="M0-29v6M0 23v6M-29 0h6M23 0h6M-20-20l4 4M16 16l4 4M-20 20l4-4M16-16l4-4" stroke="#f5a623" strokeWidth="5" />
            </>
          )}
        </g>
      )}
      {!clear && (
        <path transform={partly ? "translate(0 10)" : icon === Cloud ? "translate(0 5)" : undefined}
          d="M16 40a12 12 0 0 1-1-24 17 17 0 0 1 32 1 11.5 11.5 0 1 1 1 23Z"
          fill="#eef7ff" stroke="#6187aa" strokeWidth="3" />
      )}
      {wet && <path d={icon === CloudRain ? "M19 47l-5 10M34 47l-6 13M49 47l-5 10" : "M19 48l-1 2M33 53l-1 2M47 48l-1 2"} stroke="currentColor" strokeWidth="6" />}
      {icon === CloudSnow && <path d="M19 45v16m-7-12 14 8m-14 0 14-8M45 45v16m-7-12 14 8m-14 0 14-8" stroke="currentColor" strokeWidth="3.5" />}
      {icon === CloudFog && <path d="M9 48h39M19 57h36" stroke="currentColor" strokeWidth="5" />}
      {icon === CloudLightning && <path d="M31 31h14L34 45h9L21 62l7-14h-9Z" fill="#ffcb38" stroke="#b97812" strokeWidth="2" />}
    </svg>
  );
}

export default function WeatherWidget({ plugin, variant, compact }: PluginWidgetProps) {
  const tz = useTz();
  const { data, error, isLoading, refetch } = useWeatherQ();
  const xl = variant === "display";
  const unit = data?.units === "metric" ? "°C" : "°F";
  const speed = data?.units === "metric" ? "km/h" : "mph";
  const days = (data?.daily ?? []).slice(1);

  return (
    <section className={cn("panel h-full p-5 md:p-6", xl && "lg:p-8")} data-testid="weather-widget">
      <div className="eyebrow mb-3">Weather{data ? ` · ${data.location}` : ""}</div>
      {isLoading && <div className="h-32 animate-pulse rounded-xl bg-muted/40" />}
      {error && !data && <ErrorState message={errMsg(error)} onRetry={() => refetch()} />}
      {data && (() => {
        const Icon = weatherIcon(data.current.code, data.current.isDay);
        const today = data.daily[0];
        return (
          <>
            <div className="weather-current flex items-center gap-4">
              {xl ? <WallWeatherIcon icon={Icon} /> : <Icon className="shrink-0 text-primary h-12 w-12" aria-hidden />}
              <div>
                <div className={cn("font-display tnum leading-none", xl ? "text-7xl" : "text-5xl")} data-testid="text-temperature">{data.current.temperature}{unit}</div>
                <div className="mt-1 text-sm text-muted-foreground">{data.current.description} · feels {data.current.feelsLike}°</div>
              </div>
              <div className="ml-auto space-y-1 text-right text-sm text-muted-foreground">
                {today && <div className="tnum font-semibold text-foreground">H {today.high}° · L {today.low}°</div>}
                <div className="inline-flex items-center gap-1"><Wind className="h-3.5 w-3.5" />{data.current.windSpeed} {speed}</div>
                <div className="flex items-center justify-end gap-1"><Droplets className="h-3.5 w-3.5" />{data.current.humidity}%</div>
              </div>
            </div>
            {!compact && days.length > 0 && (
              <ul className="mt-5 grid gap-2" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
                {days.map((d) => {
                  const DayIcon = weatherIcon(d.code);
                  const label = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(new Date(`${d.date}T12:00:00Z`));
                  return (
                    <li key={d.date} className="rounded-xl border border-border bg-background/40 px-2 py-2 text-center" title={d.description} data-testid={`weather-day-${d.date}`}>
                      <div className="eyebrow">{label}</div>
                      {xl ? <WallWeatherIcon icon={DayIcon} label={d.description} /> : <DayIcon className="mx-auto my-1.5 h-5 w-5 text-primary" aria-label={d.description} />}
                      <div className="tnum text-sm font-semibold">{d.high}°<span className="text-muted-foreground"> {d.low}°</span></div>
                      {d.precipitationChance >= 20 && <div className="tnum text-[0.7rem] text-muted-foreground">{d.precipitationChance}%</div>}
                    </li>
                  );
                })}
              </ul>
            )}
            {error && <p className="mt-3 text-xs text-muted-foreground">Showing the last update. Refresh failed.</p>}
          </>
        );
      })()}
    </section>
  );
}
