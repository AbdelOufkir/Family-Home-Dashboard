import { createContext, useContext } from "react";
import { useActivePlugins } from "@/hooks/use-plugins";
import { useNow, usePrayersQ, useTz } from "@/hooks/use-family";
import { useAzanState } from "@/lib/azan";
import { useAdhkarPlaying } from "@/lib/adhkar";
import { fmtTime, fmtLongDate } from "@/lib/time";
import type { Routine } from "@/lib/wall-routines";

export const WallRoutine = createContext<{ mode: Routine; preview: boolean }>({ mode: "standard", preview: false });
export const useRoutine = () => useContext(WallRoutine);

export function NightDisplay() {
  const { ids } = useActivePlugins();
  const now = useNow(10000);
  const tz = useTz();
  const clock = ids.has("clock");
  const prayers = ids.has("prayer-times");
  const { data } = usePrayersQ(prayers);
  const { playing } = useAzanState();
  const adhkar = useAdhkarPlaying();
  const next = prayers && data?.nextPrayerAt && Date.parse(data.nextPrayerAt) > now.getTime();
  if (playing || adhkar || (!clock && !next)) return null;
  return (
    <section className="fixed inset-0 z-[32] flex flex-col items-center justify-center gap-[3vmin] bg-[#05080d] text-center text-slate-400" data-testid="night-display">
      {clock && <>
        <p className="text-[3.5vmin]">{fmtLongDate(now, tz)}</p>
        <h1 className="font-display tnum text-[16vmin] leading-none">{fmtTime(now, tz)}</h1>
      </>}
      {next && data && <p className="tnum text-[5vmin] text-amber-200/70">{data.nextPrayer} · {fmtTime(data.nextPrayerAt, tz)}</p>}
    </section>
  );
}
