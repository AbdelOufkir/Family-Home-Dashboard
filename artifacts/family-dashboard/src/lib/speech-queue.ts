type SpeechTask = (signal: AbortSignal) => Promise<void>;

/** One FIFO for audible speech, regardless of provider. */
export class SpeechQueue {
  private session = new AbortController();
  private tail = Promise.resolve();

  enqueue(browser: SpeechTask, neural?: SpeechTask): Promise<void> {
    const { signal } = this.session;
    this.tail = this.tail.then(async () => {
      if (signal.aborted) return;
      if (neural) {
        try {
          await neural(signal);
          return;
        } catch {
          // Fall back in the same queue slot, not as a separate utterance.
        }
      }
      if (!signal.aborted) await browser(signal);
    }).catch(() => { /* Failed speech must not block future reminders. */ });
    return this.tail;
  }

  stop() {
    this.session.abort();
    this.session = new AbortController();
    this.tail = Promise.resolve();
  }
}

/** SpeechSynthesis.speak returns before playback ends; hold the queue slot
 * until completion, error, or cancellation instead. */
export function awaitBrowserSpeech(
  engine: Pick<SpeechSynthesis, "speak">,
  utterance: SpeechSynthesisUtterance,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { resolve(); return; }
    const cleanup = () => {
      signal.removeEventListener("abort", finish);
      utterance.onend = null;
      utterance.onerror = null;
    };
    const finish = () => { cleanup(); resolve(); };
    utterance.onend = finish;
    utterance.onerror = finish;
    signal.addEventListener("abort", finish, { once: true });
    try { engine.speak(utterance); }
    catch (error) { cleanup(); reject(error); }
  });
}
