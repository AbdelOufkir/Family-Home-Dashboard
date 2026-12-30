/* Classic worker for the pinned upstream KittenTTS Web browser build.
 * One synthesis per worker keeps ONNX memory off the dashboard and releases it
 * when the caller terminates the worker, including on timeout or cancellation.
 */
importScripts("./kittentts-web.js");

self.onmessage = async ({ data }) => {
  let tts;
  try {
    tts = await self.KittenTTSWeb.KittenTTS.create({
      model: data.model,
      ortNumThreads: 1,
      downloadRetries: 1,
      analytics: false,
    });
    const result = await tts.generate(data.text, { voice: data.voice });
    const bytes = result.wavData();
    const wav = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    if (wav.byteLength <= 44) throw new Error("Empty speech");
    self.postMessage({ wav }, [wav]);
  } catch {
    self.postMessage({ error: true });
  } finally {
    await tts?.dispose().catch(() => {});
  }
};
