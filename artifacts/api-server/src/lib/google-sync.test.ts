import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { runMigrations } from "@workspace/db";
import { beginGoogleConsent, finishGoogleConsent, CALENDAR_SCOPE, GMAIL_SCOPE, CalendarPermissionError } from "./google-auth";
import { googleState, getGoogleSummary, syncGoogleHousehold } from "./google-sync";

test("Calendar requires only calendar access and skips Gmail after reconnecting without it", async () => {
  await runMigrations();
  const id = randomUUID();
  const original = globalThis.fetch;
  let scope = GMAIL_SCOPE;
  let gmailCalls = 0;
  const connect = async () => {
    const url = new URL(await beginGoogleConsent(id));
    await finishGoogleConsent(id, url.searchParams.get("state")!, "fixture");
  };
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    switch (url.hostname) {
      case "oauth2.googleapis.com":
        return Response.json({ access_token: "fixture", refresh_token: "fixture", expires_in: 3600, scope });
      case "openidconnect.googleapis.com":
        return Response.json({ sub: "fixture", email: "user@example.test", email_verified: true });
      case "www.googleapis.com":
        return Response.json({ items: [{ id: "event", start: { date: "2027-01-01" }, end: { date: "2027-01-02" } }] });
      case "gmail.googleapis.com":
        gmailCalls++;
        return Response.json({ messagesUnread: 3, messages: [] });
      default: throw new Error("Unexpected provider");
    }
  };
  try {
    await assert.rejects(connect(), CalendarPermissionError);
    scope = CALENDAR_SCOPE + " " + GMAIL_SCOPE;
    await connect();
    assert.equal((await syncGoogleHousehold(id)).unreadCount, 3);
    assert.equal(gmailCalls, 2);
    scope = CALENDAR_SCOPE;
    await connect();
    assert.deepEqual((await googleState(id)).capabilities, ["calendar.read"]);
    assert.equal((await syncGoogleHousehold(id)).eventsImported, 1);
    assert.equal(gmailCalls, 2);
    assert.equal((await getGoogleSummary(id)).unreadCount, 0);
  } finally {
    globalThis.fetch = original;
  }
});
