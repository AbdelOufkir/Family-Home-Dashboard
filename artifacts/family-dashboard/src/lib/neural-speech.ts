import { basePath } from "./base";
import { neuralModel, type SpeechPreferences } from "./speech-preferences";

// Never load multiple ONNX models concurrently on a low-memory wall device.
let busy = false;

export function generateSpeech(
  text: string,
  prefs: SpeechPreferences,
  { signal, timeoutMs = 15_000, language }: { signal?: AbortSignal; timeoutMs?: number; language?: string } = {},
): Promise<Blob> {
  const model = neuralModel(prefs, text, language);
  if (!model || busy || signal?.aborted || typeof Worker === "undefined") {
    return Promise.reject(new Error("Natural speech unavailable"));
  }
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try { worker = new Worker(basePath + "/tts/kitten-worker.js"); }
    catch (error) { reject(error); return; }
    busy = true;
    let finished = false;
    const finish = (wav?: ArrayBuffer) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      worker.terminate();
      busy = false;
      if (wav) resolve(new Blob([wav], { type: "audio/wav" }));
      else reject(new Error("Natural speech could not be generated"));
    };
    const cancel = () => finish();
    const timer = setTimeout(cancel, timeoutMs);
    worker.onmessage = ({ data }) => finish(data?.wav instanceof ArrayBuffer && data.wav.byteLength > 44 ? data.wav : undefined);
    worker.onerror = cancel;
    worker.onmessageerror = cancel;
    signal?.addEventListener("abort", cancel, { once: true });
    try { worker.postMessage({ model, voice: prefs.speechVoice ?? "jasper", text }); }
    catch { cancel(); }
  });
}
