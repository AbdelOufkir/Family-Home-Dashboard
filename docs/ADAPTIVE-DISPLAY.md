# Adaptive wall display

The display uses the browser's measured viewport and card sizes, not fixed grid rows. Clock and next prayer repeat on each view. Other enabled widgets fill available column gaps; Quran journeys and commute use the full width. Widgets that do not fit rotate through views every 30 seconds. Disabled widgets stay disabled and widgets returning no content consume no space.

Auto fit starts with full detail and switches to purpose-built compact views when the content exceeds the available space. It measures again when content, fonts or the viewport change. Resizing or changing the active modules/routine retries full detail. The footer offers Auto fit, Compact and Full detail, plus pause and next-view controls. An exceptionally tall individual card scrolls in readable steps every eight seconds and remains manually scrollable. These display preferences apply to the current session.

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

No new model calls are required for placement. A future optional agent can rank content or propose a day plan, but measured browser placement must remain authoritative and work without the agent. Current selection uses saved routines and homework availability; it is not an LLM display planner.

Homework inbox scans now default to hourly. `HOMEWORK_POLL_MINUTES` accepts 15–1440 minutes; invalid values fall back to 60. Startup catch-up and manual sync still work. Existing processed-message deduplication and AI caching remain unchanged, so less frequent polling reduces scans but does not promise a proportional reduction in AI cost. New mail can take up to the configured interval to arrive.

Validation: `node --experimental-strip-types --test artifacts/family-dashboard/src/lib/wall-layout.test.ts` checks gap filling, bounded/nonoverlapping placements, repeated essentials, reachability and empty content. CI runs it alongside type checks, the API tests and the production build.
