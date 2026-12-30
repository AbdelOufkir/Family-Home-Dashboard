import { Volume2, VolumeX } from "lucide-react";
import { speak, unlockAudio, lockAudio, useAudioDevice } from "@/lib/audio";
import { useSettingsQ } from "@/hooks/use-family";
import { cn } from "@/lib/utils";

export function AudioDeviceControls({ volume, language, compact }: { volume: number; language: string; compact?: boolean }) {
  const { data: preferences } = useSettingsQ();
  const { supported, unlocked } = useAudioDevice();
  if (!supported)
    return (
      <span className="text-xs font-semibold text-destructive" data-testid="status-audio">
        This browser has no speech support, so reminders stay silent here.
      </span>
    );
  return (
    <div className={cn("flex flex-wrap items-center gap-2", compact && "text-sm")}>
      <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold", unlocked ? "bg-[hsl(var(--chart-2))]/15 text-[hsl(var(--chart-2))]" : "bg-muted text-muted-foreground")} data-testid="status-audio">
        {unlocked ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
        {unlocked ? `Audio on for this tab · ${Math.round(volume * 100)}%` : "Audio off on this device"}
      </span>
      {unlocked ? (
        <>
          <button type="button" onClick={() => speak("This is a Sakina test reminder.", { volume, lang: language, preferences })} className="rounded-full border border-border px-3 py-1 text-xs font-semibold hover:bg-muted" data-testid="button-test-sound">
            Test sound
          </button>
          <button type="button" onClick={lockAudio} className="rounded-full px-3 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted" data-testid="button-disable-audio">
            Turn off
          </button>
        </>
      ) : (
        <button type="button" onClick={unlockAudio} className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:opacity-90" data-testid="button-enable-audio">
          Enable audio on this device
        </button>
      )}
    </div>
  );
}
