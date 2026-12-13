import { Square, Volume2, VolumeX } from "lucide-react";
import { usePrayersQ, useNow, useTz } from "@/hooks/use-family";
import { PrayerBoard } from "@/components/prayer-board";
import { SetupNotice } from "@/components/notices";
import { dayKey } from "@/lib/time";
import { stopAzan, unlockAzan, useAzan, useAzanState } from "@/lib/azan";
import type { PluginWidgetProps } from "../types";

const ALL = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

/** Azan status on the wall display: playing (with Stop), or a one-time tap when the browser blocks sound. */
function AzanBar() {
  const { blocked, playing } = useAzanState();
  if (playing)
    return (
      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-primary/10 px-5 py-3 text-primary" data-testid="azan-playing">
        <span className="flex items-center gap-3 text-2xl font-semibold">
          <Volume2 className="h-6 w-6 breathe" /> Azan · {playing}
        </span>
        <button type="button" onClick={stopAzan} className="inline-flex items-center gap-2 rounded-full border border-primary/40 px-4 py-2 text-sm font-semibold hover:bg-primary/10" data-testid="button-stop-azan">
          <Square className="h-3.5 w-3.5 fill-current" /> Stop
        </button>
      </div>
    );
  if (blocked)
    return (
      <button type="button" onClick={unlockAzan} className="mt-4 inline-flex items-center gap-2 self-start rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90" data-testid="button-enable-azan">
        <VolumeX className="h-4 w-4" /> Tap to turn on the Azan sound
      </button>
    );
  return null;
}

export default function PrayerWidget({ plugin, variant }: PluginWidgetProps) {
  const tz = useTz();
  const now = useNow();
  const prayers = usePrayersQ();
  const xl = variant === "display";
  // Only the wall display calls the Azan, so phones and laptops with Sakina open stay quiet.
  const azanOn = xl && (plugin.config.azan ?? true);
  useAzan({ active: azanOn, prayers: prayers.data?.prayers, enabled: plugin.config.azanPrayers ?? ALL, volume: plugin.config.volume ?? 0.8 });
  return (
    <section className={xl ? "panel flex h-full flex-col justify-center p-6 lg:p-8" : "panel h-full p-5 md:p-6"}>
      {!xl && <div className="eyebrow mb-3">Salah · {prayers.data?.date ?? dayKey(now, tz)}</div>}
      <PrayerBoard schedule={prayers.data} isLoading={prayers.isLoading} error={prayers.error} onRetry={() => prayers.refetch()} now={now} tz={tz} size={xl ? "xl" : undefined} />
      {azanOn && <AzanBar />}
      {xl && (
        <div className="mt-5">
          <SetupNotice compact />
        </div>
      )}
    </section>
  );
}
