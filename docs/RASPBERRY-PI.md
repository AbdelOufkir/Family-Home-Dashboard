# Running Sakina on a Raspberry Pi

Sakina runs as **one Node process** that serves both the API and the
dashboard, with all data in **one SQLite file**. There is no database server
and no account service.

> **Status of this guide.** The app has been built and run on a Mac
> (Node 22, Apple Silicon): typecheck, 18 automated tests, the API and the
> live weather, news, PATH and NJ TRANSIT advisory feeds all work there. **It has not yet been
> run on a Raspberry Pi.** The Pi steps below are the intended procedure, not a
> record of one that was completed. Expect to adjust them, and fix this
> document when you do.

## What you need

- Raspberry Pi 4 (2 GB is enough to run it) with **Raspberry Pi OS, 64-bit**.
  The native SQLite driver ships prebuilt binaries for 64-bit ARM Linux.
- Node.js **22 or newer** (`node --version`). Raspberry Pi OS does not ship a
  current Node, so install one (NodeSource, or `nvm`).
- `pnpm` 10 (`npm install -g pnpm@10`).
- Internet access for weather, news, PATH, NJ TRANSIT advisories and the web fonts.
- The correct **time zone and clock**. The Pi has no battery-backed clock.
  Run `sudo raspi-config` → Localisation → Timezone, and make sure NTP is
  working (`timedatectl`). Prayer times are computed from the system clock.

## Install

On the Pi:

```sh
git clone https://github.com/AbdelOufkir/Family-Home-Dashboard.git
cd Family-Home-Dashboard
git checkout pi-local        # until it is merged
pnpm install --frozen-lockfile
```

If your npm registry blocks a package version (a company mirror can), install
fails with a 403. Do not work around a security policy; ask whoever runs it.

### Build

The web build is memory-hungry for a 2 GB Pi. **Building on your Mac and
copying the result is the easy route:**

```sh
# on the Mac, from the repo root
PORT=5173 BASE_PATH=/ NODE_ENV=production pnpm --filter @workspace/family-dashboard run build
pnpm --filter @workspace/api-server run build
rsync -a artifacts/family-dashboard/dist/ pi@raspberrypi.local:Family-Home-Dashboard/artifacts/family-dashboard/dist/
rsync -a artifacts/api-server/dist/       pi@raspberrypi.local:Family-Home-Dashboard/artifacts/api-server/dist/
```

To build on the Pi itself, run the same two `pnpm … run build` commands there.
Add swap if the web build is killed.

### Configure

Create `/etc/sakina.env` (`sudo nano /etc/sakina.env`, then `sudo chmod 600`):

```ini
NODE_ENV=production
PORT=5000
# Required in practice: without it anyone on your network can edit the dashboard.
PARENT_PIN=choose-a-pin
# Signs the parent session. Generate with: openssl rand -hex 32
SESSION_SECRET=paste-a-long-random-value
# Optional. The default is ./data/dashboard.db next to where the server starts.
DATABASE_URL=file:/home/pi/sakina-data/dashboard.db
```

`SESSION_SECRET` also encrypts saved Google tokens. **If you change it, those
connections stop working and must be reconnected.**

### Run as a service

`/etc/systemd/system/sakina.service`:

```ini
[Unit]
Description=Sakina family dashboard
After=network-online.target
Wants=network-online.target

[Service]
User=pi
WorkingDirectory=/home/pi/Family-Home-Dashboard/artifacts/api-server
EnvironmentFile=/etc/sakina.env
ExecStart=/usr/bin/node --enable-source-maps dist/index.mjs
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Adjust `User`, the paths and the `node` path (`which node`) to match your
setup, then:

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now sakina
journalctl -u sakina -f      # logs
```

Open `http://raspberrypi.local:5000/display` from another computer to check
it. On first run the database is created and migrated automatically. Then
open `/sign-in`, enter the PIN, and finish household setup.

## Show it on the wall

The display address is `http://localhost:5000/display`. It is read-only and
needs no PIN. Start Chromium full-screen at boot. Where the autostart file
lives depends on the desktop your OS version uses (check which you have):

```sh
chromium-browser --kiosk --noerrdialogs --disable-infobars \
  --password-store=basic --autoplay-policy=no-user-gesture-required \
  http://localhost:5000/display
```

`--autoplay-policy=no-user-gesture-required` lets the display play the Azan at
prayer times without anyone tapping the screen first. Without it, the prayer
card shows "Tap to turn on the Azan sound" after each page load. Sound goes to
the Pi's default audio output: HDMI if the monitor has speakers, otherwise the
3.5 mm jack. Pick it with `raspi-config` (System Options > Audio) or the
desktop's volume icon, and test with
`speaker-test -t wav -c 2 -l 1`.

- Wayland (labwc): add the line to `~/.config/labwc/autostart`.
- X11 (LXDE): add `@chromium-browser --kiosk …` to
  `~/.config/lxsession/LXDE-pi/autostart`.

For a portrait mount, rotate the screen in the desktop's display settings, or
with `display_rotate` in `config.txt` on older OS versions. How the layout looks
in portrait has not been checked yet.

To run the app in the cloud and use the Pi only as a display, see `docs/DEPLOY.md`.

## Google sign-in

Calendar and Classroom use Google OAuth, which only accepts an `https` redirect
address (the code enforces it). A Pi serving `http://raspberrypi.local:5000`
cannot use it. Deploy the app at a public `https` address as described in
`docs/DEPLOY.md` and use the Pi as the display for that address. If you must
run it on the Pi itself, the options are an `https` tunnel (for example
Cloudflare Tunnel) or `.ics` calendar import. Classroom has no equivalent.

## Backups and updates

- **Data** is the SQLite file. It runs in WAL mode, so copying the single file
  while the service runs can miss recent writes. Use SQLite's own backup:
  `sudo apt install sqlite3`, then
  `sqlite3 /home/pi/sakina-data/dashboard.db ".backup '/home/pi/backup.db'"`.
- **Updating:** `git pull`, `pnpm install --frozen-lockfile`, rebuild (or
  rsync new `dist` folders), `sudo systemctl restart sakina`. Database
  migrations run automatically at start-up.

## Known limits

- **Fonts load from Google's servers.** With no internet the display falls back
  to system fonts. Bundling them locally is not done yet.
- **There is no PIN reset page.** Change `PARENT_PIN` in `/etc/sakina.env` and
  restart the service.
- **The service is plain HTTP on your local network.** The PIN and session
  cookie are not encrypted in transit. Do not expose the port to the internet.
- **Commute:** PATH times come from the Port Authority website's unofficial feed and could change. Live NJ TRANSIT trains need `NJT_RAILDATA_USERNAME` and `NJT_RAILDATA_PASSWORD` in `/etc/sakina.env` (your NJ TRANSIT developer account); without them only advisories are shown.
- **The AI assistant** is a placeholder and does nothing yet.
- **Weather, news and transit data come from third parties.** If they are
  down, the dashboard shows the last good answer for up to an hour, then an
  error message in that module only.

## Troubleshooting

| Symptom | Check |
|---|---|
| Page does not load | `systemctl status sakina`, `journalctl -u sakina -n 50` |
| "Serving dashboard" missing from the log | The web build is missing: `artifacts/family-dashboard/dist/public/index.html` must exist |
| Cannot sign in | `PARENT_PIN` set in `/etc/sakina.env` and the service restarted. Five wrong PINs lock that device for 15 minutes. |
| Prayer times are an hour off | Time zone or clock: `timedatectl`. Also review the household location and calculation method in Settings. |
| Weather, news or commute blank | Internet access from the Pi. A feed that points at a private address is refused by design. |
| Node errors about a missing module | Run `pnpm install --frozen-lockfile` in the repo root on the Pi. The SQLite driver is a native package. |

### Wall display appearance

In **Settings → Wall themes**, choose Dark (default), Light or System. System follows
the preference reported by Chromium on the Pi. Assign a design to each day or use
one all week, then press **Save settings**. The household time zone controls midnight.
The same design carries through to Homework Focus.

The menu beside Full screen previews light, dark or system locally until reload.
Select Household to return to the saved setting. The parent dashboard keeps its own theme.

### Daily modes

Open **Settings → Daily modes** to set weekday and weekend start times in the household time zone.
Both schedules initially use Morning at 5 AM, Home at 8 AM, After school at 3 PM,
Wind down at 9 PM and Night at 11 PM. Disable all five to keep the usual layout
for that group of days. Night uses a dark screen with a subdued clock and next
prayer. It does not change monitor hardware or audio settings. Wind down shows tomorrow's events.

**Modules → Schoolwork → Configure** independently controls Homework Focus.
During its scheduled hours (initially 4–9 PM), open work takes priority over daily modes.
Announcements and scheduled audio continue. On the wall, choose a five-minute
preview to temporarily replace automatic mode selection, including Homework Focus.
Select Automatic to resume immediately.

### Natural English speech (experimental)

In Settings → Speech, choose KittenTTS Nano (25 MB model) or Micro (41 MB model) and a voice, preview it, and save. Standard is the default for existing households. English announcements and enabled spoken event reminders then try neural synthesis locally on the wall browser. Arabic announcements retain eSpeak; non-English reminder languages retain browser speech. An unavailable, busy or slow engine falls back after at most 15 seconds. The existing announcement duration, stop and repeat rules still apply; a generated clip is reused during repeats.

The first use needs internet to fetch model weights, phonemizer dictionaries and the matching ONNX WASM runtime from the SDK's upstream hosts. Model assets are cached when the browser supports persistent Cache Storage. Speech text stays on-device and KittenTTS analytics are disabled. Model size is not runtime RAM usage. A single-thread worker is terminated after generation to release memory. The pinned developer-preview browser SDK is served from Sakina; no Python process or new Render service is needed.

To test the actual Pi, send a short 2-minute announcement after saving, try it again after the model assets have cached, and check whether playback is natural. If generation is slow or the dashboard becomes unstable, revert to Standard. The preview runs on the device that opens Settings, not the Pi unless Settings is opened there.
