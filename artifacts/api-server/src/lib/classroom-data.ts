import { z } from "zod";

export const classroomWorkSchema = z.object({
  id: z.string().min(1), title: z.string(), description: z.string().optional(),
  alternateLink: z.string().optional(), state: z.string().optional(),
  dueDate: z.object({ year: z.number().int(), month: z.number().int().min(1).max(12), day: z.number().int().min(1).max(31) }).optional(),
  dueTime: z.object({
    hours: z.number().int().min(0).max(23).optional(),
    minutes: z.number().int().min(0).max(59).optional(),
    seconds: z.number().int().min(0).max(59).optional(),
  }).optional(),
});
export const classroomSubmissionSchema = z.object({
  courseWorkId: z.string(), state: z.string().optional(), late: z.boolean().optional(),
});
export function classroomDeadline(work: z.infer<typeof classroomWorkSchema>, timezone: string) {
  if (!work.dueDate) return { dueAt: null, dueDate: null };
  const { year, month, day } = work.dueDate;
  const dueAt = new Date(Date.UTC(year, month - 1, day,
    work.dueTime?.hours ?? 0, work.dueTime?.minutes ?? 0, work.dueTime?.seconds ?? 0));
  if (dueAt.getUTCFullYear() !== year || dueAt.getUTCMonth() !== month - 1 || dueAt.getUTCDate() !== day) {
    throw new Error("Invalid Classroom deadline.");
  }
  const parts = new Intl.DateTimeFormat("en", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(dueAt);
  const part = (name: string) => parts.find(p => p.type === name)!.value;
  return { dueAt, dueDate: `${part("year")}-${part("month")}-${part("day")}` };
}
export function classroomSourceUrl(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "classroom.google.com" && !url.username && !url.password ? url.toString() : null;
  } catch { return null; }
}
export function classroomSubmission(state: string | undefined) {
  const known = ["NEW", "CREATED", "TURNED_IN", "RETURNED", "RECLAIMED_BY_STUDENT"];
  return { submissionState: known.includes(state ?? "") ? state! : "UNKNOWN",
    completed: state === "TURNED_IN" || state === "RETURNED" };
}
