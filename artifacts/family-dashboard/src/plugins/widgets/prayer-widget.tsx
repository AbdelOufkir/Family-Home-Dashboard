import { usePrayersQ, useNow, useTz } from "@/hooks/use-family";
import { PrayerBoard } from "@/components/prayer-board";
import { SetupNotice } from "@/components/notices";
import { dayKey } from "@/lib/time";
import type { PluginWidgetProps } from "../types";

export default function PrayerWidget({ variant }: PluginWidgetProps) {
  const tz = useTz();
  const now = useNow();
  const prayers = usePrayersQ();
  const xl = variant === "display";
  return (
    <section className={xl ? "panel flex h-full flex-col justify-center p-6 lg:p-8" : "panel h-full p-5 md:p-6"}>
      {!xl && <div className="eyebrow mb-3">Salah · {prayers.data?.date ?? dayKey(now, tz)}</div>}
      <PrayerBoard schedule={prayers.data} isLoading={prayers.isLoading} error={prayers.error} onRetry={() => prayers.refetch()} now={now} tz={tz} size={xl ? "xl" : undefined} />
      {xl && (
        <div className="mt-5">
          <SetupNotice compact />
        </div>
      )}
    </section>
  );
}
