import { useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import type { ContentItem, DashboardPlugin, PluginConfig } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { AudioDeviceControls } from "@/components/audio-device";
import { F } from "./household-form";

type Save = (config: PluginConfig) => void;

function ContentEditor({ plugin, pending, onSave }: { plugin: DashboardPlugin; pending: boolean; onSave: Save }) {
  const [items, setItems] = useState<ContentItem[]>(plugin.config.items ?? []);
  const [rotation, setRotation] = useState(String(plugin.config.rotationSeconds ?? 60));
  const [err, setErr] = useState("");
  const patch = (i: number, k: keyof ContentItem, v: string) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const save = () => {
    setErr("");
    const r = Number(rotation);
    if (!Number.isInteger(r) || r < 10 || r > 3600) return setErr("Rotation must be a whole number of seconds between 10 and 3600.");
    const clean = items
      .map((x) => ({ text: x.text.trim(), source: x.source.trim(), ...(x.translation?.trim() ? { translation: x.translation.trim() } : {}) }))
      .filter((x) => x.text);
    if (plugin.enabled && clean.length === 0) return setErr("An enabled module needs at least one entry. Add one or switch the module off first.");
    onSave({ items: clean, rotationSeconds: r });
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">Sakina ships no prewritten texts. Add the wording and source you trust; Arabic and other scripts display in their own direction.</p>
      {items.length === 0 && <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">No entries yet.</div>}
      {items.map((it, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-border bg-background/40 p-3" data-testid={`row-content-${plugin.id}-${i}`}>
          <div className="flex items-center justify-between">
            <span className="eyebrow">Entry {i + 1}</span>
            <button type="button" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive" aria-label="Remove entry" data-testid={`button-remove-item-${plugin.id}-${i}`}>
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
          <Textarea dir="auto" rows={2} maxLength={3000} placeholder="Text" value={it.text} onChange={(e) => patch(i, "text", e.target.value)} data-testid={`input-item-text-${plugin.id}-${i}`} />
          <Textarea dir="auto" rows={2} maxLength={3000} placeholder="Translation (optional)" value={it.translation ?? ""} onChange={(e) => patch(i, "translation", e.target.value)} data-testid={`input-item-translation-${plugin.id}-${i}`} />
          <Input dir="auto" maxLength={300} placeholder="Source, e.g. book and page" value={it.source} onChange={(e) => patch(i, "source", e.target.value)} data-testid={`input-item-source-${plugin.id}-${i}`} />
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-3">
        <Button type="button" variant="outline" disabled={items.length >= 30} onClick={() => setItems((xs) => [...xs, { text: "", source: "" }])} data-testid={`button-add-item-${plugin.id}`}>
          <Plus className="h-4 w-4" /> Add entry
        </Button>
        <div className="w-40">
          <F label="Rotate every (s)">
            <Input inputMode="numeric" value={rotation} onChange={(e) => setRotation(e.target.value)} data-testid={`input-rotation-${plugin.id}`} />
          </F>
        </div>
        <Button type="button" onClick={save} disabled={pending} className="ml-auto" data-testid={`button-save-config-${plugin.id}`}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save entries"}
        </Button>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
    </div>
  );
}

function ReminderEditor({ plugin, pending, onSave }: { plugin: DashboardPlugin; pending: boolean; onSave: Save }) {
  const [lead, setLead] = useState(String(plugin.config.leadMinutes ?? 10));
  const [volume, setVolume] = useState(plugin.config.volume ?? 0.8);
  const [language, setLanguage] = useState(plugin.config.language ?? "en-US");
  const [err, setErr] = useState("");
  const save = () => {
    setErr("");
    const l = Number(lead);
    if (!Number.isInteger(l) || l < 0 || l > 60) return setErr("Lead time must be 0 to 60 minutes.");
    if (!language.trim() || language.length > 35) return setErr("Language should be a tag like en-US or ar-SA.");
    onSave({ leadMinutes: l, volume, language: language.trim() });
  };
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Reminders are spoken by this browser for timed calendar events, only while a Sakina page stays open and after you enable audio on that device. No phone or system notifications are sent.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <F label="Minutes before">
          <Input inputMode="numeric" value={lead} onChange={(e) => setLead(e.target.value)} data-testid="input-lead-minutes" />
        </F>
        <F label={`Volume ${Math.round(volume * 100)}%`}>
          <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="mt-3 w-full accent-[hsl(var(--primary))]" data-testid="input-volume" />
        </F>
        <F label="Voice language">
          <Input value={language} maxLength={35} onChange={(e) => setLanguage(e.target.value)} data-testid="input-language" />
        </F>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AudioDeviceControls volume={volume} language={language} />
        <Button type="button" onClick={save} disabled={pending} data-testid="button-save-config-event-reminders">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save reminder settings"}
        </Button>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
    </div>
  );
}

export function PluginConfigEditor(props: { plugin: DashboardPlugin; pending: boolean; onSave: Save }) {
  if (props.plugin.configKind === "content") return <ContentEditor {...props} />;
  if (props.plugin.configKind === "reminders") return <ReminderEditor {...props} />;
  return null;
}
