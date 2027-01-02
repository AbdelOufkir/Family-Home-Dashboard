#!/usr/bin/env python3
"""Local acoustic wake detector and opt-in, bounded cloud transcription client."""
import argparse
import array
from collections import deque
import io
import json
import math
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import wave

from agent import RATE, audio_levels, capture, local_commands, stop, stream, word_error_rate

FRAME_SECONDS = 0.08
FRAME_BYTES = 2560  # openWakeWord's native 80 ms, 16 kHz int16 mono
MODEL_DIR = Path.home() / ".local/share/sakina-voice/models/openwakeword"
DEMO_MODEL = MODEL_DIR / "hey_jarvis_v0.1.onnx"
MAX_SECONDS = 8
MAX_FRAMES = int(MAX_SECONDS / FRAME_SECONDS)


class AcousticWakeDetector:
    """No Vosk model or remote service is loaded while waiting for activation."""
    def __init__(self, model_path, model_dir=MODEL_DIR):
        try:
            import numpy as np
            from openwakeword.model import Model
        except ImportError as err:
            raise RuntimeError("run install.sh --with-wake to install the acoustic engine") from err
        paths = [model_path, model_dir / "melspectrogram.onnx", model_dir / "embedding_model.onnx"]
        if any(p.suffix != ".onnx" or not p.is_file() for p in paths):
            raise ValueError("missing local ONNX wake or feature model")
        self.np = np
        self.model = Model(wakeword_models=[str(model_path)], inference_framework="onnx",
                           melspec_model_path=str(paths[1]), embedding_model_path=str(paths[2]))
        if len(self.model.models) != 1 or list(self.model.model_outputs.values()) != [1]:
            raise ValueError("expected a single binary wake-word classifier")

    def score(self, frame):
        if len(frame) != FRAME_BYTES:
            raise ValueError("expected one 80 ms PCM frame")
        values = self.model.predict(self.np.frombuffer(frame, dtype="<i2"))
        return float(next(iter(values.values())))

    def reset(self):
        self.model.reset()


class WakeGate:
    """Threshold, rising-edge and cooldown prevent repeated detections."""
    def __init__(self, threshold=0.5, cooldown=2.0):
        if not 0 < threshold <= 1 or cooldown < 0:
            raise ValueError("invalid wake threshold or cooldown")
        self.threshold = threshold
        self.cooldown = cooldown
        self.armed = True
        self.last_wake = float("-inf")

    def observe(self, score, now):
        if not math.isfinite(score) or not 0 <= score <= 1:
            return False
        if score < self.threshold * 0.6:
            self.armed = True
        if score >= self.threshold and self.armed and now - self.last_wake >= self.cooldown:
            self.armed = False
            self.last_wake = now
            return True
        return False


def rms_dbfs(frame):
    samples = array.array("h", frame)
    if sys.byteorder != "little":
        samples.byteswap()
    if not samples:
        return float("-inf")
    power = sum(x*x for x in samples) / len(samples)
    return 10 * math.log10(power / (32768**2)) if power else float("-inf")


class CommandCapture:
    """Bounded post-wake audio only. Energy gating is not speaker/noise recognition."""
    def __init__(self, threshold_dbfs=-42, max_frames=MAX_FRAMES,
                 onset_frames=30, silence_frames=8, min_voice_frames=3):
        if not 0 < max_frames <= MAX_FRAMES:
            raise ValueError("invalid capture bound")
        self.threshold = threshold_dbfs
        self.max_frames = max_frames
        self.onset_frames = onset_frames
        self.silence_frames = silence_frames
        self.min_voice_frames = min_voice_frames
        self.pre = deque(maxlen=5)  # at most 400 ms; all captured after the wake
        self.data = []
        self.count = self.voiced = self.silent = 0
        self.started = self.done = False

    def feed(self, frame):
        if self.done or len(frame) != FRAME_BYTES:
            raise ValueError("capture is complete or invalid frame size")
        self.count += 1
        voice = rms_dbfs(frame) >= self.threshold
        if not self.started:
            self.pre.append(frame)
            if voice:
                self.started = True
                self.data.extend(self.pre)
                self.pre.clear()
        else:
            self.data.append(frame)
        if self.started:
            if voice:
                self.voiced += 1
                self.silent = 0
            else:
                self.silent += 1
            if self.silent >= self.silence_frames:
                if self.voiced >= self.min_voice_frames:
                    self.done = True
                else:
                    # A brief click/noise isn't a command; retry within onset limit.
                    self.data.clear()
                    self.started = False
                    self.voiced = self.silent = 0
        if self.count >= self.max_frames or (not self.started and self.count >= self.onset_frames):
            self.done = True
        return self.done

    def audio(self):
        if not self.done:
            raise ValueError("capture is not complete")
        return b"".join(self.data) if self.voiced >= self.min_voice_frames else b""


def canonical_wav(pcm):
    if not pcm or len(pcm) % 2 or len(pcm) > MAX_SECONDS * RATE * 2:
        raise ValueError("command audio must be 0–8 seconds of mono PCM")
    target = io.BytesIO()
    with wave.open(target, "wb") as writer:
        writer.setnchannels(1)
        writer.setsampwidth(2)
        writer.setframerate(RATE)
        writer.writeframes(pcm)
    return target.getvalue()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class RemoteRecognizer:
    """HTTPS device endpoint; provider credentials are never on the Pi."""
    def __init__(self, url, token, opener=None):
        parsed = urllib.parse.urlsplit(url)
        if (parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password
                or parsed.query or parsed.fragment or parsed.path != "/api/voice/transcribe"):
            raise ValueError("SAKINA_VOICE_URL must be your trusted HTTPS /api/voice/transcribe endpoint")
        if not re.fullmatch(r"[0-9a-fA-F]{64}", token or ""):
            raise ValueError("SAKINA_VOICE_TOKEN must be the dedicated 64-character hex device token")
        self.url, self.token = url, token
        self.opener = opener or urllib.request.build_opener(NoRedirect())

    def transcribe(self, pcm):
        request = urllib.request.Request(
            self.url, data=canonical_wav(pcm), method="POST",
            headers={"Content-Type": "audio/wav", "Authorization": f"Bearer {self.token}"})
        try:
            with self.opener.open(request, timeout=20) as response:
                body = response.read(16385)
        except urllib.error.HTTPError as err:
            err.close()
            raise RuntimeError(f"voice server HTTP {err.code}; no retry") from None
        except (urllib.error.URLError, TimeoutError, OSError):
            raise RuntimeError("voice server connection failed; no retry") from None
        if len(body) > 16384:
            raise ValueError("voice server response too large")
        try:
            data = json.loads(body)
        except (ValueError, UnicodeError):
            raise ValueError("invalid voice server response") from None
        if not isinstance(data, dict) or not isinstance(data.get("transcript"), str) or len(data["transcript"]) > 2000:
            raise ValueError("invalid voice server transcript")
        return data["transcript"].strip()


def wake_test(device, detector, threshold, seconds):
    gate = WakeGate(threshold)
    count, maximum, infer, frames = 0, 0.0, 0.0, 0
    start = time.monotonic()
    with stream(device, FRAME_BYTES) as chunks:
        for frame in chunks:
            t = time.monotonic()
            score = detector.score(frame)
            infer += time.monotonic() - t
            frames += 1
            maximum = max(maximum, score)
            if gate.observe(score, frames * FRAME_SECONDS):
                count += 1
                print(f"wake #{count}: {frames * FRAME_SECONDS:.2f}s, score {score:.3f}", flush=True)
            if frames * FRAME_SECONDS >= seconds:
                break
    return {"detections": count, "audio_seconds": round(frames * FRAME_SECONDS, 2),
            "elapsed_seconds": round(time.monotonic() - start, 2),
            "inference_seconds": round(infer, 2), "peak_score": round(maximum, 3),
            "threshold": threshold}


def remote_listen(args, detector, recognizer):
    registry = local_commands()
    print("Ready; press Ctrl+C to stop. Audio is sent only after activation and speech.", flush=True)
    while True:
        detector.reset()
        gate = WakeGate(args.threshold)
        command = None
        # Stop the microphone before the HTTP request, so queued audio cannot cause
        # stale activations and nothing else is captured while waiting for a reply.
        with stream(args.device, FRAME_BYTES) as chunks:
            for frame in chunks:
                if command is None:
                    score = detector.score(frame)
                    if gate.observe(score, time.monotonic()):
                        print("wake: listening for command", flush=True)
                        command = CommandCapture(args.speech_threshold)
                    continue  # never give the detector activation frame to the cloud
                if command.feed(frame):
                    break
        pcm = command.audio()
        if pcm:
            start = time.monotonic()
            transcript = recognizer.transcribe(pcm)
            name, reply = registry.dispatch(transcript) if transcript else ("no_speech", "")
            print(f"command: {name}; cloud round-trip {time.monotonic()-start:.2f}s", flush=True)
            if args.show_transcripts:
                print(f"heard: {transcript}\nresponse: {reply}", flush=True)
        else:
            print("idle: no command; nothing uploaded", flush=True)
        time.sleep(0.5)
        print("idle", flush=True)


def bounded_int(lo, hi):
    def parse(value):
        n = int(value)
        if not lo <= n <= hi:
            raise argparse.ArgumentTypeError(f"expected {lo}–{hi}")
        return n
    return parse


def score_threshold(value):
    n = float(value)
    if not 0 < n <= 1:
        raise argparse.ArgumentTypeError("expected a score above 0 and at most 1")
    return n


def speech_threshold(value):
    n = float(value)
    if not -70 <= n <= -5:
        raise argparse.ArgumentTypeError("expected a dBFS threshold from -70 to -5")
    return n


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--device", default=os.getenv("SAKINA_AUDIO_DEVICE", "default"))
    modes = parser.add_subparsers(dest="mode", required=True)
    test = modes.add_parser("wake-test", help="fully local acoustic test; no cloud or Vosk")
    test.add_argument("--wake-model", type=Path, default=DEMO_MODEL)
    test.add_argument("--threshold", type=score_threshold, default=0.5)
    test.add_argument("--seconds", type=bounded_int(5, 1800), default=30)
    benchmark = modes.add_parser("remote-benchmark", help="explicit single cloud speech test")
    benchmark.add_argument("--seconds", type=bounded_int(1, MAX_SECONDS), default=5)
    benchmark.add_argument("--reference")
    live = modes.add_parser("remote-listen", help="foreground custom wake test with cloud commands")
    live.add_argument("--wake-model", type=Path, required=True)
    live.add_argument("--threshold", type=score_threshold, default=0.5)
    live.add_argument("--speech-threshold", type=speech_threshold, default=-42)
    live.add_argument("--show-transcripts", action="store_true")
    for mode in (benchmark, live):
        mode.add_argument("--confirm-cloud", action="store_true", required=True,
                          help="consent to sending the explicit post-wake command clip to the configured server/provider")
    args = parser.parse_args(argv)
    try:
        if args.mode == "wake-test":
            detector = AcousticWakeDetector(args.wake_model)
            print(f"Local test: {args.wake_model.stem}, threshold {args.threshold}. Speak now.", flush=True)
            print(json.dumps(wake_test(args.device, detector, args.threshold, args.seconds), indent=2))
        else:
            recognizer = RemoteRecognizer(os.getenv("SAKINA_VOICE_URL", ""), os.getenv("SAKINA_VOICE_TOKEN", ""))
            if args.mode == "remote-benchmark":
                print(f"Recording one {args.seconds}s clip for cloud transcription. Speak now.", flush=True)
                pcm = capture(args.device, args.seconds)
                result = audio_levels(pcm)
                start = time.monotonic()
                result["transcript"] = recognizer.transcribe(pcm)
                result["cloud_round_trip_seconds"] = round(time.monotonic() - start, 2)
                if args.reference is not None:
                    result["word_error_rate_percent"] = round(100 * word_error_rate(args.reference, result["transcript"]), 1)
                print(json.dumps(result, indent=2, ensure_ascii=False))
            else:
                if args.wake_model.name == DEMO_MODEL.name:
                    raise ValueError("use wake-test for the demo model; remote-listen requires a calibrated custom model")
                remote_listen(args, AcousticWakeDetector(args.wake_model), recognizer)
        return 0
    except KeyboardInterrupt:
        print("Stopped.", flush=True)
        return 0
    except (ValueError, RuntimeError, OSError, subprocess.SubprocessError) as err:
        print(f"Voice error: {err}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, stop)
    sys.exit(main())
