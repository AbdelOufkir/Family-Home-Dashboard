import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { runMigrations } from "@workspace/db";
import { aiSettings, assess, reconcile, sanitize, type Parsed, type Validator } from "./homework-ai";
import { parseHomework } from "./homework-parser";

const parsed: Parsed = { title: "Read Lesson 2", subject: "English", kind: "homework", dueDate: "2027-01-04",
  sourceUrl: "https://classroom.google.com/c/abc/a/xyz/details", key: "abc:xyz" };
const text = "English New assignment Read Lesson 2 Due Jan 4";
const task = { title: parsed.title, subject: parsed.subject, kind: "homework" as const, dueDate: parsed.dueDate,
  evidence: parsed.title, dateEvidence: "Due Jan 4" };
const good = { decision: "task" as const, items: [task] };

test("Question and reminder templates use explicit dates and stable Classroom identifiers", () => {
  const body = "English\n<link>\nDue tomorrow\nRead Lesson 2\nDue Jan 4\nhttps://classroom.google.com/c/abc/a/xyz/submissions/by-status";
  assert.deepEqual(parseHomework(body, "2026-12-23"), parsed);
  const question = body.replace("Due tomorrow", "New question").replace("/a/", "/sa/").replace("submissions/by-status","details");
  assert.equal(parseHomework(question,"2026-12-23")?.dueDate, "2027-01-04");
});

test("Only grounded agreement publishes. Ambiguous or negated work requires a parent.", () => {
  assert.deepEqual(reconcile(parsed, text, good).publish, parsed);
  const shortened = reconcile(parsed, text, { decision: "task", items: [{ ...task, title: "Lesson 2" }] });
  assert.equal(shortened.publish, undefined);
  assert.equal(shortened.reviews[0]?.reason, "Review needed — title differs.");
  for (const item of [{ ...task, dateEvidence:"Due Jan 5" }, { ...task, dueDate: null }, { ...task, evidence:"invented" }]) {
    const check = reconcile(parsed, text, { decision:"task", items:[item] });
    assert.equal(check.publish, undefined);
    assert.equal(check.reviews.length, 1);
  }
  assert.equal(reconcile(null, text, good).reviews.length, 1);
  assert.equal(reconcile(parsed, text, { decision:"cancel", items:[] }).publish, undefined);
  assert.equal(reconcile(null, text, { decision:"ignore", items:[] }).reviews.length, 0);
  assert.equal(reconcile(parsed, text, { decision:"task", items:[task, {...task, kind:"test"}] }).reviews.length, 2);
});

test("Strip links, addresses, member names, footer and common teacher titles", () => {
  const stripped = sanitize("English Ms. Teacher\nStudent Name student@example.test https://example.test/private\nDue Jan 4\nSee details\nprivate", ["Student Name"]);
  assert.equal(stripped,"English [teacher] [student] [student] Due Jan 4");
});

test("AI is opt-in, cached across retries, capped before dispatch, and falls back during failure", async () => {
  await runMigrations();
  const id = randomUUID();
  const day = "2026-12-20";
  let calls = 0;
  const validate: Validator = async () => { calls++; return good; };
  const old = process.env;
  process.env = { ...old, HOMEWORK_AI_ENABLED: "false", OPENAI_API_KEY: "fixture", HOMEWORK_AI_MONTHLY_CENTS:"2" };
  try {
    await assess(id, "1", parsed, text, day, validate);
    assert.equal(calls, 0);
    process.env.HOMEWORK_AI_ENABLED = "true";
    for (let i = 0; i < 2; i++) assert.equal((await assess(id, "1", parsed, text, day, validate)).fallback, undefined);
    assert.equal(calls, 1);
    const failure = await assess(id, "2", parsed, text, day, async () => { throw new Error("unavailable"); });
    assert.equal(failure.publish, parsed);
    assert.equal(failure.fallback, true);
    const exhausted = await assess(id, "3", parsed, text, day, validate);
    assert.equal(exhausted.fallback, true);
    assert.equal(exhausted.diagnostic, "AI budget exhausted");
    assert.equal(calls, 1);
  } finally { process.env = old; }
});

test("Undated classwork needs review even without paid validation", async () => {
  const old = process.env;
  process.env = { ...old, HOMEWORK_AI_ENABLED: "false" };
  try {
    const check = await assess("home", "sample", { ...parsed, title: "CW 3", dueDate: null }, text, "2026-12-20");
    assert.equal(check.publish, undefined);
    assert.equal(check.reviews.length, 1);
  } finally { process.env = old; }
});

test("Responses API adapter requests strict JSON without storing responses", async () => {
  const old = process.env;
  const original = globalThis.fetch;
  process.env = { ...old, HOMEWORK_AI_ENABLED: "true", AGENT_KEY: "agent-fixture", OPENAI_API_KEY: "fixture", HOMEWORK_AI_MONTHLY_CENTS: "2" };
  let request;
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer agent-fixture");
      request = { url, body: JSON.parse(String(init?.body)) };
      return Response.json({ status: "completed", output: [{ type: "message", content: [
        { type: "output_text", text: JSON.stringify(good) },
      ] }] });
    };
    const value = await assess(randomUUID(), "sample", parsed, text, "2026-12-20");
    assert.equal(value.fallback, undefined);
    const call = request as unknown as { url: string; body: { store: boolean; text: { format: { strict: boolean } } } };
    assert.equal(call.url, "https://api.openai.com/v1/responses");
    assert.equal(call.body.store, false);
    assert.equal(call.body.text.format.strict, true);
  } finally { process.env = old; globalThis.fetch = original; }
});

test("Homework checks accept either server key and still require opt-in", () => {
  const old = process.env;
  process.env = { AGENT_KEY: "fixture" };
  try {
    assert.equal(aiSettings().enabled, false);
    process.env.HOMEWORK_AI_ENABLED = "true";
    assert.equal(aiSettings().enabled, true);
    process.env.AGENT_KEY = "  ";
    assert.equal(aiSettings().enabled, false);
    process.env.OPENAI_API_KEY = "fallback";
    assert.equal(aiSettings().enabled, true);
    assert.ok(!JSON.stringify(aiSettings()).includes("fallback"));
  } finally { process.env = old; }
});
