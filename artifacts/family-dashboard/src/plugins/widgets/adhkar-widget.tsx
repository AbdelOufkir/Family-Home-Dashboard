import { Moon, Sunrise, VolumeX } from "lucide-react";
import { usePrayersQ, useTz } from "@/hooks/use-family";
import { AdhkarStage } from "@/components/adhkar-stage";
import { adhkarPlans, customAdhkarPlans, parseMediaUrl } from "@/lib/adhkar-schedule";
import { stopAdhkar, useAdhkar, useAdhkarPlaying } from "@/lib/adhkar";
import { unlockAzan, useAzanState } from "@/lib/azan";
import { fmtTime } from "@/lib/time";
import { ContentCard } from "./content-widget";
import type { PluginWidgetProps } from "../types";

/** The adhkar playing on the wall display (growing to full screen after 30 seconds), the day's times, or a tap when sound is blocked. */
function AdhkarSound({ volume, times, maghribAt }: { volume: number; times: { kind: "morning" | "evening" | "custom"; at: string; title?: string; key: string }[]; maghribAt?: string }) {
  const adhkar = useAdhkarPlaying();
  const { blocked, playing: azan } = useAzanState();
  if (adhkar) {
    const t = times.find((x) => x.kind === adhkar.kind);
    const subtitle = adhkar.kind === "custom" ? undefined : adhkar.kind === "evening" ? (maghribAt ? `Before Maghrib at ${maghribAt}` : undefined) : (t ? `After sunrise at ${t.at}` : undefined);
    return <AdhkarStage key={`${adhkar.kind}-${JSON.stringify(adhkar.source)}`} playing={adhkar} volume={volume} subtitle={subtitle} onStop={stopAdhkar} />;
  }
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground" data-testid="adhkar-times">
      {times.map((t) => {
        const Icon = t.kind === "morning" ? Sunrise : Moon;
        return (
          <span key={t.key} className="inline-flex items-center gap-1.5">
            <Icon className="h-4 w-4 text-primary" /> {t.title ?? (t.kind === "morning" ? "Morning adhkar" : "Evening adhkar")} {t.at}
          </span>
        );
      })}
      {blocked && !azan && (
        <button type="button" onClick={unlockAzan} className="inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90" data-testid="button-enable-adhkar-sound">
          <VolumeX className="h-3.5 w-3.5" /> Tap to turn on the sound
        </button>
      )}
    </div>
  );
}

/** Adhkar texts, plus morning adhkar after sunrise and evening adhkar ending before Maghrib on the wall display. */
export default function AdhkarWidget(props: PluginWidgetProps) {
  const { plugin, variant } = props;
  const c = plugin.config;
  const tz = useTz();
  const xl = variant === "display";
  const morning = c.morningAdhkarUrl && parseMediaUrl(c.morningAdhkarUrl) ? c.morningAdhkarUrl : "";
  const evening = c.eveningAdhkarUrl && parseMediaUrl(c.eveningAdhkarUrl) ? c.eveningAdhkarUrl : "";
  const custom = c.customAdhkar ?? [];
  const audioOn = xl && !!(morning || evening || custom.length);
  const prayers = usePrayersQ(audioOn);
  const sunrise = prayers.data?.sunrise;
  const maghrib = prayers.data?.prayers.find((p) => p.name === "Maghrib")?.time;
  useAdhkar({ active: audioOn, sunrise, maghrib, settings: { morningUrl: morning, eveningUrl: evening, eveningSeconds: c.eveningAdhkarSeconds ?? 0, custom, tz } });

  const times = [...adhkarPlans(sunrise ?? "", maghrib ?? "", c.eveningAdhkarSeconds ?? 0).filter(p => p.kind === "morning" ? morning : evening),
    ...customAdhkarPlans(custom, Date.now(), tz)]
    .sort((a,b) => a.startAt - b.startAt)
    .map(p => ({ kind: p.kind, key: p.key, title: "title" in p ? String(p.title) : undefined, at: fmtTime(new Date(p.startAt).toISOString(), tz) }));
  const footer = audioOn ? <AdhkarSound volume={c.adhkarVolume ?? 0.6} times={times} maghribAt={maghrib ? fmtTime(maghrib, tz) : undefined} /> : null;
  // With only audio and no texts, the card is just the schedule and the player.
  const empty = audioOn ? <></> : undefined;
  return <ContentCard {...props} footer={footer} empty={empty} />;
}
