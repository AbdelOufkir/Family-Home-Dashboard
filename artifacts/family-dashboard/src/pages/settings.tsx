import { useEffect, useRef, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { useSettingsQ } from "@/hooks/use-family";
import { ErrorState, SkeletonRows } from "@/components/bits";
import { AccountNotice, SetupNotice } from "@/components/notices";
import { HouseholdSection } from "@/components/settings/household-section";
import { PluginCatalog } from "@/components/settings/plugin-catalog";
import { Connections } from "@/components/settings/connections";

const JUMP = [
  { id: "household", label: "Household" },
  { id: "routines", label: "Daily modes" },
  { id: "themes", label: "Wall themes" },
  { id: "speech", label: "Speech" },
  { id: "modules", label: "Modules" },
  { id: "connections", label: "Connections" },
];

function GoogleReturnNotice() {
  const [flag, setFlag] = useState(() => new URLSearchParams(window.location.search).get("google"));
  useEffect(() => {
    if (!flag) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("google");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [flag]);
  if (flag !== "connected" && flag !== "error" && flag !== "calendar_required") return null;
  const ok = flag === "connected";
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${ok ? "border-[hsl(var(--chart-2))]/40 bg-[hsl(var(--chart-2))]/10" : "border-destructive/40 bg-destructive/10"}`} data-testid="notice-google-return">
      {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-[hsl(var(--chart-2))]" /> : <XCircle className="mt-0.5 h-4 w-4 text-destructive" />}
      <p className="flex-1">{ok ? "Google connected. Press Sync now under Connections to import events." : flag === "calendar_required" ? "Allow read-only Google Calendar access to connect. Gmail is optional." : "Google could not be connected. Try again from Connections; check the card for details."}</p>
      <button onClick={() => setFlag(null)} className="text-xs font-semibold text-muted-foreground" data-testid="button-dismiss-google-notice">Dismiss</button>
    </div>
  );
}

const CLASSROOM_REASON: Record<string, string> = {
  expired: "The Google sign-in took too long or was reused. Start Connect again.",
  permissions: "Google did not grant the read-only Classroom permissions. Approve every requested permission, or ask the school administrator to allow Sakina.",
  account_in_use: "That school account is already connected to another child or household. Disconnect it there first.",
  unavailable: "Google Classroom could not be reached for this account. Check the Classroom API is enabled and the account has Classroom access.",
  plugin_disabled: "The Google Classroom module is off. Turn it on under Modules, then connect again.",
};

function ClassroomReturnNotice() {
  const [state] = useState(() => {
    const p = new URLSearchParams(window.location.search);
    return { flag: p.get("classroom"), reason: p.get("classroomReason") };
  });
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (!state.flag) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("classroom");
    url.searchParams.delete("classroomReason");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [state.flag]);
  if (!open || (state.flag !== "connected" && state.flag !== "error")) return null;
  const ok = state.flag === "connected";
  const msg = ok
    ? "School account connected. Press Sync now on that child's row under Google Classroom to import homework."
    : (state.reason && CLASSROOM_REASON[state.reason]) || "Google Classroom could not be connected. Try again from Connections.";
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${ok ? "border-[hsl(var(--chart-2))]/40 bg-[hsl(var(--chart-2))]/10" : "border-destructive/40 bg-destructive/10"}`} data-testid="notice-classroom-return">
      {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-[hsl(var(--chart-2))]" /> : <XCircle className="mt-0.5 h-4 w-4 text-destructive" />}
      <p className="flex-1" data-testid="text-classroom-return">{msg}</p>
      <button onClick={() => setOpen(false)} className="text-xs font-semibold text-muted-foreground" data-testid="button-dismiss-classroom-notice">Dismiss</button>
    </div>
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
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <div className="eyebrow">Settings</div>
        <h1 className="font-display text-4xl">Home, modules & connections</h1>
        <nav className="mt-3 flex flex-wrap gap-2">
          {JUMP.map((j) => (
            <a key={j.id} href={`#${j.id}`} className="rounded-full border border-border px-3 py-1 text-xs font-semibold text-muted-foreground hover:text-foreground" data-testid={`link-jump-${j.id}`}>
              {j.label}
            </a>
          ))}
        </nav>
      </div>
      <GoogleReturnNotice />
      <ClassroomReturnNotice />
      <SetupNotice compact />
      {settings.isLoading ? (
        <SkeletonRows n={6} />
      ) : settings.error || !settings.data ? (
        <ErrorState message="Settings could not be loaded." onRetry={() => settings.refetch()} />
      ) : (
        <HouseholdSection key={key} initial={settings.data} />
      )}
      <PluginCatalog />
      <Connections />
      <AccountNotice />
    </div>
  );
}
