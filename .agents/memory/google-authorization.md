---
name: Google authorization troubleshooting
description: Interpreting generic Google errors and keeping OAuth outside embedded previews
---

Launch Google consent from a top-level browser tab, not an embedded dashboard
preview. A generic Google 403 screenshot is insufficient to identify a bad
client, a consent audience restriction, or an embedded-browser restriction.

**Why:** Google connection requests succeeded while authorization never returned
to the dashboard, and the displayed Google error contained no named OAuth code.
Changing configuration based on that screenshot alone would be speculative.

**How to apply:** Separate connection initiation, Google consent, callback and
sync when diagnosing failures. Establish top-level browser behavior first, then
use named Google errors to check audience/Test users, Workspace restrictions or
the exact redirect URI. Publishing the app is not an OAuth access fix.

For **“The OAuth client was not found”** on Google's initial authorization
screen, check the registered OAuth Client ID before changing consent scopes or
audience settings. Request any replacement credentials through the secure form.

**Why:** The client secret is not sent in the front-channel authorization
request; it is used later for the server-side code exchange. Changing only the
secret cannot repair an unrecognized client ID at that earlier stage.

**How to apply:** Have the operator copy the Client ID and matching secret from
the same Google OAuth Web application client. Do not confuse these with API
keys, project identifiers, or Clerk credentials, and do not inspect their values.

Successful consent does not imply Calendar and Gmail APIs are enabled.

**Why:** A saved authorization was usable, but both services independently
rejected read-only probes because their APIs were disabled. Repeating consent
would not address that configuration.

**How to apply:** Distinguish service-disabled reason codes from insufficient
scopes or invalid credentials. Enable the named API in the OAuth client's
project and retry after propagation; do not require reconnecting just for API
enablement.
