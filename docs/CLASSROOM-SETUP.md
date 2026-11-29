# Google Classroom homework plugin

> **Self-hosted on a Raspberry Pi:** Google requires an `https` redirect
> address, and the Pi's local address (`http://raspberrypi.local`) is not one.
> The steps below were written for the Replit-hosted version. See the "Google
> sign-in" section of `docs/RASPBERRY-PI.md` for what is and is not solved.
> Sakina now has one household and a parent PIN, so "sign in" below means
> entering the parent PIN.

Classroom is an optional plugin that feeds Schoolwork. Each child's school
Google account is authorized separately from the parent Gmail/Calendar
connection. A parent or guardian account does not automatically have access
to a child's coursework.

## Operator setup

Use the **same Google Cloud project and Web application OAuth client** already
configured for Sakina. No additional client secret is needed.

1. Enable the **Google Classroom API**:
   https://console.cloud.google.com/apis/library/classroom.googleapis.com
2. Add this additional **Authorized redirect URI** to that OAuth client:

   `https://a41d24fe-6dfb-403c-a033-035202789f3c-00-1t7j1y2flwdhx.janeway.replit.dev/api/integrations/classroom/callback`

   Keep the existing Gmail/Calendar callback too. Settings shows the Classroom
   callback derived from the environment's configured Google callback.
3. Configure the OAuth consent screen for these read-only scopes:
   - `https://www.googleapis.com/auth/classroom.courses.readonly`
   - `https://www.googleapis.com/auth/classroom.coursework.me.readonly`
   - `openid` and `email` identify the authorizing account.
4. If the external OAuth app is in Testing, add each child's authorizing school
   account as a Test user. School-managed accounts, especially accounts for
   minors, can require approval from the school's Google Workspace
   administrator. Test-user registration does not override school policy.
5. General public availability may require Google OAuth app verification.
   Replit publishing does not grant Google approval.

## Household setup

1. Add each child as a family member.
2. In Settings → Modules, enable **Schoolwork** and **Google Classroom**.
3. Open Settings → Connections → Google Classroom in a full browser tab.
4. Choose Connect for a child, then select that child's school account in
   Google and approve the two read-only Classroom permissions.
5. Return to Settings and choose that child's **Sync now**.

Imported homework appears in Schoolwork and its dashboard/display widget, with
course names, deadlines, submission states and links back to Classroom.
Assignments without a deadline remain undated. Dates/times are shown in the
household timezone. The module does not submit homework, change grades, or
read the child's Gmail.

## Import and disconnect behavior

- Sync is manual, scoped to one household and child, and reads active courses.
- At most 30 active courses and 1,000 assignments are imported per child.
  Pagination and time bounds fail explicitly rather than saving partial data.
- Repeated syncs update the same imported assignments instead of duplicating
  them. Manual assignments are never overwritten.
- Submission states are displayed as returned by Classroom. Turned-in and
  returned work are treated as completed for the home dashboard; returned
  does not imply a passing grade. Unknown state is not labeled as missing.
- Items previously imported but no longer returned by Google are retained as
  snapshots, not automatically deleted.
- Imported homework cannot be edited or marked complete in Sakina. Submit or
  change work in Classroom, then sync.
- Disabling the plugin hides imported homework and prevents connection/sync
  operations, but keeps credentials and snapshots. Disabling Schoolwork also
  disables the dependent Classroom plugin.
- Disconnect removes that child's local tokens and pending connection states;
  imported snapshots stay and can then be deleted in Manage.
- Disconnect deliberately does **not** revoke the entire Google app grant:
  revocation can also break another Sakina connection using the same Google
  account and OAuth client. Users can revoke access through their Google
  Account, with that account-wide consequence.

Tokens and PKCE verifiers are encrypted with household/member-specific
authenticated context. OAuth state is single-use, short-lived and bound to
the signed-in household and selected child.

## Production

After obtaining the verified published URL, register its
`/api/integrations/classroom/callback` as an additional redirect URI. Classroom
derives its callback from the **production** `GOOGLE_REDIRECT_URI` configured
for the existing Google connection; never point production at the development
callback.
