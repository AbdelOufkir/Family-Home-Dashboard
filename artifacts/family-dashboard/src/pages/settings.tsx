import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CheckCircle2, FileUp, Loader2, XCircle } from "lucide-react";
import { useImportCalendar, useSaveSettings, SettingsAsr, SettingsMethod } from "@workspace/api-client-react";
import type { ImportResult, Settings } from "@workspace/api-client-react";
import { useSettingsQ, useInvalidate, errMsg } from "@/hooks/use-family";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorState, SkeletonRows } from "@/components/bits";
import { PrivacyNotice, SetupNotice } from "@/components/notices";
import { useToast } from "@/hooks/use-toast";
import { browserTz } from "@/lib/time";

const METHOD_LABEL: Record<string, string> = {
  NorthAmerica: "ISNA (North America)",
  MuslimWorldLeague: "Muslim World League",
  Egyptian: "Egyptian General Authority",
  Karachi: "University of Islamic Sciences, Karachi",
  UmmAlQura: "Umm al-Qura, Makkah",
  Dubai: "Dubai",
  MoonsightingCommittee: "Moonsighting Committee",
};

function F({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function SettingsForm({ initial }: { initial: Settings }) {
  const [s, setS] = useState<Settings>(initial);
  const [lat, setLat] = useState(String(initial.latitude));
  const [lng, setLng] = useState(String(initial.longitude));
  const [error, setError] = useState("");
  const save = useSaveSettings();
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((p) => ({ ...p, [k]: v }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const latitude = Number(lat), longitude = Number(lng);
    if (!s.familyName.trim() || !s.city.trim()) return setError("Family name and city are required.");
    if (!Number.isFinite(latitude) || latitude < -65 || latitude > 65) return setError("Latitude must be between -65 and 65.");
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return setError("Longitude must be between -180 and 180.");
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: s.timezone });
    } catch {
      return setError("Timezone is not a valid IANA name, e.g. America/Chicago.");
    }
    save.mutate(
      { data: { ...s, familyName: s.familyName.trim(), city: s.city.trim(), latitude, longitude } },
      {
        onSuccess: () => {
          invalidate(["settings", "prayers"]);
          toast({ title: "Settings saved", description: "Prayer times will refresh shortly." });
        },
        onError: (err) => setError(errMsg(err)),
      },
    );
  };

  return (
    <form onSubmit={submit} className="panel space-y-5 p-5 md:p-6">
      <div>
        <h2 className="font-display text-2xl">Household & prayer</h2>
        <p className="text-sm text-muted-foreground">Times are calculated from coordinates. Always verify against your local mosque's timetable.</p>
      </div>
      <F label="Family name">
        <Input value={s.familyName} maxLength={80} onChange={(e) => set("familyName", e.target.value)} data-testid="input-family-name" />
      </F>
      <F label="City / label">
        <Input value={s.city} maxLength={100} onChange={(e) => set("city", e.target.value)} data-testid="input-city" />
      </F>
      <div className="grid grid-cols-2 gap-3">
        <F label="Latitude">
          <Input inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} data-testid="input-latitude" />
        </F>
        <F label="Longitude">
          <Input inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} data-testid="input-longitude" />
        </F>
      </div>
      <F label="Timezone" hint={`IANA name. This device reports ${browserTz}.`}>
        <div className="flex gap-2">
          <Input value={s.timezone} onChange={(e) => set("timezone", e.target.value)} data-testid="input-timezone" />
          <Button type="button" variant="outline" onClick={() => set("timezone", browserTz)} data-testid="button-use-device-tz">
            Use device
          </Button>
        </div>
      </F>
      <F label="Calculation method">
        <Select value={s.method} onValueChange={(v) => set("method", v as Settings["method"])}>
          <SelectTrigger data-testid="select-method">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.values(SettingsMethod).map((m) => (
              <SelectItem key={m} value={m}>
                {METHOD_LABEL[m] ?? m}
              </SelectItem>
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
        <div className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-3">
          <div>
            <Label htmlFor="demo">Example location mode</Label>
            <p className="text-xs text-muted-foreground">Turn off once your own location is entered.</p>
          </div>
          <Switch id="demo" checked={s.demo} onCheckedChange={(v) => set("demo", v)} data-testid="switch-demo" />
        </div>
      </div>
      {error && <p className="text-sm text-destructive" data-testid="text-settings-error">{error}</p>}
      <Button type="submit" disabled={save.isPending} className="w-full sm:w-auto" data-testid="button-save-settings">
        {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save settings"}
      </Button>
    </form>
  );
}

function IcsImport() {
  const imp = useImportCalendar();
  const invalidate = useInvalidate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");

  const onFile = async (f: File | undefined) => {
    setResult(null);
    setError("");
    if (!f) return;
    setFileName(f.name);
    if (!/\.ics$/i.test(f.name) && f.type !== "text/calendar") return setError("Please choose an iCalendar (.ics) file.");
    if (f.size > 1_000_000) return setError("File is larger than 1 MB.");
    const text = await f.text();
    if (!text.includes("BEGIN:VCALENDAR")) return setError("This file doesn't look like an iCalendar file.");
    imp.mutate(
      { data: { ics: text } },
      {
        onSuccess: (r) => {
          setResult(r);
          invalidate(["events"]);
        },
        onError: (e) => setError(errMsg(e)),
      },
    );
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <section className="panel space-y-4 p-5 md:p-6">
      <div>
        <h2 className="font-display text-2xl">Import a calendar file</h2>
        <p className="text-sm text-muted-foreground">Export an .ics file from your school portal or calendar app and upload it here. Recurring events are expanded.</p>
      </div>
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-border px-4 py-8 text-center transition hover:border-primary/60 hover:bg-primary/5">
        {imp.isPending ? <Loader2 className="h-7 w-7 animate-spin text-primary" /> : <FileUp className="h-7 w-7 text-primary" />}
        <span className="font-semibold">{imp.isPending ? `Importing ${fileName}…` : "Choose .ics file"}</span>
        <span className="text-xs text-muted-foreground">Up to 1 MB</span>
        <input ref={fileRef} type="file" accept=".ics,text/calendar" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} disabled={imp.isPending} data-testid="input-ics-file" />
      </label>
      {result && (
        <div className="flex items-start gap-2 rounded-xl border border-[hsl(var(--chart-2))]/40 bg-[hsl(var(--chart-2))]/10 p-3 text-sm" data-testid="text-import-result">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--chart-2))]" />
          <div>
            <div className="font-semibold">{result.imported} events imported from {fileName}</div>
            {result.message && <div className="text-muted-foreground">{result.message}</div>}
          </div>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm" data-testid="text-import-error">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <div>
            <div className="font-semibold">Import failed{fileName ? ` for ${fileName}` : ""}</div>
            <div className="text-muted-foreground">{error}</div>
          </div>
        </div>
      )}
    </section>
  );
}

export default function SettingsPage() {
  const settings = useSettingsQ();
  const [key, setKey] = useState(0);
  const loadedOnce = useRef(false);
  useEffect(() => {
    if (settings.data && !loadedOnce.current) {
      loadedOnce.current = true;
      setKey((k) => k + 1);
    }
  }, [settings.data]);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <div className="eyebrow">Settings</div>
        <h1 className="font-display text-4xl">Home, place & time</h1>
      </div>
      <SetupNotice compact />
      {settings.isLoading ? (
        <SkeletonRows n={6} />
      ) : settings.error || !settings.data ? (
        <ErrorState message="Settings could not be loaded." onRetry={() => settings.refetch()} />
      ) : (
        <SettingsForm key={key} initial={settings.data} />
      )}
      <IcsImport />
      <PrivacyNotice />
    </div>
  );
}
