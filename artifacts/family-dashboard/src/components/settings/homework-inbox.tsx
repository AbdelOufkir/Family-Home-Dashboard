import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMembersQ, useInvalidate } from "@/hooks/use-family";
import { basePath } from "@/lib/base";

type SyncRun = {
  runId: string; started: number; durationMs: number; status: string; stage: string; trigger: string;
  model: string | null; matched: number; seen: number; applied: number; reviews: number; counts: Record<string, number>;
};
type Review = { runId?: string; id: string; memberId: number; title: string; subject: string; kind: string; dueDate: string | null;
  reason: string; evidence: string; proposed: string | null; sent: number };
type Status = { runs: SyncRun[]; ai: { enabled: boolean; limit: number }; reviews: Review[]; enabled: boolean; email?: string; recipients: Record<string, number>; synced?: number; lastError?: string };
const endpoint = basePath + "/api/integrations/homework-inbox";
async function request(path = "", body?: unknown, method = "GET") {
  const res = await fetch(endpoint + path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Sign in as a parent to manage the inbox.");
  return data;
}

export function HomeworkInbox() {
  const { data: members = [] } = useMembersQ();
  const invalidate = useInvalidate();
  const status = useQuery<Status>({ queryKey: ["homework-inbox"], queryFn: () => request(), refetchInterval: 60000, retry: false });
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [child, setChild] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(() => new URLSearchParams(location.search).get("inbox") === "error"
    ? "Connection failed. Select the same inbox you entered and allow read-only Gmail access." : "");
  const s = status.data;
  async function act(path: string, body?: unknown) {
    setBusy(true);
    setMessage("");
    try {
      const result = await request(path, body, path ? "POST" : "DELETE");
      if (result.url) { window.location.assign(result.url); return; }
      if (path === "/recipient") {
        setAddress("");
        setChild("");
      }
      if (path === "/review") invalidate(["assignments"]);
      if (path === "/sync") {
        invalidate(["assignments"]);
        setMessage(`Sync finished. ${result.count} assignment notifications applied.`);
      }
      await status.refetch();
    } catch (err) {
      if (path === "/sync") await status.refetch();
      setMessage(err instanceof Error ? err.message : "Please retry.");
    } finally { setBusy(false); }
  }
  if (!s) return <li className="p-4">{status.isError ? "Homework inbox unavailable. Check parent sign-in." : "Checking homework inbox…"}</li>;
  const mapped = Object.entries(s.recipients);
  return (
    <li className="space-y-3 p-4 text-sm" data-testid="homework-inbox">
      <h3 className="text-base font-semibold">Homework inbox</h3>
      <p>Use a dedicated Gmail inbox for forwarded Classroom assignments. Google grants read access to the entire mailbox. Sakina searches for assignment notices sent to the school addresses below.</p>
      <p className="text-muted-foreground">Assignment titles and due dates appear on the shared dashboard. Mark work done in Sakina manually. This does not submit it to school.</p>
      <p className="rounded-lg bg-muted/40 p-3">{s.ai.enabled
        ? `AI validation on · Up to ${s.ai.limit} checks per month. Filtered Classroom text goes to OpenAI. Personal details may remain.`
        : "Rules only · No messages sent to AI."}</p>
      <details className="rounded-xl border p-3">
        <summary className="cursor-pointer font-semibold">Sync history</summary>
        <div className="mt-2 max-h-80 divide-y overflow-y-auto [overflow-wrap:anywhere]">
          {!s.runs?.length && <p>History starts with the next sync.</p>}
          {s.runs?.map(run => (
            <article key={run.runId} className="space-y-1 py-3">
              <p className="font-semibold">{new Date(run.started).toLocaleString()} · {run.trigger}</p>
              <p>{run.status === "ok" ? "Success" : run.status === "paused" ? "Paused · Schoolwork disabled" :
                run.status === "failed" ? "Failed during " + run.stage : "Completed with warnings"} · {(run.durationMs / 1000).toFixed(1)} s</p>
              <p>{run.matched} matched · {run.seen} already seen · {run.applied} applied · {run.reviews} sent for review</p>
              <p>{run.model ?? "Rules only"}</p>
              {Object.entries(run.counts).map(([reason, count]) => <p key={reason}>{count} × {reason}</p>)}
              <p className="text-xs text-muted-foreground">Run <code className="select-all">{run.runId}</code></p>
            </article>
          ))}
        </div>
      </details>
      {s.reviews.length > 0 && (
        <div className="space-y-2">
          <h4 className="font-semibold">Parent review ({s.reviews.length})</h4>
          <p>Check the school notice before saving. Dismissing leaves existing work unchanged.</p>
          {s.reviews.map(r => (
            <details key={r.id} className="rounded-xl border p-3 [overflow-wrap:anywhere]">
              <summary className="cursor-pointer font-semibold">
                {members.find(m => m.id === r.memberId)?.name ?? "Student"} · {r.title}
              </summary>
              <p className="mt-2">{new Date(r.sent).toLocaleDateString()} · {r.reason}</p>
              {r.runId && <p className="text-xs text-muted-foreground">Run <code className="select-all">{r.runId}</code></p>}
              <blockquote className="my-3 border-l-2 pl-3 text-muted-foreground">{r.evidence}</blockquote>
              {r.proposed && <p className="mb-3">AI suggestion · {r.proposed}</p>}
              <form className="space-y-2" onSubmit={e => {
                e.preventDefault();
                const fields = Object.fromEntries(new FormData(e.currentTarget));
                void act("/review", { id: r.id, action: "approve", ...fields, dueDate: fields.dueDate || null });
              }}>
                <Input required name="title" aria-label="Title" maxLength={200} defaultValue={r.title} />
                <Input required name="subject" aria-label="Subject" maxLength={80} defaultValue={r.subject} />
                <select name="kind" aria-label="Type" defaultValue={r.kind} className="w-full rounded-lg border bg-background p-2">
                  {["homework", "test", "quiz", "project"].map(k => <option key={k}>{k}</option>)}
                </select>
                <label className="block">Due date (optional)<Input type="date" name="dueDate" defaultValue={r.dueDate ?? ""} /></label>
                <div className="flex flex-wrap gap-2">
                  <Button disabled={busy}>Save assignment</Button>
                  <Button disabled={busy} type="button" variant="outline" onClick={() => act("/review", { id: r.id, action: "dismiss" })}>Dismiss</Button>
                </div>
              </form>
            </details>
          ))}
        </div>
      )}
      {!s.enabled && <p className="text-primary">Enable Schoolwork under Modules to start syncing.</p>}
      {!s.email ? (
        <form className="space-y-2" onSubmit={e => { e.preventDefault(); void act("/connect", { email }); }}>
          <Input type="email" required aria-label="Homework inbox address" placeholder="Dedicated Gmail address" value={email} onChange={e => setEmail(e.target.value)} />
          <Button disabled={busy}>Connect homework inbox</Button>
        </form>
      ) : (
        <>
          <p className="break-all font-semibold">{s.email}</p>
          {mapped.map(([mail, id]) => (
            <div key={mail} className="flex items-center justify-between gap-2">
              <span className="break-all">{members.find(m => m.id === id)?.name ?? "Missing child"} · {mail}</span>
              <Button variant="outline" disabled={busy} onClick={() => act("/recipient", { address: mail, memberId: null })}>Remove</Button>
            </div>
          ))}
          <form className="space-y-2 rounded-xl bg-muted/40 p-3" onSubmit={e => { e.preventDefault(); void act("/recipient", { address, memberId: Number(child) }); }}>
            <select aria-label="Child" className="w-full rounded-lg border bg-background p-2" required value={child} onChange={e => setChild(e.target.value)}>
              <option value="">Choose a child</option>
              {members.filter(m => m.role === "child").map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <Input type="email" required aria-label="Original school email" placeholder="Child’s school email" value={address} onChange={e => setAddress(e.target.value)} />
            <Button disabled={busy}>Link school address</Button>
          </form>
          <p className="text-muted-foreground">Checks hourly by default while the server is awake (server configurable). Last sync · {s.synced ? new Date(s.synced).toLocaleString() : "Never"}</p>
          {s.lastError && <p className="text-destructive">{s.lastError}</p>}
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy || !mapped.length || !s.enabled} onClick={() => act("/sync")}>Sync now</Button>
            <Button disabled={busy} variant="outline" onClick={() => act("/connect", { email: s.email })}>Reconnect</Button>
            <Button disabled={busy} variant="outline" onClick={() => {
              if (window.confirm("Disconnect the homework inbox and remove its school addresses? Imported assignments will stay.")) void act("");
            }}>Disconnect inbox</Button>
          </div>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </li>
  );
}
