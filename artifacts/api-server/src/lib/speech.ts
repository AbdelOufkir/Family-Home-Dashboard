import { execFile } from "node:child_process";

type SpokenMessage = { message: string };
const clips = new WeakMap<SpokenMessage, Promise<Buffer | null>>();

export function voiceFor(text: string) {
  return /\p{Script=Arabic}/u.test(text) ? "ar" : "en-us";
}

// eSpeak streams PCM with placeholder length fields on stdout.
export function finalizeWave(wav: Buffer) {
  if (wav.length <= 44 || wav.toString("ascii", 0, 4) !== "RIFF" ||
      wav.toString("ascii", 8, 12) !== "WAVE" || wav.toString("ascii", 36, 40) !== "data") return null;
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.writeUInt32LE(wav.length - 44, 40);
  return wav;
}

// One synthesis per announcement, even for concurrent wall requests.
// Keep message text out of command arguments, shell expansion and logs.
export function speechClip(item: SpokenMessage) {
  const previous = clips.get(item);
  if (previous) return previous;
  const clip = new Promise<Buffer | null>((resolve) => {
    const child = execFile("espeak-ng", [
      "--stdin", "--stdout", "-b", "1", "-s", "150", "-v", voiceFor(item.message),
    ], { encoding: "buffer", timeout: 6000, maxBuffer: 4 * 1024 * 1024 },
    (error, wav) => resolve(error ? null : finalizeWave(wav)));
    child.stdin?.on("error", () => resolve(null));
    child.stdin?.end(item.message);
  });
  clips.set(item, clip);
  return clip;
}
