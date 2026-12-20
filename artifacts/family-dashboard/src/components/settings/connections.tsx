import { HomeworkInbox } from "./homework-inbox";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileUp, Loader2, XCircle } from "lucide-react";
import { useImportCalendar, getListIntegrationsQueryKey } from "@workspace/api-client-react";
import type { ImportResult } from "@workspace/api-client-react";
import { useIntegrationsQ } from "@/hooks/use-plugins";
import { useInvalidate, errMsg } from "@/hooks/use-family";
import { ErrorState, SkeletonRows } from "@/components/bits";
import { cn } from "@/lib/utils";
import { GoogleCard } from "./google-card";
import { ClassroomCard } from "./classroom-card";

const STATUS: Record<string, { label: string; tone: string }> = {
  available: { label: "Available", tone: "bg-primary/10 text-primary" },
  imported: { label: "Imported", tone: "bg-[hsl(var(--chart-2))]/15 text-[hsl(var(--chart-2))]" },
  requires_setup: { label: "Needs provider setup", tone: "bg-muted text-muted-foreground" },
  disconnected: { label: "Not connected", tone: "bg-muted text-muted-foreground" },
  connected: { label: "Connected", tone: "bg-[hsl(var(--chart-2))]/15 text-[hsl(var(--chart-2))]" },
  error: { label: "Needs attention", tone: "bg-destructive/15 text-destructive" },
};

function IcsImport() {
  const imp = useImportCalendar();
  const invalidate = useInvalidate();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");

  const onFile = async (f: File | undefined) => {
    setResult(null);
    setError("");
    if (!f) return;
    setFileName(f.name);
    if (!/\.ics$/i.test(f.name) && f.type !== "text/calendar") return setError("Please choose an iCalendar (.ics) file.");
    if (f.size > 1_000_000) return setError("File is larger than 1 MB.");
    const text = await f.text();
    if (!text.includes("BEGIN:VCALENDAR")) return setError("This file doesn't look like an iCalendar file.");
    imp.mutate(
      { data: { ics: text } },
      {
        onSuccess: (r) => {
          setResult(r);
          invalidate(["events"]);
          qc.invalidateQueries({ queryKey: getListIntegrationsQueryKey() });
        },
        onError: (e) => setError(errMsg(e)),
      },
    );
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="space-y-3">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-border px-4 py-7 text-center transition hover:border-primary/60 hover:bg-primary/5">
        {imp.isPending ? <Loader2 className="h-7 w-7 animate-spin text-primary" /> : <FileUp className="h-7 w-7 text-primary" />}
        <span className="font-semibold">{imp.isPending ? `Importing ${fileName}...` : "Choose .ics file"}</span>
        <span className="text-xs text-muted-foreground">Up to 1 MB · imported into your household only · recurring events expanded</span>
        <input ref={fileRef} type="file" accept=".ics,text/calendar" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} disabled={imp.isPending} data-testid="input-ics-file" />
      </label>
      {result && (
        <div className="flex items-start gap-2 rounded-xl border border-[hsl(var(--chart-2))]/40 bg-[hsl(var(--chart-2))]/10 p-3 text-sm" data-testid="text-import-result">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--chart-2))]" />
          <div>
            <div className="font-semibold">{result.imported} events imported from {fileName}</div>
            {result.message && <div className="text-muted-foreground">{result.message}</div>}
          </div>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm" data-testid="text-import-error">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <div>
            <div className="font-semibold">Import failed{fileName ? ` for ${fileName}` : ""}</div>
            <div className="text-muted-foreground">{error}</div>
          </div>
        </div>
      )}
    </div>
  );
}

export function Connections() {
  const q = useIntegrationsQ();
  return (
    <section id="connections" className="panel space-y-4 p-5 md:p-6">
      <div>
        <h2 className="font-display text-2xl">Connections</h2>
        <p className="text-sm text-muted-foreground">Import an .ics file any time, or connect Google for read-only calendar and optional email summaries you sync by hand, and link each child's Google Classroom for homework. Microsoft is not available yet.</p>
      </div>
      <IcsImport />
      {q.isLoading ? (
        <SkeletonRows n={2} />
      ) : q.error ? (
        <ErrorState message="Connection status could not be loaded." onRetry={() => q.refetch()} />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {(q.data ?? []).map((c) => {
            if (c.id === "google") return <GoogleCard key={c.id} c={c} />;
            const st = STATUS[c.status] ?? STATUS.requires_setup;
            return (
              <li key={c.id} className="space-y-1 p-4" data-testid={`row-integration-${c.id}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{c.name}</span>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", st.tone)} data-testid={`status-integration-${c.id}`}>{st.label}</span>
                </div>
                <p className="text-sm text-muted-foreground">{c.description}</p>
                {c.setupMessage && <p className="text-xs text-muted-foreground">{c.setupMessage}</p>}
              </li>
            );
          })}
          <HomeworkInbox />
          <ClassroomCard />
        </ul>
      )}
    </section>
  );
}
