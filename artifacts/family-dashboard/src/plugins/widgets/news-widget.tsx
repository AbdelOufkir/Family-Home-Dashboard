import { useEffect, useState } from "react";
import { ErrorState } from "@/components/bits";
import { errMsg, useNewsQ } from "@/hooks/use-family";
import { cn } from "@/lib/utils";
import type { PluginWidgetProps } from "../types";

function ago(iso: string | null | undefined, now: number) {
  if (!iso) return "";
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
}

export default function NewsWidget({ plugin, variant }: PluginWidgetProps) {
  const { data, error, isLoading, refetch } = useNewsQ();
  const xl = variant === "display";
  const items = data?.items ?? [];
  const seconds = Math.min(3600, Math.max(10, plugin.config.rotationSeconds ?? 15));
  const page = xl ? 4 : 5;
  const [start, setStart] = useState(0);

  useEffect(() => {
    if (items.length <= page) { setStart(0); return; }
    const id = setInterval(() => setStart((s) => (s + page) % items.length), seconds * 1000);
    return () => clearInterval(id);
  }, [items.length, page, seconds]);

  const now = Date.now();
  const shown = items.length <= page ? items : Array.from({ length: page }, (_, i) => items[(start + i) % items.length]!);
  const failed = (data?.feeds ?? []).filter((f) => !f.ok);

  return (
    <section className={cn("panel h-full p-5 md:p-6", xl && "lg:p-8")} data-testid="news-widget">
      <div className="eyebrow mb-3 flex items-center justify-between">
        <span>Local news</span>
        {items.length > page && <span className="font-mono tnum">{Math.floor(start / page) + 1}/{Math.ceil(items.length / page)}</span>}
      </div>
      {isLoading && <div className="h-32 animate-pulse rounded-xl bg-muted/40" />}
      {error && !data && <ErrorState message={errMsg(error)} onRetry={() => refetch()} />}
      {data && items.length === 0 && <p className="text-sm text-muted-foreground">No headlines right now.</p>}
      <ul className="space-y-3">
        {shown.map((n) => (
          <li key={n.link} className="rise" data-testid="news-item">
            {/* Headlines are text; links open the source in a new tab and never run feed markup. */}
            <a href={n.link} target="_blank" rel="noopener noreferrer" dir="auto" className={cn("block font-display leading-snug hover:text-primary", xl ? "text-2xl" : "text-lg")}>{n.title}</a>
            <div className="mt-0.5 text-xs text-muted-foreground">{n.source}{n.publishedAt ? ` · ${ago(n.publishedAt, now)}` : ""}</div>
          </li>
        ))}
      </ul>
      {failed.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Could not load: {failed.map((f) => f.name).join(", ")}.</p>}
    </section>
  );
}
