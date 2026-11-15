import type { Assignment } from "@workspace/api-client-react";
import { dayKey } from "./time";

export const isImported = (a: Assignment) => a.source === "classroom";

/** Imported rows can be deleted only once their Classroom connection is gone. */
export const canDelete = (a: Assignment) => !isImported(a) || a.classroomConnectionId == null;

/** Household-day key of the real deadline, or null when there is none. dueAt (actual instant) wins over dueDate. */
export function deadlineKey(a: Assignment, tz: string): string | null {
  if (a.dueAt) {
    const d = new Date(a.dueAt);
    if (!Number.isNaN(d.getTime())) return dayKey(d, tz);
  }
  return a.dueDate || null;
}

/** Classroom deadlines are instants, so today's work can already be overdue. */
export function deadlineHasPassed(a: Assignment, now = Date.now()): boolean {
  if (a.completed || !a.dueAt) return false;
  const deadline = new Date(a.dueAt).getTime();
  return Number.isFinite(deadline) && deadline < now;
}

/** Sort: dated first by deadline, undated last, then title. */
export function compareDue(tz: string) {
  return (a: Assignment, b: Assignment) => {
    const ka = deadlineKey(a, tz);
    const kb = deadlineKey(b, tz);
    if (ka && kb) return ka.localeCompare(kb) || (a.dueAt ?? "").localeCompare(b.dueAt ?? "") || a.title.localeCompare(b.title);
    if (ka) return -1;
    if (kb) return 1;
    return a.title.localeCompare(b.title);
  };
}

/** Only HTTPS links on classroom.google.com are allowed out. */
export function safeClassroomUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === "classroom.google.com" ? u.href : null;
  } catch {
    return null;
  }
}

const STATE_LABEL: Record<string, string> = {
  NEW: "Not started",
  CREATED: "Not turned in",
  TURNED_IN: "Turned in",
  RETURNED: "Returned",
  RECLAIMED_BY_STUDENT: "Unsubmitted",
  UNKNOWN: "Status unknown",
};

export function submissionLabel(a: Assignment): string {
  const s = a.submissionState ?? "UNKNOWN";
  return STATE_LABEL[s] ?? STATE_LABEL.UNKNOWN;
}
