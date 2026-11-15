# Sakina Family Dashboard

A hosted household display for prayer times, family events, and children's schoolwork, with a separate mobile-friendly editing interface.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/family-dashboard` — React wall display, calendar, schoolwork, management and settings
- `artifacts/api-server/src/routes` — validated household, schoolwork and calendar APIs
- `artifacts/api-server/src/lib/prayers.ts` — local Adhan calculations in configured household timezone
- `lib/db/src/schema` — family members, assignments, events and singleton settings
- `lib/api-spec/openapi.yaml` — source of truth for client and server contracts

## Architecture decisions

- The user approved Replit hosting instead of the brief's original local-only deployment; the Raspberry Pi is a Chromium display client.
- Use the existing Express/PostgreSQL foundation rather than introduce a second server/database stack for this hosted version.
- The initial preview is a single shared demo household without authentication. Do not enter private family data or present the editing route as access control. Add proper household authentication and authorization before real use.
- iCalendar support is one-time file import, not an automatically synchronized feed or Google OAuth connection. Recurrences are bounded to the next 90 days.
- Calendar-only assignment dates must stay `YYYY-MM-DD` strings through code generation and persistence.
- All-day event timestamps represent UTC date labels with an inclusive end, not local instants. Convert exclusive ICS DTEND on import. Timed events are entered in the configured household timezone.

## Product

- Five daily prayer times, next prayer countdown, configurable location/method/Asr and Hijri date
- Daily/weekly family calendar and iCalendar import
- Schoolwork by family member with deadlines, completion and urgency
- Separate read-only display and responsive management routes

## User preferences

- Keep display readable from several feet away and minimize required interaction.
- Keep resource use low for a Raspberry Pi 4 with 2 GB RAM.
- Do not assume the Raspberry Pi OS reinstall has been completed.

## Gotchas

- The sample location is New York, not a detected location. Configure and confirm prayer settings against the local mosque.
- Generated Zod schemas must not coerce calendar-only dates into Date objects; that changes their serialized shape.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
