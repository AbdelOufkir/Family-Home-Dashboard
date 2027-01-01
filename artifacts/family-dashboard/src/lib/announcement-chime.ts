import type { createPlaybackPriority } from "./playback-priority";

type Chime = { pause: () => void; resume: () => void; close: () => void };

/** Keep both deferred and suspended chimes scoped to their announcement's lifetime. */
export function scheduleChime(
  priority: ReturnType<typeof createPlaybackPriority>,
  start: (finished: () => void) => Chime | undefined,
) {
  let chime: Chime | undefined;
  let cancelled = false;
  const unsubscribe = priority.subscribe(sync);
  function cancel() {
    if (cancelled) return;
    cancelled = true;
    unsubscribe();
    chime?.close();
  }
  function sync() {
    if (cancelled) return;
    if (priority.get()) {
      chime?.pause();
    } else if (chime) {
      chime.resume();
    } else {
      chime = start(cancel);
      if (!chime) cancel();
      // A synchronous completion during startup must not leak a chime.
      else if (cancelled) chime.close();
    }
  }
  sync();
  return cancel;
}
