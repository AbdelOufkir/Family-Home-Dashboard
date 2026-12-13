# Deploy to the cloud, show it on a Raspberry Pi

The app runs in the cloud. The Pi only runs a browser pointed at it. You change
settings from your phone, and the wall display reloads itself within about 30
seconds. Pushing new code redeploys the app, and the display reloads then too.

```
phone  ->  your deployed app  <-  Pi (Chromium, read-only /display)
```

> **Status.** The Docker image and the Render blueprint are written but have
> **not been run on a host yet**. Expect to fix small things the first time, and
> update this guide when you do. Free-plan limits change, so check the host's
> pricing page.

## 1. A database that survives deploys

Free hosts wipe the disk on every deploy, so use a hosted SQLite service
([Turso](https://turso.tech), libsql). The app only needs two values:

```sh
turso db create sakina
turso db show sakina --url          # libsql://sakina-<you>.turso.io
turso db tokens create sakina       # a long token
```

On a host with a persistent disk (Fly volumes, a VPS, your own Pi), skip this and
mount a disk at `/data`. The default `DATABASE_URL=file:/data/dashboard.db`
then needs nothing else.

Tables are created automatically at start-up.

## 2. Deploy on Render

1. Push this repo to GitHub.
2. Render: **New > Blueprint**, choose the repo. It reads `render.yaml`.
3. Fill in the values it asks for:
   - `PARENT_PIN`: the PIN you will use to change settings.
   - `DATABASE_URL`: the `libsql://...` address from step 1.
   - `DATABASE_AUTH_TOKEN`: the token from step 1.
   - `SESSION_SECRET` is generated for you.
4. After the first deploy, open `https://<your-service>.onrender.com/sign-in`,
   enter the PIN and finish household setup.

Every push to the connected branch redeploys. Any host that runs a Dockerfile
works the same way: set the same four variables.

The free Render plan puts an idle service to sleep. The display checks in every
30 seconds, so a running display keeps it awake.

## 3. Point the Pi at it

On the Pi, open Chromium full-screen at your address:

```sh
chromium-browser --kiosk --noerrdialogs --disable-infobars \
  --password-store=basic --autoplay-policy=no-user-gesture-required \
  https://<your-service>.onrender.com/display
```

See `docs/RASPBERRY-PI.md` for the autostart file and for rotating the screen.
The Pi needs a recent Chromium and nothing else: no Node and no database.

## 4. Phone settings

Open `https://<your-service>.onrender.com/sign-in` on your phone, enter the PIN,
and change settings. Saving anything makes the display reload.

## Google Classroom (and Calendar)

Google only talks to an `https` address, which is why this needs the cloud
deployment. Do this once, in a browser:

1. **Google Cloud Console**: create a project and enable the **Google Classroom
   API** (and the Calendar and Gmail APIs if you want those).
2. **Auth Platform > Branding / Audience**: choose **External**. Add yourself
   and each child's school account as **test users**.
3. **Data Access**: add these scopes:
   `classroom.courses.readonly`, `classroom.coursework.me.readonly`
   (plus `calendar.readonly` if you use Calendar).
4. **Clients > Create client > Web application**, with two authorized redirect
   addresses, using your own service address:
   - `https://<your-service>.onrender.com/api/integrations/google/callback`
   - `https://<your-service>.onrender.com/api/integrations/classroom/callback`
5. In Render, add three environment variables, then let it redeploy:
   - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from the client
   - `GOOGLE_REDIRECT_URI` = the first address above
   Never put the secret in the repo or in chat. Do not change `SESSION_SECRET`
   afterwards: it protects the saved Google tokens.
6. In the app: add each child as a family member (Manage > Family tab > +), turn on **Schoolwork** and
   **Google Classroom** under Modules, then Settings > Connections > Google
   Classroom > Connect for each child, with that child's school account.

Things that commonly go wrong:

- **Testing mode tokens expire after about 7 days**, so a child's connection
  stops working weekly until you reconnect. Publishing the Google app ("In
  production") avoids that, but an unverified app shows a warning screen and is
  limited to 100 users. That is fine for a family; check Google's current rules.
- **School accounts may be blocked.** Many schools stop students (especially
  minors) from authorizing outside apps. The error mentions admin policy. The
  school's Google Workspace administrator can allow the app by its client ID.
  Nothing in this app can get around that.
- **Sync is manual** ("Sync now") for now. A scheduled sync is planned.

## Live NJ TRANSIT trains

The commute card shows live NJ TRANSIT trains both ways between two stations
(Edison and Newark Penn by default; change them in Settings > Modules >
Commute). It needs your own NJ TRANSIT developer account, from
https://developer.njtransit.com/registration. In Render, open the service >
**Environment** and set the **Production** credentials from NJ TRANSIT's email:

- `NJT_RAILDATA_USERNAME`
- `NJT_RAILDATA_PASSWORD`

NJ TRANSIT allows only 10 logins a day. The app logs in once, keeps the token
in the database (encrypted with `SESSION_SECRET`) and reuses it across deploys,
so redeploying does not use up logins. Without the credentials the card says
they are missing and shows PATH and advisories as before.

## Known limits

- **Anyone with the address can view `/display`.** The PIN only protects changes.
  Do not share the address. Proper login and per-device pairing are planned.
- **If the app is down, the screen is blank.** The browser keeps the page it
  already loaded while offline, but a reload fails. A cached last-good view is
  planned.
- **Google sign-in** needs the deployed `https` address as its callback; see
  `docs/GOOGLE-SETUP.md`.
