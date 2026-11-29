# Google connection setup

> **Self-hosted on a Raspberry Pi:** Google requires an `https` redirect
> address, and the Pi's local address (`http://raspberrypi.local`) is not one.
> The steps below were written for the Replit-hosted version. See the "Google
> sign-in" section of `docs/RASPBERRY-PI.md` for what is and is not solved.
> Sakina now has one household and a parent PIN, so "sign in" below means
> entering the parent PIN.

Each Sakina user authorizes their own account. These application credentials
are not a Gmail password and do not grant the app access to anyone's data by
themselves.

## One-time operator setup

1. Create a Google Cloud project and enable the Google Calendar API and Gmail API.
2. Configure Google Auth Platform branding, audience and the consent screen.
   For an external app in Testing mode, add the people testing it as test users.
3. Create an OAuth client of type **Web application**.
4. Register this exact development redirect URI:

   `https://a41d24fe-6dfb-403c-a033-035202789f3c-00-1t7j1y2flwdhx.janeway.replit.dev/api/integrations/google/callback`

5. Save `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` through Replit Secrets.
   The development `GOOGLE_REDIRECT_URI` has been configured separately.
   Never paste credentials into chat, documentation, plugin configuration or
   client-side code.
6. Keep `SESSION_SECRET` stable: it derives the server-side encryption key for
   Google tokens. Changing it requires users to reconnect Google.
7. Open Sakina, sign in, complete household setup and open Settings →
   Connections → Connect your Google account.
8. Approve both Calendar read-only access and Gmail metadata access, then click
   **Sync now**. No background synchronization is scheduled yet.

## Development preview and Google errors

Google authorization should run in a full browser tab, not inside the embedded
Replit preview. Settings detects an embedded frame and offers **Open dashboard
to connect Google**. In the new tab, sign in if prompted and click **Connect
your Google account**. Authorization returns to that same tab; the embedded
preview refreshes connection status on its next poll.

A plain Google 403 page does not identify the specific cause. If it also
happens outside the preview, check the Google app's Audience configuration
(including Test users for an external app in Testing) and any Workspace
administrator restrictions. For a named `redirect_uri_mismatch`, compare the
exact registered redirect URI with `GOOGLE_REDIRECT_URI`.

If authorization succeeds but Sync now reports a disabled API, enable both
the **Google Calendar API** and **Gmail API** under APIs & Services → Library
in the **same project as the OAuth client**. Consent and API enablement are
separate settings. Allow a few minutes for enablement to propagate, then retry
Sync now; API enablement alone does not require reconnecting.

Sync errors distinguish disabled services, missing permissions, Workspace
policy restrictions and usage limits. Only recognized provider reason codes
are mapped to safe messages; raw provider responses, tokens and email/calendar
content must not enter errors or logs.

Publishing the Replit app is not necessary to test OAuth and does not remove
Google consent or audience restrictions. Do not disable session/state checks
or broaden scopes to work around an authorization error. Never share the full
authorization URL, which includes temporary state.

## Permissions

- `openid` and `email`: identify the Google account authorizing the connection.
- `calendar.readonly`: read events; the current implementation imports the
  primary calendar from seven days ago through the next 90 days.
- `gmail.metadata`: read email headers/labels. The app saves an unread count
  and up to five unread-message subjects, senders and received times.
  It does not read message bodies, attachments, mark mail read, or send mail.

Google classifies Gmail metadata as a restricted scope. General availability
can require Google verification and possibly additional security assessment
depending on distribution and data use. Testing access and refresh-token
lifetimes are subject to Google's rules. Do not claim public plug-and-play
Google access is approved just because the local OAuth client works.

## Data behavior

Google events are provider-managed snapshots. A successful full-window
synchronization updates them and removes provider-managed events Google no
longer returns in that window. Manual and .ics-imported events are untouched.
More than 1,000 events in the window fails explicitly rather than saving a
partial calendar.

Disconnect removes locally stored tokens and email summaries and attempts
remote token revocation. Calendar snapshots are retained. Users can also
remove the app's access in their Google Account's third-party permissions.

## Production

After publishing, obtain the actual published URL through the deployment
tools. Register that URL with `/api/integrations/google/callback` appended as
a separate authorized redirect URI and set `GOOGLE_REDIRECT_URI` in the
**production** environment. Never use the development URL as the production
callback. This app deliberately reports setup required when the production
callback is absent.

Keep state tied to the verified Sakina session. No browser-supplied household
ID or project-owner connector may substitute for the user's authorization.
