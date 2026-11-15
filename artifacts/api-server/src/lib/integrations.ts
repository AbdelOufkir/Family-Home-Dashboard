import { and, eq } from "drizzle-orm";
import { db, events } from "@workspace/db";
import { z } from "zod";
import { ListIntegrationsResponse } from "@workspace/api-zod";
import { googleState } from "./google-sync";

type ConnectionState = z.infer<typeof ListIntegrationsResponse>[number];
export type IntegrationCapability = "calendar.read" | "email.read";
export interface IntegrationContext {
  /** Verified, server-derived identity. Never accept this field from the browser. */
  householdId: string;
  signal?: AbortSignal;
}
export interface CalendarRange { from: Date; to: Date }
export interface CalendarRecord {
  externalId: string;
  title: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
}
export interface EmailSummary {
  unreadCount: number;
  messages: Array<{ externalId: string; subject: string; receivedAt: string }>;
}
/**
 * Providers implement only the capabilities actually authorized by the user.
 * OAuth tokens belong in an encrypted server-side vault, not plugin config,
 * browser storage, response payloads or the project owner's connector.
 */
export interface UserIntegrationAdapter {
  id: string;
  capabilities: readonly IntegrationCapability[];
  getState(context: IntegrationContext): Promise<ConnectionState>;
  readCalendar?(context: IntegrationContext, range: CalendarRange): Promise<CalendarRecord[]>;
  readEmailSummary?(context: IntegrationContext): Promise<EmailSummary>;
}

const fileAdapter: UserIntegrationAdapter = {
  id: "ical-file",
  capabilities: ["calendar.read"],
  async getState({ householdId }) {
    const imported = await db.select({ id: events.id }).from(events)
      .where(and(eq(events.householdId, householdId), eq(events.source, "iCalendar"))).limit(1);
    return {
      id: "ical-file", name: "iCalendar file", status: imported.length ? "imported" : "available",
      description: "Bring events from an .ics export into your own household.", capabilities: ["calendar.read"],
      setupMessage: "One-time import, not live sync. Recurrences cover 90 days. Import a fresh export to update events.",
    };
  },
  async readCalendar({ householdId }, range) {
    // Imports have already been normalized and deduplicated by the upload service.
    const rows = await db.select().from(events).where(and(
      eq(events.householdId, householdId), eq(events.source, "iCalendar"),
    ));
    return rows.filter(r => new Date(r.startAt) < range.to && new Date(r.endAt) >= range.from)
      .map(r => ({ externalId: r.importKey ?? String(r.id), title: r.title,
        startAt: new Date(r.startAt).toISOString(), endAt: new Date(r.endAt).toISOString(), allDay: r.allDay }));
  },
};
const googleAdapter: UserIntegrationAdapter = {
  id: "google",
  capabilities: ["calendar.read", "email.read"],
  getState: ({ householdId }) => googleState(householdId),
};
const adapters: readonly UserIntegrationAdapter[] = [fileAdapter, googleAdapter];
const futureConnections: readonly ConnectionState[] = [
  { id: "microsoft", name: "Microsoft · Outlook", status: "requires_setup",
    description: "A connection for each user's Outlook account.", capabilities: ["calendar.read", "email.read"],
    setupMessage: "Per-user OAuth consent, provider credentials and a synchronization adapter still need to be configured. No Outlook account is connected." },
];
export async function getIntegrationStates(context: IntegrationContext): Promise<ConnectionState[]> {
  return [...await Promise.all(adapters.map(a => a.getState(context))), ...futureConnections];
}
