const START_TIMEOUT_MS = 5_000;
const RETRY_MS = 10_000;

// Reuse the same element so a user gesture unlocks both recordings.
export async function startRecording(
  audio: HTMLAudioElement, sources: readonly string[], signal: AbortSignal,
  deadline = Infinity,
): Promise<"started" | "blocked" | "failed"> {
  for (const src of sources) {
    const remaining = deadline - Date.now();
    if (signal.aborted || remaining <= 0) break;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancel = () => audio.pause();
    signal.addEventListener("abort", cancel);
    try {
      if (audio.getAttribute("src") !== src || audio.error) audio.src = src;
      audio.currentTime = 0;
      const timeout = new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), Math.min(START_TIMEOUT_MS, remaining));
      });
      const started = await Promise.race([audio.play().then(() => true), timeout]);
      if (signal.aborted) return "failed";
      if (started) return "started";
      audio.pause(); // Cancel stalled playback before switching tracks.
    } catch (error) {
      if (signal.aborted) return "failed";
      if ((error as DOMException)?.name === "NotAllowedError") return "blocked";
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
    }
  }
  return "failed";
}

// Keep pending attempts and backoff across React effect refreshes.
export function createAzanRunner() {
  let pending = false;
  let retryAt = 0;
  let lastStarted: string | null = null;
  return async (time: string, play: () => Promise<boolean>, remember: (iso: string) => void) => {
    if (pending || time === lastStarted || Date.now() < retryAt) return;
    pending = true;
    try {
      if (await play()) {
        lastStarted = time;
        remember(time);
      } else {
        retryAt = Date.now() + RETRY_MS;
      }
    } finally {
      pending = false;
    }
  };
}
