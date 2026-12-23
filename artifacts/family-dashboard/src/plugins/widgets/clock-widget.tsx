import { useRoutine } from "@/components/wall-routine";
import { routines } from "@/lib/wall-routines";
import { DayLabel } from "@/components/daily-theme";
import { useDashboardQ, usePrayersQ, useSettingsQ, useNow, useTz } from "@/hooks/use-family";
import { BigClock } from "@/components/clock";
import { cn } from "@/lib/utils";
import type { PluginWidgetProps } from "../types";

function Stat({ label, value, tone }: { label: string; value?: number; tone?: string }) {
  return (
    <div className="panel px-4 py-3" data-testid={`stat-${label.toLowerCase().replace(/\s/g, "-")}`}>
      <div className={cn("font-display tnum text-4xl", tone)}>{value ?? "–"}</div>
      <div className="eyebrow mt-1">{label}</div>
    </div>
  );
}

export default function ClockWidget({ variant, activeIds, compact }: PluginWidgetProps) {
  const { mode } = useRoutine();
  const modeLabel = routines.find(r => r.id === mode)?.label;
  const tz = useTz();
  const now = useNow();
  const { data: settings } = useSettingsQ();
  const prayersOn = activeIds.has("prayer-times");
  const prayers = usePrayersQ(prayersOn && !!settings?.showHijri);
  const cal = activeIds.has("family-calendar");
  const school = activeIds.has("schoolwork");
  const showStats = variant === "dashboard" && (cal || school);
  const { data: dash } = useDashboardQ(showStats);
  const hijri = settings?.showHijri ? prayers.data?.hijriDate : undefined;

  if (variant === "display")
    return (
      <div className="py-2">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3">
          <span className="eyebrow text-base">{settings?.familyName ?? "Sakina"}{modeLabel && " · " + modeLabel}</span>
          <DayLabel />
        </div>
        <BigClock now={now} tz={tz} size={compact ? "lg" : "xl"} hijri={hijri} />
      </div>
    );

  return (
    <section className="panel h-full p-6 md:p-8">
      <BigClock now={now} tz={tz} hijri={hijri} />
      {showStats && (
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {cal && <Stat label="Today" value={dash?.eventsToday} />}
          {school && <Stat label="Open work" value={dash?.openAssignments} />}
          {school && <Stat label="Overdue" value={dash?.overdueAssignments} tone={dash?.overdueAssignments ? "text-destructive" : ""} />}
          {school && <Stat label="Finished" value={dash?.completedAssignments} tone="text-[hsl(var(--chart-2))]" />}
        </div>
      )}
    </section>
  );
}
