import assert from "node:assert/strict";
import { test } from "node:test";
import { googleApiError, googleJson } from "./google-http";

test("disabled Calendar API has an actionable, service-specific error", () => {
  const error = googleApiError("Google Calendar", 403, {
    error: { errors: [{ reason: "accessNotConfigured" }], message: "private-provider-detail" },
  });
  assert.match(error.message, /Google Calendar API is disabled/);
  assert.match(error.message, /Reconnecting is not required/);
  assert.doesNotMatch(error.message, /private-provider-detail/);
  assert.equal(error.status, 502);
  assert.equal(error.expose, true);
});

test("modern disabled-service reasons identify Gmail separately", () => {
  const error = googleApiError("Gmail", 403, { error: { details: [{ reason: "SERVICE_DISABLED" }] } });
  assert.match(error.message, /Gmail API is disabled/);
});

test("permissions, authorization, policy, limits and generic failures are distinct", () => {
  assert.match(googleApiError("Gmail", 403, { error: { details: [{ reason: "ACCESS_TOKEN_SCOPE_INSUFFICIENT" }] } }).message, /read permission is missing/);
  assert.match(googleApiError("Google Calendar", 401, {}).message, /Reconnect/);
  assert.match(googleApiError("Gmail", 403, { error: { errors: [{ reason: "domainPolicy" }] } }).message, /Workspace administrator/);
  assert.match(googleApiError("Gmail", 429, null).message, /usage limit/);
  assert.match(googleApiError("Gmail", 403, "untrusted-body").message, /Gmail denied/);
  assert.match(googleApiError("Google Calendar", 503, null).message, /Google Calendar could not/);
});

test("HTTP client passes successful JSON and sanitizes unsuccessful payloads", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json({ items: [] });
    assert.deepEqual(await googleJson("https://example.test", "test-only-token", "Google Calendar"), { items: [] });
    globalThis.fetch = async () => Response.json({
      error: { details: [{ reason: "SERVICE_DISABLED" }], message: "must-not-leak" },
    }, { status: 403 });
    await assert.rejects(googleJson("https://example.test", "test-only-token", "Gmail"), error => {
      assert(error instanceof Error);
      assert.match(error.message, /Gmail API is disabled/);
      assert.doesNotMatch(error.message, /must-not-leak|test-only-token/);
      return true;
    });
    globalThis.fetch = async () => new Response("private-non-json-body", { status: 403 });
    await assert.rejects(googleJson("https://example.test", "test-only-token", "Gmail"), /Gmail denied/);
  } finally {
    globalThis.fetch = original;
  }
});
