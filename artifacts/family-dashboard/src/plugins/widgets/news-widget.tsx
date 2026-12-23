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

export default function NewsWidget({ plugin, variant, compact: summary, wallDetail }: PluginWidgetProps) {
  const { data, error, isLoading, refetch } = useNewsQ();
  const xl = variant === "display";
  const items = data?.items ?? [];
  const seconds = Math.min(3600, Math.max(10, plugin.config.rotationSeconds ?? 15));
  const page = summary ? 1 : wallDetail === "standard" ? 2 : xl ? 4 : 5;
  const [start, setStart] = useState(0);
  // Match the short portrait wall grid in index.css.
  const [media] = useState(() => window.matchMedia(
    "(orientation: portrait) and (min-width: 600px) and (max-height: 1699px)"
  ));
  const [compact, setCompact] = useState(media.matches);
  const columns = summary || wallDetail === "standard" ? 1 : xl && compact ? 2 : 1;
  const rotating = items.length > page;

  useEffect(() => {
    if (!xl) return;
    const sync = () => setCompact(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [xl, media]);

  useEffect(() => {
    if (!rotating) { setStart(0); return; }
    // Keep a continuous position so the last row slides into the first without reversing.
    const id = setInterval(() => setStart((s) => s + columns), seconds * 1000);
    return () => clearInterval(id);
  }, [rotating, columns, seconds]);

  const now = Date.now();
  // Keep a row on either side of the viewport for the entering and leaving links.
  const count = rotating ? page + 2 * columns : items.length;
  const shown = Array.from({ length: count }, (_, i) => {
    const slot = rotating ? i - columns : i;
    const position = rotating ? start + slot : slot;
    const item = items[(position + items.length) % items.length]!;
    return { item, position, slot, hidden: slot < 0 || slot >= page };
  });
  const failed = (data?.feeds ?? []).filter((f) => !f.ok);

  return (
    <section className={cn("panel h-full p-5 md:p-6", xl && "lg:p-8")} data-testid="news-widget">
      <div className="eyebrow mb-3 flex items-center justify-between">
        <span>Local news</span>
        {rotating && <span className="font-mono tnum">{start % items.length + 1}/{items.length}</span>}
      </div>
      {isLoading && <div className="h-32 animate-pulse rounded-xl bg-muted/40" />}
      {error && !data && <ErrorState message={errMsg(error)} onRetry={() => refetch()} />}
      {data && items.length === 0 && <p className="text-sm text-muted-foreground">No headlines right now.</p>}
      <ul
        className={rotating ? "grid overflow-clip" : "space-y-3"}
        style={rotating ? {
          gridTemplateRows: `repeat(${page / columns}, 1fr)`,
          rowGap: 0,
        } : undefined}
      >
        {shown.map(({ item: n, position, slot, hidden }) => (
          <li
            key={`${columns}-${position}`}
            data-testid="news-item"
            aria-hidden={hidden || undefined}
            className={rotating ? "min-w-0 pb-3 motion-safe:transition-transform motion-safe:duration-[1800ms] motion-safe:ease-[ease-in-out]" : undefined}
            style={rotating ? {
              // Equal tracks give every story the same travel distance, including wrapped titles.
              gridRow: 1,
              gridColumn: (slot + columns) % columns + 1,
              transform: `translateY(${Math.floor(slot / columns) * 100}%)`,
            } : undefined}
          >
            {/* Headlines are text; links open the source in a new tab and never run feed markup. */}
            <a tabIndex={hidden ? -1 : undefined} href={n.link} target="_blank" rel="noopener noreferrer" dir="auto" className={cn("font-display leading-snug hover:text-primary", rotating ? "line-clamp-2 min-h-[2lh] break-words" : "block", xl ? "text-2xl" : "text-lg")}>{n.title}</a>
            <div className="mt-0.5 truncate text-xs text-muted-foreground">{n.source}{n.publishedAt ? ` · ${ago(n.publishedAt, now)}` : ""}</div>
          </li>
        ))}
      </ul>
      {failed.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Could not load: {failed.map((f) => f.name).join(", ")}.</p>}
    </section>
  );
}
