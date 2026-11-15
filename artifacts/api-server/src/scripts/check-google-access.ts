import { isNotNull } from "drizzle-orm";
import { db, googleConnections, pool } from "@workspace/db";
import { getGoogleAccess } from "../lib/google-auth";
import { googleJson, GoogleApiError } from "../lib/google-http";
import { logger } from "../lib/logger";

/**
 * Operator-only probe for a single failed connection.
 * Reads only service metadata; never prints account IDs, tokens or provider bodies.
 * Refuses ambiguous household selection and never imports/deletes calendar data.
 */
async function main() {
  try {
    const failed = await db.select({ householdId: googleConnections.householdId })
      .from(googleConnections).where(isNotNull(googleConnections.lastError)).limit(2);
    if (failed.length !== 1) {
      logger.info("Google access check requires exactly one failed connection; no accounts were accessed.");
      return;
    }
    const { accessToken } = await getGoogleAccess(failed[0]!.householdId);
    const probes = [
      { service: "Google Calendar" as const, url: "https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=1&fields=kind" },
      { service: "Gmail" as const, url: "https://gmail.googleapis.com/gmail/v1/users/me/labels/UNREAD?fields=id" },
    ];
    for (const { service, url } of probes) {
      try {
        await googleJson(url, accessToken, service);
        logger.info({ service, result: "allowed" }, "Google service access check");
      } catch (error) {
        logger.warn({
          service, result: "blocked",
          explanation: error instanceof GoogleApiError ? error.message : "The service check could not complete.",
        }, "Google service access check");
      }
    }
  } catch {
    logger.error("Google access check could not load the saved authorization. No credentials or account data were logged.");
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

void main();
