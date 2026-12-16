import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Mail, RefreshCw } from "lucide-react";
import {
  useConnectGoogle,
  useSyncGoogle,
  useDisconnectGoogle,
  useGetGoogleSummary,
  getGetGoogleSummaryQueryKey,
  getListIntegrationsQueryKey,
} from "@workspace/api-client-react";
import type { IntegrationStatus } from "@workspace/api-client-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useInvalidate, errMsg } from "@/hooks/use-family";
import { useToast } from "@/hooks/use-toast";
import { basePath } from "@/lib/base";

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Never");

const scopes = (gmail: boolean) => (
  <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
    {gmail ? <li>Optional Gmail access shows subjects, senders and unread counts. You can leave Gmail unchecked.</li> : <li>Calendar only. Gmail access is off.</li>}
    <li>Google Calendar, read-only: your primary calendar, the next 90 days.</li>
    <li>Sync runs when you press Sync now. There is no automatic background sync yet.</li>
  </ul>
);

function Summary() {
  const q = useGetGoogleSummary({ query: { queryKey: getGetGoogleSummaryQueryKey(), refetchInterval: 60000 } });
  if (q.isLoading) return <div className="h-16 animate-pulse rounded-xl bg-muted/60" />;
  if (q.error || !q.data) return <p className="text-xs text-destructive">Email summary could not be loaded.</p>;
  const s = q.data;
  return (
    <div className="rounded-xl border border-border bg-background/40 p-3" data-testid="panel-google-summary">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Mail className="h-4 w-4 text-primary" /> {s.unreadCount} unread
        <span className="ml-auto text-xs font-normal text-muted-foreground">as of last sync</span>
      </div>
      {s.messages.length === 0 ? (
        <p className="text-xs text-muted-foreground">No messages in the last sync.</p>
      ) : (
        <ul className="space-y-1.5">
          {s.messages.slice(0, 5).map((m) => (
            <li key={m.id} className="text-sm" data-testid={`row-google-message-${m.id}`}>
              <div dir="auto" className="truncate font-medium">{m.subject || "(no subject)"}</div>
              <div className="truncate text-xs text-muted-foreground">{m.from} · {fmt(m.receivedAt)}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function GoogleCard({ c }: { c: IntegrationStatus }) {
  const gmail = c.capabilities.includes("email.read");
  const connect = useConnectGoogle();
  const sync = useSyncGoogle();
  const disconnect = useDisconnectGoogle();
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const [err, setErr] = useState("");
  const embedded = window.self !== window.top;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: getListIntegrationsQueryKey() });
    qc.invalidateQueries({ queryKey: getGetGoogleSummaryQueryKey() });
  };

  const doConnect = () => {
    setErr("");
    connect.mutate(undefined, {
      onSuccess: (r) => window.location.assign(r.authorizationUrl),
      onError: (e) => setErr(errMsg(e)),
    });
  };
  const doSync = () => {
    setErr("");
    sync.mutate(undefined, {
      onSuccess: (r) => {
        refresh();
        invalidate(["events"]);
        toast({ title: "Google synced", description: `${r.eventsImported} events imported.${gmail ? ` ${r.unreadCount} unread emails.` : ""}` });
      },
      onError: (e) => setErr(errMsg(e)),
    });
  };
  const doDisconnect = () => {
    setErr("");
    disconnect.mutate(undefined, {
      onSuccess: () => {
        qc.removeQueries({ queryKey: getGetGoogleSummaryQueryKey() });
        refresh();
        toast({ title: "Google disconnected", description: "Stored credentials were removed and remote revocation was attempted. Imported events stay in your calendar." });
      },
      onError: (e) => setErr(errMsg(e)),
    });
  };

  const badge =
    c.status === "connected" ? ["Connected", "bg-[hsl(var(--chart-2))]/15 text-[hsl(var(--chart-2))]"] :
    c.status === "error" ? ["Needs attention", "bg-destructive/15 text-destructive"] :
    c.status === "requires_setup" ? ["Administrator setup required", "bg-muted text-muted-foreground"] :
    ["Not connected", "bg-primary/10 text-primary"];

  return (
    <li className="space-y-3 p-4" data-testid="row-integration-google">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{c.name}</span>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge[1]}`} data-testid="status-integration-google">{badge[0]}</span>
      </div>
      <p className="text-sm text-muted-foreground">{c.description}</p>
      {scopes(gmail)}

      {c.status === "requires_setup" && (
        <p className="rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground" data-testid="text-google-setup">
          {c.setupMessage || "The site administrator has not configured Google credentials yet, so connecting is unavailable."}
        </p>
      )}

      {c.status === "error" && c.lastError && <p className="text-xs text-destructive" data-testid="text-google-last-error">Last error: {c.lastError}</p>}

      {(c.status === "disconnected" || c.status === "error") && (
        embedded ? (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground" data-testid="text-google-preview">
              Open the dashboard in a full browser tab before connecting Google. Google authorization can be blocked inside an embedded preview.
            </p>
            <Button asChild>
              <a href={`${basePath}/settings`} target="_blank" rel="noopener noreferrer" data-testid="button-open-google-settings">
                Open dashboard to connect Google
              </a>
            </Button>
          </div>
        ) : (
          <Button type="button" onClick={doConnect} disabled={connect.isPending} data-testid="button-connect-google">
            {connect.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Connect your Google account"}
          </Button>
        )
      )}

      {(c.status === "connected" || c.status === "error") && (
        <>
          <div className="text-sm">
            <div><span className="text-muted-foreground">Account:</span> <span className="font-semibold" data-testid="text-google-account">{c.accountLabel ?? "Google account"}</span></div>
            <div><span className="text-muted-foreground">Last sync:</span> <span data-testid="text-google-last-sync">{fmt(c.lastSyncedAt)}</span></div>
          </div>
          {gmail && <Summary />}
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={doSync} disabled={sync.isPending} data-testid="button-sync-google">
              {sync.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Sync now
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="outline" disabled={disconnect.isPending} data-testid="button-disconnect-google">Disconnect</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Disconnect Google?</AlertDialogTitle>
                  <AlertDialogDescription>Sakina will delete stored credentials and attempt to revoke Google access. You can also remove access in your Google Account permissions. Events already imported stay in your family calendar; you can remove them in Manage.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel data-testid="button-cancel-disconnect">Keep connected</AlertDialogCancel>
                  <AlertDialogAction onClick={doDisconnect} data-testid="button-confirm-disconnect">Disconnect</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </>
      )}
      {err && <p className="text-sm text-destructive" data-testid="text-google-error">{err}</p>}
    </li>
  );
}
