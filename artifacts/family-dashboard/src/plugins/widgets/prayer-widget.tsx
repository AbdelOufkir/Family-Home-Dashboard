import { Moon, Square, Sunrise, Volume2, VolumeX } from "lucide-react";
import { usePrayersQ, useNow, useTz } from "@/hooks/use-family";
import { PrayerBoard } from "@/components/prayer-board";
import { SetupNotice } from "@/components/notices";
import { AdhkarMedia } from "@/components/adhkar-media";
import { dayKey } from "@/lib/time";
import { stopAzan, unlockAzan, useAzan, useAzanState } from "@/lib/azan";
import { stopAdhkar, useAdhkar, useAdhkarPlaying } from "@/lib/adhkar";
import type { PluginWidgetProps } from "../types";

const ALL = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

function StopButton({ onClick, testId }: { onClick: () => void; testId: string }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-2 rounded-full border border-primary/40 px-4 py-2 text-sm font-semibold hover:bg-primary/10" data-testid={testId}>
      <Square className="h-3.5 w-3.5 fill-current" /> Stop
    </button>
  );
}

/** What is playing on the wall display (Azan or adhkar, with Stop), or a one-time tap when the browser blocks sound. */
function SoundBar({ adhkarVolume }: { adhkarVolume: number }) {
  const { blocked, playing } = useAzanState();
  const adhkar = useAdhkarPlaying();
  if (playing)
    return (
      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-primary/10 px-5 py-3 text-primary" data-testid="azan-playing">
        <span className="flex items-center gap-3 text-2xl font-semibold">
          <Volume2 className="h-6 w-6 breathe" /> Azan · {playing}
        </span>
        <StopButton onClick={stopAzan} testId="button-stop-azan" />
      </div>
    );
  if (adhkar) {
    const Icon = adhkar.kind === "morning" ? Sunrise : Moon;
    return (
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-primary/10 p-4 text-primary" data-testid="adhkar-playing">
        <div className="space-y-3">
          <span className="flex items-center gap-3 text-xl font-semibold">
            <Icon className="h-5 w-5" /> {adhkar.kind === "morning" ? "Morning adhkar" : "Evening adhkar"}
          </span>
          <StopButton onClick={stopAdhkar} testId="button-stop-adhkar" />
        </div>
        {/* YouTube asks for a visible player of at least 200x200. key: a new start always gets a fresh player. */}
        <AdhkarMedia key={`${adhkar.kind}-${JSON.stringify(adhkar.source)}`} source={adhkar.source} autoplay volume={adhkarVolume}
          onEnded={stopAdhkar} onError={stopAdhkar} className="h-[200px] w-[356px] max-w-full overflow-hidden rounded-xl bg-black" />
      </div>
    );
  }
  if (blocked)
    return (
      <button type="button" onClick={unlockAzan} className="mt-4 inline-flex items-center gap-2 self-start rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90" data-testid="button-enable-azan">
        <VolumeX className="h-4 w-4" /> Tap to turn on the sound
      </button>
    );
  return null;
}

export default function PrayerWidget({ plugin, variant }: PluginWidgetProps) {
  const tz = useTz();
  const now = useNow();
  const prayers = usePrayersQ();
  const xl = variant === "display";
  const c = plugin.config;
  // Only the wall display plays sound, so phones and laptops with Sakina open stay quiet.
  const azanOn = xl && (c.azan ?? true);
  const adhkarOn = xl && !!(c.morningAdhkarUrl || c.eveningAdhkarUrl);
  useAzan({ active: azanOn, prayers: prayers.data?.prayers, enabled: c.azanPrayers ?? ALL, volume: c.volume ?? 0.8 });
  useAdhkar({
    active: adhkarOn,
    sunrise: prayers.data?.sunrise,
    maghrib: prayers.data?.prayers.find((p) => p.name === "Maghrib")?.time,
    settings: { morningUrl: c.morningAdhkarUrl ?? "", eveningUrl: c.eveningAdhkarUrl ?? "", eveningSeconds: c.eveningAdhkarSeconds ?? 0 },
  });
  return (
    <section className={xl ? "panel flex h-full flex-col justify-center p-6 lg:p-8" : "panel h-full p-5 md:p-6"}>
      {!xl && <div className="eyebrow mb-3">Salah · {prayers.data?.date ?? dayKey(now, tz)}</div>}
      <PrayerBoard schedule={prayers.data} isLoading={prayers.isLoading} error={prayers.error} onRetry={() => prayers.refetch()} now={now} tz={tz} size={xl ? "xl" : undefined} />
      {(azanOn || adhkarOn) && <SoundBar adhkarVolume={c.adhkarVolume ?? 0.6} />}
      {xl && (
        <div className="mt-5">
          <SetupNotice compact />
        </div>
      )}
    </section>
  );
}
