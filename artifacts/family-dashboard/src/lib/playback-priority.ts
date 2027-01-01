/** A synchronous interruption signal. Subscribers pause before the priority sound starts,
 * and resume only after it releases the signal. No player is destroyed by interruption. */
export function createPlaybackPriority() {
  let interrupted = false;
  const listeners = new Set<() => void>();
  return {
    get: () => interrupted,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set(next: boolean) {
      if (next === interrupted) return;
      interrupted = next;
      listeners.forEach(listener => {
        try { listener(); } catch (error) { console.warn("Playback priority listener failed", error); }
      });
    },
  };
}

export const azanPriority = createPlaybackPriority();

/** Keep a player's explicit/manual pause distinct from a priority interruption.
 * A player that is still starting can also be interrupted before its first frame. */
export function interruptiblePlayback(priority: ReturnType<typeof createPlaybackPriority>, player: {
  isPlaying: () => boolean;
  pause: () => void;
  resume: () => void;
}) {
  let resume = false;
  const sync = () => {
    if (priority.get()) {
      resume = player.isPlaying();
      player.pause();
    } else if (resume) {
      resume = false;
      player.resume();
    }
  };
  const unsubscribe = priority.subscribe(sync);
  sync();
  return unsubscribe;
}
