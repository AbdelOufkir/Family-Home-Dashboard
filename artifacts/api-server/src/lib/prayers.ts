import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from "adhan";
import { getHousehold, localDay } from "./household";

export async function prayerSchedule(householdId: string) {
  const s = await getHousehold(householdId);
  const now = new Date();
  const day = localDay(now, s.timezone);
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y!, m! - 1, d!);
  const params = CalculationMethod[s.method]();
  params.madhab = s.asr === "Hanafi" ? Madhab.Hanafi : Madhab.Shafi;
  const coords = new Coordinates(s.latitude, s.longitude);
  const times = new PrayerTimes(coords, date, params);
  const prayers = [
    { name: "Fajr", time: times.fajr }, { name: "Dhuhr", time: times.dhuhr },
    { name: "Asr", time: times.asr }, { name: "Maghrib", time: times.maghrib },
    { name: "Isha", time: times.isha },
  ];
  date.setDate(date.getDate() + 1);
  const tomorrow = new PrayerTimes(coords, date, params);
  const next = prayers.find(p => p.time > now) ?? { name: "Fajr", time: tomorrow.fajr };
  if (prayers.some(p => !Number.isFinite(p.time.getTime()))) {
    throw new Error("Prayer times unavailable for this location. Review calculation settings.");
  }
  return {
    date: day, timezone: s.timezone, location: s.city, configured: !s.demo,
    prayers: prayers.map(p => ({ name: p.name, time: p.time.toISOString() })),
    nextPrayer: next.name, nextPrayerAt: next.time.toISOString(),
    sunrise: times.sunrise.toISOString(),
    hijriDate: new Intl.DateTimeFormat("en-US-u-ca-islamic-umalqura", {
      day: "numeric", month: "long", year: "numeric", timeZone: s.timezone,
    }).format(now),
  };
}
