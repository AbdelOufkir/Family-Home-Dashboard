import type { HomeworkRun } from "@workspace/db";
import { startRun, countReason, history, finishRun } from "./homework-log";
import { assess, aiSettings, expireChecks, sanitize } from "./homework-ai";
import { randomUUID } from "node:crypto";
import { and, eq, or, sql } from "drizzle-orm";
import { z } from "zod";
import { assignments, db, homeworkInboxes, homeworkReviews, members } from "@workspace/db";
import { config, exchange, mailContext, openGoogleData, sealGoogleData } from "./google-auth";
import { googleJson, GoogleApiError } from "./google-http";
import { getHousehold, localDay } from "./household";
import { inputError, listHouseholdPlugins } from "./plugins";
import { parseHomework } from "./homework-parser";

export const inboxFor = async (id: string) =>
  (await db.select().from(homeworkInboxes).where(eq(homeworkInboxes.householdId, id)))[0];
export const schoolEnabled = async (id: string) =>
  (await listHouseholdPlugins(id)).some(p => p.id === "schoolwork" && p.enabled);
export function refreshToken(id: string, blob: string) {
  return z.object({ refresh_token: z.string() }).parse(openGoogleData(blob, mailContext(id))).refresh_token;
}
const part = z.object({ mimeType: z.string(), filename: z.string().optional(), body: z.object({ data: z.string().optional() }) });
const message = z.object({ internalDate: z.string(), payload: part.extend({
  headers: z.array(z.object({ name: z.string(), value: z.string() })),
  parts: z.array(part).optional(),
}) });
const root = "https://gmail.googleapis.com/gmail/v1/users/me/messages";
const running = new Set<string>();

async function readAssignment(token: string, id: string, address: string, zone: string, householdId: string, names: string[], run: HomeworkRun) {
  const { payload, internalDate } = message.parse(await googleJson(root + "/" + encodeURIComponent(id) + "?format=full", token, "Gmail"));
  const header = (key: string) => payload.headers.find(h => h.name.toLowerCase() === key)?.value.trim().toLowerCase();
  const mailbox = (value = "") => value.match(/<([^<>]+)>$/)?.[1] ?? value;
  if (mailbox(header("from")) !== "no-reply@classroom.google.com" || mailbox(header("to")) !== address) { countReason(run, "address mismatch"); return null; }
  const data = [payload, ...payload.parts ?? []].find(p => p.mimeType === "text/plain" && !p.filename)?.body.data;
  if (!data || data.length > 150000) { countReason(run, "unsupported body"); return null; }
  const sent = Number(internalDate);
  const day = localDay(new Date(sent), zone);
  const body = Buffer.from(data, "base64url").toString("utf8");
  const parsed = parseHomework(body, day);
  const assessment = await assess(householdId, id, parsed, sanitize(body, names), day);
  if (assessment.diagnostic) countReason(run, assessment.diagnostic);
  if (assessment.fallback) run.status = "warning";
  if (!parsed) countReason(run, "no structured assignment");
  return { ...assessment, sent, key: parsed?.key ?? "notice:" + id };
}

export async function syncInbox(id: string, trigger: HomeworkRun["trigger"] = "manual") {
  if (running.has(id)) throw inputError("A homework sync is already running.", 409);
  running.add(id);
  try {
    const row = await inboxFor(id);
    if (!row || !Object.keys(row.recipients).length) return 0;
    const ai = aiSettings();
    const run = startRun(trigger, ai.enabled ? ai.model : null);
    const current = and(eq(homeworkInboxes.householdId, id), eq(homeworkInboxes.revision, row.revision));
    try {
      if (!await schoolEnabled(id)) {
        run.status = "paused";
        throw inputError("Enable Schoolwork to sync assignments.");
      }
      run.stage = "Google authorization";
      const { client_id, client_secret } = config();
      const token = await exchange({ client_id, client_secret, grant_type: "refresh_token",
        refresh_token: refreshToken(id, row.encryptedTokens) });
      run.stage = "load settings";
      const zone = (await getHousehold(id)).timezone;
      const today = localDay(new Date(), zone);
      await expireChecks();
      const seen = new Set(row.processed);
      const work: (NonNullable<Awaited<ReturnType<typeof readAssignment>>> & { memberId: number })[] = [];
      const family = await db.select().from(members).where(eq(members.householdId, id));
      for (const [address, memberId] of Object.entries(row.recipients)) {
        if (!family.some(m => m.id === memberId && m.role === "child")) { countReason(run, "unlinked child"); continue; }
        run.stage = "Gmail search";
        const url = new URL(root);
        const subjects = ["New assignment", "Updated assignment", "New question", "Updated question", "Due tomorrow"];
        if (aiSettings().enabled) subjects.push("New announcement", "New material", "Updated material");
        const filter = subjects.map(s => 'subject:"' + s + '"').join(" ");
        url.searchParams.set("q", `newer_than:14d from:no-reply@classroom.google.com to:${address} {${filter}}`);
        url.searchParams.set("maxResults", "100");
        const page = z.object({ nextPageToken: z.string().optional(), messages: z.array(z.object({ id: z.string() })).optional() })
          .parse(await googleJson(url, token.access_token, "Gmail"));
        const pending = (page.messages ?? []).filter(m => !seen.has(m.id));
        run.matched += page.messages?.length ?? 0;
        run.seen += (page.messages?.length ?? 0) - pending.length;
        if (page.nextPageToken) { run.status = "warning"; countReason(run, "Gmail result limit reached"); }
        run.stage = "read and validate";
        for (let i = 0; i < pending.length; i += 4) {
          const batch = await Promise.allSettled(pending.slice(i, i + 4).map(async m => {
            const item = await readAssignment(token.access_token, m.id, address, zone, id, family.map(f => f.name), run);
            seen.add(m.id);
            return item && { ...item, memberId };
          }));
          for (const item of batch) {
            if (item.status === "rejected") throw item.reason;
            if (item.value) work.push(item.value);
          }
        }
      }
      run.stage = "save assignments";
      return await db.transaction(async tx => {
        const saved = await tx.update(homeworkInboxes).set({
          processed: [...seen].slice(-2000), synced: Date.now(), lastError: work.some(w => w.fallback) ? "Some notices used rules only. Check API availability, message size and the AI budget." : null, revision: randomUUID(),
          ...(token.refresh_token ? { encryptedTokens: sealGoogleData({ refresh_token: token.refresh_token }, mailContext(id)) } : {}),
        }).where(current).returning({ id: homeworkInboxes.householdId });
        if (!saved.length) throw inputError("The homework connection changed. Retry sync.");
        let count = 0;
        const latest = new Map<string, typeof work[number]>();
        for (const entry of work.sort((a,b) => a.sent - b.sent)) {
          latest.set(`mail:${id}:${entry.memberId}:${entry.key}`, entry);
        }
        countReason(run, "superseded notices", work.length - latest.size);
        for (const [externalKey, entry] of latest) {
          const { memberId, sent, reviews, publish } = entry;
          if (!publish && !reviews.length) { countReason(run, "no task extracted"); continue; }
          const prefix = externalKey + ":extra:";
          await tx.delete(homeworkReviews).where(and(eq(homeworkReviews.householdId, id), or(
            eq(homeworkReviews.externalKey, externalKey),
            sql`substr(${homeworkReviews.externalKey}, 1, ${prefix.length}) = ${prefix}`,
          )));
          run.reviews += reviews.length;
          for (const [index, review] of reviews.entries()) {
            const reviewId = randomUUID();
            const reviewKey = index === 0 ? externalKey : externalKey + ":extra:" + index;
            await tx.insert(homeworkReviews).values({ id: reviewId, memberId, householdId: id, sent,
              externalKey: reviewKey, payload: sealGoogleData({ ...review, runId: run.runId }, reviewId) });
          }
          if (!publish) continue;
          const item = { ...publish, memberId };
          // Old notifications don't tell us whether the child submitted the work.
          if (item.dueDate && item.dueDate < today) {
            const updated = await tx.update(assignments).set({ dueDate: item.dueDate })
              .where(eq(assignments.externalKey, externalKey)).returning({ id: assignments.id });
            countReason(run, updated.length ? "past deadline updated" : "past deadline skipped");
            continue;
          }
          await tx.insert(assignments).values({ ...item, householdId: id, externalKey, source: "classroom-email" })
            .onConflictDoUpdate({ target: assignments.externalKey, set: { title: item.title, dueDate: item.dueDate, subject: item.subject } });
          count++;
        }
        run.applied = count;
        run.stage = "complete";
        await tx.update(homeworkInboxes).set({ runs: history(run, row.runs) }).where(eq(homeworkInboxes.householdId, id));
        return count;
      });
    } catch (error) {
      run.applied = run.reviews = 0;
      if (run.status !== "paused") run.status = "failed";
      if (run.stage === "complete") run.stage = "commit";
      const reason = error instanceof GoogleApiError ? error.message :
        "Homework sync failed. Check Gmail API access and reconnect the homework inbox if needed.";
      await db.update(homeworkInboxes).set({ runs: history(run, row.runs), lastError: run.status === "paused" ? null : reason })
        .where(current);
      if (run.status === "paused") {
        if (trigger === "manual") throw error;
        return 0;
      }
      throw inputError(reason, 502);
    } finally { finishRun(run); }
  } finally {
    running.delete(id);
  }
}
