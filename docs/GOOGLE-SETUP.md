# Google connection setup

> Google only redirects to an `https` address, so this needs the app deployed
> at a public address (see `docs/DEPLOY.md`). Sakina has one household and a
> parent PIN, so "sign in" below means entering the parent PIN. Replace
> `YOUR-SERVICE.onrender.com` with your own address throughout.

Each Sakina user authorizes their own account. These application credentials
are not a Gmail password and do not grant the app access to anyone's data by
themselves.

## One-time operator setup

1. Create a Google Cloud project and enable the Google Calendar API and, for email summaries, the Gmail API.
2. Configure Google Auth Platform branding, audience and the consent screen.
   For an external app in Testing mode, add the people testing it as test users.
3. Create an OAuth client of type **Web application**.
4. Register this exact redirect URI:

   `https://YOUR-SERVICE.onrender.com/api/integrations/google/callback`

5. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REDIRECT_URI` as
   environment variables on your host (in Render: the service's Environment
   tab). `GOOGLE_REDIRECT_URI` is the redirect address from step 4. Never paste
   credentials into chat, documentation, plugin configuration or client-side
   code.
6. Keep `SESSION_SECRET` stable: it derives the server-side encryption key for
   Google tokens. Changing it requires users to reconnect Google.
7. Open Sakina, sign in, complete household setup and open Settings →
   Connections → Connect your Google account.
8. Approve Calendar read-only access. Leave Gmail unchecked for calendar-only sync. Click
   **Sync now**. No background synchronization is scheduled yet.

## Google errors

Run authorization in a normal browser tab, not inside an embedded preview or
another app's web view. Authorization returns to the same tab.

A plain Google 403 page does not identify the specific cause. If it also
happens outside the preview, check the Google app's Audience configuration
(including Test users for an external app in Testing) and any Workspace
administrator restrictions. For a named `redirect_uri_mismatch`, compare the
exact registered redirect URI with `GOOGLE_REDIRECT_URI`.

If authorization succeeds but Sync now reports a disabled API, enable the indicated service
(**Google Calendar API** or, for email summaries, **Gmail API**) under APIs & Services → Library
in the **same project as the OAuth client**. Consent and API enablement are
separate settings. Allow a few minutes for enablement to propagate, then retry
Sync now; API enablement alone does not require reconnecting.

Sync errors distinguish disabled services, missing permissions, Workspace
policy restrictions and usage limits. Only recognized provider reason codes
are mapped to safe messages; raw provider responses, tokens and email/calendar
content must not enter errors or logs.

Deploying the app does not remove Google consent or audience restrictions. Do not disable session/state checks
or broaden scopes to work around an authorization error. Never share the full
authorization URL, which includes temporary state.

## Permissions

- `openid` and `email`: identify the Google account authorizing the connection.
- `calendar.readonly`: read events; the current implementation imports the
  primary calendar from seven days ago through the next 90 days.
- `gmail.metadata` (optional): read email headers/labels. The app saves an unread count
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

## Redirect address

The redirect address is your deployed service address plus
`/api/integrations/google/callback`, registered as an authorized redirect URI
on the OAuth client and set as `GOOGLE_REDIRECT_URI`. The two must match
exactly, including `https` and no trailing slash. If you later move to another
address or a custom domain, register the new address too and update the
variable. The app reports setup required when the redirect address is missing
or is not `https`.

Keep state tied to the verified Sakina session. No browser-supplied household
ID or project-owner connector may substitute for the user's authorization.

## Optional homework inbox

Use a separate Gmail address that receives automatically forwarded Google Classroom notices. The family calendar and the homework inbox have separate authorizations. No student sign-in or additional callback URL is needed.

1. Enable the Gmail API in the OAuth project and add the dedicated inbox as a test user if testing. The inbox requests openid, email and gmail.readonly. This restricted scope permits reading the whole mailbox. Use a dedicated account and review Google verification requirements before distributing the integration.
2. Enable Schoolwork and add the student as a child in the household. Under Settings → Connections → Homework inbox enter the dedicated Gmail address and authorize that same account.
3. Choose the child, enter the original school recipient address and link it. Press Sync now. Repeat the mapping for each additional student. Avoid enabling direct Classroom imports for the same child to prevent cross-source duplicates.
4. Review the Schoolwork page. The wall prioritizes urgent work and otherwise previews three open items. Homework details are visible to dashboard viewers. Protect access to the deployment.

The server checks on startup and every 15 minutes while running. Each scan considers up to 100 recent English new/updated assignment notifications per linked address from the past 14 days. Only matching Classroom sender and recipient messages with a supported plain-text template and assignment link are imported. Materials, announcements, attachments and teacher prose are outside this importer. Raw bodies are never persisted. The database retains the inbox address, recipient mappings, encrypted refresh token, recent message IDs, sync status and assignment fields.

Dates use the explicit Due line at day precision. Unknown dates stay blank. Already-past deadlines are skipped on initial import. A later notice for the same assignment can update the deadline while keeping local completion. Email cannot verify submission or deletion in Classroom. Check off work locally. Removing an address stops future imports for it. Disconnect removes credentials and mappings, attempts Google revocation and retains imported assignments. Reconnect if Google expires the grant.
