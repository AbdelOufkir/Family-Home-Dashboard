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
