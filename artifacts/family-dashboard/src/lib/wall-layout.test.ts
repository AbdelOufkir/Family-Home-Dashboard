import test from "node:test";
import assert from "node:assert/strict";
import { packWall, type WallItem } from "./wall-layout.ts";

test("cards use the gap beneath the shorter column", () => {
  const pages = packWall(
    [
      { id: "a", height: 200 },
      { id: "b", height: 100 },
      { id: "c", height: 80 },
    ],
    1000,
    300,
  );
  assert.equal(pages.length, 1);
  assert.equal(pages[0]![2]!.y, 116);
  assert.equal(pages[0]![2]!.x, 508);
});
test("all widgets remain reachable, essentials repeat and no rectangles overlap or leave the viewport", () => {
  for (const [width, height] of [
    [1080, 1800],
    [900, 1300],
    [1920, 950],
    [375, 600],
    [300, 120],
  ]) {
    const items: WallItem[] = [
      { id: "clock", height: 220, pinned: true },
      { id: "prayers", height: 250, pinned: true },
      ...Array.from({ length: 15 }, (_, i) => ({
        id: String(i),
        height: 150 + i * 110,
        wide: i % 4 === 0,
      })),
    ];
    const pages = packWall(items, width!, height!);
    assert.deepEqual(
      new Set(pages.flat().map((p) => p.id)),
      new Set(items.map((i) => i.id)),
    );
    for (const page of pages) {
      assert.ok(page.some((p) => p.id === "clock"));
      assert.ok(page.some((p) => p.id === "prayers"));
      for (const [i, a] of page.entries()) {
        assert.ok(
          a.x >= 0 &&
            a.y >= 0 &&
            a.x + a.width <= width! &&
            a.y + a.height <= height!,
        );
        for (const b of page.slice(i + 1))
          assert.ok(
            a.x + a.width <= b.x ||
              b.x + b.width <= a.x ||
              a.y + a.height <= b.y ||
              b.y + b.height <= a.y,
          );
      }
    }
  }
});
test("empty and not-yet-measured widgets consume no space", () => {
  assert.deepEqual(packWall([{ id: "empty", height: 0 }], 900, 1000), [[]]);
  assert.deepEqual(packWall([{ id: "loading", height: 200 }], 0, 0), [[]]);
});
