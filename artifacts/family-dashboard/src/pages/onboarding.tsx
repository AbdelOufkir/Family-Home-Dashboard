import { useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Check, CalendarClock } from "lucide-react";
import { useCompleteOnboarding, getGetSessionQueryKey } from "@workspace/api-client-react";
import type { Settings } from "@workspace/api-client-react";
import { useSettingsQ, errMsg } from "@/hooks/use-family";
import { usePluginsQ, byOrder } from "@/hooks/use-plugins";
import { Mark } from "@/components/brand";
import { SignOutButton } from "@/components/app-shell";
import { SkeletonRows } from "@/components/bits";
import { HouseholdFields } from "@/components/settings/household-form";
import { browserTz } from "@/lib/time";
import { cn } from "@/lib/utils";

const FALLBACK: Settings = { familyName: "", city: "", latitude: 0, longitude: 0, timezone: browserTz, method: "NorthAmerica", asr: "Shafi", showHijri: true, demo: false };

export default function Onboarding() {
  const settings = useSettingsQ();
  const plugins = usePluginsQ();
  const complete = useCompleteOnboarding();
  const qc = useQueryClient();
  const [, setLocation] = useLocation();
  const [error, setError] = useState("");
  const core = (plugins.data ?? []).filter((p) => p.category === "essentials" && p.availability === "available").sort(byOrder);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const chosen = picked ?? new Set(core.filter((p) => p.enabled).map((p) => p.id));
  const toggle = (id: string) => {
    const n = new Set(chosen);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setPicked(n);
  };

  const initial: Settings = settings.data
    ? { ...settings.data, timezone: settings.data.timezone || browserTz, demo: false }
    : FALLBACK;

  const onSubmit = (r: Settings | string) => {
    setError("");
    if (typeof r === "string") return setError(r);
    complete.mutate(
      { data: { settings: r, plugins: core.map((p) => p.id).filter((id) => chosen.has(id)) } },
      {
        onSuccess: (session) => {
          qc.setQueryData(getGetSessionQueryKey(), session);
          void qc.invalidateQueries();
          setLocation("/app");
        },
        onError: (e) => setError(errMsg(e)),
      },
    );
  };

  return (
    <div className="min-h-[100dvh] px-4 py-8 md:py-14">
      <div className="mx-auto max-w-2xl space-y-8">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Mark />
            <span className="font-display text-2xl">Sakina</span>
          </div>
          <SignOutButton className="inline-flex items-center gap-2 rounded-full p-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted" />
        </header>
        <div className="rise">
          <div className="eyebrow">First-time setup</div>
          <h1 className="font-display text-5xl leading-tight">Set up your home.</h1>
          <p className="mt-2 text-muted-foreground">Your household starts empty and private to this account. Two minutes here, then add family members and events at your own pace.</p>
        </div>

        <section className="panel rise space-y-4 p-5 md:p-6" style={{ animationDelay: "60ms" }}>
          <div>
            <div className="eyebrow">Step 1</div>
            <h2 className="font-display text-2xl">Start with these modules</h2>
            <p className="text-sm text-muted-foreground">Faith texts, book quotes and spoken reminders can be added later in Settings once you write their content.</p>
          </div>
          {plugins.isLoading ? (
            <SkeletonRows n={2} />
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {core.map((p) => {
                const on = chosen.has(p.id);
                return (
                  <button key={p.id} type="button" onClick={() => toggle(p.id)} className={cn("flex items-start gap-3 rounded-xl border p-3 text-left transition", on ? "border-primary bg-primary/10" : "border-border hover:bg-muted")} data-testid={`button-pick-${p.id}`}>
                    <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border", on ? "border-primary bg-primary text-primary-foreground" : "border-border")}>{on && <Check className="h-3.5 w-3.5" />}</span>
                    <span>
                      <span className="block font-semibold">{p.name}</span>
                      <span className="block text-xs text-muted-foreground">{p.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex items-start gap-2.5 rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <p>Calendars come later: export an .ics file from your school portal or calendar app and import it under Settings, Connections. Live Google or Microsoft sync is not available yet.</p>
          </div>
        </section>

        <section className="panel rise space-y-4 p-5 md:p-6" style={{ animationDelay: "120ms" }}>
          <div>
            <div className="eyebrow">Step 2</div>
            <h2 className="font-display text-2xl">Household, place & prayer</h2>
            <p className="text-sm text-muted-foreground">Coordinates drive prayer times. Verify against your local mosque.</p>
          </div>
          {settings.isLoading ? (
            <SkeletonRows n={6} />
          ) : (
            <HouseholdFields key={settings.data ? "loaded" : "fallback"} initial={initial} submitLabel="Finish setup" pending={complete.isPending} error={error} onSubmit={onSubmit} showDemoToggle={false} />
          )}
        </section>
        <p className="text-center text-xs text-muted-foreground">One account is one household. To use Sakina on a wall screen or a phone, sign in with this same account there.</p>
      </div>
    </div>
  );
}
