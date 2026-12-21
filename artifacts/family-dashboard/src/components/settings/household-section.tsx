import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSaveSettings, getGetSessionQueryKey } from "@workspace/api-client-react";
import type { Settings } from "@workspace/api-client-react";
import { useInvalidate, errMsg } from "@/hooks/use-family";
import { useToast } from "@/hooks/use-toast";
import { HouseholdFields } from "./household-form";

export function HouseholdSection({ initial }: { initial: Settings }) {
  const save = useSaveSettings();
  const invalidate = useInvalidate();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [error, setError] = useState("");

  const onSubmit = (r: Settings | string) => {
    setError("");
    if (typeof r === "string") return setError(r);
    save.mutate(
      { data: r },
      {
        onSuccess: () => {
          invalidate(["settings", "prayers"]);
          qc.invalidateQueries({ queryKey: getGetSessionQueryKey() });
          toast({ title: "Settings saved", description: "The wall display will pick up your settings automatically." });
        },
        onError: (err) => setError(errMsg(err)),
      },
    );
  };

  return (
    <section id="household" className="panel space-y-5 p-5 md:p-6">
      <div>
        <h2 className="font-display text-2xl">Household & prayer</h2>
        <p className="text-sm text-muted-foreground">Times are calculated from coordinates. Always verify against your local mosque's timetable.</p>
      </div>
      <HouseholdFields initial={initial} submitLabel="Save settings" pending={save.isPending} error={error} onSubmit={onSubmit} />
    </section>
  );
}
