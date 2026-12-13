import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ChevronDown, Clock3 } from "lucide-react";
import { useReorderPlugins, useUpdatePlugin, getListPluginsQueryKey, getGetClassroomQueryKey, getGetWeatherQueryKey, getGetNewsQueryKey, getGetCommuteQueryKey } from "@workspace/api-client-react";
import type { DashboardPlugin, PluginConfig } from "@workspace/api-client-react";
import { usePluginsQ, byOrder } from "@/hooks/use-plugins";
import { useInvalidate, errMsg } from "@/hooks/use-family";
import { useToast } from "@/hooks/use-toast";
import { Switch } from "@/components/ui/switch";
import { ErrorState, SkeletonRows } from "@/components/bits";
import { cn } from "@/lib/utils";
import { PluginConfigEditor } from "./plugin-config";

const CATS = [
  { id: "all", label: "All" },
  { id: "essentials", label: "Essentials" },
  { id: "faith", label: "Faith" },
  { id: "inspiration", label: "Inspiration" },
  { id: "audio", label: "Audio" },
  { id: "information", label: "Information" },
] as const;

function PluginCard({ p, all, index, total, onMove, moving }: { p: DashboardPlugin; all: DashboardPlugin[]; index: number; total: number; onMove: (dir: -1 | 1) => void; moving: boolean }) {
  const update = useUpdatePlugin();
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const planned = p.availability === "planned";
  const missing = p.dependencies.filter((d) => !all.find((x) => x.id === d)?.enabled);
  const needsItems = (p.configKind === "content" && !(p.config.items?.length)) || (p.configKind === "news" && !(p.config.feeds?.length))
    || (p.configKind === "adhkar" && !(p.config.items?.length) && !p.config.morningAdhkarUrl && !p.config.eveningAdhkarUrl);
  const blocked = !p.enabled && (missing.length > 0 || needsItems);

  const send = (enabled: boolean, config: PluginConfig, msg: string) => {
    setErr("");
    update.mutate(
      { id: p.id, data: { enabled, config } },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getListPluginsQueryKey() });
          invalidate(["assignments"]);
          qc.invalidateQueries({ queryKey: getGetClassroomQueryKey() });
          for (const key of [getGetWeatherQueryKey(), getGetNewsQueryKey(), getGetCommuteQueryKey()]) qc.invalidateQueries({ queryKey: key });
          toast({ title: msg });
        },
        onError: (e) => setErr(errMsg(e)),
      },
    );
  };

  return (
    <li className={cn("rounded-2xl border border-border bg-card/60 p-4 transition", p.enabled && "border-primary/40 bg-primary/[0.04]")} data-testid={`card-plugin-${p.id}`}>
      <div className="flex items-start gap-3">
        {!planned && (
          <div className="flex flex-col gap-0.5">
            <button type="button" disabled={index === 0 || moving} onClick={() => onMove(-1)} className="rounded-md p-1 text-muted-foreground hover:bg-muted disabled:opacity-30" aria-label="Move up" data-testid={`button-move-up-${p.id}`}>
              <ArrowUp className="h-4 w-4" />
            </button>
            <button type="button" disabled={index === total - 1 || moving} onClick={() => onMove(1)} className="rounded-md p-1 text-muted-foreground hover:bg-muted disabled:opacity-30" aria-label="Move down" data-testid={`button-move-down-${p.id}`}>
              <ArrowDown className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{p.name}</h3>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">{p.category}</span>
            {planned && <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider text-primary"><Clock3 className="h-3 w-3" />Coming later</span>}
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">{p.description}</p>
          {!planned && missing.length > 0 && <p className="mt-1 text-xs font-semibold text-primary">Requires {missing.map((d) => all.find((x) => x.id === d)?.name ?? d).join(", ")} to be on.</p>}
          {!planned && needsItems && <p className="mt-1 text-xs font-semibold text-primary">{p.configKind === "news" ? "Add at least one feed before switching this on." : p.configKind === "adhkar" ? "Add at least one entry or an adhkar link before switching this on." : "Add at least one entry before switching this on."}</p>}
        </div>
        {!planned && (
          <Switch
            checked={p.enabled}
            disabled={update.isPending || blocked}
            onCheckedChange={(v) => send(v, p.config, `${p.name} ${v ? "enabled" : "disabled"}`)}
            aria-label={`Toggle ${p.name}`}
            data-testid={`switch-plugin-${p.id}`}
          />
        )}
      </div>
      {!planned && p.configKind !== "none" && (
        <div className="mt-3 border-t border-border pt-3">
          <button type="button" onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1 text-sm font-semibold text-primary" data-testid={`button-configure-${p.id}`}>
            Configure <ChevronDown className={cn("h-4 w-4 transition", open && "rotate-180")} />
          </button>
          {open && (
            <div className="mt-3">
              <PluginConfigEditor key={p.version} plugin={p} pending={update.isPending} onSave={(config) => send(p.enabled, config, `${p.name} saved`)} />
            </div>
          )}
        </div>
      )}
      {err && <p className="mt-2 text-sm text-destructive" data-testid={`text-plugin-error-${p.id}`}>{err}</p>}
    </li>
  );
}

export function PluginCatalog() {
  const q = usePluginsQ();
  const reorder = useReorderPlugins();
  const qc = useQueryClient();
  const [cat, setCat] = useState<(typeof CATS)[number]["id"]>("all");
  const [err, setErr] = useState("");
  const all = [...(q.data ?? [])].sort(byOrder);
  const available = all.filter((p) => p.availability === "available");
  const planned = all.filter((p) => p.availability === "planned");

  const move = (id: string, dir: -1 | 1) => {
    const ids = available.map((p) => p.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setErr("");
    reorder.mutate(
      { data: { ids } },
      {
        onSuccess: (list) => qc.setQueryData(getListPluginsQueryKey(), list),
        onError: (e) => setErr(errMsg(e)),
      },
    );
  };

  const show = (p: DashboardPlugin) => cat === "all" || p.category === cat;

  return (
    <section id="modules" className="panel space-y-4 p-5 md:p-6">
      <div>
        <h2 className="font-display text-2xl">Modules</h2>
        <p className="text-sm text-muted-foreground">Switch modules on or off and set their order on the dashboard and wall display. Changes reach your other signed-in screens within about 30 seconds. Switching a module off keeps its data.</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {CATS.map((c) => (
          <button key={c.id} type="button" onClick={() => setCat(c.id)} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold transition", cat === c.id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground")} data-testid={`button-filter-${c.id}`}>
            {c.label}
          </button>
        ))}
      </div>
      {err && <p className="text-sm text-destructive" data-testid="text-reorder-error">{err}</p>}
      {q.isLoading ? (
        <SkeletonRows n={5} />
      ) : q.error ? (
        <ErrorState message="Modules could not be loaded." onRetry={() => q.refetch()} />
      ) : (
        <ul className="space-y-2.5">
          {available.map((p, i) => show(p) && <PluginCard key={p.id} p={p} all={all} index={i} total={available.length} onMove={(d) => move(p.id, d)} moving={reorder.isPending} />)}
          {planned.map((p) => show(p) && <PluginCard key={p.id} p={p} all={all} index={0} total={0} onMove={() => undefined} moving />)}
        </ul>
      )}
    </section>
  );
}
