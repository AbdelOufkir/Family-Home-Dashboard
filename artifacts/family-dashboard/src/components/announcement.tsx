import { useEffect, useLayoutEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Megaphone, Send } from "lucide-react";
import { azanPriority } from "@/lib/playback-priority";
import { scheduleChime } from "@/lib/announcement-chime";
import { basePath } from "@/lib/base";
import { useSettingsQ } from "@/hooks/use-family";
import { generateSpeech } from "@/lib/neural-speech";
import { neuralModel, type SpeechPreferences } from "@/lib/speech-preferences";

type Item = { id: string; message: string; startsAt: number; expiresAt: number; chime: boolean; readAloud: boolean; playCount?: number | "until-expiry" };
type Snapshot = { now: number; item: Item | null; received: number };
const key = ["wall-announcement"] as const;

async function request(path = "", options?: RequestInit): Promise<Snapshot> {
  const response = await fetch(basePath + "/api/announcement" + path, { cache: "no-store", ...options });
  if (!response.ok) throw new Error(response.status === 401 ? "Sign in again to send messages." : "Could not update the wall. Please retry.");
  return { ...await response.json(), received: Date.now() };
}

function useAnnouncement() {
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => request("", { signal }),
    refetchInterval: 5000,
    retry: false,
  });
  const [, tick] = useState(0);
  const data = query.data;
  const item = data?.item;
  // Use server time for scheduling, even when the Pi clock differs from the phone.
  const now = data ? data.now + Date.now() - data.received : 0;
  const pending = !!item && now < item.startsAt;
  const remaining = item ? (pending ? item.startsAt : item.expiresAt) - now : 0;
  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => tick(n => n + 1), remaining);
    return () => window.clearTimeout(timer);
  }, [remaining, item?.id, pending]);
  return { item: remaining > 0 ? item : null, pending, failed: query.isError };
}

function ringOnce(id: string) {
  return scheduleChime(azanPriority, finished => {
    let ctx: AudioContext | undefined;
    try {
      if (sessionStorage.getItem("sakina-chime") === id) return;
      sessionStorage.setItem("sakina-chime", id);
      const context = ctx = new AudioContext();
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.frequency.value = 660;
      gain.gain.setValueAtTime(0.001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.8);
      tone.connect(gain).connect(context.destination);
      tone.start();
      tone.stop(context.currentTime + 0.85);
      const timeout = window.setTimeout(finished, 5 * 60_000);
      tone.onended = finished;
      return {
        pause: () => { void context.suspend().catch(() => undefined); },
        resume: () => { void context.resume().catch(() => undefined); },
        close: () => {
          window.clearTimeout(timeout);
          tone.onended = null;
          if (context.state !== "closed") void context.close().catch(() => undefined);
        },
      };
    } catch {
      if (ctx && ctx.state !== "closed") void ctx.close().catch(() => undefined);
      // Visual delivery still works if audio or storage is unavailable.
    }
  });
}

function SpokenAnnouncement({ id, message, chime, playCount = 1, preferences }: Pick<Item, "id" | "message" | "chime" | "playCount"> & { preferences: SpeechPreferences }) {
  const [retry, setRetry] = useState(false);
  const [player] = useState(() => new Audio());
  // Freeze settings for the lifetime of this announcement; a settings refresh
  // must not restart speech or change its voice mid-loop.
  const [voice] = useState(preferences);
  useEffect(() => {
    let active = true;
    let timer: number;
    let plays = 0;
    let counted = false;
    let preparing = false;
    let interrupted = azanPriority.get();
    let generation = 0;
    let clipUrl: string | undefined;
    const controller = new AbortController();
    const legacyUrl = basePath + "/api/announcement/" + id + "/speech.wav";
    // Preserve the total across automatic display reloads. Older tabs stored only the ID.
    try {
      const saved = sessionStorage.getItem("sakina-spoken");
      if (saved === id) plays = 1;
      else if (saved?.startsWith(id + ":")) plays = Number(saved.slice(id.length + 1)) || 0;
    } catch { /* The local counter still works without storage. */ }
    const canPlay = () => playCount === "until-expiry" || plays < playCount;
    const failed = () => {
      if (!active || interrupted) return;
      window.clearTimeout(timer);
      setRetry(true);
    };
    const started = () => {
      if (interrupted) { player.pause(); return; }
      setRetry(false);
      // "playing" can also fire when a stalled clip resumes.
      if (counted) return;
      counted = true;
      plays += 1;
      try { sessionStorage.setItem("sakina-spoken", id + ":" + plays); } catch { /* storage unavailable */ }
    };
    const legacy = () => {
      if (clipUrl) { URL.revokeObjectURL(clipUrl); clipUrl = undefined; }
      player.src = legacyUrl;
    };
    const mediaError = () => {
      if (!active || interrupted) return;
      if (clipUrl && !counted) { legacy(); void player.play().catch(failed); }
      else failed();
    };
    const play = async () => {
      if (!active || interrupted || (!counted && !canPlay()) || preparing) return;
      if (!player.src) {
        preparing = true;
        if (neuralModel(voice, message)) {
          try {
            const wav = await generateSpeech(message, voice, { signal: controller.signal });
            if (!active) return;
            clipUrl = URL.createObjectURL(wav);
            player.src = clipUrl;
          } catch { /* A slow, unsupported or failed model must not silence the wall. */ }
        }
        preparing = false;
        if (!active) return;
        if (!player.src) legacy();
      }
      if (interrupted) return;
      const request = ++generation;
      try { await player.play(); }
      catch (error) {
        if (!active || interrupted || request !== generation) return;
        if (error instanceof DOMException && error.name === "NotAllowedError") failed();
        else mediaError();
      }
    };
    const ended = () => {
      counted = false;
      if (active && !interrupted && canPlay()) timer = window.setTimeout(play, 2000);
    };
    const unsubscribe = azanPriority.subscribe(() => {
      interrupted = azanPriority.get();
      if (interrupted) {
        ++generation;
        window.clearTimeout(timer);
        player.pause();
      } else if (counted || canPlay()) {
        void play();
      }
    });
    player.addEventListener("error", mediaError);
    player.addEventListener("playing", started);
    player.addEventListener("ended", ended);
    if (!interrupted) timer = window.setTimeout(play, chime ? 900 : 0);
    return () => {
      active = false;
      controller.abort();
      unsubscribe();
      window.clearTimeout(timer);
      player.removeEventListener("error", mediaError);
      player.removeEventListener("playing", started);
      player.removeEventListener("ended", ended);
      player.pause();
      player.removeAttribute("src");
      player.load();
      if (clipUrl) URL.revokeObjectURL(clipUrl);
    };
  }, [id, message, chime, player, playCount, voice]);

  return retry ? (
    <button type="button" className="pointer-events-auto rounded-full bg-white px-6 py-3 text-lg font-semibold text-slate-900"
      onClick={() => { if (!azanPriority.get()) { player.load(); void player.play().catch(() => setRetry(true)); } }}>
      Play announcement
    </button>
  ) : null;
}

export function AnnouncementOverlay() {
  const { item, pending } = useAnnouncement();
  const settings = useSettingsQ();
  // Cleanup only when the announcement changes or ends, not when Adhan starts.
  // Layout cleanup runs as the old announcement is removed from the wall.
  useLayoutEffect(() => {
    if (!item?.chime || pending) return;
    let cancel: (() => void) | undefined;
    // Defer setup one task so React's development effect replay does not
    // mark an announcement as chimed before the real mount.
    const timer = window.setTimeout(() => { cancel = ringOnce(item.id); }, 0);
    return () => { window.clearTimeout(timer); cancel?.(); };
  }, [item?.id, item?.chime, pending]);
  if (!item || pending) return null;
  const size = item.message.length > 90 ? 5 : item.message.length > 40 ? 7 : 9;
  return (
    <div role="status" className="pointer-events-none fixed inset-0 z-[80] flex flex-col items-center justify-center gap-[4vmin] bg-slate-950/95 p-[6vmin] text-center text-white">
      <div className="flex items-center gap-[2vmin] text-[3vmin] font-semibold uppercase tracking-widest text-amber-200">
        <Megaphone className="size-[5vmin]" /> Family announcement
      </div>
      <p dir="auto" className="max-w-full font-semibold leading-tight [overflow-wrap:anywhere]" style={{ fontSize: size + "vmin" }}>
        {item.message}
      </p>
      {item.readAloud && <SpokenAnnouncement key={item.id} id={item.id} message={item.message} chime={item.chime} playCount={item.playCount} preferences={settings.data ?? {}} />}
    </div>
  );
}

export function AnnouncementComposer() {
  const client = useQueryClient();
  const { item, pending, failed } = useAnnouncement();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [duration, setDuration] = useState(60);
  const [delay, setDelay] = useState(0);
  const [readAloud, setReadAloud] = useState(true);
  const [mode, setMode] = useState("once");
  const [count, setCount] = useState("3");
  const playCount = !readAloud || mode === "once" ? 1 : mode === "loop" ? "until-expiry" : Number(count);
  const invalidCount = typeof playCount === "number" && (!Number.isSafeInteger(playCount) || playCount < (readAloud && mode === "count" ? 2 : 1));
  const [chime, setChime] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function update(id?: string) {
    setBusy(true);
    setError("");
    try {
      const result = id ? await request("/" + id, { method: "DELETE" }) : await request("", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, duration, delay, chime, readAloud, playCount }),
      });
      await client.cancelQueries({ queryKey: key });
      client.setQueryData(key, result);
      if (!id) { setOpen(false); setMessage(""); setDelay(0); setMode("once"); }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reach the dashboard.");
    } finally { setBusy(false); }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 text-left font-semibold">
        <Megaphone className="size-5 text-primary" /> Family announcement
        <span className="ml-auto text-sm text-primary">{open ? "Close" : item ? "Replace" : "Write"}</span>
      </button>
      {item && <div role="status" className="mt-3 rounded-xl bg-primary/10 p-3">
        <div className="text-sm font-semibold">{pending ? "Scheduled for " : "Active until "}
          {new Date(pending ? item.startsAt : item.expiresAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })}
        </div>
        <p dir="auto" className="my-2 [overflow-wrap:anywhere]">{item.message}</p>
        {item.readAloud && <p className="text-sm">
          {item.playCount === "until-expiry" ? "Repeating until the timer ends" :
            (item.playCount ?? 1) === 1 ? "Play once" : "Up to " + item.playCount + " plays"}
        </p>}
        <button type="button" disabled={busy} onClick={() => void update(item.id)} className="py-2 text-sm font-semibold underline">{pending ? "Cancel announcement" : "Dismiss now"}</button>
      </div>}
      {open && <form className="mt-4 space-y-4" onSubmit={e => { e.preventDefault(); if (message.trim() && !busy && !invalidCount) void update(); }}>
        <p className="text-sm text-muted-foreground">Anyone with the wall link can see active messages. Keep private details out.</p>
        <div className="flex flex-wrap gap-2">
          {["Dinner is ready!", "Time for prayer", "Leaving in 10 minutes"].map(text =>
            <button key={text} type="button" className="rounded-full bg-muted px-3 py-2 text-sm" onClick={() => setMessage(text)}>{text}</button>)}
        </div>
        <label className="block text-sm font-medium">Message <span className="float-right">{message.length}/180</span>
          <textarea dir="auto" rows={3} maxLength={180} required value={message} onChange={e => setMessage(e.target.value)} className="mt-2 w-full rounded-xl border border-border bg-background p-3 text-base" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">Show
            <select className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-base" value={delay} onChange={e => setDelay(Number(e.target.value))}>
              {[0, 5, 10, 15].map(n => <option key={n} value={n}>{n ? "In " + n + " min" : "Now"}</option>)}
            </select>
          </label>
          <label className="text-sm">Duration
            <select className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-base" value={duration} onChange={e => setDuration(Number(e.target.value))}>
              {[30, 60, 120, 300].map(n => <option key={n} value={n}>{n === 30 ? "30 sec" : n / 60 + " min"}</option>)}
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={readAloud} onChange={e => setReadAloud(e.target.checked)} />
          Read aloud on the wall (English or Arabic)
        </label>
        {readAloud && <div className="space-y-3 rounded-xl bg-muted/50 p-3">
          <label className="block text-sm font-medium">Voice playback
            <select className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-base"
              value={mode} onChange={e => setMode(e.target.value)}>
              <option value="once">Play once</option>
              <option value="loop">Loop until timer ends</option>
              <option value="count">Set number of plays</option>
            </select>
          </label>
          {mode === "count" && <label className="block text-sm">Total plays, including the first
            <input type="number" inputMode="numeric" required min={2} step={1} value={count}
              onChange={e => setCount(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-base" />
          </label>}
          {mode !== "once" && <p className="text-sm text-muted-foreground">
            Two seconds between plays. Speech stops when the timer ends, even if plays remain.
          </p>}
        </div>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={chime} onChange={e => setChime(e.target.checked)} /> Play a soft chime if audio is enabled</label>
        {item && <p className="text-sm">Sending replaces the current announcement immediately.</p>}
        <button disabled={busy || !message.trim() || invalidCount} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary p-3 font-semibold text-primary-foreground disabled:opacity-50">
          <Send className="size-4" />{busy ? "Saving…" : delay ? "Schedule announcement" : "Send to wall"}
        </button>
      </form>}
      {(error || (failed && open)) && <p role="alert" className="mt-2 text-sm text-destructive">{error || "Unable to check the wall. Reconnecting…"}</p>}
    </section>
  );
}
