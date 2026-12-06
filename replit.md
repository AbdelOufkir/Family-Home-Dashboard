# Sakina Family Dashboard

A self-hosted household display for prayer times, family events, children's schoolwork, weather, local news and a commute board (live PATH arrivals, NJ TRANSIT advisories), with a separate mobile-friendly editing interface. It runs as one Node process with a SQLite file, intended for a Raspberry Pi.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — build and run the API server (port 5000), serving the built dashboard if present
- `pnpm --filter @workspace/api-server run test` — API tests on a throwaway SQLite database
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run generate` — create a SQL migration after a schema change (commit `lib/db/drizzle/`); migrations apply automatically at start-up
- Env: `PARENT_PIN` (required in practice), `SESSION_SECRET`, `PORT` (default 5000), `DATABASE_URL` (default `file:./data/dashboard.db`). See `docs/RASPBERRY-PI.md`.
- Web build needs `PORT` and `BASE_PATH` set, for example `PORT=5173 BASE_PATH=/`

## Stack

- pnpm workspaces, Node.js 22.18+ (tested on 22.19), TypeScript 5.9
- API: Express 5
- DB: SQLite (libsql) + Drizzle ORM, committed SQL migrations
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/family-dashboard` — React wall display, calendar, schoolwork, management and settings
- `artifacts/api-server/src/routes` — validated household, schoolwork and calendar APIs
- `artifacts/api-server/src/lib/prayers.ts` — local Adhan calculations in configured household timezone
- `lib/db/src/schema` — family members, assignments, events, plugins and settings; `lib/db/drizzle` — SQL migrations
- `artifacts/api-server/src/lib/{weather,news,path,transit,external}.ts` — server-side feeds, cache and the private-address guard
- `lib/api-spec/openapi.yaml` — source of truth for client and server contracts

## Architecture decisions

- One Node process serves the API and the web app, with all data in one SQLite (libsql) database: a file when self-hosted, or a hosted libsql database (Turso) in the cloud. It was first built on Replit with Postgres and Clerk; that was replaced by SQLite and a parent PIN. The intended setup is to deploy it to a host (see `docs/DEPLOY.md`) and use the Raspberry Pi only as a browser showing `/display`; running it on the Pi itself is also possible.
- One household per device. `household_id` stays on every table and every query, fixed to `home`, so the isolation predicate is preserved.
- Anyone on the network can view. Changes need the parent PIN (`PARENT_PIN`), checked server-side with a signed cookie. With no PIN set the device is open and the server warns. Family-member labels do not grant login access.
- Weather, news, PATH and NJ TRANSIT advisories are fetched and cached by the server, never by the browser, through a guard that refuses private-network addresses.
- iCalendar support is one-time file import, not an automatically synchronized feed or Google OAuth connection. Recurrences are bounded to the next 90 days.
- Calendar-only assignment dates must stay `YYYY-MM-DD` strings through code generation and persistence.
- All-day event timestamps represent UTC date labels with an inclusive end, not local instants. Convert exclusive ICS DTEND on import. Timed events are entered in the configured household timezone.
- Features are reviewed, bundled plugins with per-household configuration, versioned manifests, lifecycle cleanup and dependency validation. Preserve data when disabling a plugin.
- External services must be authorized by the individual user, not shared through the developer's account. Google OAuth/read-only manual sync is implemented but needs operator credentials; Microsoft remains planned.

## Product

- Five daily prayer times, next prayer countdown, configurable location/method/Asr and Hijri date
- Daily/weekly family calendar and iCalendar import
- Schoolwork by family member with deadlines, completion and urgency
- Separate read-only display and responsive management routes
- Configurable, ordered plugins; custom text collections; opt-in browser speech reminders
- Account onboarding and isolated household preferences, calendar, schoolwork and members

## User preferences

- Keep display readable from several feet away and minimize required interaction.
- Keep resource use low for a Raspberry Pi 4 with 2 GB RAM.
- Do not assume the Raspberry Pi OS reinstall has been completed.
- Keep the dashboard extensible like MagicMirror: users choose their plugins and connect their own services.
- Google Gmail and Calendar is the user's chosen first live account provider.
- Planned content: weather, local news, a commute board (PATH Newark to New York, NJ TRANSIT Northeast Corridor from Edison to Newark), Google Calendar and Classroom, and an AI assistant the user will specify later.

## Gotchas

- The sample location is New York, not a detected location. Configure and confirm prayer settings against the local mosque.
- Generated Zod schemas must not coerce calendar-only dates into Date objects; that changes their serialized shape.
- All database record access must include the server-derived household predicate. Never trust client household IDs.
- Plugin and integration extension guide: `docs/PLUGIN-DEVELOPMENT.md`.
- Google setup: `docs/GOOGLE-SETUP.md`. Google needs an `https` callback, which a Pi on a home network does not have. **Unsolved**; see `docs/RASPBERRY-PI.md`. Do not expose tokens in client plugin settings.
- Platform binaries: do not re-add the pnpm overrides that strip esbuild, rollup, lightningcss and tailwind builds for other platforms. They break installs on Mac and on the Pi (arm64).
- The company npm mirror blocks some versions (React 19.1.0 and others). The workspace pins React 19.1.4, which it allows.
- Commute: PATH uses the Port Authority website's unofficial JSON feed (may change). NJ TRANSIT advisories come from a public RSS feed. Live NJ TRANSIT trains (both ways between two stations, Edison and Newark Penn by default) come from NJ TRANSIT's RailData API with the credentials in NJT_RAILDATA_USERNAME and NJT_RAILDATA_PASSWORD; see docs/PLUGIN-DEVELOPMENT.md.
- Classroom homework is a separate optional plugin with one school-account authorization per child, not guardian access through the parent Gmail connection. Setup: `docs/CLASSROOM-SETUP.md`.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
