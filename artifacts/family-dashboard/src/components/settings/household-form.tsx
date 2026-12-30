import { SpeechSettings } from "./speech-settings";
import { WallRoutines } from "./wall-routines";
import { validRoutines } from "@/lib/wall-routines";
import { WallAppearance } from "./wall-appearance";
import { useState, type FormEvent, type ReactNode } from "react";
import { Loader2, LocateFixed } from "lucide-react";
import { SettingsAsr, SettingsMethod } from "@workspace/api-client-react";
import type { Settings } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { browserTz } from "@/lib/time";

export const METHOD_LABEL: Record<string, string> = {
  NorthAmerica: "ISNA (North America)",
  MuslimWorldLeague: "Muslim World League",
  Egyptian: "Egyptian General Authority",
  Karachi: "University of Islamic Sciences, Karachi",
  UmmAlQura: "Umm al-Qura, Makkah",
  Dubai: "Dubai",
  MoonsightingCommittee: "Moonsighting Committee",
};

export function F({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Validates and returns a clean Settings object, or an error string. */
export function validateSettings(s: Settings, lat: string, lng: string): Settings | string {
  if (s.wallRoutines && !validRoutines(s.wallRoutines)) return "Check the order of your daily mode times.";
  const latitude = Number(lat), longitude = Number(lng);
  if (!s.familyName.trim() || !s.city.trim()) return "Family name and city are required.";
  if (!lat.trim() || !Number.isFinite(latitude) || latitude < -65 || latitude > 65) return "Latitude must be between -65 and 65.";
  if (!lng.trim() || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return "Longitude must be between -180 and 180.";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: s.timezone });
  } catch {
    return "Timezone is not a valid IANA name, e.g. America/Chicago.";
  }
  return { ...s, familyName: s.familyName.trim(), city: s.city.trim(), latitude, longitude };
}

export function HouseholdFields({ initial, submitLabel, pending, error, onSubmit, showDemoToggle = true }: {
  initial: Settings;
  submitLabel: string;
  pending: boolean;
  error: string;
  onSubmit: (s: Settings | string) => void;
  showDemoToggle?: boolean;
}) {
  const [s, setS] = useState<Settings>(initial);
  const [lat, setLat] = useState(String(initial.latitude));
  const [lng, setLng] = useState(String(initial.longitude));
  const [geo, setGeo] = useState("");
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((p) => ({ ...p, [k]: v }));

  const locate = () => {
    if (!("geolocation" in navigator)) return setGeo("This browser cannot share location. Enter coordinates by hand.");
    setGeo("Asking this device for its location...");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLat(p.coords.latitude.toFixed(4));
        setLng(p.coords.longitude.toFixed(4));
        setGeo("Coordinates filled from this device.");
      },
      () => setGeo("Location permission was denied. Enter coordinates by hand."),
      { timeout: 10000 },
    );
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(validateSettings(showDemoToggle ? s : { ...s, demo: false }, lat, lng));
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <F label="Family name">
        <Input value={s.familyName} maxLength={80} onChange={(e) => set("familyName", e.target.value)} data-testid="input-family-name" />
      </F>
      <F label="City / label">
        <Input value={s.city} maxLength={100} onChange={(e) => set("city", e.target.value)} data-testid="input-city" />
      </F>
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-3">
          <F label="Latitude">
            <Input inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} data-testid="input-latitude" />
          </F>
          <F label="Longitude">
            <Input inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} data-testid="input-longitude" />
          </F>
        </div>
        <button type="button" onClick={locate} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline" data-testid="button-locate">
          <LocateFixed className="h-4 w-4" /> Use this device's location
        </button>
        {geo && <p className="text-xs text-muted-foreground" data-testid="text-geo">{geo}</p>}
      </div>
      <F label="Timezone" hint={`IANA name. This device reports ${browserTz}.`}>
        <div className="flex gap-2">
          <Input value={s.timezone} onChange={(e) => set("timezone", e.target.value)} data-testid="input-timezone" />
          <Button type="button" variant="outline" onClick={() => set("timezone", browserTz)} data-testid="button-use-device-tz">Use device</Button>
        </div>
      </F>
      <F label="Calculation method">
        <Select value={s.method} onValueChange={(v) => set("method", v as Settings["method"])}>
          <SelectTrigger data-testid="select-method"><SelectValue /></SelectTrigger>
          <SelectContent>
            {Object.values(SettingsMethod).map((m) => (
              <SelectItem key={m} value={m}>{METHOD_LABEL[m] ?? m}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </F>
      <F label="Asr juristic method">
        <div className="grid grid-cols-2 gap-2">
          {Object.values(SettingsAsr).map((a) => (
            <button
              type="button"
              key={a}
              onClick={() => set("asr", a)}
              className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${s.asr === a ? "border-primary bg-primary/10" : "border-border text-muted-foreground hover:bg-muted"}`}
              data-testid={`button-asr-${a.toLowerCase()}`}
            >
              {a === "Shafi" ? "Standard (Shafi'i)" : "Hanafi"}
            </button>
          ))}
        </div>
      </F>
      <div className="space-y-2">
        <div className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-3">
          <Label htmlFor="hijri">Show Hijri date</Label>
          <Switch id="hijri" checked={s.showHijri} onCheckedChange={(v) => set("showHijri", v)} data-testid="switch-hijri" />
        </div>
        {showDemoToggle && (
          <div className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-3">
            <div>
              <Label htmlFor="demo">Example location mode</Label>
              <p className="text-xs text-muted-foreground">Turn off once your own location is entered.</p>
            </div>
            <Switch id="demo" checked={s.demo} onCheckedChange={(v) => set("demo", v)} data-testid="switch-demo" />
          </div>
        )}
      </div>
      {showDemoToggle && <WallRoutines value={s.wallRoutines} onChange={rows => set("wallRoutines", rows)} />}
      {showDemoToggle && <WallAppearance settings={s} onChange={patch => setS(old => ({ ...old, ...patch }))} />}
      {showDemoToggle && <SpeechSettings settings={s} onChange={patch => setS(old => ({ ...old, ...patch }))} />}
      {error && <p className="text-sm text-destructive" data-testid="text-settings-error">{error}</p>}
      <Button type="submit" disabled={pending} className="w-full sm:w-auto" data-testid="button-save-settings">
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : submitLabel}
      </Button>
    </form>
  );
}
