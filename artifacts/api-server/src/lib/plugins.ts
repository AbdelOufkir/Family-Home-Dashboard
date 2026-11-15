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
const noConfig = z.object({}).strict();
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
  core("clock", "Clock & date", "Your household's time, date and optional Hijri date.", ["display.clock"]),
  core("prayer-times", "Prayer times", "Calculated daily prayers and a countdown using your household settings.", ["display.prayer"]),
  core("family-calendar", "Family calendar", "Your family's daily agenda and upcoming events.", ["calendar.read", "display.calendar"]),
  core("schoolwork", "Schoolwork", "Assignments, tests and deadlines, organized by child.", ["schoolwork.read", "display.schoolwork"]),
  {
    id: "google-classroom", name: "Google Classroom",
    description: "Import each child's coursework and submission status through a separate read-only school-account connection.",
    category: "essentials", version: 1, availability: "available", defaultEnabled: false,
    defaultConfig: {}, configKind: "none", capabilities: ["schoolwork.import", "classroom.read"],
    dependencies: ["schoolwork"], validateConfig: v => noConfig.parse(v),
  },
  content("adhkar", "Adhkar", "Rotate your own remembrance texts, translations and source references.", "faith"),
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
  return pluginDefinitions.map((def, i) => {
    const row = byId.get(def.id);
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

export function validatePluginUpdate(def: Definition, config: Config, enabled: boolean): Config {
  if (def.availability !== "available") throw inputError("This plugin is planned and cannot be enabled or configured yet.");
  const parsed = def.validateConfig(config);
  if (enabled && def.configKind === "content" && !parsed.items?.length) {
    throw inputError("Add at least one text with a source before enabling this plugin.");
  }
  return parsed;
}
