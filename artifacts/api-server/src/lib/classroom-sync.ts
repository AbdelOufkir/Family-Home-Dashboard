import { and, eq, isNull, lt, or } from "drizzle-orm";
import { db, classroomConnections, assignments, households } from "@workspace/db";
import { z } from "zod";
import { classroomAccess, requireClassroom, requireClassroomMember } from "./classroom-auth";
import { googleJson } from "./google-http";
import { inputError } from "./plugins";
import { getHousehold } from "./household";
import { classroomDeadline, classroomSourceUrl, classroomSubmission, classroomWorkSchema, classroomSubmissionSchema } from "./classroom-data";

/** Bounded full-page reads; exceeding a bound fails before any coursework is saved. */
async function pages<T>(path: string, key: string, schema: z.ZodType<T>, token: string, deadline: number, params: Record<string, string> = {}) {
  const items: T[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 10; page++) {
    if (Date.now() > deadline) throw inputError("Classroom took too long to respond. No partial homework import was saved.", 504);
    const url = new URL(`https://classroom.googleapis.com/v1/${path}`);
    url.search = new URLSearchParams({ pageSize: "100", ...params, ...(pageToken ? { pageToken } : {}) }).toString();
    const result = z.object({ nextPageToken: z.string().optional() }).passthrough().parse(
      await googleJson(url, token, "Google Classroom"));
    items.push(...z.array(schema).parse(result[key] ?? []));
    pageToken = result.nextPageToken;
    if (!pageToken) return items;
  }
  throw inputError("This Classroom account exceeds the supported coursework page limit. No partial import was saved.", 422);
}
export async function syncClassroomHomework(householdId: string, memberId: number) {
  await requireClassroomMember(householdId, memberId);
  await requireClassroom(householdId);
  const [lease] = await db.update(classroomConnections).set({ leaseUntil: new Date(Date.now() + 120000) }).where(and(
    eq(classroomConnections.householdId, householdId), eq(classroomConnections.memberId, memberId),
    or(isNull(classroomConnections.leaseUntil), lt(classroomConnections.leaseUntil, new Date())),
  )).returning();
  if (!lease) throw inputError("Connect this child's school account first, or wait for their current sync to finish.", 409);
  try {
    const { row, token } = await classroomAccess(householdId, memberId);
    if (row.revision !== lease.revision) throw inputError("The Classroom connection changed. Try again.", 409);
    const deadline = Date.now() + 90000;
    const preferences = await getHousehold(householdId);
    const courses = await pages("courses", "courses", z.object({ id: z.string(), name: z.string() }), token, deadline,
      { studentId: "me", courseStates: "ACTIVE", fields: "courses(id,name),nextPageToken" });
    if (courses.length > 30) throw inputError("More than 30 active courses were returned. No partial import was saved.", 422);
    const records: (typeof assignments.$inferInsert)[] = [];
    for (const course of courses) {
      const path = `courses/${encodeURIComponent(course.id)}/courseWork`;
      const work = await pages(path, "courseWork", classroomWorkSchema, token, deadline, {
        fields: "courseWork(id,title,description,alternateLink,state,dueDate,dueTime),nextPageToken",
      });
      const submissions = await pages(`${path}/-/studentSubmissions`, "studentSubmissions", classroomSubmissionSchema, token, deadline, {
        userId: "me", fields: "studentSubmissions(courseWorkId,state,late),nextPageToken",
      });
      const byId = new Map(submissions.map(s => [s.courseWorkId, s]));
      for (const item of work) {
        if (item.state && item.state !== "PUBLISHED") continue;
        const submission = byId.get(item.id);
        records.push({
          householdId, memberId, title: (item.title || "Classroom assignment").slice(0, 200),
          subject: (course.name || "Classroom").slice(0, 80), kind: "homework",
          notes: (item.description ?? "").slice(0, 2000),
          ...classroomDeadline(item, preferences.timezone), ...classroomSubmission(submission?.state),
          late: submission?.late ?? false, source: "classroom", sourceUrl: classroomSourceUrl(item.alternateLink),
          externalKey: `${householdId}:classroom:${memberId}:${row.accountId}:${course.id}:${item.id}`,
          classroomConnectionId: row.id,
        });
        if (records.length > 1000) throw inputError("More than 1,000 Classroom assignments were returned. No partial import was saved.", 422);
      }
    }
    const syncedAt = new Date();
    await db.transaction(async tx => {
      await tx.select().from(households).where(eq(households.id, householdId)).for("update");
      await requireClassroom(householdId);
      const [active] = await tx.select().from(classroomConnections).where(and(
        eq(classroomConnections.householdId, householdId), eq(classroomConnections.memberId, memberId),
      )).for("update");
      if (!active || !active.leaseUntil || active.revision !== lease.revision ||
          active.leaseUntil?.getTime() !== lease.leaseUntil?.getTime() ||
          active.leaseUntil.getTime() <= Date.now()) {
        throw inputError("Classroom changed or the sync expired. Retry without changing accounts.", 409);
      }
      for (const record of records) {
        await tx.insert(assignments).values(record).onConflictDoUpdate({ target: assignments.externalKey, set: {
          title: record.title, subject: record.subject, notes: record.notes, dueAt: record.dueAt,
          dueDate: record.dueDate, completed: record.completed, submissionState: record.submissionState,
          late: record.late, sourceUrl: record.sourceUrl, classroomConnectionId: active.id,
        } });
      }
      await tx.update(classroomConnections).set({ lastSyncedAt: syncedAt, lastError: null, leaseUntil: null })
        .where(eq(classroomConnections.id, active.id));
    });
    return { imported: records.length, syncedAt: syncedAt.toISOString() };
  } catch (error) {
    const message = error instanceof Error && "expose" in error && error.expose === true
      ? error.message : "Classroom synchronization failed. No partial homework import was saved.";
    await db.update(classroomConnections).set({ leaseUntil: null, lastError: message }).where(and(
      eq(classroomConnections.id, lease.id), eq(classroomConnections.revision, lease.revision),
      eq(classroomConnections.leaseUntil, lease.leaseUntil!),
    ));
    const status = error && typeof error === "object" && "status" in error &&
      typeof error.status === "number" && error.status >= 400 && error.status < 600 ? error.status : 502;
    throw Object.assign(new Error(message), { status, expose: true });
  }
}
