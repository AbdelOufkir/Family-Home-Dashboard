import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, and } from "drizzle-orm";
import { db, client, runMigrations, households, householdPlugins, members, assignments, classroomConnections, classroomOAuthStates, googleConnections } from "@workspace/db";
import { beginClassroomConsent, finishClassroomConsent, CLASSROOM_SCOPES, classroomAccess } from "./classroom-auth";
import { defaultSettings } from "./household";
import { syncClassroomHomework } from "./classroom-sync";

await runMigrations();

test("Classroom consent, import, isolation, idempotency, failure atomicity and disconnect retention", async () => {
  const householdId = `test-classroom:${randomUUID()}`;
  const otherHousehold = `test-classroom:${randomUUID()}`;
  const originalFetch = globalThis.fetch;
  let disabled = false;
  let submissionState = "CREATED";
  const cleanup = async () => {
    for (const id of [householdId, otherHousehold]) {
      await db.delete(assignments).where(eq(assignments.householdId, id));
      await db.delete(classroomOAuthStates).where(eq(classroomOAuthStates.householdId, id));
      await db.delete(classroomConnections).where(eq(classroomConnections.householdId, id));
      await db.delete(googleConnections).where(eq(googleConnections.householdId, id));
      await db.delete(members).where(eq(members.householdId, id));
      await db.delete(householdPlugins).where(eq(householdPlugins.householdId, id));
      await db.delete(households).where(eq(households.id, id));
    }
  };
  try {
    await db.insert(households).values([householdId, otherHousehold].map(id => ({ id, preferences: defaultSettings, onboarded: true })));
    await db.insert(householdPlugins).values([householdId, otherHousehold].map(id => ({
      householdId: id, pluginId: "google-classroom", enabled: true, config: {}, configVersion: 1, position: 4,
    })));
    const [child] = await db.insert(members).values({ householdId, name: "Classroom fixture", color: "#557766", role: "child" }).returning();
    const memberId = child!.id;
    const [manual] = await db.insert(assignments).values({
      householdId, memberId, title: "Manual fixture", subject: "Reading", dueDate: "2026-12-01", kind: "homework",
    }).returning();
    await db.insert(googleConnections).values({
      householdId, accountId: "parent-fixture", accountLabel: "parent@example.test",
      encryptedTokens: "untouched-parent-token-fixture", revision: "parent-fixture", scopes: [], summary: {},
    });
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "oauth2.googleapis.com") return Response.json({
        access_token: "fixture-not-a-real-token", refresh_token: "fixture-not-a-real-refresh",
        expires_in: 3600, scope: CLASSROOM_SCOPES.join(" "),
      });
      if (url.hostname === "openidconnect.googleapis.com") return Response.json({
        sub: "student-fixture", email: "student@example.test", email_verified: true,
      });
      if (url.hostname !== "classroom.googleapis.com") throw new Error("Unexpected provider call.");
      if (disabled) return Response.json({ error: { details: [{ reason: "SERVICE_DISABLED" }] } }, { status: 403 });
      if (url.pathname === "/v1/courses") {
        assert.equal(url.searchParams.get("studentId"), "me");
        return Response.json({ courses: [{ id: "course-1", name: "Reading" }] });
      }
      if (url.pathname.endsWith("/studentSubmissions")) return Response.json({
        studentSubmissions: [{ courseWorkId: "work-1", state: submissionState, late: false }],
      });
      return Response.json({ courseWork: [
        { id: "work-1", title: "Read chapter one", state: "PUBLISHED", alternateLink: "https://classroom.google.com/c/1",
          dueDate: { year: 2026, month: 12, day: 2 }, dueTime: { hours: 15 } },
        { id: "work-2", title: "Independent reading", state: "PUBLISHED" },
      ] });
    };
    const authorization = new URL(await beginClassroomConsent(householdId, memberId));
    assert.equal(authorization.searchParams.get("scope")?.includes("gmail"), false);
    assert.match(authorization.searchParams.get("redirect_uri")!, /\/classroom\/callback$/);
    const state = authorization.searchParams.get("state")!;
    await assert.rejects(finishClassroomConsent(otherHousehold, state, "fixture-code"), /expired|another household/);
    await finishClassroomConsent(householdId, state, "fixture-code");
    await assert.rejects(finishClassroomConsent(householdId, state, "fixture-code"), /expired/);
    await assert.rejects(classroomAccess(otherHousehold, memberId), /Connect/);
    const result = await syncClassroomHomework(householdId, memberId);
    assert.equal(result.imported, 2);
    const rows = () => db.select().from(assignments).where(and(eq(assignments.householdId, householdId), eq(assignments.source, "classroom")));
    assert.equal((await rows()).find(r => r.title === "Independent reading")?.dueDate, null);
    submissionState = "TURNED_IN";
    await syncClassroomHomework(householdId, memberId);
    assert.equal((await rows()).length, 2);
    assert.equal((await rows()).find(r => r.title === "Read chapter one")?.completed, true);
    assert.equal((await db.select().from(assignments).where(eq(assignments.id, manual!.id)))[0]?.completed, false);
    disabled = true;
    await assert.rejects(syncClassroomHomework(householdId, memberId), /Google Classroom API is disabled/);
    assert.equal((await rows()).length, 2);
    const [connection] = await db.select().from(classroomConnections).where(eq(classroomConnections.householdId, householdId));
    assert.equal(connection?.leaseUntil, null);
    assert.match(connection?.lastError ?? "", /Google Classroom API is disabled/);
    await db.delete(classroomConnections).where(eq(classroomConnections.householdId, householdId));
    assert.equal((await rows()).length, 2);
    assert((await rows()).every(r => r.classroomConnectionId === null));
    assert.equal((await db.select().from(googleConnections).where(eq(googleConnections.householdId, householdId)))[0]?.encryptedTokens, "untouched-parent-token-fixture");
  } finally {
    globalThis.fetch = originalFetch;
    await cleanup();
    client.close();
  }
});
