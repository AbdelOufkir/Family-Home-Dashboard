import { db, settings } from "@workspace/db";
import { eq } from "drizzle-orm";
import { GetSettingsResponse } from "@workspace/api-zod";

export const defaultSettings = {
  familyName: "Our family", city: "New York", latitude: 40.7128, longitude: -74.006,
  timezone: "America/New_York", method: "NorthAmerica", asr: "Shafi",
  showHijri: true, demo: true,
};
export async function getHousehold() {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1));
  return GetSettingsResponse.parse(row?.value ?? defaultSettings);
}
export function localDay(time: Date | string, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(time));
}
