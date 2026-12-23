import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { packWall } from "@/lib/wall-layout";
import "./wall-layout.css";

export type WallCard = {
  id: string;
  wide?: boolean;
  pinned?: boolean;
  render: (compact: boolean) => ReactNode;
};

/** Widgets stay mounted across pages: scheduled adhan, adhkar and reminders must keep running. */
export function WallLayout({
  cards,
  mode,
}: {
  cards: WallCard[];
  mode: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [heights, setHeights] = useState<Record<string, number>>({});
  const [density, setDensity] = useState<"auto" | "compact" | "full">("auto");
  const [autoCompact, setAutoCompact] = useState(false);
  const [page, setPage] = useState(0);
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  useEffect(() => {
    if (!interacting) return;
    const timer = setTimeout(() => setInteracting(false), 60000);
    return () => clearTimeout(timer);
  }, [interacting]);
  const compact = density === "compact" || (density === "auto" && autoCompact);
  const signature = cards
    .map((c) => `${c.id}:${!!c.wide}:${!!c.pinned}`)
    .join(",");
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      setSize((old) =>
        old.width === width && old.height === height ? old : { width, height },
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    setAutoCompact(false);
    setPage(0);
  }, [signature, mode]);
  useEffect(() => {
    const reset = () => {
      setAutoCompact(false);
      setPage(0);
    };
    window.addEventListener("resize", reset);
    return () => window.removeEventListener("resize", reset);
  }, []);
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = () => {
      const next: Record<string, number> = {};
      el.querySelectorAll<HTMLElement>("[data-wall-content]").forEach(
        (node) => {
          next[node.dataset.wallContent!] = Math.ceil(
            node.getBoundingClientRect().height,
          );
        },
      );
      setHeights((old) =>
        JSON.stringify(old) === JSON.stringify(next) ? old : next,
      );
    };
    const observer = new ResizeObserver(measure);
    el.querySelectorAll<HTMLElement>("[data-wall-content]").forEach((node) =>
      observer.observe(node),
    );
    measure();
    return () => observer.disconnect();
  }, [signature, compact, size.width]);
  const pages = useMemo(
    () =>
      packWall(
        cards.map((c) => ({
          id: c.id,
          height: heights[c.id] ?? 0,
          wide: c.wide,
          pinned: c.pinned,
        })),
        size.width,
        size.height,
      ),
    [signature, heights, size],
  );
  useEffect(() => {
    if (
      density === "auto" &&
      (pages.length > 1 ||
        pages.some((page) => page.some((p) => p.height < (heights[p.id] ?? 0))))
    )
      setAutoCompact(true);
  }, [density, pages, heights]);
  const current = page % pages.length;
  useEffect(() => {
    if (paused || interacting || pages.length < 2) return;
    const timer = setInterval(
      () => setPage((p) => (p + 1) % pages.length),
      30000,
    );
    return () => clearInterval(timer);
  }, [paused, interacting, pages.length]);
  // A single exceptionally long card retains its full text; reveal it in readable steps.
  useEffect(() => {
    const timer = setInterval(() => {
      if (paused || interacting || document.hidden) return;
      host.current
        ?.querySelectorAll<HTMLElement>('[data-wall-visible="true"]')
        .forEach((el) => {
          if (el.scrollHeight <= el.clientHeight + 2) return;
          const bottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
          el.scrollTop = bottom
            ? 0
            : el.scrollTop + Math.max(80, el.clientHeight * 0.65);
        });
    }, 8000);
    return () => clearInterval(timer);
  }, [paused, interacting]);
  const placement = new Map(pages[current]!.map((p) => [p.id, p]));
  return (
    <div className="wall-layout" data-density={compact ? "compact" : "full"}>
      <div
        ref={host}
        className="wall-canvas"
        onPointerDown={() => setInteracting(true)}
        onPointerLeave={() => setInteracting(false)}
        onFocusCapture={() => setInteracting(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setInteracting(false);
        }}
      >
        {cards.map((card) => {
          const p = placement.get(card.id);
          const wide = card.wide;
          const width =
            wide || size.width < 680 ? size.width : (size.width - 16) / 2;
          return (
            <div
              key={card.id}
              className="wall-slot"
              data-testid={`plugin-${card.id}`}
              data-wall-visible={!!p}
              aria-hidden={!p}
              inert={!p}
              style={{
                width: p?.width ?? width,
                height: p?.height ?? undefined,
                left: p?.x ?? 0,
                top: p?.y ?? 0,
                visibility: p ? "visible" : "hidden",
              }}
            >
              <div data-wall-content={card.id}>{card.render(compact)}</div>
            </div>
          );
        })}
      </div>
      <nav className="wall-layout-controls" aria-label="Display layout">
        <select
          aria-label="Widget density"
          value={density}
          onChange={(e) => {
            setDensity(e.target.value as typeof density);
            setAutoCompact(false);
          }}
        >
          <option value="auto">Auto fit</option>
          <option value="compact">Compact</option>
          <option value="full">Full detail</option>
        </select>
        <span>
          {pages.length > 1
            ? `View ${current + 1} of ${pages.length}`
            : "All widgets in view"}
        </span>
        <button
          onClick={() => {
            setPaused((p) => !p);
            setInteracting(false);
          }}
        >
          {paused ? "Resume" : "Pause"}
        </button>
        {pages.length > 1 && (
          <button onClick={() => setPage((p) => (p + 1) % pages.length)}>
            Next view →
          </button>
        )}
      </nav>
    </div>
  );
}
