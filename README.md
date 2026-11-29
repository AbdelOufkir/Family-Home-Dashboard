# Sakina family dashboard

A self-hosted household display for a wall-mounted screen, built to run on a
Raspberry Pi. One Node process serves the API and the dashboard, and all data
lives in one SQLite file.

**Modules** (each can be switched on or off in Settings, and reordered):

- Clock and Hijri date, and calculated **prayer times** with a next-prayer countdown
- **Family calendar** (daily and weekly, `.ics` import) and audible event reminders
- **Schoolwork** per child, with deadlines and urgency
- **Google Calendar** and **Google Classroom** (per-child, read-only). Needs Google setup, and does not yet work on a Pi. See [docs/RASPBERRY-PI.md](docs/RASPBERRY-PI.md#google-sign-in).
- **Weather** (Open-Meteo), **local news** (RSS/Atom feeds you add) and a **commute board**: live PATH arrivals plus NJ TRANSIT Northeast Corridor advisories
- Text collections (adhkar, Islamic texts, book quotes)
- An **AI assistant** slot, planned and not yet functional

Anyone on the network can view the dashboard. Changing anything needs the
parent PIN.

## Run it locally

Needs Node 22.18 or newer and pnpm 10.

```sh
pnpm install --frozen-lockfile
PORT=5173 BASE_PATH=/ NODE_ENV=production pnpm --filter @workspace/family-dashboard run build
pnpm --filter @workspace/api-server run build
cd artifacts/api-server
PARENT_PIN=1234 SESSION_SECRET=any-long-random-string PORT=5000 node dist/index.mjs
```

Open <http://localhost:5000/display> (the wall view) or <http://localhost:5000/sign-in>
to enter the PIN and set up the household. The database is created at
`artifacts/api-server/data/dashboard.db` on first start.

```sh
pnpm run typecheck                                # all packages
pnpm --filter @workspace/api-server run test      # API tests, on a throwaway database
```

## Documentation

- [docs/RASPBERRY-PI.md](docs/RASPBERRY-PI.md): install, service, kiosk, backups, known limits
- [docs/PLUGIN-DEVELOPMENT.md](docs/PLUGIN-DEVELOPMENT.md): architecture, access rules, how to add a module
- [docs/GOOGLE-SETUP.md](docs/GOOGLE-SETUP.md) and [docs/CLASSROOM-SETUP.md](docs/CLASSROOM-SETUP.md): Google credentials
- [replit.md](replit.md): working notes, decisions and gotchas

## Status

Built and tested on a Mac. **Not yet run on a Raspberry Pi.** Google sign-in on
a home network is unsolved. The commute board's PATH times come from an
unofficial feed, and NJ TRANSIT shows advisories only, not live departures.
