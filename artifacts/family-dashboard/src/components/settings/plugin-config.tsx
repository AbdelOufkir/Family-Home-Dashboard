import { FlightEditor } from "./flight-editor";
import { useState } from "react";
import { Loader2, Play, Plus, Square, Trash2 } from "lucide-react";
import type { ContentItem, DashboardPlugin, FeedSource, PluginConfig } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { AudioDeviceControls } from "@/components/audio-device";
import { F } from "./household-form";
import { AzanScene } from "@/components/azan-scene";
import { playAzan, stopAzan, useAzanState } from "@/lib/azan";
import { AdhkarMedia } from "@/components/adhkar-media";
import { parseMediaUrl } from "@/lib/adhkar-schedule";

type Save = (config: PluginConfig) => void;
const ADHKAR_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const EVERY_DAY = [0,1,2,3,4,5,6];

function ContentEditor({ plugin, pending, onSave }: { plugin: DashboardPlugin; pending: boolean; onSave: Save }) {
  const [items, setItems] = useState<ContentItem[]>(plugin.config.items ?? []);
  const [rotation, setRotation] = useState(String(plugin.config.rotationSeconds ?? 60));
  const [err, setErr] = useState("");
  // The Adhkar module can also play morning and evening adhkar from links.
  const audio = plugin.configKind === "adhkar";
  const [morningUrl, setMorningUrl] = useState(plugin.config.morningAdhkarUrl ?? "");
  const [eveningUrl, setEveningUrl] = useState(plugin.config.eveningAdhkarUrl ?? "");
  const [morningSeconds, setMorningSeconds] = useState(plugin.config.morningAdhkarSeconds ?? 0);
  const [eveningSeconds, setEveningSeconds] = useState(plugin.config.eveningAdhkarSeconds ?? 0);
  const [adhkarVolume, setAdhkarVolume] = useState(plugin.config.adhkarVolume ?? 0.6);
  const [custom, setCustom] = useState((plugin.config.customAdhkar ?? []).map(x => ({ ...x, days: x.days ?? [...EVERY_DAY], enabled: x.enabled ?? true })));
  const patchCustom = (id: string, patch: Partial<(typeof custom)[number]>) => setCustom(xs => xs.map(x => x.id === id ? { ...x, ...patch } : x));
  const patch = (i: number, k: keyof ContentItem, v: string) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const save = () => {
    setErr("");
    const r = Number(rotation);
    if (!Number.isInteger(r) || r < 10 || r > 3600) return setErr("Rotation must be a whole number of seconds between 10 and 3600.");
    const clean = items
      .map((x) => ({ text: x.text.trim(), source: x.source.trim(), ...(x.translation?.trim() ? { translation: x.translation.trim() } : {}) }))
      .filter((x) => x.text);
    if (!audio) {
      if (plugin.enabled && clean.length === 0) return setErr("An enabled module needs at least one entry. Add one or switch the module off first.");
      return onSave({ items: clean, rotationSeconds: r });
    }
    if ([morningUrl, eveningUrl].some((u) => u.trim() && !parseMediaUrl(u))) return setErr("Fix the adhkar links first, or clear them.");
    if (custom.some(x => !x.title.trim() || !parseMediaUrl(x.url) || !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(x.time))) return setErr("Give each custom recording a name, valid HTTPS link and playback time.");
    if (custom.some(x => !x.days.length)) return setErr("Choose at least one playback day for each custom recording.");
    if (plugin.enabled && clean.length === 0 && !morningUrl.trim() && !eveningUrl.trim() && !custom.length) return setErr("Adhkar needs at least one entry or one adhkar link while it is switched on.");
    onSave({
      items: clean, rotationSeconds: r,
      morningAdhkarUrl: morningUrl.trim(), eveningAdhkarUrl: eveningUrl.trim(),
      morningAdhkarSeconds: morningSeconds, eveningAdhkarSeconds: eveningSeconds, adhkarVolume,
      customAdhkar: custom.map(x => ({ ...x, title: x.title.trim(), url: x.url.trim() })),
    });
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">Sakina ships no prewritten texts. Add the wording and source you trust; Arabic and other scripts display in their own direction.</p>
      {items.length === 0 && <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">No entries yet.</div>}
      {items.map((it, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-border bg-background/40 p-3" data-testid={`row-content-${plugin.id}-${i}`}>
          <div className="flex items-center justify-between">
            <span className="eyebrow">Entry {i + 1}</span>
            <button type="button" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive" aria-label="Remove entry" data-testid={`button-remove-item-${plugin.id}-${i}`}>
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
          <Textarea dir="auto" rows={2} maxLength={3000} placeholder="Text" value={it.text} onChange={(e) => patch(i, "text", e.target.value)} data-testid={`input-item-text-${plugin.id}-${i}`} />
          <Textarea dir="auto" rows={2} maxLength={3000} placeholder="Translation (optional)" value={it.translation ?? ""} onChange={(e) => patch(i, "translation", e.target.value)} data-testid={`input-item-translation-${plugin.id}-${i}`} />
          <Input dir="auto" maxLength={300} placeholder="Source, e.g. book and page" value={it.source} onChange={(e) => patch(i, "source", e.target.value)} data-testid={`input-item-source-${plugin.id}-${i}`} />
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-3">
        <Button type="button" variant="outline" disabled={items.length >= 30} onClick={() => setItems((xs) => [...xs, { text: "", source: "" }])} data-testid={`button-add-item-${plugin.id}`}>
          <Plus className="h-4 w-4" /> Add entry
        </Button>
        <div className="w-40">
          <F label="Rotate every (s)">
            <Input inputMode="numeric" value={rotation} onChange={(e) => setRotation(e.target.value)} data-testid={`input-rotation-${plugin.id}`} />
          </F>
        </div>
        {!audio && (
          <Button type="button" onClick={save} disabled={pending} className="ml-auto" data-testid={`button-save-config-${plugin.id}`}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save entries"}
          </Button>
        )}
      </div>
      {audio && <div className="space-y-3 border-t border-border pt-4">
        <div>
          <div className="text-sm font-semibold">Morning and evening adhkar audio</div>
          <p className="text-xs text-muted-foreground">
            Paste a link to a recording you like: a YouTube video, which plays in YouTube's own player on the display, or a direct link to an audio file. Leave a field empty to turn that one off. The morning adhkar start at sunrise. The evening adhkar start so they end a minute before the Maghrib Azan, and the Azan stops them if they run late, for example after a YouTube ad.
          </p>
        </div>
        <AdhkarLink label="Morning adhkar link" url={morningUrl} setUrl={setMorningUrl} seconds={morningSeconds} setSeconds={setMorningSeconds}
          volume={adhkarVolume} testId="morning-adhkar" when={() => "starts at sunrise"} />
        <AdhkarLink label="Evening adhkar link" url={eveningUrl} setUrl={setEveningUrl} seconds={eveningSeconds} setSeconds={setEveningSeconds}
          volume={adhkarVolume} testId="evening-adhkar" when={(sec) => `starts ${Math.ceil(sec / 60) + 1} min before Maghrib`} />
        <div className="space-y-3 border-t border-border pt-4">
          <div className="text-sm font-semibold">Custom recordings</div>
          <p className="text-xs text-muted-foreground">Schedule additional YouTube videos or direct HTTPS audio links on selected weekdays in your household timezone. Add another schedule for the same recording to play at a different time. Adhan takes priority.</p>
          {custom.map(x => <div key={x.id} className="space-y-2 rounded-xl border border-border p-3">
            <F label="Recording name"><Input maxLength={100} value={x.title} onChange={e => patchCustom(x.id, { title: e.target.value })} /></F>
            <F label="Recording link"><Input maxLength={500} placeholder="https://…" value={x.url} onChange={e => patchCustom(x.id, { url: e.target.value })} /></F>
            <label className="inline-flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={x.enabled} onChange={e => patchCustom(x.id, { enabled: e.target.checked })} className="h-4 w-4 accent-[hsl(var(--primary))]" />
              Schedule enabled
            </label>
            <F label="Playback time"><Input type="time" value={x.time} onChange={e => patchCustom(x.id, { time: e.target.value })} /></F>
            <div role="group" aria-label="Playback days" className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">Repeat on</span>
                <Button type="button" variant="ghost" size="sm" onClick={() => patchCustom(x.id, { days: [...EVERY_DAY] })}>Every day</Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {ADHKAR_DAYS.map((label, d) => (
                  <button key={d} type="button" aria-pressed={x.days.includes(d)}
                    className="rounded-full border px-3 py-2 text-sm aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                    onClick={() => patchCustom(x.id, { days: x.days.includes(d) ? x.days.filter(day => day !== d) : [...x.days, d].sort((a,b) => a-b) })}>{label}</button>
                ))}
              </div>
              {!x.days.length && <p className="text-xs text-destructive" role="alert">Select at least one day.</p>}
              {x.days.length > 0 && <p className="text-xs text-muted-foreground">{x.days.length === 7 ? "Every day" : ADHKAR_DAYS.filter((_, d) => x.days.includes(d)).join(", ")} · {x.time || "Choose time"}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={custom.length >= 20} onClick={() => setCustom(xs => [...xs, { ...x, id: crypto.randomUUID(), time: "", days: [...x.days] }])}><Plus className="h-4 w-4" /> Add another schedule</Button>
              <Button type="button" variant="outline" onClick={() => setCustom(xs => xs.filter(y => y.id !== x.id))}><Trash2 className="h-4 w-4" /> Remove schedule</Button>
            </div>
          </div>)}
          <Button type="button" variant="outline" disabled={custom.length >= 20} onClick={() => setCustom(xs => [...xs, { id: crypto.randomUUID(), title: "", url: "", time: "12:00", days: [...EVERY_DAY], enabled: true }])}><Plus className="h-4 w-4" /> Add recording</Button>
        </div>
        <F label={`Adhkar volume ${Math.round(adhkarVolume * 100)}%`}>
          <input type="range" min={0} max={1} step={0.05} value={adhkarVolume} onChange={(e) => setAdhkarVolume(Number(e.target.value))} className="mt-3 w-full max-w-sm accent-[hsl(var(--primary))]" data-testid="input-adhkar-volume" />
        </F>
      </div>}
      {audio && (
        <div className="flex justify-end">
          <Button type="button" onClick={save} disabled={pending} data-testid={`button-save-config-${plugin.id}`}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save adhkar"}
          </Button>
        </div>
      )}
      {err && <p className="text-sm text-destructive">{err}</p>}
    </div>
  );
}

function ReminderEditor({ plugin, pending, onSave }: { plugin: DashboardPlugin; pending: boolean; onSave: Save }) {
  const [lead, setLead] = useState(String(plugin.config.leadMinutes ?? 10));
  const [volume, setVolume] = useState(plugin.config.volume ?? 0.8);
  const [language, setLanguage] = useState(plugin.config.language ?? "en-US");
  const [err, setErr] = useState("");
  const save = () => {
    setErr("");
    const l = Number(lead);
    if (!Number.isInteger(l) || l < 0 || l > 60) return setErr("Lead time must be 0 to 60 minutes.");
    if (!language.trim() || language.length > 35) return setErr("Language should be a tag like en-US or ar-SA.");
    onSave({ leadMinutes: l, volume, language: language.trim() });
  };
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Reminders are spoken by this browser for timed calendar events, only while a Sakina page stays open and after you enable audio on that device. No phone or system notifications are sent.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <F label="Minutes before">
          <Input inputMode="numeric" value={lead} onChange={(e) => setLead(e.target.value)} data-testid="input-lead-minutes" />
        </F>
        <F label={`Volume ${Math.round(volume * 100)}%`}>
          <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="mt-3 w-full accent-[hsl(var(--primary))]" data-testid="input-volume" />
        </F>
        <F label="Voice language">
          <Input value={language} maxLength={35} onChange={(e) => setLanguage(e.target.value)} data-testid="input-language" />
        </F>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AudioDeviceControls volume={volume} language={language} />
        <Button type="button" onClick={save} disabled={pending} data-testid="button-save-config-event-reminders">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save reminder settings"}
        </Button>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
    </div>
  );
}

const SELECT = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

function WeatherEditor({ plugin, pending, onSave }: { plugin: DashboardPlugin; pending: boolean; onSave: Save }) {
  const [units, setUnits] = useState<"imperial" | "metric">(plugin.config.units ?? "imperial");
  const [days, setDays] = useState(String(plugin.config.days ?? 5));
  const [err, setErr] = useState("");
  const save = () => {
    const d = Number(days);
    if (!Number.isInteger(d) || d < 1 || d > 7) return setErr("Forecast days must be a whole number from 1 to 7.");
    setErr("");
    onSave({ units, days: d });
  };
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">Weather comes from Open-Meteo for the location in your household settings. Change the location there, not here.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <F label="Units">
          <select className={SELECT} value={units} onChange={(e) => setUnits(e.target.value as "imperial" | "metric")} data-testid="select-weather-units">
            <option value="imperial">°F, mph</option>
            <option value="metric">°C, km/h</option>
          </select>
        </F>
        <F label="Forecast days">
          <Input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} data-testid="input-weather-days" />
        </F>
        <div className="flex items-end">
          <Button type="button" onClick={save} disabled={pending} className="w-full" data-testid="button-save-config-weather">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save weather settings"}
          </Button>
        </div>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
    </div>
  );
}

function NewsEditor({ plugin, pending, onSave }: { plugin: DashboardPlugin; pending: boolean; onSave: Save }) {
  const [feeds, setFeeds] = useState<FeedSource[]>(plugin.config.feeds ?? []);
  const [maxItems, setMaxItems] = useState(String(plugin.config.maxItems ?? 10));
  const [rotation, setRotation] = useState(String(plugin.config.rotationSeconds ?? 15));
  const [err, setErr] = useState("");
  const patch = (i: number, k: keyof FeedSource, v: string) => setFeeds((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const save = () => {
    const m = Number(maxItems), r = Number(rotation);
    if (!Number.isInteger(m) || m < 1 || m > 20) return setErr("Headlines must be a whole number from 1 to 20.");
    if (!Number.isInteger(r) || r < 10 || r > 3600) return setErr("Rotation must be between 10 and 3600 seconds.");
    const clean = feeds.map((f) => ({ name: f.name.trim(), url: f.url.trim() })).filter((f) => f.name || f.url);
    if (clean.some((f) => !f.name || !/^https?:\/\//i.test(f.url))) return setErr("Give every feed a name and a full web address starting with https://.");
    if (plugin.enabled && clean.length === 0) return setErr("An enabled module needs at least one feed. Add one or switch the module off first.");
    setErr("");
    onSave({ feeds: clean, maxItems: m, rotationSeconds: r });
  };
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">Add up to 5 RSS or Atom feeds. Sakina fetches them from the server and shows plain-text headlines only. For example, a Google News search feed: https://news.google.com/rss/search?q=Jersey+City+NJ&amp;hl=en-US&amp;gl=US&amp;ceid=US:en</p>
      {feeds.length === 0 && <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">No feeds yet.</div>}
      {feeds.map((f, i) => (
        <div key={i} className="grid gap-2 rounded-xl border border-border bg-background/40 p-3 sm:grid-cols-[1fr_2fr_auto]" data-testid={`row-feed-${i}`}>
          <Input maxLength={60} placeholder="Name" value={f.name} onChange={(e) => patch(i, "name", e.target.value)} data-testid={`input-feed-name-${i}`} />
          <Input maxLength={500} placeholder="https://…" value={f.url} onChange={(e) => patch(i, "url", e.target.value)} data-testid={`input-feed-url-${i}`} />
          <button type="button" onClick={() => setFeeds((xs) => xs.filter((_, j) => j !== i))} className="justify-self-end rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-destructive" aria-label="Remove feed" data-testid={`button-remove-feed-${i}`}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-3">
        <Button type="button" variant="outline" disabled={feeds.length >= 5} onClick={() => setFeeds((xs) => [...xs, { name: "", url: "" }])} data-testid="button-add-feed">
          <Plus className="h-4 w-4" /> Add feed
        </Button>
        <div className="w-32"><F label="Headlines"><Input inputMode="numeric" value={maxItems} onChange={(e) => setMaxItems(e.target.value)} data-testid="input-news-max" /></F></div>
        <div className="w-40"><F label="Rotate every (s)"><Input inputMode="numeric" value={rotation} onChange={(e) => setRotation(e.target.value)} data-testid="input-news-rotation" /></F></div>
        <Button type="button" onClick={save} disabled={pending} className="ml-auto" data-testid="button-save-config-local-news">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save news settings"}
        </Button>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
    </div>
  );
}

const PATH_STATIONS = [
  ["NWK", "Newark"], ["HAR", "Harrison"], ["JSQ", "Journal Square"], ["GRV", "Grove Street"], ["NEW", "Newport"],
  ["EXP", "Exchange Place"], ["HOB", "Hoboken"], ["WTC", "World Trade Center"], ["CHR", "Christopher Street"],
  ["09S", "9th Street"], ["14S", "14th Street"], ["23S", "23rd Street"], ["33S", "33rd Street"],
] as const;

// Northeast Corridor stations, with NJ TRANSIT's own 2-letter codes.
const NJT_STATIONS = [
  ["TR", "Trenton"], ["HL", "Hamilton"], ["PJ", "Princeton Junction"], ["JA", "Jersey Avenue"], ["NB", "New Brunswick"],
  ["ED", "Edison"], ["MU", "Metuchen"], ["MP", "Metropark"], ["RH", "Rahway"], ["LI", "Linden"], ["EZ", "Elizabeth"],
  ["NZ", "North Elizabeth"], ["NA", "Newark Airport"], ["NP", "Newark Penn"], ["SE", "Secaucus"], ["NY", "New York Penn"],
] as const;
const njtName = (code: string) => NJT_STATIONS.find(([c]) => c === code)?.[1] ?? code;

function CommuteEditor({ plugin, pending, onSave }: { plugin: DashboardPlugin; pending: boolean; onSave: Save }) {
  const [station, setStation] = useState<string>(plugin.config.pathStation ?? "NWK");
  const [direction, setDirection] = useState<"ToNY" | "ToNJ">(plugin.config.pathDirection ?? "ToNY");
  const [keywords, setKeywords] = useState((plugin.config.keywords ?? []).join(", "));
  const [hideElevator, setHideElevator] = useState(plugin.config.hideElevator ?? true);
  const [maxItems, setMaxItems] = useState(String(plugin.config.maxItems ?? 3));
  const [njtFrom, setNjtFrom] = useState<string>(plugin.config.njtFrom ?? "ED");
  const [njtTo, setNjtTo] = useState<string>(plugin.config.njtTo ?? "NP");
  const [njtTrains, setNjtTrains] = useState(String(plugin.config.njtTrains ?? 3));
  const [njtDirections, setNjtDirections] = useState<"both" | "outbound" | "return">(plugin.config.njtDirections ?? "both");
  const [err, setErr] = useState("");
  const save = () => {
    const words = keywords.split(",").map((k) => k.trim()).filter(Boolean);
    const n = Number(maxItems);
    if (words.length > 10 || words.some((w) => w.length > 40)) return setErr("Use up to 10 keywords of at most 40 characters.");
    if (!Number.isInteger(n) || n < 1 || n > 10) return setErr("Advisories must be a whole number from 1 to 10.");
    const trains = Number(njtTrains);
    if (njtFrom === njtTo) return setErr("Pick two different NJ TRANSIT stations.");
    if (!Number.isInteger(trains) || trains < 1 || trains > 6) return setErr("Trains each way must be a whole number from 1 to 6.");
    setErr("");
    onSave({ pathStation: station as (typeof PATH_STATIONS)[number][0], pathDirection: direction, keywords: words, hideElevator, maxItems: n, njtFrom, njtTo, njtTrains: trains, njtDirections });
  };
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        NJ TRANSIT trains are live from NJ TRANSIT's developer API, both ways between your two stations, and need the developer credentials set on the server. Amtrak trains are not shown. PATH shows live arrivals from the Port Authority's own public feed, which is not an official, documented service and could change. NJ TRANSIT advisories are the ones that mention your keywords.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <F label="NJ TRANSIT station">
          <select className={SELECT} value={njtFrom} onChange={(e) => setNjtFrom(e.target.value)} data-testid="select-njt-from">
            {NJT_STATIONS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </F>
        <F label="And back from">
          <select className={SELECT} value={njtTo} onChange={(e) => setNjtTo(e.target.value)} data-testid="select-njt-to">
            {NJT_STATIONS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </F>
        <F label="Trains each way">
          <Input inputMode="numeric" value={njtTrains} onChange={(e) => setNjtTrains(e.target.value)} data-testid="input-njt-trains" />
        </F>
      </div>
      <F label="Show">
        <select className={SELECT} value={njtDirections} onChange={(e) => setNjtDirections(e.target.value as "both" | "outbound" | "return")} data-testid="select-njt-directions">
          <option value="both">Both ways</option>
          <option value="outbound">Only {njtName(njtFrom)} → {njtName(njtTo)}</option>
          <option value="return">Only {njtName(njtTo)} → {njtName(njtFrom)}</option>
        </select>
      </F>
      <div className="grid gap-3 sm:grid-cols-2">
        <F label="PATH station">
          <select className={SELECT} value={station} onChange={(e) => setStation(e.target.value)} data-testid="select-path-station">
            {PATH_STATIONS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </F>
        <F label="Direction">
          <select className={SELECT} value={direction} onChange={(e) => setDirection(e.target.value as "ToNY" | "ToNJ")} data-testid="select-path-direction">
            <option value="ToNY">Toward New York</option>
            <option value="ToNJ">Toward New Jersey</option>
          </select>
        </F>
      </div>
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <F label="NJ TRANSIT keywords (comma separated)">
          <Input value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="Northeast Corridor, Edison, Newark Penn" data-testid="input-commute-keywords" />
        </F>
        <F label="Advisories">
          <Input inputMode="numeric" value={maxItems} onChange={(e) => setMaxItems(e.target.value)} data-testid="input-commute-max" />
        </F>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2 text-sm">
          <input type="checkbox" checked={hideElevator} onChange={(e) => setHideElevator(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--primary))]" data-testid="check-hide-elevator" />
          Hide elevator and escalator notices
        </label>
        <Button type="button" onClick={save} disabled={pending} data-testid="button-save-config-commute">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save commute settings"}
        </Button>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
    </div>
  );
}

const PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"] as const;
type PrayerName = (typeof PRAYERS)[number];

const fmtLength = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

/** One adhkar link: the address, a preview in the same player the display uses, and its length. */
function AdhkarLink({ label, when, url, setUrl, seconds, setSeconds, volume, testId }: {
  label: string; when: (seconds: number) => string; url: string; setUrl: (v: string) => void;
  seconds: number; setSeconds: (v: number) => void; volume: number; testId: string;
}) {
  const [problem, setProblem] = useState("");
  const source = url.trim() ? parseMediaUrl(url) : null;
  return (
    <div className="space-y-2 rounded-xl border border-border p-3">
      <F label={label}>
        <Input value={url} maxLength={500} placeholder="https://www.youtube.com/watch?v=… or a link to an .mp3"
          onChange={(e) => { setUrl(e.target.value); setSeconds(0); setProblem(""); }} data-testid={`input-${testId}`} />
      </F>
      {url.trim() && !source && <p className="text-xs text-destructive">Use a link to one YouTube video, or a direct https link to an audio file.</p>}
      {source && (
        <>
          <div className="max-w-sm">
            <AdhkarMedia key={url} source={source} autoplay={false} volume={volume}
              onDuration={(d) => setSeconds(d)} onError={(m) => setProblem(m)} />
          </div>
          {problem ? <p className="text-xs text-destructive" data-testid={`problem-${testId}`}>{problem}</p>
            : <p className="text-xs text-muted-foreground" data-testid={`when-${testId}`}>{seconds > 0 ? `${fmtLength(seconds)} long · ${when(seconds)}` : "Reading its length…"}</p>}
        </>
      )}
    </div>
  );
}

function PrayerEditor({ plugin, pending, onSave }: { plugin: DashboardPlugin; pending: boolean; onSave: Save }) {
  const [azan, setAzan] = useState(plugin.config.azan ?? true);
  const [visual, setVisual] = useState(plugin.config.azanVisual ?? true);
  const [previewPrayer, setPreviewPrayer] = useState<PrayerName>("Fajr");
  const [showPreview, setShowPreview] = useState(false);
  const [chosen, setChosen] = useState<PrayerName[]>(plugin.config.azanPrayers ?? [...PRAYERS]);
  const [volume, setVolume] = useState(plugin.config.volume ?? 0.8);
  const { playing } = useAzanState();
  const save = () => onSave({ azan, azanVisual: visual, azanPrayers: PRAYERS.filter((n) => chosen.includes(n)), volume });
  const toggle = (name: PrayerName) => setChosen((c) => (c.includes(name) ? c.filter((n) => n !== name) : [...c, name]));
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        The wall display (the /display page) plays the Azan when each chosen prayer time arrives. Morning and evening adhkar are set in the Adhkar module. Phones and laptops with Sakina open stay quiet. On the Raspberry Pi kiosk it plays on its own; in a normal browser, tap the display page once to allow sound.
      </p>
      <label className="inline-flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={azan} onChange={(e) => setAzan(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--primary))]" data-testid="check-azan" />
        Play the Azan at prayer times
      </label>
      <div className={azan ? "space-y-4" : "pointer-events-none space-y-4 opacity-50"}>
        <div className="flex flex-wrap gap-2">
          {PRAYERS.map((name) => (
            <label key={name} className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10">
              <input type="checkbox" checked={chosen.includes(name)} onChange={() => toggle(name)} className="h-3.5 w-3.5 accent-[hsl(var(--primary))]" data-testid={`check-azan-${name.toLowerCase()}`} />
              {name}
            </label>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={visual} onChange={e => setVisual(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--primary))]" data-testid="check-azan-visual" />
          Show full-screen prayer animations
        </label>
        <p className="text-xs text-muted-foreground">A different animated sky for each prayer, displayed only while the Azan plays on the wall.</p>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Prayer scene to preview" value={previewPrayer} onChange={e => setPreviewPrayer(e.target.value as PrayerName)} className={SELECT}>
            {PRAYERS.map(name => <option key={name}>{name}</option>)}
          </select>
          <Button type="button" variant="outline" onClick={() => setShowPreview(true)}>Preview animation</Button>
        </div>
        <F label={`Volume ${Math.round(volume * 100)}%`}>
          <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="mt-3 w-full max-w-sm accent-[hsl(var(--primary))]" data-testid="input-azan-volume" />
        </F>
      </div>
      {showPreview && <AzanScene prayer={previewPrayer} preview onClose={() => setShowPreview(false)} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => (playing ? stopAzan() : void playAzan("Test", volume))} className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted" data-testid="button-test-azan">
          {playing ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
          {playing ? "Stop" : "Listen on this device"}
        </button>
        <Button type="button" onClick={save} disabled={pending} data-testid="button-save-config-prayer-times">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Azan settings"}
        </Button>
      </div>
    </div>
  );
}

export function PluginConfigEditor(props: { plugin: DashboardPlugin; pending: boolean; onSave: Save }) {
  if (props.plugin.configKind === "flights") return <FlightEditor {...props} />;
  if (props.plugin.configKind === "quran") return <QuranEditor {...props} />;
  if (props.plugin.configKind === "schoolwork") return <SchoolworkEditor {...props} />;
  if (props.plugin.configKind === "content" || props.plugin.configKind === "adhkar") return <ContentEditor {...props} />;
  if (props.plugin.configKind === "reminders") return <ReminderEditor {...props} />;
  if (props.plugin.configKind === "weather") return <WeatherEditor {...props} />;
  if (props.plugin.configKind === "news") return <NewsEditor {...props} />;
  if (props.plugin.configKind === "commute") return <CommuteEditor {...props} />;
  if (props.plugin.configKind === "prayer") return <PrayerEditor {...props} />;
  return null;
}

function SchoolworkEditor({ plugin, pending, onSave }: { plugin: DashboardPlugin; pending: boolean; onSave: Save }) {
  const [enabled, setEnabled] = useState(plugin.config.focusEnabled ?? true);
  const [start, setStart] = useState(plugin.config.focusStart ?? "16:00");
  const [end, setEnd] = useState(plugin.config.focusEnd ?? "21:00");
  const [days, setDays] = useState(plugin.config.focusDays ?? [0,1,2,3,4,5,6]);
  const valid = start && end && start < end && days.length > 0;
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 font-semibold">
        <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />
        Homework focus on the wall display
      </label>
      <p className="text-sm text-muted-foreground">Prioritize open schoolwork during these household hours. Other widgets remain available in the adaptive display.</p>
      <div className="grid grid-cols-2 gap-3">
        <F label="Start"><Input aria-label="Homework focus start" type="time" value={start} onChange={e => setStart(e.target.value)} /></F>
        <F label="End"><Input aria-label="Homework focus end" type="time" value={end} onChange={e => setEnd(e.target.value)} /></F>
      </div>
      <div className="flex flex-wrap gap-2">
        {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((label, d) => (
          <button key={d} type="button" aria-pressed={days.includes(d)}
            className="rounded-full border px-3 py-2 text-sm aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            onClick={() => setDays(days.includes(d) ? days.filter(day => day !== d) : [...days, d].sort())}>{label}</button>
        ))}
      </div>
      {!valid && <p role="alert">Select at least one day and an end time later on the same day.</p>}
      <Button type="button" disabled={pending || !valid}
        onClick={() => onSave({ focusEnabled: enabled, focusStart: start, focusEnd: end, focusDays: days })}>Save schedule</Button>
    </div>
  );
}

function QuranEditor({ plugin, pending, onSave }: { plugin: DashboardPlugin; pending: boolean; onSave: Save }) {
  const [enabled, setEnabled] = useState(plugin.config.quranAutoPlay ?? false);
  const [start, setStart] = useState(plugin.config.quranStart ?? "17:00");
  const [end, setEnd] = useState(plugin.config.quranEnd ?? "17:30");
  const [repeats, setRepeats] = useState(plugin.config.quranRepeats ?? 3);
  const [volume, setVolume] = useState(plugin.config.volume ?? 0.6);
  const valid = !!start && !!end && start < end;
  return <div className="space-y-3">
    <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/> Automatically recite on the wall</label>
    <p className="text-sm text-muted-foreground">Al-Husary recites assigned ayat during these daily household hours. Adhan and adhkar take priority. You can also start or stop a practice loop on the wall itself.</p>
    <div className="grid grid-cols-2 gap-3">
      <F label="Start"><Input type="time" value={start} onChange={e=>setStart(e.target.value)}/></F>
      <F label="End"><Input type="time" value={end} onChange={e=>setEnd(e.target.value)}/></F>
    </div>
    <label className="block text-sm">Repeat each ayah <select className="block w-full rounded-md border bg-background p-2" value={repeats} onChange={e=>setRepeats(Number(e.target.value))}>{[1,3,5,10].map(n=><option key={n} value={n}>{n}×</option>)}</select></label>
    <F label={"Volume "+Math.round(volume*100)+"%"}><input className="w-full" type="range" min={0} max={1} step={0.05} value={volume} onChange={e=>setVolume(Number(e.target.value))}/></F>
    {!valid && <p role="alert">Choose an end time later on the same day.</p>}
    <Button type="button" disabled={pending || !valid} onClick={()=>onSave({quranAutoPlay:enabled,quranStart:start,quranEnd:end,quranRepeats:repeats,volume})}>Save Quran audio settings</Button>
  </div>;
}
