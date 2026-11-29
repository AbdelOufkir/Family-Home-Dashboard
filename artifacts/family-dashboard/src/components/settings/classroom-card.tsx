import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { GraduationCap, Loader2, RefreshCw } from "lucide-react";
import {
  useGetClassroom,
  useConnectClassroom,
  useSyncClassroom,
  useDisconnectClassroom,
  getGetClassroomQueryKey,
} from "@workspace/api-client-react";
import type { ClassroomConnection, Member } from "@workspace/api-client-react";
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
import { MemberDot, ErrorState, SkeletonRows } from "@/components/bits";
import { useMembersQ, useInvalidate, errMsg } from "@/hooks/use-family";
import { useToast } from "@/hooks/use-toast";
import { basePath } from "@/lib/base";
import { cn } from "@/lib/utils";

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Never synced");

export function useClassroomQ() {
  return useGetClassroom({ query: { queryKey: getGetClassroomQueryKey(), refetchInterval: 30000 } });
}

function ChildRow({ m, c, enabled, configured, embedded }: { m: Member; c?: ClassroomConnection; enabled: boolean; configured: boolean; embedded: boolean }) {
  const connect = useConnectClassroom();
  const sync = useSyncClassroom();
  const disconnect = useDisconnectClassroom();
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const [err, setErr] = useState("");
  const canAct = enabled && configured;

  const doConnect = () => {
    setErr("");
    connect.mutate(
      { data: { memberId: m.id } },
      { onSuccess: (r) => window.location.assign(r.authorizationUrl), onError: (e) => setErr(errMsg(e)) },
    );
  };
  const doSync = () => {
    setErr("");
    sync.mutate(
      { memberId: m.id },
      {
        onSuccess: (r) => {
          qc.invalidateQueries({ queryKey: getGetClassroomQueryKey() });
          invalidate(["assignments"]);
          toast({ title: `${m.name}'s Classroom synced`, description: `${r.imported} assignment${r.imported === 1 ? "" : "s"} imported.` });
        },
        onError: (e) => {
          setErr(errMsg(e));
          qc.invalidateQueries({ queryKey: getGetClassroomQueryKey() });
        },
      },
    );
  };
  const doDisconnect = () => {
    setErr("");
    disconnect.mutate(
      { memberId: m.id },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getGetClassroomQueryKey() });
          invalidate(["assignments"]);
          toast({ title: `${m.name}'s Classroom disconnected`, description: "Local credentials removed. Imported work stays as a snapshot you can delete in Manage." });
        },
        onError: (e) => setErr(errMsg(e)),
      },
    );
  };

  const badge = !c
    ? ["Not connected", "bg-muted text-muted-foreground"]
    : c.status === "error"
      ? ["Needs attention", "bg-destructive/15 text-destructive"]
      : ["Connected", "bg-[hsl(var(--chart-2))]/15 text-[hsl(var(--chart-2))]"];

  return (
    <li className="space-y-2.5 p-4" data-testid={`row-classroom-${m.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-2 font-semibold">
          <MemberDot member={m} /> <span className="truncate">{m.name}</span>
        </span>
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", badge[1])} data-testid={`status-classroom-${m.id}`}>{badge[0]}</span>
      </div>

      {c && (
        <div className="text-sm">
          <div className="truncate"><span className="text-muted-foreground">School account:</span> <span className="font-semibold" data-testid={`text-classroom-account-${m.id}`}>{c.accountLabel}</span></div>
          <div><span className="text-muted-foreground">Last sync:</span> <span data-testid={`text-classroom-last-sync-${m.id}`}>{fmt(c.lastSyncedAt)}</span></div>
          {c.lastError && <p className="mt-1 text-xs text-destructive" data-testid={`text-classroom-last-error-${m.id}`}>Last error: {c.lastError}</p>}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {!c &&
          (embedded ? (
            <Button asChild variant="outline" size="sm">
              <a href={`${basePath}/settings#classroom`} target="_blank" rel="noopener noreferrer" data-testid={`button-open-classroom-settings-${m.id}`}>
                Open dashboard to connect
              </a>
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={doConnect} disabled={!canAct || connect.isPending} data-testid={`button-connect-classroom-${m.id}`}>
              {connect.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Connect school account"}
            </Button>
          ))}
        {c && (
          <>
            <Button type="button" size="sm" onClick={doSync} disabled={!canAct || sync.isPending} data-testid={`button-sync-classroom-${m.id}`}>
              {sync.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Sync now
            </Button>
            {c.status === "error" && !embedded && (
              <Button type="button" size="sm" variant="outline" onClick={doConnect} disabled={!canAct || connect.isPending} data-testid={`button-reconnect-classroom-${m.id}`}>
                Reconnect
              </Button>
            )}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" size="sm" variant="outline" disabled={disconnect.isPending} data-testid={`button-disconnect-classroom-${m.id}`}>Disconnect</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Disconnect {m.name}'s Classroom?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Sakina removes the stored credentials for {c.accountLabel} on this household only. Work already imported stays as a read-only snapshot; after disconnecting you can delete those items in Manage. Sakina does not revoke access at Google, because that could also cut off other Sakina connections using the same Google app. To fully remove access, visit the school account's Google permissions page.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel data-testid={`button-cancel-disconnect-classroom-${m.id}`}>Keep connected</AlertDialogCancel>
                  <AlertDialogAction onClick={doDisconnect} data-testid={`button-confirm-disconnect-classroom-${m.id}`}>Disconnect</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        )}
      </div>
      {err && <p className="text-sm text-destructive" data-testid={`text-classroom-error-${m.id}`}>{err}</p>}
    </li>
  );
}

export function ClassroomCard() {
  const q = useClassroomQ();
  const members = useMembersQ();
  const embedded = window.self !== window.top;

  return (
    <li id="classroom" className="space-y-3 p-4" data-testid="row-integration-google-classroom">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 font-semibold"><GraduationCap className="h-4 w-4 text-[hsl(var(--chart-2))]" /> Google Classroom</span>
        {q.data && (
          <span
            className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", !q.data.enabled ? "bg-muted text-muted-foreground" : !q.data.configured ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary")}
            data-testid="status-integration-google-classroom"
          >
            {!q.data.enabled ? "Module off" : !q.data.configured ? "Administrator setup required" : `${q.data.connections.length} connected`}
          </span>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        Connect each child's school Google account to bring their coursework into Schoolwork. Read-only: Sakina never turns in work, changes grades or posts anything. Separate from the parent Google connection above.
      </p>
      <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
        <li>Sync runs only when you press Sync now.</li>
        <li>Imported items show their real Classroom status and cannot be edited or ticked off here.</li>
      </ul>

      {q.isLoading || members.isLoading ? (
        <SkeletonRows n={2} />
      ) : q.error || !q.data ? (
        <ErrorState message="Classroom status could not be loaded." onRetry={() => q.refetch()} />
      ) : (
        <>
          {!q.data.enabled && (
            <p className="rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground" data-testid="text-classroom-disabled">
              The Google Classroom module is off. Turn it on under <a href="#modules" className="font-semibold text-primary underline-offset-2 hover:underline" data-testid="link-classroom-modules">Modules</a> (it needs Schoolwork enabled) to connect or sync. Disconnecting stays available.
            </p>
          )}
          <details className="rounded-xl border border-border bg-background/40 p-3 text-xs text-muted-foreground" open={q.data.enabled && !q.data.configured} data-testid="panel-classroom-setup">
            <summary className="cursor-pointer font-semibold text-foreground">Setup required at Google</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>In Google Cloud, enable the Google Classroom API on the project that holds Sakina's existing Web OAuth client.</li>
              <li>
                Add this authorized redirect URI to that same client:
                <code className="mt-1 block break-all rounded-md bg-muted px-2 py-1 font-mono text-[0.7rem] text-foreground" data-testid="text-classroom-callback">{q.data.callbackUri}</code>
              </li>
              <li>While the consent screen is in testing, add each child's school address as a test user.</li>
              <li>Many schools block third-party apps; the school's Google Workspace administrator may need to approve Sakina.</li>
            </ol>
            <p className="mt-2">
              {q.data.configured
                ? "Credentials are present on the server. That does not prove the Classroom API is reachable; the first sync will confirm it."
                : "Google credentials are not configured on the server yet, so connecting is unavailable."}
            </p>
          </details>
          {embedded && (
            <p className="text-xs text-muted-foreground" data-testid="text-classroom-preview">
              Open the dashboard in a full browser tab before connecting. Google sign-in can be blocked inside an embedded preview.
            </p>
          )}
          {(() => {
            const all = members.data ?? [];
            const byMember = new Map(q.data.connections.map((c) => [c.memberId, c]));
            const kids = all.filter((m) => m.role === "child" || byMember.has(m.id));
            if (!kids.length)
              return <p className="rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground" data-testid="text-classroom-no-children">Add a child first: open Manage, choose the Family tab and press +. Then connect their school account here.</p>;
            return (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {kids.map((m) => (
                  <ChildRow key={m.id} m={m} c={byMember.get(m.id)} enabled={q.data.enabled} configured={q.data.configured} embedded={embedded} />
                ))}
              </ul>
            );
          })()}
        </>
      )}
    </li>
  );
}
