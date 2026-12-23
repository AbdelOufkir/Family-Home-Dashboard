import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import type { PluginWidgetProps } from "../types";

export default function ContentWidget(props: PluginWidgetProps) {
  return <ContentCard {...props} />;
}

/** Rotating texts. `footer` sits under them (the Adhkar module's audio); `empty` replaces the "No entries" note. */
export function ContentCard({ plugin, variant, readOnly, footer, empty, compact }: PluginWidgetProps & { footer?: ReactNode; empty?: ReactNode }) {
  const items = plugin.config.items ?? [];
  const seconds = Math.min(3600, Math.max(10, plugin.config.rotationSeconds ?? 60));
  const [idx, setIdx] = useState(0);
  const count = items.length;

  useEffect(() => {
    if (count < 2) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % count), seconds * 1000);
    return () => clearInterval(id);
  }, [count, seconds]);

  const item = count ? items[idx % count] : undefined;
  const xl = variant === "display";

  return (
    <section className={cn("panel relative h-full overflow-hidden p-6 md:p-7", xl && "lg:p-9")} data-testid={`content-${plugin.id}`}>
      <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rotate-45 border border-primary/15" />
      <div className="eyebrow mb-4 flex items-center justify-between">
        <span>{plugin.name}</span>
        {count > 1 && <span className="font-mono tnum">{(idx % count) + 1}/{count}</span>}
      </div>
      {!item && empty ? empty : !item ? (
        <div className="text-sm text-muted-foreground">
          No entries yet.{" "}
          {!readOnly && <Link href="/settings#modules" className="font-semibold text-primary hover:underline" data-testid={`link-configure-${plugin.id}`}>Add your own in Settings</Link>}
        </div>
      ) : (
        <figure key={idx} className="rise space-y-3">
          <blockquote dir="auto" className={cn("font-display leading-snug", xl && !compact ? "text-4xl" : "text-2xl md:text-3xl")} data-testid="text-content-item">
            {item.text}
          </blockquote>
          {item.translation && (
            <p dir="auto" className={cn("text-muted-foreground", xl && !compact ? "text-xl" : "text-base")} data-testid="text-content-translation">
              {item.translation}
            </p>
          )}
          {item.source && (
            <figcaption dir="auto" className="text-sm font-semibold text-primary" data-testid="text-content-source">
              {item.source}
            </figcaption>
          )}
        </figure>
      )}
      {footer}
    </section>
  );
}
