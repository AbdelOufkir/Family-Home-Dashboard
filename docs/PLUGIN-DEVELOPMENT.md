# Sakina plugin and household architecture

## Product contract

Sakina is a household dashboard assembled from optional plugins, rather than
a fixed page with feature flags scattered throughout it. It is self-hosted on
one device (a Raspberry Pi or any computer) and serves **one household**. A
parent sets up the household, chooses modules, and uses the same dashboard on
a wall display and a phone.

Anyone on the network can view the dashboard. Changing anything requires the
parent PIN (`PARENT_PIN`). With no PIN configured the device is open to
everyone on the network, and the server logs a warning at start-up.
Household invitations and parent/child account permissions are not implemented;
the family-member records are labels, not login accounts.

## Implemented foundations

- Server-owned, versioned plugin manifests and configuration validation.
- Per-household enablement, configuration and display order.
- Dependency validation. Disabling the family calendar disables audible
  event reminders without deleting events.
- Reviewed, bundled widget implementations. This is not a marketplace for
  installing arbitrary third-party JavaScript or server code.
- A single local household, with every record still carrying a household
  predicate so data can never be read across scopes.
- Information plugins fetched on the server and cached: weather, local news
  and a commute board with live PATH arrivals (see below).
- A separate provider-adapter contract for integrations.
- Text collections for adhkar, Islamic texts and book quotes.
- Browser speech reminders, subject to browser permission and page lifecycle.

## Registering a plugin

1. Add a manifest to
   `artifacts/api-server/src/lib/plugins.ts`. Give it a stable ID, version,
   category, capabilities, dependencies, configuration kind and defaults.
2. Add a strict server-side configuration validator. Enforce size limits,
   ranges and required content. Configuration must contain preferences or
   content, never credentials, session cookies or access tokens.
3. Add its lazy widget implementation and renderer registration in the
   frontend's `src/plugins/` directory. Keep data acquisition and timers in
   the widget or an independently managed service, not in the dashboard page.
4. Use a plugin-local error boundary. One failed widget must not take down
   the clock, prayers, or the rest of the display.
5. Clean up intervals, pending requests and audio when disabled or unmounted.
   Do not continue polling on behalf of an inactive widget.
6. If the plugin needs a new configuration shape, update the OpenAPI schema
   first and rerun code generation. Add the corresponding settings editor.
7. Add a configuration migration when incrementing the manifest version.
   The current implementation rejects unknown stored versions rather than
   silently interpreting them as the latest version.

The planned Quran-recitation manifest is deliberately unavailable until an
actual player, reciter selection, permitted audio source and device audio
handling exist. It is not an enabled placeholder.

## Render and audio lifecycle

The display and overview consume the same enabled-plugin list and order.
Disabling a plugin does not delete its data. Editing the retained schoolwork
or events is distinct from placing their widgets on the display.

Text plugins rotate a household's own content and show its attribution.
They must render text, not user-supplied HTML or scripts. Use automatic text
direction for Arabic and other right-to-left content.

Audible reminders are a browser service, not an always-running server alarm.
Sound requires a user gesture on each device; configuration alone cannot
bypass browser autoplay rules. Speech support and voice availability vary by
device. The dashboard must remain open and awake. Session/device-scoped
deduplication should prevent duplicate announcements, and disabling the
plugin or signing out must cancel pending speech.

Future recitation plugins should share the device-audio capability rather
than create unrelated competing playback loops. Uploaded audio files belong
in durable object storage, not in database JSON or the repository.

## Connecting each user's own services

`artifacts/api-server/src/lib/integrations.ts` defines the
`UserIntegrationAdapter` boundary and the live iCalendar-file adapter.
Adapters advertise only capabilities they actually implement, such as
`calendar.read` or `email.read`. Pass the verified household context to every
provider operation.

The file adapter imports normalized events into the signed-in household.
It is a snapshot, not a subscribed feed. Imported recurrence instances cover
the next 90 days, and reimporting updates matching UIDs and occurrence dates.

Google implements per-user OAuth with PKCE, expiring one-use consent state,
household-bound encrypted refresh tokens, read-only primary-calendar
synchronization, and unread-email metadata summaries. It reports **requires
setup** until the operator's Google OAuth application is configured. A real
Google authorization/synchronization cannot be verified before that setup.
Synchronization is manual, not a scheduled background service.
Microsoft is still planned. To add another live provider:

1. Register an OAuth application with the provider and approved redirect URLs.
2. Begin consent from an authenticated household, requesting minimal scopes.
   Protect state against CSRF, bind it to the session, use PKCE where supported,
   and verify the callback before binding a connection to that household.
3. Keep refresh tokens encrypted on the server using managed credentials.
   Never return them in plugin manifests or store them in localStorage.
4. Implement connect, reconnect, disconnect and revocation handling.
5. Implement the adapter's supported read methods and normalize results into
   the application's existing event/email contracts. Use an identity including
   household, provider connection, source account and external record ID.
6. Scope synchronization locks and caches to the household and connection.
   Use bounded date windows, incremental cursors, exponential backoff,
   provider quotas, and bounded timeouts. Do not sync from every widget.
7. Report real connection health, last successful sync and action-required
   states. A connected provider is not the same as an enabled widget.
8. Test two different households, expired authorization, reconnection,
   disconnection, and attempted cross-household record access.

Do not use the developer's or project owner's own Google connection as the
account for all dashboard users. A developer connection does not establish an
end user's authorization.

## Access and isolation rules

- The server fixes the household ID (`home`) in middleware. It never comes
  from a query parameter, form value, or custom header.
- Reads are open to the network. Every non-read request needs the parent
  session, a signed cookie issued after the PIN is entered
  (`POST /api/auth/login`). PIN guessing is limited to 5 failures per client
  per 15 minutes. Sessions last 30 days and are signed with `SESSION_SECRET`.
- Every member, event and assignment query and mutation still includes the
  household predicate. A valid record ID alone is not authorization.
- Validate referenced member IDs within the same household.
- Clear and remount client caches when the parent signs in or out.
- Keep responses `no-store`.
- New tables, exports, background jobs and integration callbacks must carry
  the same household predicate.

## Information plugins

`weather`, `local-news` and `commute` show data that lives outside the
household. They share these rules:

- **The browser never calls a third party.** The server fetches, validates and
  caches the data (weather 10 minutes, news 10 minutes, PATH 20 seconds, NJ
  TRANSIT advisories 5 minutes) and the widget reads `/api/weather`, `/api/news`
  and `/api/commute`. If an
  upstream fails, the last good answer up to an hour old is served instead.
- **Outbound fetches are guarded** (`lib/external.ts`). Only http(s) addresses
  with no embedded credentials are allowed. Every address and every redirect
  hop is resolved and refused if it points at a loopback, private, link-local
  or otherwise non-public range, so a configured feed cannot probe the home
  network. Responses are capped at 2 MB with a 10 second timeout. Feed
  addresses are checked when saved and again when fetched.
- **Feed content is text.** Titles and advisories are reduced to plain text,
  and links must be http(s). Nothing from a feed is rendered as HTML.
- **No credentials in plugin configuration.** None of these plugins needs a key.

| Plugin | Source | Configuration |
|---|---|---|
| `weather` | Open-Meteo, using the household latitude, longitude and time zone | `units`, `days` (1 to 7) |
| `local-news` | RSS 2.0 or Atom feeds you add (up to 5). None are bundled. | `feeds`, `maxItems`, `rotationSeconds` |
| `commute` | Live NJ TRANSIT trains both ways between two stations, live PATH arrivals for one station and direction, and NJ TRANSIT rail advisories filtered by keyword | `njtFrom`, `njtTo`, `njtTrains`, `pathStation`, `pathDirection`, `keywords`, `hideElevator`, `maxItems` |

The commute board has two parts, each with its own status, so one failing does
not hide the other:

- **PATH** uses `https://www.panynj.gov/bin/portauthority/ridepath.json`, the
  JSON the Port Authority's own website uses. It is public and needs no key,
  but it is **not a documented or supported API** and may change or disappear.
  The payload is validated, and an unexpected shape is reported as unavailable
  instead of being shown. Each arrival time is the feed's own timestamp plus
  its countdown, so the on-screen minutes stay correct between refreshes. The
  defaults are Newark toward New York, which currently lists only World Trade
  Center trains.
- **NJ TRANSIT** is the public rail advisory RSS feed, filtered to the
  keywords you set (the defaults name the Northeast Corridor and the stations
  from Edison to Newark Penn). That feed carries **advisories, not live train
  times or delays**, and is mostly long-running station notices. It dates
  items like `Nov 28, 2026 11:44:17 AM` in Eastern time. Elevator and escalator
  notices are hidden by default.

- **Live NJ TRANSIT trains** come from NJ TRANSIT's RailData API
  (`artifacts/api-server/src/lib/njt-rail.ts`), both ways between two stations
  (`njtFrom`, `njtTo`, default Edison `ED` and Newark Penn `NP`). It calls
  `getTrainSchedule` for each station, which returns that station's next 19
  departures with each train's stop list, and keeps the trains that stop at the
  other station later on the same run. Amtrak trains are left out, because
  NJ TRANSIT fares are not valid on them. Each station is fetched at most once a
  minute, far under NJ TRANSIT's 40,000-a-day limit. Because the list is only
  the next 19 departures, a busy station such as Newark Penn may show just one
  or two trains toward a smaller one.
- **Credentials** are the household's own NJ TRANSIT developer account, set in
  the server environment as `NJT_RAILDATA_USERNAME` and `NJT_RAILDATA_PASSWORD`,
  never in plugin configuration. NJ TRANSIT allows only 10 logins (`getToken`)
  a day, so the token is stored, encrypted with `SESSION_SECRET`, in the
  `service_tokens` table and reused across restarts and deploys. The server
  logs in again only after the token is rejected, and at most once every three
  hours. Without credentials the card says so and the rest of the board works.

`ai-assistant` is a **planned** manifest. It cannot be enabled until a model,
its credentials and the data it may see are designed and implemented.

## Next implementation areas

Google sign-in on the Pi (see `docs/RASPBERRY-PI.md`), scheduled
synchronization, the AI assistant, and Quran audio
are separate extensions. The current foundation does not claim they are
already working.
