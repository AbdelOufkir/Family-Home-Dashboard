import { useEffect, useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import { generateSpeech } from "@/lib/neural-speech";
import { speechVoices, type SpeechPreferences, type SpeechEngine, type SpeechVoice } from "@/lib/speech-preferences";

export function SpeechSettings({ settings, onChange }: { settings: SpeechPreferences; onChange: (patch: SpeechPreferences) => void }) {
  const engine = settings.speechEngine ?? "legacy";
  const voice = settings.speechVoice ?? "jasper";
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);
  const active = useRef<{ controller: AbortController; player?: HTMLAudioElement; url?: string } | null>(null);
  function stop() {
    const job = active.current;
    active.current = null;
    job?.controller.abort();
    job?.player?.pause();
    if (job?.url) URL.revokeObjectURL(job.url);
  }
  useEffect(() => () => stop(), []);
  function change(patch: SpeechPreferences) {
    stop();
    setPending(false);
    setReady(false);
    setStatus("");
    onChange(patch);
  }
  async function preview() {
    stop();
    const job: NonNullable<typeof active.current> = { controller: new AbortController() };
    active.current = job;
    setPending(true);
    setReady(false);
    setStatus("Preparing voice. The first download may take a minute.");
    try {
      const wav = await generateSpeech("Assalamu alaikum! Dinner is ready. Please come downstairs.", settings, { signal: job.controller.signal, timeoutMs: 90_000 });
      if (active.current !== job) return;
      job.url = URL.createObjectURL(wav);
      job.player = new Audio(job.url);
      job.player.onended = () => { if (active.current === job) { stop(); setReady(false); setStatus("Preview complete."); setPending(false); } };
      try { await job.player.play(); }
      catch (error) {
        if (active.current === job && error instanceof DOMException && error.name === "NotAllowedError") {
          setReady(true); setStatus("Voice is ready. Tap Play preview."); return;
        }
        throw error;
      }
      if (active.current === job) setStatus("Playing natural voice…");
    } catch {
      if (active.current !== job) return;
      stop();
      setPending(false);
      setStatus("Preview unavailable on this device. Check your connection and audio permissions, or try Nano.");
    }
  }
  return (
    <section id="speech" className="scroll-mt-24 space-y-3 border-t pt-5">
      <h2 className="font-display text-2xl">Spoken announcements & reminders</h2>
      <p className="text-sm text-muted-foreground">Natural English voices run on the wall device without a paid API. Existing speech is used for Arabic and if synthesis fails.</p>
      <label className="block text-sm font-medium">Speech engine
        <select className="mt-1 w-full rounded-lg border border-border bg-background p-2" value={engine} onChange={e => change({ speechEngine: e.target.value as SpeechEngine })}>
          <option value="legacy">Standard (existing voice)</option>
          <option value="kitten-nano">KittenTTS Nano · 25 MB model</option>
          <option value="kitten-micro">KittenTTS Micro · 41 MB model</option>
        </select>
      </label>
      {engine !== "legacy" && <>
        <label className="block text-sm font-medium">Voice
          <select className="mt-1 w-full rounded-lg border border-border bg-background p-2" value={voice} onChange={e => change({ speechVoice: e.target.value as SpeechVoice })}>
            {Object.entries(speechVoices).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        {ready && <button type="button" onClick={() => {
          const player = active.current?.player;
          if (player) void player.play().then(() => { setReady(false); setStatus("Playing natural voice…"); }).catch(() => setStatus("Playback blocked. Check audio permissions."));
        }} className="mr-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">Play preview</button>}
        <button type="button" onClick={() => { if (pending) { stop(); setReady(false); setPending(false); setStatus(""); } else void preview(); }} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold hover:bg-muted">
          <Volume2 className="size-4" /> {pending ? "Stop preview" : "Preview voice"}
        </button>
        {status && <p role="status" className="text-sm text-muted-foreground">{status}</p>}
        <p className="text-xs text-muted-foreground">Nano is recommended for low-memory devices. Preview tests this device, not the wall; the wall downloads its own model. Save settings to apply.</p>
      </>}
    </section>
  );
}
