import { useQuery } from "@tanstack/react-query";
import { basePath } from "@/lib/base";

/** Cached server advice never blocks local measurement or changes which modules are enabled. */
export function useDisplayPlan(width: number, height: number) {
  return useQuery({
    queryKey: [
      "display-priorities",
      height > width ? "portrait" : "landscape",
      height < 1000 ? "short" : "tall",
    ],
    enabled: width > 0 && height > 0,
    queryFn: async () => {
      const r = await fetch(
        `${basePath}/api/display/plan?width=${Math.round(width)}&height=${Math.round(height)}`,
        { signal: AbortSignal.timeout(12000) },
      );
      if (!r.ok) throw new Error("Display priorities unavailable");
      const data = (await r.json()) as {
        source?: string;
        priorities?: unknown;
      };
      if (
        !Array.isArray(data.priorities) ||
        !data.priorities.every((x) => typeof x === "string")
      )
        throw new Error("Invalid display priorities");
      return { source: data.source, priorities: data.priorities as string[] };
    },
    staleTime: 15 * 60000,
    refetchInterval: 15 * 60000,
    retry: false,
  });
}
