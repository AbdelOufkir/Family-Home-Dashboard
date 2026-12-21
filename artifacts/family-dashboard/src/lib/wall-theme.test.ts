import assert from "node:assert/strict";
import { test } from "node:test";
import { followWallTheme, resolveWallMode } from "./wall-theme";

function fixture() {
  const media = Object.assign(new EventTarget(), { matches: false });
  let dark = true;
  const root = {
    classList: { contains: () => dark, toggle: (_: string, value: boolean) => { dark = value; } },
    style: { colorScheme: "" },
  };
  return {
    dark: () => dark,
    scheme: () => root.style.colorScheme,
    change(value: boolean) { media.matches = value; media.dispatchEvent(new Event("change")); },
    follow: (mode: "system" | "light" | "dark") =>
      followWallTheme(mode, media as unknown as MediaQueryList, root as unknown as HTMLElement),
  };
}

test("wall defaults to dark, accepts a preview and follows system changes when selected", () => {
  assert.equal(resolveWallMode(), "dark");
  assert.equal(resolveWallMode("system"), "system");
  assert.equal(resolveWallMode("dark", "light"), "light");
  const wall = fixture();
  const stop = wall.follow("system");
  assert.equal(wall.dark(), false);
  wall.change(true);
  assert.equal(wall.dark(), true);
  assert.equal(wall.scheme(), "dark");
  wall.change(false);
  assert.equal(wall.scheme(), "light");
  stop();
  wall.change(false);
  assert.equal(wall.dark(), true);
  assert.equal(wall.scheme(), "");
});

test("manual wall modes stay fixed until system mode resumes", () => {
  const wall = fixture();
  for (const mode of ["light", "dark"] as const) {
    const stop = wall.follow(mode);
    wall.change(mode === "light");
    assert.equal(wall.scheme(), mode);
    stop();
  }
  wall.change(true);
  const stop = wall.follow("system");
  assert.equal(wall.dark(), true);
  stop();
});
