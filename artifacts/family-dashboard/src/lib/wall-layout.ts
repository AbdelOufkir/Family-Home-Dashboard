/** Pixel placement is local and deterministic. Priority may come from any planner;
 * only measured dimensions decide whether a card can be displayed. */
export type WallItem = {
  id: string;
  height: number;
  wide?: boolean;
  pinned?: boolean;
};
export type WallPlacement = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};
export function packWall(
  items: WallItem[],
  width: number,
  height: number,
  gap = 16,
): WallPlacement[][] {
  if (width <= 0 || height <= 0) return [[]];
  const columns = width >= 680 ? 2 : 1;
  const columnWidth = (width - gap * (columns - 1)) / columns;
  const pinned = items.filter((i) => i.pinned && i.height > 0);
  const remaining = items.filter((i) => !i.pinned && i.height > 0);
  const pages: WallPlacement[][] = [];
  const place = (page: WallPlacement[], item: WallItem, maxHeight = height) => {
    const w = item.wide ? width : columnWidth;
    const h = Math.min(Math.ceil(item.height), maxHeight);
    const ys = [...new Set([0, ...page.map((p) => p.y + p.height + gap)])].sort(
      (a, b) => a - b,
    );
    for (const y of ys)
      for (let col = 0; col < (item.wide ? 1 : columns); col++) {
        const x = col * (columnWidth + gap);
        if (y + h > height) continue;
        if (
          page.some(
            (p) =>
              x < p.x + p.width + gap &&
              x + w + gap > p.x &&
              y < p.y + p.height + gap &&
              y + h + gap > p.y,
          )
        )
          continue;
        page.push({ id: item.id, x, y, width: w, height: h });
        return true;
      }
    return false;
  };
  // Reserve at most half the screen for essentials, even on small viewports.
  const pinMax = Math.max(
    1,
    Math.floor(
      (height / 2 - gap * pinned.length) /
        Math.max(1, Math.ceil(pinned.length / columns)),
    ),
  );
  do {
    const page: WallPlacement[] = [];
    for (const item of pinned) place(page, item, pinMax);
    const top = page.length
      ? Math.max(...page.map((p) => p.y + p.height)) + gap
      : 0;
    for (let i = 0; i < remaining.length;) {
      const item = remaining[i]!;
      if (place(page, item, Math.max(1, height - top))) remaining.splice(i, 1);
      else i++;
    }
    pages.push(page);
    // Extremely small browser windows still terminate and keep every card reachable.
    if (
      !page.some((p) => !pinned.some((i) => i.id === p.id)) &&
      remaining.length
    ) {
      for (const item of remaining)
        pages.push([{ id: item.id, x: 0, y: 0, width, height }]);
      break;
    }
  } while (remaining.length);
  return pages;
}

export type WallDensity = "compact" | "standard" | "full";
export type MeasuredWallItem = Omit<WallItem, "height"> & {
  heights: Partial<Record<WallDensity, number>>;
  priority?: number;
};
export type WallChoice = {
  densities: Record<string, WallDensity>;
  pages: WallPlacement[][];
};

/** Upgrade individual cards while preserving reachability and avoiding new clipping.
 * Every accepted step adds information; density is never latched globally. */
export function expandWall(
  items: MeasuredWallItem[],
  width: number,
  height: number,
): WallChoice {
  const densities: Record<string, WallDensity> = Object.fromEntries(
    items.map((i) => [i.id, "compact"]),
  );
  const layout = (choices: Record<string, WallDensity>) =>
    packWall(
      items.map((i) => ({
        ...i,
        height: i.heights[choices[i.id]!] ?? i.heights.compact ?? 0,
      })),
      width,
      height,
    );
  const clipping = (
    pages: WallPlacement[][],
    choices: Record<string, WallDensity>,
  ) =>
    pages
      .flat()
      .reduce(
        (sum, p) =>
          sum +
          Math.max(
            0,
            (items.find((i) => i.id === p.id)?.heights[choices[p.id]!] ?? 0) -
              p.height,
          ),
        0,
      );
  let pages = layout(densities);
  let clipped = clipping(pages, densities);
  for (let step = 0; step < items.length * 2; step++) {
    let best:
      | {
          id: string;
          density: WallDensity;
          pages: WallPlacement[][];
          clipped: number;
          score: number;
        }
      | undefined;
    for (const item of items) {
      if (!(item.heights.compact! > 0)) continue;
      const options = (["compact", "standard", "full"] as const).filter(
        (d) => item.heights[d] !== undefined,
      );
      const at = options.indexOf(densities[item.id]!);
      for (const density of options.slice(at + 1)) {
        const trial = { ...densities, [item.id]: density };
        const next = layout(trial),
          nextClipped = clipping(next, trial);
        if (next.length > pages.length || nextClipped > clipped) continue;
        // Favor meaningful detail and the planner's priority, with occupied space as a tiebreaker.
        const gain = Math.max(
          0,
          item.heights[density]! - item.heights[densities[item.id]!]!,
        );
        const score =
          (pages.length - next.length) * 100000 +
          (clipped - nextClipped) * 1000 +
          (item.priority ?? 1) * 100 +
          (density === "full" ? 2 : 1) * 10 +
          gain / Math.max(1, height);
        if (!best || score > best.score)
          best = {
            id: item.id,
            density,
            pages: next,
            clipped: nextClipped,
            score,
          };
      }
    }
    if (!best) break;
    densities[best.id] = best.density;
    pages = best.pages;
    clipped = best.clipped;
  }
  return { densities, pages };
}

/** Keep the reader on the page containing most of the cards they were reading.
 * Essentials repeat across pages, so they must not influence the match. */
export function retainWallPage(
  previous: WallPlacement[],
  pages: WallPlacement[][],
  preferredIndex: number,
  pinnedIds: ReadonlySet<string>,
): number {
  if (!pages.length) return 0;
  const preferred = Math.min(Math.max(0, preferredIndex), pages.length - 1);
  const previousIds = new Set(
    previous.filter((p) => !pinnedIds.has(p.id)).map((p) => p.id),
  );
  const overlap = (placements: WallPlacement[]) =>
    placements.filter((p) => previousIds.has(p.id)).length;
  let best = preferred;
  let score = overlap(pages[preferred]!);
  for (const [index, placements] of pages.entries()) {
    const next = overlap(placements);
    if (next > score) {
      score = next;
      best = index;
    }
  }
  return best;
}
