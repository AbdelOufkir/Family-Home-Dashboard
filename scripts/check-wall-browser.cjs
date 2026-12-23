// Build the frontend and API first. See docs/ADAPTIVE-DISPLAY.md for browser setup.
const { chromium } = require(
  process.env.WALL_PLAYWRIGHT_MODULE || "playwright",
);
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const cwd = path.resolve(__dirname, "..");
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "sakina-wall-"));
const port = process.env.WALL_TEST_PORT || "5019";
const base = "http://127.0.0.1:" + port;
(async () => {
  const server = spawn(
    process.execPath,
    ["artifacts/api-server/dist/index.mjs"],
    {
      cwd,
      env: {
        ...process.env,
        DATABASE_URL: "file:" + path.join(scratch, "test.db"),
        PORT: port,
        NODE_ENV: "production",
        DISPLAY_AI_ENABLED: "false",
        HOMEWORK_AI_ENABLED: "false",
        AGENT_KEY: "",
        OPENAI_API_KEY: "",
      },
      stdio: "ignore",
    },
  );
  let browser;
  try {
    for (let i = 0; i < 40; i++) {
      try {
        await fetch(base + "/api/plugins");
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    const plugins = await (await fetch(base + "/api/plugins")).json();
    const bundled = process.env.WALL_CHROMIUM_MODULE
      ? (await import(process.env.WALL_CHROMIUM_MODULE)).default
      : null;
    browser = await chromium.launch({
      executablePath: bundled
        ? await bundled.executablePath()
        : process.env.WALL_CHROMIUM_EXECUTABLE,
      headless: true,
      args: bundled?.args ?? [],
    });
    const page = await browser.newPage({
      viewport: { width: 1080, height: 1920 },
    });
    let allWidgets = false;
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/api/display/plan*", (r) =>
      r.fulfill({ json: { source: "rules", priorities: [] } }),
    );
    await page.route("**/api/session", (r) =>
      r.fulfill({
        json: {
          authenticated: true,
          demo: false,
          onboarded: true,
          householdName: "Test family",
        },
      }),
    );
    await page.route("**/api/plugins", (r) =>
      r.fulfill({
        json: plugins.map((p) => ({
          ...p,
          enabled:
            allWidgets ||
            [
              "clock",
              "prayer-times",
              "family-calendar",
              "weather",
              "schoolwork",
              "local-news",
              "quran-journey",
            ].includes(p.id),
          availability: "available",
          config: {
            ...p.config,
            azan: false,
            items: [
              {
                text: "A peaceful moment for the family.",
                translation: "Take time to reflect.",
                source: "Family reminder",
              },
            ],
          },
        })),
      }),
    );
    await page.route("**/api/settings", async (r) => {
      const response = await r.fetch();
      const data = await response.json();
      await r.fulfill({
        json: {
          ...data,
          wallRoutines: [
            ["", "", "", "", ""],
            ["", "", "", "", ""],
          ],
        },
      });
    });
    await page.route("**/api/quran/progress", (r) =>
      r.fulfill({
        json: [1, 2].map((id) => ({
          memberId: id,
          name: "Child " + id,
          lifetimeXp: 80,
          spendableXp: 80,
          achievements: {
            currentStreak: 2,
            bestStreak: 2,
            practicedToday: true,
            verifiedAyat: 22,
            completedSurahs: 0,
            badges: Array.from({ length: 8 }, (_, i) => ({
              id: String(i),
              title: "Milestone " + i,
              description: "Practice and grow steadily together.",
              icon: "book",
              current: 2,
              target: 10,
              unlocked: i < 2,
            })),
          },
          goals: [
            {
              surah: 89,
              total: 30,
              memorized: 22,
              percent: 73,
              dailyTarget: 3,
              nextAyat: [23, 24, 25],
              verifiedAyat: [],
              fullSurahVerified: false,
              complete: false,
              startAyah: 1,
              endAyah: 30,
              assignmentMemorized: 22,
              assignmentComplete: false,
              ayahXp: 1,
              completionXpPerAyah: 1,
              today: { startAyah: 23, endAyah: 25 },
            },
          ],
        })),
      }),
    );
    await page.route("**/api/quran/surahs/*", (r) =>
      r.fulfill({
        json: {
          number: 89,
          ayahs: Array.from({ length: 30 }, (_, i) => ({
            number: i + 1,
            numberInSurah: i + 1,
            text: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
            audioUrl: "",
          })),
        },
      }),
    );
    await page.route("**/api/weather", (r) =>
      r.fulfill({
        json: {
          location: "Test town",
          units: "imperial",
          current: {
            code: 3,
            isDay: true,
            temperature: 59,
            feelsLike: 54,
            description: "Overcast",
            windSpeed: 11,
            humidity: 79,
          },
          daily: Array.from({ length: 5 }, (_, i) => ({
            date: `2026-12-${23 + i}`,
            high: 61 - i,
            low: 49 - i,
            code: 3,
            description: "Cloudy",
            precipitationChance: 10,
          })),
        },
      }),
    );
    await page.route("**/api/news", (r) =>
      r.fulfill({
        json: {
          items: Array.from({ length: 8 }, (_, i) => ({
            title: "Community event and family activities this week " + i,
            source: "Local news",
            link: "https://example.com/" + i,
            publishedAt: "2026-12-23T10:00:00Z",
          })),
          feeds: [],
        },
      }),
    );
    await page.route("**/api/events", (r) =>
      r.fulfill({
        json: [
          {
            id: 1,
            title: "Class",
            startAt: new Date(Date.now() + 3600000).toISOString(),
            endAt: new Date(Date.now() + 7200000).toISOString(),
            allDay: false,
            memberId: null,
          },
        ],
      }),
    );
    await page.route("**/api/assignments", (r) =>
      r.fulfill({
        json: [1, 2, 3].map((id) => ({
          id,
          memberId: id,
          title: "Read chapter " + id,
          subject: "Reading",
          dueDate: "2026-12-24",
          dueAt: null,
          completed: false,
          kind: "homework",
        })),
      }),
    );
    await page.goto(base + "/display");
    await page
      .waitForSelector('.wall-layout[data-calibrating="false"]', {
        timeout: 10000,
      })
      .catch(async (e) => {
        console.log("ERRORS", errors);
        console.log((await page.locator("body").innerText()).slice(0, 5000));
        await page.screenshot({ path: path.join(scratch, "error.png") });
        throw e;
      });
    await page.waitForTimeout(2500);
    for (const [width, height] of [
      [1080, 1920],
      [900, 1440],
      [1920, 1080],
      [375, 812],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(750);
      const seen = new Set();
      for (let n = 0; n < 15; n++) {
        const state = await page.evaluate(() => ({
          label: document.querySelector(".wall-layout-controls span")
            ?.textContent,
          pageHeight: document.documentElement.scrollHeight,
          items: [
            ...document.querySelectorAll('[data-wall-visible="true"]'),
          ].map((e) => {
            const r = e.getBoundingClientRect();
            return {
              id: e.dataset.testid,
              density: e.dataset.density,
              x: r.x,
              y: r.y,
              right: r.right,
              bottom: r.bottom,
              innerHeight: e.scrollHeight,
              innerWidth: e.scrollWidth,
              width: e.clientWidth,
            };
          }),
          errors: [
            ...document.querySelectorAll('[data-testid="plugin-error"]'),
          ].map((e) => e.textContent),
        }));
        assert.equal(state.errors.length, 0, JSON.stringify(state.errors));
        assert.ok(state.pageHeight <= height + 1, JSON.stringify(state));
        for (const item of state.items) {
          assert.ok(
            item.x >= 0 &&
              item.y >= 0 &&
              item.right <= width + 1 &&
              item.bottom <= height + 1,
            JSON.stringify(item),
          );
          seen.add(item.id);
        }
        for (const [i, a] of state.items.entries())
          for (const b of state.items.slice(i + 1))
            assert.ok(
              a.right <= b.x + 1 ||
                b.right <= a.x + 1 ||
                a.bottom <= b.y + 1 ||
                b.bottom <= a.y + 1,
              "Overlapping cards",
            );
        if (n === 0)
          console.log(
            width,
            height,
            state.label,
            state.items.map((i) => i.id + ":" + i.density).join(", "),
          );
        const next = page.getByRole("button", { name: "Next view" });
        if (!(await next.count())) break;
        await next.click();
        await page.waitForTimeout(100);
      }
      assert.ok(seen.has("plugin-quran-journey"), "Quran never appeared");
      console.log("All views bounded; visible modules:", seen.size);
    }
    await page.setViewportSize({ width: 1080, height: 1920 });
    await page.waitForTimeout(750);
    await page.evaluate(() => {
      window.savedClock = document.querySelector('[data-testid="clock"]');
    });
    const occupied = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('[data-wall-visible="true"]')].reduce(
          (sum, e) => {
            const r = e.getBoundingClientRect();
            return sum + r.width * r.height;
          },
          0,
        ),
      );
    await page.getByLabel("Widget density").selectOption("compact");
    await page.waitForTimeout(400);
    const compactArea = await occupied();
    await page.getByLabel("Widget density").selectOption("auto");
    await page.waitForTimeout(750);
    const autoArea = await occupied();
    assert.ok(
      autoArea > compactArea * 1.15,
      "Auto fit should reclaim substantial spare space",
    );
    assert.ok(
      await page.evaluate(
        () =>
          window.savedClock === document.querySelector('[data-testid="clock"]'),
      ),
      "Calibration must preserve widget DOM instances",
    );
    console.log(
      "Auto/compact occupied area ratio:",
      (autoArea / compactArea).toFixed(2),
    );
    await page.screenshot({ path: path.join(scratch, "portrait.png") });
    allWidgets = true;
    await page.reload();
    await page.waitForSelector('.wall-layout[data-calibrating="false"]');
    await page.waitForTimeout(1500);
    const allSeen = new Set();
    for (let n = 0; n < 20; n++) {
      const visible = await page
        .locator('[data-wall-visible="true"]')
        .evaluateAll((nodes) =>
          nodes.map((e) => ({
            id: e.dataset.testid,
            bottom: e.getBoundingClientRect().bottom,
            right: e.getBoundingClientRect().right,
          })),
        );
      visible.forEach((e) => {
        allSeen.add(e.id);
        assert.ok(e.bottom <= 1921 && e.right <= 1081);
      });
      assert.equal(
        await page.locator('[data-testid="plugin-error"]').count(),
        0,
      );
      const next = page.getByRole("button", { name: "Next view" });
      if (!(await next.count())) break;
      await next.click();
      await page.waitForTimeout(100);
    }
    for (const id of [
      "clock",
      "prayer-times",
      "family-calendar",
      "schoolwork",
      "google-classroom",
      "quran-journey",
      "adhkar",
      "islamic-texts",
      "book-quotes",
      "weather",
      "local-news",
      "commute",
      "event-reminders",
    ])
      assert.ok(allSeen.has("plugin-" + id), "Unreachable module " + id);
    assert.deepEqual(errors, []);
    console.log("Browser checks passed: all 13 modules reachable");
  } finally {
    await browser?.close();
    server.kill();
    fs.rmSync(scratch, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
