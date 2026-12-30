import { useAuth } from "@/lib/auth";
import { useEventsQ, useSettingsQ, useTz } from "@/hooks/use-family";
import { useAudioDevice } from "@/lib/audio";
import { useEventReminders } from "@/lib/reminders";
import { AudioDeviceControls } from "@/components/audio-device";
import type { PluginWidgetProps } from "../types";

export default function RemindersWidget({ plugin, activeIds, compact }: PluginWidgetProps) {
  const { userId } = useAuth();
  const tz = useTz();
  const { data: preferences } = useSettingsQ();
  const calendarOn = activeIds.has("family-calendar");
  const { data: events } = useEventsQ(calendarOn);
  const { unlocked } = useAudioDevice();
  const lead = plugin.config.leadMinutes ?? 10;

  useEventReminders({
    active: calendarOn && unlocked,
    events,
    household: userId ?? "demo",
    leadMinutes: lead,
    volume: plugin.config.volume ?? 0.8,
    language: plugin.config.language || "en-US",
    tz,
    preferences,
  });

  return (
    <section className="panel flex flex-wrap items-center justify-between gap-3 px-5 py-3" data-testid="section-reminders">
      <div className="text-sm">
        <span className="eyebrow mr-2">Spoken reminders</span>
        <span className="text-muted-foreground">
          {calendarOn ? compact ? `${lead} min before events` : `Announces timed events ${lead} min ahead while this page is open.` : "Needs the family calendar module."}
        </span>
      </div>
      <AudioDeviceControls volume={plugin.config.volume ?? 0.8} language={plugin.config.language || "en-US"} compact />
    </section>
  );
}
