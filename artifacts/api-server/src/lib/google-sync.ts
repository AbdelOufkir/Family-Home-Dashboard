import { and, eq, or, isNull, lt, gt, notInArray, sql } from "drizzle-orm";
import { db, googleConnections, events } from "@workspace/db";
import { z } from "zod";
import { GetGoogleSummaryResponse, ListIntegrationsResponseItem } from "@workspace/api-zod";
import { emptyGoogleSummary, getGoogleAccess, googleConfigured } from "./google-auth";
import { inputError } from "./plugins";

export async function googleState(householdId: string) {
  const [row] = await db.select().from(googleConnections).where(eq(googleConnections.householdId, householdId));
  return ListIntegrationsResponseItem.parse({
    id: "google", name: "Google · Gmail & Calendar",
    status: !googleConfigured() ? "requires_setup" : row ? row.lastError ? "error" : "connected" : "disconnected",
    description: "Your own primary calendar and read-only email metadata.",
    capabilities: ["calendar.read", "email.read"],
    setupMessage: !googleConfigured()
      ? "The administrator must configure Google OAuth credentials and the callback URL. Each user then connects their own Google account."
      : "Read-only primary calendar (next 90 days), plus email subjects, senders and unread count. Sync manually. No email body access or send permission. Imported calendar records mirror Google; disconnect preserves the current snapshot.",
    ...(row ? { accountLabel: row.accountLabel, lastSyncedAt: row.lastSyncedAt?.toISOString() ?? null, lastError: row.lastError } : {}),
  });
}
export async function getGoogleSummary(householdId: string) {
  const [row] = await db.select().from(googleConnections).where(eq(googleConnections.householdId, householdId));
  return GetGoogleSummaryResponse.parse({
    connected: Boolean(row), ...(row?.summary ?? emptyGoogleSummary),
    lastSyncedAt: row?.lastSyncedAt?.toISOString() ?? null,
  });
}
async function googleJson(url: URL | string, token: string): Promise<unknown> {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw inputError(r.status === 401 || r.status === 403
    ? "Google access was denied. Check that Gmail and Calendar APIs are enabled, then reconnect and approve both permissions."
    : "Google is temporarily unavailable. Please try again later.", 502);
  return r.json();
}
const googleEventSchema = z.object({
  id: z.string(), status: z.string().optional(), summary: z.string().optional(), location: z.string().optional(),
  start: z.object({ dateTime: z.string().optional(), date: z.string().optional() }).optional(),
  end: z.object({ dateTime: z.string().optional(), date: z.string().optional() }).optional(),
});
const calendarPageSchema = z.object({ items: z.array(googleEventSchema).optional(), nextPageToken: z.string().optional() });

export async function syncGoogleHousehold(householdId: string) {
  const [lease] = await db.update(googleConnections).set({ leaseUntil: new Date(Date.now() + 120000) })
    .where(and(eq(googleConnections.householdId, householdId),
      or(isNull(googleConnections.leaseUntil), lt(googleConnections.leaseUntil, new Date())))).returning();
  if (!lease) throw inputError("Connect Google first, or wait for the current synchronization to finish.", 409);
  try {
    const { row, accessToken } = await getGoogleAccess(householdId);
    if (row.revision !== lease.revision) throw inputError("The Google connection changed. Start synchronization again.", 409);
    const from = new Date(Date.now() - 7 * 86400000);
    const to = new Date(Date.now() + 90 * 86400000);
    const records: (typeof events.$inferInsert)[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < 4; page++) {
      const url = new URL("https://www.googleapis.com/calendar/v3/calendars/primary/events");
      url.search = new URLSearchParams({ timeMin: from.toISOString(), timeMax: to.toISOString(),
        singleEvents: "true", maxResults: "250", orderBy: "startTime", ...(pageToken ? { pageToken } : {}) }).toString();
      const result = calendarPageSchema.parse(await googleJson(url, accessToken));
      for (const e of result.items ?? []) {
        if (e.status === "cancelled") continue;
        const allDay = Boolean(e.start?.date);
        const startAt = allDay ? `${e.start!.date}T00:00:00.000Z` : e.start?.dateTime;
        const endAt = allDay && e.end?.date
          ? new Date(new Date(`${e.end.date}T00:00:00.000Z`).getTime() - 1).toISOString() : e.end?.dateTime;
        if (!startAt || !endAt) throw inputError("Google returned an event without valid dates. No calendar changes were saved.", 502);
        records.push({ householdId, title: (e.summary || "Calendar event").slice(0, 200),
          startAt: new Date(startAt).toISOString(), endAt: new Date(endAt).toISOString(), allDay,
          memberId: null, location: (e.location ?? "").slice(0, 200), notes: "",
          source: "Google Calendar", importKey: `${householdId}:google:${row.accountId}:${e.id}` });
      }
      pageToken = result.nextPageToken;
      if (!pageToken) break;
    }
    if (pageToken) throw inputError("More than 1,000 Google events are in this date window. No partial synchronization was saved.", 422);
    const unread = z.object({ messagesUnread: z.number().optional() }).parse(
      await googleJson("https://gmail.googleapis.com/gmail/v1/users/me/labels/UNREAD", accessToken));
    const inboxUrl = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
    inboxUrl.search = new URLSearchParams({ labelIds: "UNREAD", maxResults: "5" }).toString();
    const inbox = z.object({ messages: z.array(z.object({ id: z.string() })).optional() })
      .parse(await googleJson(inboxUrl, accessToken));
    const messages = await Promise.all((inbox.messages ?? []).map(async msg => {
      const url = new URL(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(msg.id)}`);
      url.searchParams.set("format", "metadata");
      url.searchParams.append("metadataHeaders", "Subject");
      url.searchParams.append("metadataHeaders", "From");
      const detail = z.object({ id: z.string(), internalDate: z.string(),
        payload: z.object({ headers: z.array(z.object({ name: z.string(), value: z.string() })).optional() }).optional(),
      }).parse(await googleJson(url, accessToken));
      const header = (name: string) => detail.payload?.headers?.find(h => h.name.toLowerCase() === name)?.value ?? "";
      return { id: detail.id, subject: header("subject").slice(0, 300) || "(No subject)",
        from: header("from").slice(0, 300), receivedAt: new Date(Number(detail.internalDate)).toISOString() };
    }));
    const summary = { unreadCount: unread.messagesUnread ?? 0, messages };
    const syncedAt = new Date();
    await db.transaction(async tx => {
      const [active] = await tx.select().from(googleConnections).where(eq(googleConnections.householdId, householdId)).for("update");
      if (!active || active.revision !== lease.revision ||
          active.leaseUntil?.getTime() !== lease.leaseUntil?.getTime()) {
        throw inputError("The Google connection changed or the synchronization lease expired.", 409);
      }
      const prefix = `${householdId}:google:${row.accountId}:`;
      // Only provider-managed records from this account and this complete time
      // window are reconciled. Manual and .ics events are never removed here.
      await tx.delete(events).where(and(
        eq(events.householdId, householdId), eq(events.source, "Google Calendar"),
        sql`starts_with(${events.importKey}, ${prefix})`,
        gt(events.endAt, from.toISOString()), lt(events.startAt, to.toISOString()),
        records.length ? notInArray(events.importKey, records.map(r => r.importKey!)) : undefined,
      ));
      for (const record of records) {
        await tx.insert(events).values(record).onConflictDoUpdate({ target: events.importKey, set: {
          title: record.title, startAt: record.startAt, endAt: record.endAt, allDay: record.allDay, location: record.location,
        } });
      }
      await tx.update(googleConnections).set({ summary, lastSyncedAt: syncedAt, lastError: null, leaseUntil: null })
        .where(eq(googleConnections.householdId, householdId));
    });
    return { eventsImported: records.length, unreadCount: summary.unreadCount, syncedAt: syncedAt.toISOString() };
  } catch (error) {
    await db.update(googleConnections).set({ leaseUntil: null, lastError: "Synchronization failed. Check Google access and try again; reconnect if authorization was revoked." })
      .where(and(eq(googleConnections.householdId, householdId), eq(googleConnections.revision, lease.revision),
        eq(googleConnections.leaseUntil, lease.leaseUntil!)));
    throw error;
  }
}
