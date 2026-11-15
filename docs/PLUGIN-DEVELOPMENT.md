# Sakina plugin and household architecture

## Product contract

Sakina is a household dashboard assembled from optional plugins, rather than
a fixed page with feature flags scattered throughout it. A user signs in,
sets up a household, chooses modules, and uses that same account on a display
and a phone. Separate users do not share settings, events, assignments,
members, plugin configuration, or imported calendar records.

The public sample household is read-only. Existing sample data is preserved.
New accounts start without the sample family's events or schoolwork.
Household invitations and parent/child account permissions are not implemented;
the family-member records are labels, not login accounts.

## Implemented foundations

- Server-owned, versioned plugin manifests and configuration validation.
- Per-household enablement, configuration and display order.
- Dependency validation. Disabling the family calendar disables audible
  event reminders without deleting events.
- Reviewed, bundled widget implementations. This is not a marketplace for
  installing arbitrary third-party JavaScript or server code.
- Account-scoped persistence and session-derived database filtering.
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

Do not use the project owner's Replit connector as the account for all
dashboard users. A developer connection does not establish an end user's
authorization.

## Isolation rules

- Clerk verifies the session. Middleware derives the household ID from the
  verified user, never from a query parameter, form value, or custom header.
- Every member, event and assignment query and mutation includes the household
  predicate. A valid record ID alone is not authorization.
- Validate referenced member IDs within the same household.
- The old singleton preferences are only the public demo's preferences.
  Real users use their private household profile.
- Clear and remount user-scoped client caches on account changes; abort old
  in-flight requests so an earlier session cannot populate the next session.
- Keep private responses `no-store` and do not cache them at a public CDN.
- New tables, exports, background jobs and integration callbacks must carry
  the same isolation boundary.

## Next implementation areas

Google provider setup and verification, scheduled synchronization, Quran
audio, household invitations, and offline/Pi service operation are separate
extensions. The current foundation does not claim they are already working.
