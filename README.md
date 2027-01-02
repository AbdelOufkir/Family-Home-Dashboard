# Sakina family dashboard

A household display for a wall-mounted screen. One Node process serves the API
and the dashboard, with all data in one SQLite (libsql) database. Deploy it to a
host and show it on a Raspberry Pi's browser, or run the whole thing on the Pi.

**Modules** (each can be switched on or off in Settings, and reordered):

- Clock and Hijri date, and calculated **prayer times** with a next-prayer countdown, the **Azan** played on the wall display at each prayer you choose
- **Family calendar** (daily and weekly, `.ics` import) and audible event reminders
- **Schoolwork** per child, with deadlines and urgency
- **Google Calendar** and **Google Classroom** (per-child, read-only). Needs Google setup and a public `https` address. See [docs/DEPLOY.md](docs/DEPLOY.md#google-classroom-and-calendar).
- **Weather** (Open-Meteo), **local news** (RSS/Atom feeds you add) and a **commute board**: live NJ TRANSIT trains between two stations (Edison ⇄ Newark Penn by default, needs NJ TRANSIT developer credentials), live PATH arrivals and NJ TRANSIT advisories
- Text collections (adhkar, Islamic texts, book quotes). The Adhkar module can also play **morning and evening adhkar** on the wall display from YouTube or audio links you pick: after sunrise, and ending just before Maghrib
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

- [docs/DEPLOY.md](docs/DEPLOY.md): deploy to the cloud, show it on the Pi, Google Classroom
- [tools/voice-agent/README.md](tools/voice-agent/README.md): experimental standalone local voice agent and microphone benchmarks
- [docs/RASPBERRY-PI.md](docs/RASPBERRY-PI.md): install, service, kiosk, backups, known limits
- [docs/PLUGIN-DEVELOPMENT.md](docs/PLUGIN-DEVELOPMENT.md): architecture, access rules, how to add a module
- [docs/GOOGLE-SETUP.md](docs/GOOGLE-SETUP.md) and [docs/CLASSROOM-SETUP.md](docs/CLASSROOM-SETUP.md): Google credentials
- [replit.md](replit.md): working notes, decisions and gotchas

## Status

Built and tested on a Mac. **Not yet run on a Raspberry Pi.** Google sign-in on
a home network is unsolved. The commute board's PATH times come from an
unofficial feed. Live NJ TRANSIT trains need your own NJ TRANSIT developer
credentials (`NJT_RAILDATA_USERNAME`, `NJT_RAILDATA_PASSWORD`).
