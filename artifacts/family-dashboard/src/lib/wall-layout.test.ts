import test from "node:test";
import assert from "node:assert/strict";
import {
  expandWall,
  packWall,
  retainWallPage,
  type WallItem,
  type WallPlacement,
} from "./wall-layout.ts";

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

test("spare space upgrades individual cards instead of leaving everything compact", () => {
  const items = [
    {
      id: "clock",
      pinned: true,
      priority: 0,
      heights: { compact: 140, full: 600 },
    },
    {
      id: "prayer",
      pinned: true,
      priority: 10,
      heights: { compact: 130, full: 400 },
    },
    { id: "weather", priority: 9, heights: { compact: 170, full: 350 } },
    { id: "news", priority: 4, heights: { compact: 160, full: 360 } },
    {
      id: "quran",
      wide: true,
      priority: 8,
      heights: { compact: 450, standard: 650, full: 1500 },
    },
  ];
  const result = expandWall(items, 1080, 1600);
  assert.equal(result.pages.length, 1);
  assert.equal(result.densities.prayer, "full");
  assert.equal(result.densities.weather, "full");
  assert.ok(
    Object.values(result.densities).includes("compact") ||
      Object.values(result.densities).includes("standard"),
  );
  assert.ok(Object.values(result.densities).includes("full"));
  const compact = packWall(
    items.map((i) => ({ ...i, height: i.heights.compact })),
    1080,
    1600,
  );
  const area = (pages: ReturnType<typeof packWall>) =>
    pages.flat().reduce((sum, p) => sum + p.width * p.height, 0);
  assert.ok(area(result.pages) > area(compact) * 1.25);
});
test("shrinking content or growing the viewport reclaims room without a sticky compact state", () => {
  const items = [
    { id: "a", heights: { compact: 120, full: 350 } },
    { id: "b", heights: { compact: 150, full: 360 } },
    { id: "wide", wide: true, heights: { compact: 150, full: 600 } },
  ];
  const small = expandWall(items, 900, 600),
    large = expandWall(items, 900, 1300);
  assert.notDeepEqual(small.densities, large.densities);
  assert.ok(Object.values(large.densities).every((d) => d === "full"));
  const shorter = expandWall(
    items.map((i) => ({ ...i, heights: { compact: 80, full: 120 } })),
    900,
    600,
  );
  assert.ok(Object.values(shorter.densities).every((d) => d === "full"));
});
test("all upgrades preserve compact page count and never add clipped pixels", () => {
  for (const [w, h] of [
    [1080, 1800],
    [1920, 960],
    [375, 700],
  ]) {
    const items = Array.from({ length: 12 }, (_, i) => ({
      id: String(i),
      pinned: i < 2,
      wide: i % 5 === 3,
      heights: { compact: 100 + i * 20, full: 200 + i * 55 },
    }));
    const baseline = packWall(
      items.map((i) => ({ ...i, height: i.heights.compact })),
      w!,
      h!,
    );
    const result = expandWall(items, w!, h!);
    assert.ok(result.pages.length <= baseline.length);
    assert.deepEqual(
      new Set(result.pages.flat().map((p) => p.id)),
      new Set(items.map((i) => i.id)),
    );
    for (const page of result.pages)
      for (const [i, a] of page.entries()) {
        assert.ok(a.x + a.width <= w! && a.y + a.height <= h!);
        for (const b of page.slice(i + 1))
          assert.ok(
            a.x + a.width <= b.x ||
              b.x + b.width <= a.x ||
              a.y + a.height <= b.y ||
              b.y + b.height <= a.y,
          );
      }
  }
});

const placements = (...ids: string[]): WallPlacement[] =>
  ids.map((id) => ({ id, x: 0, y: 0, width: 100, height: 100 }));

test("repacking follows the cards being read rather than the old page index", () => {
  const previous = placements("clock", "prayer-times", "quran", "weather");
  const next = [
    placements("clock", "prayer-times", "calendar"),
    placements("clock", "prayer-times", "quran", "weather"),
    placements("clock", "prayer-times", "news"),
  ];
  assert.equal(
    retainWallPage(previous, next, 0, new Set(["clock", "prayer-times"])),
    1,
  );
});

test("repeated essential cards do not bias active page retention", () => {
  const previous = placements("clock", "prayer-times", "quran");
  const next = [
    placements("clock", "prayer-times", "calendar"),
    placements("quran"),
  ];
  assert.equal(
    retainWallPage(previous, next, 0, new Set(["clock", "prayer-times"])),
    1,
  );
});

test("page retention breaks ties with the current index and clamps removed pages", () => {
  const previous = placements("a", "b");
  const next = [placements("a"), placements("b")];
  assert.equal(retainWallPage(previous, next, 1, new Set()), 1);
  assert.equal(retainWallPage(previous, next, 5, new Set()), 1);
  assert.equal(retainWallPage(previous, [[]], 5, new Set()), 0);
});
