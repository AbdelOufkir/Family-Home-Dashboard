import { randomUUID } from "node:crypto";

type Announcement = {
  id: string;
  message: string;
  startsAt: number;
  expiresAt: number;
  chime: boolean;
  readAloud: boolean;
  playCount: number | "until-expiry";
};

// Sakina serves one process. Keep only the current message, never a history.
const messages = new Map<string, Announcement>();

export function current(household: string, now = Date.now()) {
  const item = messages.get(household);
  if (item && item.expiresAt <= now) messages.delete(household);
  return messages.get(household) ?? null;
}

export function publish(household: string, input: unknown, now = Date.now()) {
  if (!input || typeof input !== "object") return null;
  const { message, duration, delay, chime, readAloud = false, playCount = 1 } = input as Record<string, unknown>;
  if (typeof message !== "string" || !message.trim() || message.length > 180 ||
      typeof duration !== "number" || ![30, 60, 120, 300].includes(duration) ||
      typeof delay !== "number" || ![0, 5, 10, 15].includes(delay) ||
      typeof chime !== "boolean" || typeof readAloud !== "boolean") return null;

  if (playCount !== "until-expiry" &&
      (typeof playCount !== "number" || !Number.isSafeInteger(playCount) || playCount < 1)) return null;

  const startsAt = now + delay * 60_000;
  const item: Announcement = {
    id: randomUUID(), message: message.trim().replace(/\s+/gu, " "),
    startsAt, expiresAt: startsAt + duration * 1000, chime, readAloud, playCount,
  };
  messages.set(household, item);
  const cleanup = setTimeout(() => dismiss(household, item.id), item.expiresAt - now);
  cleanup.unref();
  return item;
}

export function dismiss(household: string, id: string) {
  if (messages.get(household)?.id === id) messages.delete(household);
}
