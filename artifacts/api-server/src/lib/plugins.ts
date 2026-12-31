import { db, householdPlugins } from "@workspace/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { ListPluginsResponse, UpdatePluginBody } from "@workspace/api-zod";

type Plugin = z.infer<typeof ListPluginsResponse>[number];
type Config = z.infer<typeof UpdatePluginBody>["config"];
type Definition = Omit<Plugin, "enabled" | "order" | "config"> & {
  defaultEnabled: boolean;
  defaultConfig: Config;
  validateConfig: (value: unknown) => Config;
};
export const inputError = (message: string, status = 400) => Object.assign(new Error(message), { status, expose: true });
export const flightConfig = z.object({
  flights: z.array(z.object({
    id: z.string().trim().min(1).max(80),
    flightNumber: z.string().regex(/^[A-Z0-9]{2,3}[0-9]{1,4}$/),
    from: z.string().trim().min(1).max(80),
    to: z.string().trim().min(1).max(80),
    departAt: z.string().datetime({ offset: true }),
    arriveAt: z.string().datetime({ offset: true }),
    departureTerminal: z.string().trim().max(40).optional(),
    arrivalTerminal: z.string().trim().max(40).optional(),
  }).strict().refine(f => Date.parse(f.arriveAt) > Date.parse(f.departAt), "Arrival must follow departure."))
    .max(20).refine(fs => new Set(fs.map(f => f.id)).size === fs.length, "Flight IDs must be unique.").default([]),
}).strict();
const noConfig = z.object({}).strict();
const wallTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const quranConfig = z.object({
  quranAutoPlay: z.boolean().default(false),
  quranStart: wallTime.default("17:00"),
  quranEnd: wallTime.default("17:30"),
  quranRepeats: z.number().int().refine(n => [1,3,5,10].includes(n)).default(3),
  volume: z.number().min(0).max(1).default(0.6),
}).strict().refine(c => c.quranStart < c.quranEnd, "Choose an end time later on the same day.");
const schoolworkConfig = z.object({
  focusEnabled: z.boolean().default(true),
  focusStart: wallTime.default("16:00"),
  focusEnd: wallTime.default("21:00"),
  focusDays: z.array(z.number().int().min(0).max(6)).min(1).max(7)
    .refine(days => new Set(days).size === days.length).default([0, 1, 2, 3, 4, 5, 6]),
}).strict().refine(c => c.focusStart < c.focusEnd, "Choose an end time later on the same day.");

const contentConfig = z.object({
  items: z.array(z.object({
    text: z.string().trim().min(1).max(3000),
    source: z.string().trim().max(300),
    translation: z.string().max(3000).optional(),
  }).strict()).max(30),
  rotationSeconds: z.number().int().min(10).max(3600),
}).strict();
const reminderConfig = z.object({
  leadMinutes: z.number().int().min(0).max(60),
  volume: z.number().min(0).max(1),
  language: z.string().min(2).max(35).regex(/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/),
}).strict();

const httpUrl = z.string().trim().max(500).refine(v => {
  try { const u = new URL(v); return u.protocol === "https:" || u.protocol === "http:"; } catch { return false; }
}, "Use a full http or https web address.");
const weatherConfig = z.object({
  units: z.enum(["imperial", "metric"]), days: z.number().int().min(1).max(7),
}).strict();
const newsConfig = z.object({
  feeds: z.array(z.object({ name: z.string().trim().min(1).max(60), url: httpUrl }).strict()).max(5),
  maxItems: z.number().int().min(1).max(20),
  rotationSeconds: z.number().int().min(10).max(3600),
}).strict();
const PATH_STATIONS = ["NWK", "HAR", "JSQ", "GRV", "NEW", "EXP", "HOB", "WTC", "CHR", "09S", "14S", "23S", "33S"] as const;
const commuteConfig = z.object({
  pathStation: z.enum(PATH_STATIONS), pathDirection: z.enum(["ToNY", "ToNJ"]),
  keywords: z.array(z.string().trim().min(1).max(40)).max(10),
  hideElevator: z.boolean(), maxItems: z.number().int().min(1).max(10),
  // Live NJ TRANSIT trains, both ways between two stations. Optional so configs saved before this existed still load.
  njtFrom: z.string().regex(/^[A-Z0-9]{2}$/, "Use a 2-letter NJ TRANSIT station code.").default("ED"),
  njtTo: z.string().regex(/^[A-Z0-9]{2}$/, "Use a 2-letter NJ TRANSIT station code.").default("NP"),
  njtTrains: z.number().int().min(1).max(6).default(3),
  njtDirections: z.enum(["both", "outbound", "return"]).default("both"),
}).strict().refine(c => c.njtFrom !== c.njtTo, { message: "Pick two different NJ TRANSIT stations.", path: ["njtTo"] });

/** Empty, or a full https address (a YouTube video or an audio file). */
const mediaUrl = z.string().trim().max(500).refine(v => {
  if (!v) return true;
  try { return new URL(v).protocol === "https:"; } catch { return false; }
}, "Use a full https web address, like a YouTube video link.");

export const PRAYER_NAMES = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"] as const;
// The Azan plays on the wall display at each chosen prayer. Defaults so configs saved before this existed ({}) still load.
/** Adhkar audio settings lived in the prayer module for a short while; they now belong to the Adhkar module. */
const LEGACY_ADHKAR_KEYS = ["morningAdhkarUrl", "eveningAdhkarUrl", "morningAdhkarSeconds", "eveningAdhkarSeconds", "adhkarVolume"] as const;
const withoutLegacyAdhkar = (v: unknown) => {
  if (!v || typeof v !== "object") return v;
  const copy = { ...(v as Record<string, unknown>) };
  for (const k of LEGACY_ADHKAR_KEYS) delete copy[k];
  return copy;
};
export const prayerConfig = z.preprocess(withoutLegacyAdhkar, z.object({
  azan: z.boolean().default(true),
  azanVisual: z.boolean().default(true),
  azanPrayers: z.array(z.enum(PRAYER_NAMES)).max(5).default([...PRAYER_NAMES])
    .transform(list => PRAYER_NAMES.filter(n => list.includes(n))),
  volume: z.number().min(0).max(1).default(0.8),
}).strict());

// The Adhkar module: rotating texts, plus morning adhkar after sunrise and evening adhkar ending just
// before Maghrib, from a link the household chooses: a YouTube video (played in YouTube's own player)
// or a direct https audio file. Audio fields default so configs saved before this existed still load.
export const adhkarConfig = z.object({
  ...contentConfig.shape,
  morningAdhkarUrl: mediaUrl.default(""),
  eveningAdhkarUrl: mediaUrl.default(""),
  // Length of each recording, read by Settings when the link is checked, so the evening one can end before Maghrib.
  morningAdhkarSeconds: z.number().int().min(0).max(4 * 3600).default(0),
  eveningAdhkarSeconds: z.number().int().min(0).max(4 * 3600).default(0),
  adhkarVolume: z.number().min(0).max(1).default(0.6),
  customAdhkar: z.array(z.object({
    id: z.string().min(1).max(100),
    title: z.string().trim().min(1).max(100),
    url: mediaUrl.refine(v => v.length > 0, "Enter a recording link."),
    time: wallTime,
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7)
      .refine(days => new Set(days).size === days.length, "Choose unique weekdays.")
      .default([0, 1, 2, 3, 4, 5, 6]),
    enabled: z.boolean().default(true),
  }).strict()).max(20).refine(xs => new Set(xs.map(x => x.id)).size === xs.length, "Recording IDs must be unique.").default([]),
}).strict();
const hasAdhkarAudio = (c: { morningAdhkarUrl?: string; eveningAdhkarUrl?: string; customAdhkar?: unknown[] }) => Boolean(c.morningAdhkarUrl || c.eveningAdhkarUrl || c.customAdhkar?.length);

function core(id: string, name: string, description: string, capabilities: string[]): Definition {
  return { id, name, description, category: id === "prayer-times" ? "faith" : "essentials", version: 1,
    availability: "available", defaultEnabled: true, defaultConfig: {}, configKind: "none",
    capabilities, dependencies: [], validateConfig: v => noConfig.parse(v) };
}
function content(id: string, name: string, description: string, category: "faith" | "inspiration"): Definition {
  return { id, name, description, category, version: 1, availability: "available", defaultEnabled: false,
    defaultConfig: { items: [], rotationSeconds: 30 }, configKind: "content", capabilities: ["display.text"],
    dependencies: [], validateConfig: v => contentConfig.parse(v) };
}

// Only reviewed, shipped plugins run in this process. Enabling a plugin never downloads or executes arbitrary code.
export const pluginDefinitions: readonly Definition[] = [
  {
    id: "flights", name: "Flight tracker",
    description: "Your travel itinerary, airport-local times and schedule-based countdowns, with links to live flight tracking.",
    category: "information", version: 1, availability: "available", defaultEnabled: false,
    defaultConfig: { flights: [] }, configKind: "flights", capabilities: ["display.flights"], dependencies: [],
    validateConfig: v => flightConfig.parse(v),
  },
  core("clock", "Clock & date", "Your household's time, date and optional Hijri date.", ["display.clock"]),
  {
    id: "prayer-times", name: "Prayer times",
    description: "Calculated daily prayers and a countdown using your household settings. The wall display can play the Azan when each prayer time arrives.",
    category: "faith", version: 1, availability: "available", defaultEnabled: true,
    defaultConfig: { azan: true, azanVisual: true, azanPrayers: [...PRAYER_NAMES], volume: 0.8 }, configKind: "prayer",
    capabilities: ["display.prayer", "audio.playback"], dependencies: [],
    validateConfig: v => prayerConfig.parse(v),
  },
  core("family-calendar", "Family calendar", "Your family's daily agenda and upcoming events.", ["calendar.read", "display.calendar"]),
  {
    ...core("schoolwork", "Schoolwork", "Assignments, tests and deadlines with scheduled homework focus on the wall.", ["schoolwork.read", "display.schoolwork"]),
    configKind: "schoolwork", defaultConfig: schoolworkConfig.parse({}),
    validateConfig: v => schoolworkConfig.parse(v),
  },
  {
    id: "google-classroom", name: "Google Classroom",
    description: "Import each child's coursework and submission status through a separate read-only school-account connection.",
    category: "essentials", version: 1, availability: "available", defaultEnabled: false,
    defaultConfig: {}, configKind: "none", capabilities: ["schoolwork.import", "classroom.read"],
    dependencies: ["schoolwork"], validateConfig: v => noConfig.parse(v),
  },
  {
    id: "adhkar", name: "Adhkar",
    description: "Rotate your own remembrance texts, translations and source references. The wall display can also play morning adhkar after sunrise and evening adhkar before Maghrib, from YouTube or audio links you choose.",
    category: "faith", version: 1, availability: "available", defaultEnabled: false,
    defaultConfig: { items: [], rotationSeconds: 30, morningAdhkarUrl: "", eveningAdhkarUrl: "", morningAdhkarSeconds: 0, eveningAdhkarSeconds: 0, adhkarVolume: 0.6, customAdhkar: [] },
    configKind: "adhkar", capabilities: ["display.text", "audio.playback"], dependencies: [],
    validateConfig: v => adhkarConfig.parse(v),
  },
  {
    id: "quran-journey", name: "Quran Journey",
    description: "Personal memorization journeys, ayah milestones and family encouragement. Assign and verify goals from the parent dashboard.",
    category: "faith", version: 1, availability: "available", defaultEnabled: false,
    defaultConfig: quranConfig.parse({}), configKind: "quran", capabilities: ["display.quran", "quran.progress", "audio.playback"], dependencies: [],
    validateConfig: v => quranConfig.parse(v),
  },
  content("islamic-texts", "Islamic texts", "Display a personal collection of verses, hadith and reflections with attribution.", "faith"),
  content("book-quotes", "Book quotes", "Keep meaningful passages from your books in view, with author and source.", "inspiration"),
  {
    id: "event-reminders", name: "Audible event reminders",
    description: "Speak a reminder before a timed event while this dashboard is open. Sound must be enabled on each device.",
    category: "audio", version: 1, availability: "available", defaultEnabled: false,
    defaultConfig: { leadMinutes: 5, volume: 0.7, language: "en-US" }, configKind: "reminders",
    capabilities: ["audio.speech", "calendar.read"], dependencies: ["family-calendar"],
    validateConfig: v => reminderConfig.parse(v),
  },
  {
    id: "weather", name: "Weather",
    description: "Current conditions and a short forecast for your household location, from Open-Meteo. No account or key needed.",
    category: "information", version: 1, availability: "available", defaultEnabled: false,
    defaultConfig: { units: "imperial", days: 5 }, configKind: "weather",
    capabilities: ["display.weather", "network.open-meteo"], dependencies: [],
    validateConfig: v => weatherConfig.parse(v),
  },
  {
    id: "local-news", name: "Local news",
    description: "Headlines from the RSS or Atom feeds you choose. Sakina ships no feeds; add the sources you trust.",
    category: "information", version: 1, availability: "available", defaultEnabled: false,
    defaultConfig: { feeds: [], maxItems: 10, rotationSeconds: 15 }, configKind: "news",
    capabilities: ["display.news", "network.rss"], dependencies: [],
    validateConfig: v => newsConfig.parse(v),
  },
  {
    id: "commute", name: "Commute",
    description: "Live NJ TRANSIT trains both ways between your two stations, live PATH arrivals, and NJ TRANSIT advisories filtered to your stations. Live NJ TRANSIT times need the NJ TRANSIT developer credentials set on the server.",
    category: "information", version: 1, availability: "available", defaultEnabled: false,
    defaultConfig: {
      pathStation: "NWK", pathDirection: "ToNY",
      keywords: ["Northeast Corridor", "Edison", "Metuchen", "Metropark", "Rahway", "Linden", "Elizabeth", "Newark Airport", "Newark Penn"],
      hideElevator: true, maxItems: 3, njtFrom: "ED", njtTo: "NP", njtTrains: 3, njtDirections: "both",
    },
    configKind: "commute", capabilities: ["display.commute", "network.path", "network.njtransit"], dependencies: [],
    validateConfig: v => commuteConfig.parse(v),
  },
  {
    id: "ai-assistant", name: "AI assistant",
    description: "A planned module for an AI helper on the dashboard. The model, its credentials and what it can see are not set up yet.",
    category: "information", version: 1, availability: "planned", defaultEnabled: false,
    defaultConfig: {}, configKind: "none", capabilities: ["ai.assist"], dependencies: [],
    validateConfig: v => noConfig.parse(v),
  },
  {
    id: "quran-recitation", name: "Quran recitations",
    description: "A future audio plugin for short recitations. Reciter selection and licensed audio sourcing are not implemented yet.",
    category: "audio", version: 1, availability: "planned", defaultEnabled: false,
    defaultConfig: {}, configKind: "none", capabilities: ["audio.playback"], dependencies: [],
    validateConfig: v => noConfig.parse(v),
  },
];

export async function listHouseholdPlugins(householdId: string): Promise<Plugin[]> {
  const stored = await db.select().from(householdPlugins).where(eq(householdPlugins.householdId, householdId));
  const byId = new Map(stored.map(row => [row.pluginId, row]));
  const legacy = legacyAdhkar(byId.get("prayer-times")?.config);
  return pluginDefinitions.map((def, i) => {
    const row = byId.get(def.id);
    if (def.id === "adhkar" && legacy) {
      // Links saved under prayer times before adhkar had its own settings. Anything saved in the Adhkar module wins.
      if (row && row.configVersion !== def.version) throw inputError(`The ${def.name} configuration needs a version migration before this app can read it.`, 409);
      const { defaultEnabled, defaultConfig, validateConfig, ...manifest } = def;
      return {
        ...manifest,
        enabled: row?.enabled ?? (defaultEnabled || hasAdhkarAudio(legacy)),
        config: validateConfig({ ...defaultConfig, ...legacy, ...(row?.config as object | undefined) }),
        order: row?.position ?? i,
      };
    }
    if (row && row.configVersion !== def.version) {
      throw inputError(`The ${def.name} configuration needs a version migration before this app can read it.`, 409);
    }
    const { defaultEnabled, defaultConfig, validateConfig, ...manifest } = def;
    return {
      ...manifest,
      enabled: def.availability === "available" && (row?.enabled ?? defaultEnabled),
      config: validateConfig(row?.config ?? defaultConfig),
      order: row?.position ?? i,
    };
  }).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

/** Adhkar audio settings still stored in the prayer module's config, if any. */
function legacyAdhkar(config: unknown): Record<string, unknown> | null {
  if (!config || typeof config !== "object") return null;
  const c = config as Record<string, unknown>;
  const found = Object.fromEntries(LEGACY_ADHKAR_KEYS.filter(k => k in c).map(k => [k, c[k]]));
  return Object.keys(found).length ? found : null;
}

export function validatePluginUpdate(def: Definition, config: Config, enabled: boolean): Config {
  if (def.availability !== "available") throw inputError("This plugin is planned and cannot be enabled or configured yet.");
  const parsed = def.validateConfig(config);
  if (enabled && def.configKind === "content" && !parsed.items?.length) {
    throw inputError("Add at least one text with a source before enabling this plugin.");
  }
  if (enabled && def.configKind === "adhkar" && !parsed.items?.length && !hasAdhkarAudio(parsed)) {
    throw inputError("Add at least one text, or a morning or evening adhkar link, before enabling Adhkar.");
  }
  if (enabled && def.configKind === "news" && !parsed.feeds?.length) {
    throw inputError("Add at least one news feed before enabling this plugin.");
  }
  return parsed;
}
