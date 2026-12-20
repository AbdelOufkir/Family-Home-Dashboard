import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { assignments, db, googleConnections, homeworkInboxes, members, householdPlugins, runMigrations } from "@workspace/db";
import { beginGoogleConsent, finishGoogleConsent, MAIL_SCOPE } from "./google-auth";
import { inboxFor, syncInbox } from "./homework-inbox";
import { parseHomework } from "./homework-parser";

const sample = (due = "Jan 4", title = "HW: 12/16: Read chapter 6") => [
  "Notification settings", "<https://example.test>", "English - Section A", "<https://example.test>",
  "New assignment", "", title, "Complete the worksheet", due ? "Due " + due : "", "See details",
  "<https://accounts.google.com/AccountChooser?continue=https://classroom.google.com/c/abc/a/def/details?email=private>",
].join("\r\n");

test("Explicit deadline beats dates in the title. Materials and private link parameters stay out.", () => {
  const item = parseHomework(sample(), "2026-12-18")!;
  assert.equal(item.dueDate, "2027-01-04");
  assert.equal(item.subject, "English");
  assert.equal(item.sourceUrl, "https://classroom.google.com/c/abc/a/def/details");
  assert.equal(parseHomework(sample(""), "2026-12-18")?.dueDate, null);
  assert.equal(parseHomework(sample("Feb 30"), "2026-12-18")?.dueDate, null);
  assert.equal(parseHomework(sample().replace("New assignment", "New material"), "2026-12-18"), null);
});

test("Dedicated inbox validates consent, routes to the child, skips duplicates and preserves completion", async () => {
  await runMigrations();
  const id = randomUUID();
  const original = globalThis.fetch;
  const email = "inbox@example.test";
  const student = "child@example.test";
  let identity = "wrong@example.test";
  let messageId = "1";
  let reads = 0;
  const connect = async () => {
    const url = new URL(await beginGoogleConsent(id, email));
    assert.equal(url.searchParams.get("scope"), "openid email " + MAIL_SCOPE);
    await finishGoogleConsent(id, url.searchParams.get("state")!, "fixture");
  };
  try {
    globalThis.fetch = async input => {
      const url = new URL(String(input));
      if (url.hostname === "oauth2.googleapis.com") return Response.json({
        access_token: "fixture", refresh_token: "fixture-refresh", expires_in: 3600, scope: MAIL_SCOPE,
      });
      if (url.hostname === "openidconnect.googleapis.com") return Response.json({ sub: "fixture", email: identity, email_verified: true });
      assert.equal(url.hostname, "gmail.googleapis.com");
      if (url.pathname.endsWith("/messages")) {
        assert.ok(url.searchParams.get("q")?.includes("to:" + student));
        return Response.json({ messages: [{ id: messageId }] });
      }
      reads++;
      const body = sample("Jan 4, 2099", "Worksheet " + messageId);
      return Response.json({ internalDate: String(Date.now()), payload: {
        mimeType: "multipart/alternative", body: {}, headers: [
          { name: "From", value: "Teacher <no-reply@classroom.google.com>" },
          { name: "To", value: messageId === "3" ? "unknown@example.test" : student },
        ], parts: [{ mimeType: "text/plain", body: { data: Buffer.from(body).toString("base64url") } }],
      } });
    };
    await assert.rejects(connect(), /dedicated inbox/);
    assert.equal(await inboxFor(id), undefined);
    identity = email;
    await connect();
    assert.equal((await db.select().from(googleConnections).where(eq(googleConnections.householdId, id))).length, 0);
    assert.ok(!(await inboxFor(id))!.encryptedTokens.includes("fixture-refresh"));
    const [child] = await db.insert(members).values({ householdId: id, name: "Student", role: "child", color:"#112233" }).returning();
    await db.insert(householdPlugins).values({ householdId: id, pluginId:"schoolwork", enabled:true, config:{}, configVersion:1, position:1 });
    await db.update(homeworkInboxes).set({ recipients: { [student]: child!.id } }).where(eq(homeworkInboxes.householdId, id));
    assert.equal(await syncInbox(id), 1);
    assert.equal(await syncInbox(id), 0);
    const [repeat, first] = (await inboxFor(id))!.runs;
    assert.equal(first!.applied, 1);
    assert.equal(first!.matched, 1);
    assert.equal(repeat!.seen, 1);
    assert.notEqual(first!.runId, repeat!.runId);
    for (const secret of [email, student, "fixture-refresh", "Worksheet"]) {
      assert.ok(!JSON.stringify(first).includes(secret));
    }
    assert.equal(reads, 1);
    await db.update(assignments).set({ completed: true }).where(eq(assignments.householdId, id));
    messageId = "2";
    await syncInbox(id);
    messageId = "3";
    assert.equal(await syncInbox(id), 0);
    const rows = await db.select().from(assignments).where(eq(assignments.householdId, id));
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.memberId, child!.id);
    assert.equal(rows[0]!.completed, true);
    assert.equal(rows[0]!.title, "Worksheet 2");
    globalThis.fetch = async () => { throw new Error("DO_NOT_LOG"); };
    await assert.rejects(syncInbox(id, "scheduled"));
    const failed = (await inboxFor(id))!.runs[0]!;
    assert.equal(failed.status, "failed");
    assert.equal(failed.stage, "Google authorization");
    assert.ok(!JSON.stringify(failed).includes("DO_NOT_LOG"));
  } finally {
    globalThis.fetch = original;
    for (const table of [assignments, homeworkInboxes, householdPlugins, members]) {
      await db.delete(table).where(eq(table.householdId, id));
    }
  }
});
