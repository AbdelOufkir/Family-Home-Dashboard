import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMembersQ, useInvalidate } from "@/hooks/use-family";
import { basePath } from "@/lib/base";

type Status = { enabled: boolean; email?: string; recipients: Record<string, number>; synced?: number; lastError?: string };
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
      if (path === "/sync") {
        invalidate(["assignments"]);
        setMessage(`Sync finished. ${result.count} assignment notifications applied.`);
      }
      await status.refetch();
    } catch (err) {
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
          <p className="text-muted-foreground">Checks every 15 minutes while the server is awake. Last sync · {s.synced ? new Date(s.synced).toLocaleString() : "Never"}</p>
          {s.lastError && !message && <p className="text-destructive">{s.lastError}</p>}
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
