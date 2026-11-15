import { z } from "zod";

type GoogleService = "Google Calendar" | "Gmail" | "Google Classroom";
const providerError = z.object({
  error: z.object({
    status: z.string().optional(),
    errors: z.array(z.object({ reason: z.string().optional() })).optional(),
    details: z.array(z.object({ reason: z.string().optional() })).optional(),
  }),
});

export class GoogleApiError extends Error {
  readonly status = 502;
  readonly expose = true;
}

/** Only map recognized reason codes; never expose Google's raw payload or headers. */
export function googleApiError(service: GoogleService, status: number, payload: unknown) {
  const parsed = providerError.safeParse(payload);
  const error = parsed.success ? parsed.data.error : undefined;
  const reasons = new Set([
    error?.status,
    ...(error?.errors?.map(item => item.reason) ?? []),
    ...(error?.details?.map(item => item.reason) ?? []),
  ]);
  const api = service === "Gmail" ? "Gmail API" : `${service} API`;
  if (status === 403 && (reasons.has("SERVICE_DISABLED") || reasons.has("accessNotConfigured"))) {
    return new GoogleApiError(`${api} is disabled in the Google Cloud project used by this OAuth client. Enable it in APIs & Services → Library, wait a few minutes, then press Sync now. Reconnecting is not required for API enablement.`);
  }
  if (status === 429 || reasons.has("RESOURCE_EXHAUSTED") ||
      ["rateLimitExceeded", "userRateLimitExceeded", "dailyLimitExceeded", "quotaExceeded"].some(r => reasons.has(r))) {
    return new GoogleApiError(`${service} has reached a request or usage limit. Wait before trying Sync now again.`);
  }
  if (status === 401) {
    return new GoogleApiError(`${service} rejected the saved authorization. Reconnect your Google account and approve access.`);
  }
  if (status === 403 && (reasons.has("ACCESS_TOKEN_SCOPE_INSUFFICIENT") || reasons.has("insufficientPermissions"))) {
    return new GoogleApiError(service === "Google Classroom"
      ? "Google Classroom read permission is missing. Reconnect this child's school account and approve courses and coursework read access."
      : `${service} read permission is missing. Reconnect Google and approve both Calendar read-only and Gmail metadata access.`);
  }
  if (status === 403 && reasons.has("domainPolicy")) {
    return new GoogleApiError(`${service} access is blocked by your Google Workspace policy. Ask your Workspace administrator to allow this app.`);
  }
  if (status === 403) {
    return new GoogleApiError(`${service} denied this request. Check that the ${api} is enabled in the OAuth client's project and that your account or Workspace policy permits access.`);
  }
  return new GoogleApiError(`${service} could not complete the request. Please try again later.`);
}

export async function googleJson(url: URL | string, token: string, service: GoogleService): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    throw googleApiError(service, response.status, payload);
  }
  return response.json();
}
