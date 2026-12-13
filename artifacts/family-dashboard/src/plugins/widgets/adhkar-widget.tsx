import { Moon, Square, Sunrise, VolumeX } from "lucide-react";
import { usePrayersQ, useTz } from "@/hooks/use-family";
import { AdhkarMedia } from "@/components/adhkar-media";
import { adhkarPlans, parseMediaUrl } from "@/lib/adhkar-schedule";
import { stopAdhkar, useAdhkar, useAdhkarPlaying } from "@/lib/adhkar";
import { unlockAzan, useAzanState } from "@/lib/azan";
import { fmtTime } from "@/lib/time";
import { ContentCard } from "./content-widget";
import type { PluginWidgetProps } from "../types";

/** The adhkar audio playing on the wall display (with Stop), the day's times, or a tap when sound is blocked. */
function AdhkarSound({ volume, times }: { volume: number; times: { kind: "morning" | "evening"; at: string }[] }) {
  const adhkar = useAdhkarPlaying();
  const { blocked, playing: azan } = useAzanState();
  if (adhkar) {
    const Icon = adhkar.kind === "morning" ? Sunrise : Moon;
    return (
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-primary/10 p-4 text-primary" data-testid="adhkar-playing">
        <div className="space-y-3">
          <span className="flex items-center gap-3 text-xl font-semibold">
            <Icon className="h-5 w-5" /> {adhkar.kind === "morning" ? "Morning adhkar" : "Evening adhkar"}
          </span>
          <button type="button" onClick={stopAdhkar} className="inline-flex items-center gap-2 rounded-full border border-primary/40 px-4 py-2 text-sm font-semibold hover:bg-primary/10" data-testid="button-stop-adhkar">
            <Square className="h-3.5 w-3.5 fill-current" /> Stop
          </button>
        </div>
        {/* YouTube asks for a visible player of at least 200x200. key: a new start always gets a fresh player. */}
        <AdhkarMedia key={`${adhkar.kind}-${JSON.stringify(adhkar.source)}`} source={adhkar.source} autoplay volume={volume}
          onEnded={stopAdhkar} onError={stopAdhkar} className="h-[200px] w-[356px] max-w-full overflow-hidden rounded-xl bg-black" />
      </div>
    );
  }
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground" data-testid="adhkar-times">
      {times.map((t) => {
        const Icon = t.kind === "morning" ? Sunrise : Moon;
        return (
          <span key={t.kind} className="inline-flex items-center gap-1.5">
            <Icon className="h-4 w-4 text-primary" /> {t.kind === "morning" ? "Morning" : "Evening"} adhkar {t.at}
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
  const audioOn = xl && !!(morning || evening);
  const prayers = usePrayersQ(audioOn);
  const sunrise = prayers.data?.sunrise;
  const maghrib = prayers.data?.prayers.find((p) => p.name === "Maghrib")?.time;
  useAdhkar({ active: audioOn, sunrise, maghrib, settings: { morningUrl: morning, eveningUrl: evening, eveningSeconds: c.eveningAdhkarSeconds ?? 0 } });

  const times = sunrise && maghrib
    ? adhkarPlans(sunrise, maghrib, c.eveningAdhkarSeconds ?? 0)
        .filter((p) => (p.kind === "morning" ? morning : evening))
        .map((p) => ({ kind: p.kind, at: fmtTime(new Date(p.startAt).toISOString(), tz) }))
    : [];
  const footer = audioOn ? <AdhkarSound volume={c.adhkarVolume ?? 0.6} times={times} /> : null;
  // With only audio and no texts, the card is just the schedule and the player.
  const empty = audioOn ? <></> : undefined;
  return <ContentCard {...props} footer={footer} empty={empty} />;
}
