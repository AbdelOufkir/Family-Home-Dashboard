import { azanPriority } from "@/lib/playback-priority";
import { useDisplayPlan } from "@/hooks/use-display-plan";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  expandWall,
  packWall,
  retainWallPage,
  type WallDensity,
  type WallPlacement,
} from "@/lib/wall-layout";
import "./wall-layout.css";

const PAGE_DWELL_MS = 60_000;
const MEASUREMENT_TOLERANCE_PX = 2;

export type WallCard = {
  id: string;
  wide?: boolean;
  pinned?: boolean;
  intermediate?: boolean;
  priority?: number;
  render: (density: WallDensity) => ReactNode;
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
  const plan = useDisplayPlan(size.width, size.height);
  const [measurements, setMeasurements] = useState<
    Record<string, Partial<Record<WallDensity, number>>>
  >({});
  const pendingMeasurements = useRef<typeof measurements>({});
  const [probe, setProbe] = useState<WallDensity | null>("compact");
  const calibrationTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const recalibrate = () => setProbe("compact");
  const [density, setDensity] = useState<"auto" | "compact" | "full">("auto");

  const [page, setPage] = useState(0);
  const [paused, setPaused] = useState(false);
  const adhanActive = useSyncExternalStore(azanPriority.subscribe, azanPriority.get, () => false);
  const [interacting, setInteracting] = useState(false);
  useEffect(() => {
    if (!interacting) return;
    const timer = setTimeout(() => setInteracting(false), 60000);
    return () => clearTimeout(timer);
  }, [interacting]);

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
  useLayoutEffect(() => {
    setProbe("compact");
  }, [size.width, signature, mode]);
  // Recheck expanded variants even if a compact widget's outer height did not change.
  useEffect(() => {
    const timer = setInterval(recalibrate, 60000);
    document.fonts?.addEventListener("loadingdone", recalibrate);
    return () => {
      clearInterval(timer);
      document.fonts?.removeEventListener("loadingdone", recalibrate);
      clearTimeout(calibrationTimer.current);
    };
  }, []);
  // Calibrate the existing widget instances in layout effects, before paint. No duplicate
  // widgets (and therefore no duplicate audio hooks) are mounted to measure variants.
  useLayoutEffect(() => {
    if (!probe || !host.current || size.width <= 0) return;
    const measured: Record<string, number> = {};
    host.current
      .querySelectorAll<HTMLElement>("[data-wall-content]")
      .forEach((node) => {
        measured[node.dataset.wallContent!] = Math.ceil(
          node.getBoundingClientRect().height,
        );
      });
    // Publish all three densities together, not a provisional layout during each probe.
    if (probe === "compact") pendingMeasurements.current = {};
    for (const [id, height] of Object.entries(measured)) {
      pendingMeasurements.current[id] = {
        ...pendingMeasurements.current[id],
        [probe]: height,
      };
    }
    if (probe === "full") {
      const next = pendingMeasurements.current;
      setMeasurements((old) =>
        JSON.stringify(old) === JSON.stringify(next) ? old : next,
      );
    }
    setProbe(
      probe === "compact" ? "standard" : probe === "standard" ? "full" : null,
    );
  }, [probe, size.width, signature]);
  const choice = useMemo(() => {
    const items = cards.map((c) => ({
      ...c,
      priority:
        (c.priority ?? 1) +
        (plan.data?.priorities.includes(c.id)
          ? (cards.length - plan.data.priorities.indexOf(c.id)) * 3
          : 0),
      heights: {
        compact: measurements[c.id]?.compact ?? 0,
        ...(c.intermediate ? { standard: measurements[c.id]?.standard } : {}),
        full: measurements[c.id]?.full,
      },
    }));
    if (density === "auto") return expandWall(items, size.width, size.height);
    const densities: Record<string, WallDensity> = Object.fromEntries(
      cards.map((c) => [c.id, density]),
    );
    return {
      densities,
      pages: packWall(
        items.map((i) => ({ ...i, height: i.heights[density] ?? 0 })),
        size.width,
        size.height,
      ),
    };
  }, [
    signature,
    measurements,
    size,
    density,
    cards.map((c) => c.priority ?? 1).join(","),
    plan.data,
  ]);
  const { pages } = choice;
  useLayoutEffect(() => {
    if (probe || !host.current) return;
    const observer = new ResizeObserver((entries) => {
      let changed = false;
      for (const entry of entries) {
        const el = entry.target as HTMLElement,
          id = el.dataset.wallContent!;
        const measured = Math.ceil(el.getBoundingClientRect().height);
        if (
          Math.abs(
            measured - (measurements[id]?.[choice.densities[id]!] ?? 0),
          ) > MEASUREMENT_TOLERANCE_PX
        )
          changed = true;
      }
      if (changed) {
        clearTimeout(calibrationTimer.current);
        calibrationTimer.current = setTimeout(recalibrate, 200);
      }
    });
    host.current
      .querySelectorAll<HTMLElement>("[data-wall-content]")
      .forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [probe, measurements, choice.densities, signature]);
  // A routine or newly promoted first card (e.g. a flight/homework focus) may
  // intentionally reset the view. Ordinary data refreshes should not.
  const focusKey = `${mode}:${cards[0]?.id ?? ""}`;
  const previousView = useRef<{
    pages: WallPlacement[][];
    index: number;
    focusKey: string;
  } | null>(null);
  const previous = previousView.current;
  const current =
    previous && previous.focusKey !== focusKey
      ? 0
      : previous && previous.pages !== pages
        ? retainWallPage(
            previous.pages[previous.index] ?? [],
            pages,
            page,
            new Set(cards.filter((c) => c.pinned).map((c) => c.id)),
          )
        : page % pages.length;
  const visible = pages[current]!;
  const visibleKey = visible
    .map((p) => p.id)
    .sort()
    .join(",");
  const lastPlacements = useRef(new Map<string, WallPlacement>());
  const lastVisible = useRef(new Set<string>());
  useLayoutEffect(() => {
    if (probe) return;
    previousView.current = { pages, index: current, focusKey };
    if (page !== current) setPage(current);
    for (const p of visible) lastPlacements.current.set(p.id, p);
    lastVisible.current = new Set(visible.map((p) => p.id));
    for (const id of lastPlacements.current.keys()) {
      if (!cards.some((card) => card.id === id))
        lastPlacements.current.delete(id);
    }
  }, [probe, pages, current, focusKey, page, signature]);

  useEffect(() => {
    if (adhanActive || paused || interacting || pages.length < 2) return;
    // Give each view a full reading window, including after a manual advance.
    const timer = setTimeout(
      () => setPage((current + 1) % pages.length),
      PAGE_DWELL_MS,
    );
    return () => clearTimeout(timer);
  }, [adhanActive, paused, interacting, pages.length, current, visibleKey]);
  // A single exceptionally long card retains its full text; reveal it in readable steps.
  useEffect(() => {
    const timer = setInterval(() => {
      if (adhanActive || paused || interacting || document.hidden) return;
      host.current
        ?.querySelectorAll<HTMLElement>('[data-wall-visible="true"]')
        .forEach((el) => {
          if (el.scrollHeight <= el.clientHeight + 2) return;
          const bottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
          el.scrollTo({
            top: bottom
              ? 0
              : el.scrollTop + Math.max(80, el.clientHeight * 0.65),
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
              .matches
              ? "auto"
              : "smooth",
          });
        });
    }, 8000);
    return () => clearInterval(timer);
  }, [adhanActive, paused, interacting]);
  const placement = new Map(visible.map((p) => [p.id, p]));
  return (
    <div className="wall-layout" data-calibrating={probe !== null}>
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
          const last = lastPlacements.current.get(card.id);
          // Keep departing cards in their old position while they fade out.
          const geometry = p ?? last;
          const cardDensity = probe ?? choice.densities[card.id] ?? "compact";
          const wide = card.wide;
          const width =
            wide || size.width < 680 ? size.width : (size.width - 16) / 2;
          return (
            <div
              key={card.id}
              className="wall-slot"
              data-density={cardDensity}
              data-testid={`plugin-${card.id}`}
              data-wall-visible={!!p}
              data-wall-retained={!!p && lastVisible.current.has(card.id)}
              aria-hidden={!p}
              inert={!p}
              style={{
                width: p?.width ?? width,
                height: geometry?.height ?? undefined,
                transform: `translate3d(${geometry?.x ?? 0}px, ${geometry?.y ?? 0}px, 0)`,
              }}
            >
              <div data-wall-content={card.id}>{card.render(cardDensity)}</div>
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
            recalibrate();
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
          <button onClick={() => setPage((current + 1) % pages.length)}>
            Next view →
          </button>
        )}
      </nav>
    </div>
  );
}
