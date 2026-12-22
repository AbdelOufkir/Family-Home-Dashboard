import { z } from "zod";
import { ayahCount } from "./quran-progress";
import { cached, fetchPublicText } from "./external";

const base = "https://api.alquran.cloud/v1";
const edition = "quran-uthmani";
const source = "Al Quran Cloud";
const metadata = z.object({ number: z.number().int(), name: z.string().min(1), englishName: z.string().min(1), numberOfAyahs: z.number().int() });
const verse = z.object({ numberInSurah: z.number().int(), text: z.string().min(1).max(10000) });
const chapter = metadata.extend({ edition: z.object({ identifier: z.literal(edition), language: z.literal("ar") }), ayahs: z.array(verse) });

export function parseQuranCatalog(raw: unknown) {
  const data = z.object({ code: z.literal(200), data: z.array(metadata).length(114) }).parse(raw).data;
  if (data.some((s, i) => s.number !== i + 1 || s.numberOfAyahs !== ayahCount(s.number))) throw new Error("Unexpected Quran catalog");
  return data;
}
export function parseQuranChapter(raw: unknown, surah: number) {
  const total = ayahCount(surah);
  const data = z.object({ code: z.literal(200), data: chapter }).parse(raw).data;
  if (data.number !== surah || data.numberOfAyahs !== total || data.ayahs.length !== total ||
      data.ayahs.some((a, i) => a.numberInSurah !== i + 1 || !/\p{Script=Arabic}/u.test(a.text))) throw new Error("Unexpected Quran chapter");
  // The CDN uses absolute ayah numbering, not verse numbers within a surah.
  let offset = 0;
  for (let previous = 1; previous < surah; previous++) offset += ayahCount(previous);
  const ayahs = data.ayahs.map(a => ({
    ...a,
    audioUrl: "https://cdn.islamic.network/quran/audio/128/ar.husary/" + (offset + a.numberInSurah) + ".mp3",
  }));
  return { number: data.number, name: data.name, englishName: data.englishName, numberOfAyahs: total, ayahs, edition, source, reciter: "Mahmoud Khalil Al-Husary" };
}
const day = 86400000;
const load = async (path: string) => JSON.parse(await fetchPublicText(base + path, { accept: "application/json", maxBytes: 1000000 }));
export async function getQuranCatalog() {
  return cached("quran:catalog", day * 30, async () => parseQuranCatalog(await load("/surah")), day * 365);
}
export async function getQuranChapter(surah: number) {
  ayahCount(surah);
  return cached("quran:uthmani:husary:" + surah, day * 30, async () => parseQuranChapter(await load("/surah/" + surah + "/" + edition), surah), day * 365);
}
