# Adaptive wall display

The display uses the browser's measured viewport and card sizes, not fixed grid rows. Clock and next prayer repeat on each view. Other enabled widgets fill available column gaps; Quran journeys and commute use the full width. Widgets that do not fit rotate through views every 30 seconds. Disabled widgets stay disabled and widgets returning no content consume no space.

Auto fit measures the compact and expanded versions of each widget, then upgrades cards individually while preserving the compact layout's view count and avoiding additional clipping. It chooses a mix of densities instead of switching the whole screen to compact. Quran and news also have an intermediate view (Quran targets/review summary without the full achievement/reward sections; two headlines for news). The optimizer runs again when content sizes, fonts or available space change; a one-minute refresh catches changes hidden by compact mode. Measurements use the existing instances before paint, not duplicate widgets or audio hooks.

The footer offers Auto fit, Compact and Full detail, plus pause and next-view controls. An exceptionally tall individual card scrolls in readable steps every eight seconds and remains manually scrollable. These display preferences apply to the current session. The optimizer maximizes useful detail with bounded greedy upgrades; it does not stretch empty card backgrounds to pretend that blank space contains useful information.

Compact summaries:

| Widget | Compact content |
| --- | --- |
| Clock | Time, date and Hijri date at reduced heading size |
| Prayers | Next prayer, countdown and sunrise; scheduled adhan remains active |
| Calendar | Two upcoming events and a remaining count |
| Schoolwork | Two tasks and total open count |
| Classroom | Connected children and count requiring attention |
| Quran journey | Two children where width allows, current ayahs, targets, progress, XP, streak and review date |
| Adhkar, Islamic texts, quotes | Complete rotating text with tighter spacing and smaller headings |
| Weather | Current weather, feels-like, high/low, wind and humidity |
| News | One rotating headline with its source |
| Commute | Next train per direction, PATH departure and advisory summary |
| Spoken reminders | Lead time and audio controls |

Existing household routines determine ordering. During the configured homework window (4–9 PM by default), open homework gets first priority after the persistent essentials. The old full-screen homework overlay is suppressed on the managed wall so it cannot cover the other modules. Night mode and announcement overlays retain their existing behavior. Widget instances remain mounted across view changes to preserve scheduled audio and timers.

The optional AI priority planner ranks enabled widgets for expansion using anonymous aggregate context: module IDs, local date and three-hour time block, broad screen shape/height, counts of open/overdue tasks and upcoming events, and a rounded next-event interval. Names, task titles, event text, locations and Quran progress are not sent. The model cannot choose pixel dimensions, enable/disable modules or supply executable content. Output must be a complete permutation of enabled IDs. Browser measurements remain authoritative, and failures fall back to saved routines.

`AGENT_KEY` or `OPENAI_API_KEY` enables the planner by default; `DISPLAY_AI_ENABLED=false` disables it. `DISPLAY_AI_MODEL` accepts `gpt-5.4-mini` (default) or `gpt-5.4-nano`. `DISPLAY_AI_DAILY_CALLS` defaults to 8 and accepts 1–24. Invalid model/budget settings disable AI. Plans and attempt counts are stored in the database. A new context can request a plan at most once per hour, with no more than the daily attempt limit, including failures. Concurrent viewers share an atomic reservation, and restart/refresh does not reset the budget. Unchanged context reuses the plan; browser polling every 15 minutes does not equal a model call. The Responses API uses `store:false`.

Homework inbox scans now default to hourly. `HOMEWORK_POLL_MINUTES` accepts 15–1440 minutes; invalid values fall back to 60. Startup catch-up and manual sync still work. Existing processed-message deduplication and AI caching remain unchanged, so less frequent polling reduces scans but does not promise a proportional reduction in AI cost. New mail can take up to the configured interval to arrive.

Validation: `node --experimental-strip-types --test artifacts/family-dashboard/src/lib/wall-layout.test.ts` checks gap filling, bounded/nonoverlapping placements, repeated essentials, reachability, mixed densities and growth/shrink recovery. API tests check planner validation, persistent limits, concurrent callers, cached fallback and the structured-output adapter. CI runs it alongside type checks, the API tests and the production build.

The browser regression harness `scripts/check-wall-browser.cjs` starts an isolated API with a temporary database and synthetic fixtures, disables paid calls, and checks mixed densities, occupied area, widget identity, clipping, overlap, all-module reachability and four viewport sizes. Build the API and frontend first. Install Playwright separately for development, then run the script with `WALL_PLAYWRIGHT_MODULE` pointing to its installed module and, if needed, `WALL_CHROMIUM_EXECUTABLE` pointing to Chromium. `WALL_CHROMIUM_MODULE` optionally supports a bundled Chromium provider such as `@sparticuz/chromium`. These are test dependencies only.
