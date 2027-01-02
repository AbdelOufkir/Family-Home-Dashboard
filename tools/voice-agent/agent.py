#!/usr/bin/env python3
"""Opt-in local audio diagnostics and experimental Sakina voice agent."""
import argparse
import array
from contextlib import contextmanager
from datetime import datetime
import json
import math
import os
from pathlib import Path
import re
import select
import signal
import subprocess
import sys
import time
import wave

RATE = 16000
BLOCK = 6400  # 200 ms of signed little-endian mono PCM
DEFAULT_MODEL = Path.home() / ".local/share/sakina-voice/models/vosk-model-small-en-us-0.15"


def tokens(value):
    return re.findall(r"[^\W_]+", value.casefold())


def word_error_rate(expected, actual):
    reference, hypothesis = tokens(expected), tokens(actual)
    if not reference:
        raise ValueError("reference must contain at least one word")
    row = list(range(len(hypothesis) + 1))
    for i, word in enumerate(reference, 1):
        new = [i]
        for j, other in enumerate(hypothesis, 1):
            new.append(min(new[-1] + 1, row[j] + 1, row[j - 1] + (word != other)))
        row = new
    return row[-1] / len(reference)


def audio_levels(pcm):
    samples = array.array("h")
    samples.frombytes(pcm)
    if sys.byteorder != "little":
        samples.byteswap()
    if not samples:
        raise ValueError("empty audio")
    peak = max(abs(n) for n in samples)
    rms = math.sqrt(sum(n * n for n in samples) / len(samples))

    def dbfs(value):
        return round(20 * math.log10(value / 32768), 1) if value else None

    return {
        "seconds": round(len(samples) / RATE, 2),
        "peak_dbfs": dbfs(peak),
        "rms_dbfs": dbfs(rms),
        "clipped_percent": round(100 * sum(abs(n) >= 32767 for n in samples) / len(samples), 3),
    }


def arecord_args(device, seconds=None):
    args = ["arecord", "-q", "-D", device, "-t", "raw",
            "-f", "S16_LE", "-r", str(RATE), "-c", "1"]
    if seconds is not None:
        args += ["-d", str(seconds)]
    return args


def capture(device, seconds):
    result = subprocess.run(arecord_args(device, seconds), stdout=subprocess.PIPE,
                            check=True, timeout=seconds + 10)
    if len(result.stdout) != seconds * RATE * 2:
        raise ValueError("microphone recording incomplete")
    return result.stdout


def wav_pcm(path):
    with wave.open(str(path), "rb") as recording:
        if (recording.getnchannels(), recording.getsampwidth(),
                recording.getframerate(), recording.getcomptype()) != (1, 2, RATE, "NONE"):
            raise ValueError("WAV must be 16 kHz, mono, 16-bit PCM")
        if not 0 < recording.getnframes() <= RATE * 60:
            raise ValueError("WAV must be between 0 and 60 seconds")
        pcm = recording.readframes(recording.getnframes())
        if len(pcm) != recording.getnframes() * 2:
            raise ValueError("incomplete WAV")
        return pcm


@contextmanager
def stream(device, block_bytes=BLOCK):
    process = subprocess.Popen(arecord_args(device), stdout=subprocess.PIPE, bufsize=0)
    try:
        def chunks():
            fd = process.stdout.fileno()
            pending = bytearray()
            while True:
                ready, _, _ = select.select([fd], [], [], 5)
                if not ready:
                    raise RuntimeError("no microphone data for 5 seconds")
                data = os.read(fd, block_bytes - len(pending))
                if not data:
                    raise RuntimeError("microphone stream ended")
                pending.extend(data)
                if len(pending) == block_bytes:
                    yield bytes(pending)
                    pending.clear()
        yield chunks()
    finally:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=3)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
        process.stdout.close()


class VoskEngine:
    def __init__(self, model_path):
        try:
            from vosk import Model, KaldiRecognizer, SetLogLevel
        except ImportError as err:
            raise RuntimeError("install the Vosk dependency in the agent venv") from err
        if not model_path.is_dir():
            raise ValueError(f"missing speech model: {model_path}")
        SetLogLevel(-1)
        self.model = Model(str(model_path))
        self.recognizer_type = KaldiRecognizer

    def recognizer(self):
        recognizer = self.recognizer_type(self.model, RATE)
        recognizer.SetWords(True)
        return recognizer

    def transcribe(self, pcm):
        rec = self.recognizer()
        texts = []
        for offset in range(0, len(pcm), BLOCK):
            if rec.AcceptWaveform(pcm[offset:offset + BLOCK]):
                texts.append(json.loads(rec.Result()).get("text", ""))
        texts.append(json.loads(rec.FinalResult()).get("text", ""))
        return " ".join(part for part in texts if part)


class WakeSession:
    """A completed recognition result must begin with the full wake phrase.

    A two-step interaction is allowed for a bounded window. Confidence gates
    the wake prefix only; it is not speaker authentication.
    """
    def __init__(self, phrases, minimum_confidence=0.75, command_window=8):
        self.phrases = sorted([tokens(p) for p in phrases], key=len, reverse=True)
        if not self.phrases or any(len(p) < 2 for p in self.phrases):
            raise ValueError("wake phrase must have at least two words")
        self.minimum_confidence = minimum_confidence
        self.command_window = command_window
        self.deadline = None

    def expire(self, now):
        if self.deadline is not None and now >= self.deadline:
            self.deadline = None
            return True
        return False

    def accept(self, result, now):
        self.expire(now)
        words = tokens(result.get("text", ""))
        if not words:
            return "ignored", None
        if self.deadline is not None:
            self.deadline = None
            return "command", " ".join(words)
        for phrase in self.phrases:
            if words[:len(phrase)] != phrase:
                continue
            details = result.get("result", [])[:len(phrase)]
            if (
                len(details) != len(phrase)
                or [w.get("word") for w in details] != phrase
                or not all(isinstance(w.get("conf"), (float, int))
                           and self.minimum_confidence <= w["conf"] <= 1
                           for w in details)
            ):
                continue
            remainder = words[len(phrase):]
            if remainder:
                return "command", " ".join(remainder)
            self.deadline = now + self.command_window
            return "wake", None
        return "ignored", None


class CommandRegistry:
    """Only explicitly registered local, read-only handlers can run."""
    def __init__(self):
        self.handlers = {}

    def register(self, name, phrases, handler):
        for phrase in phrases:
            key = " ".join(tokens(phrase))
            if not key or key in self.handlers:
                raise ValueError("empty or duplicate command phrase")
            self.handlers[key] = (name, handler)

    def dispatch(self, text):
        entry = self.handlers.get(" ".join(tokens(text)))
        if entry is None:
            return "unsupported", "That command is not registered yet."
        name, handler = entry
        return name, handler()


def local_commands():
    registry = CommandRegistry()
    registry.register("clock", ["what time is it", "tell me the time"],
                      lambda: datetime.now().astimezone().strftime("%I:%M %p").lstrip("0"))
    registry.register("help", ["help", "what can you do"],
                      lambda: "Ask what time it is. Other dashboard commands are not connected yet.")
    return registry


def listen(args, engine):
    session = WakeSession(args.wake_phrase or [os.getenv("SAKINA_WAKE_PHRASE", "hey sakina")],
                          args.min_confidence)
    registry = local_commands()
    rec = engine.recognizer()
    print("Ready: experimental local wake detection; Ctrl+C to stop.", flush=True)
    with stream(args.device) as chunks:
        for chunk in chunks:
            now = time.monotonic()
            if session.expire(now):
                # Drop partial speech from the expired command window.
                rec = engine.recognizer()
                print("idle: command window expired", flush=True)
            if not rec.AcceptWaveform(chunk):
                continue
            event, command = session.accept(json.loads(rec.Result()), now)
            if event == "wake":
                print("wake: listening for command", flush=True)
            elif event == "command":
                name, reply = registry.dispatch(command)
                print(f"command: {name}", flush=True)
                if args.show_transcripts:
                    print(f"heard: {command}\nresponse: {reply}", flush=True)
                print("idle", flush=True)


def positive_seconds(value):
    n = int(value)
    if not 1 <= n <= 60:
        raise argparse.ArgumentTypeError("duration must be 1–60 seconds")
    return n


def confidence(value):
    n = float(value)
    if not 0 <= n <= 1:
        raise argparse.ArgumentTypeError("confidence must be between 0 and 1")
    return n


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--device", default=os.getenv("SAKINA_AUDIO_DEVICE", "default"))
    parser.add_argument("--model", type=Path, default=Path(os.getenv("SAKINA_VOSK_MODEL", str(DEFAULT_MODEL))))
    commands = parser.add_subparsers(dest="mode", required=True)
    for mode in ("diagnose", "benchmark"):
        sub = commands.add_parser(mode)
        source = sub.add_mutually_exclusive_group()
        source.add_argument("--seconds", type=positive_seconds, default=8)
        source.add_argument("--wav", type=Path)
        if mode == "benchmark":
            sub.add_argument("--reference", help="expected words, for word error rate")
    live = commands.add_parser("listen")
    live.add_argument("--wake-phrase", action="append", help="explicit recognition alias; repeat for several")
    live.add_argument("--min-confidence", type=confidence, default=0.75)
    live.add_argument("--show-transcripts", action="store_true", help="print post-wake text during a foreground test only")
    return parser.parse_args(argv)


def main(argv=None):
    args = parse_args(argv)
    try:
        if args.mode == "listen":
            listen(args, VoskEngine(args.model))
            return 0
        engine = VoskEngine(args.model) if args.mode == "benchmark" else None
        if args.wav:
            pcm = wav_pcm(args.wav)
        else:
            print(f"Recording locally for {args.seconds} seconds. Speak now.", flush=True)
            pcm = capture(args.device, args.seconds)
        result = audio_levels(pcm)
        if engine:
            start = time.monotonic()
            transcript = engine.transcribe(pcm)
            result["transcript"] = transcript
            result["recognition_seconds"] = round(time.monotonic() - start, 2)
            if args.reference is not None:
                result["word_error_rate_percent"] = round(100 * word_error_rate(args.reference, transcript), 1)
        print(json.dumps(result, indent=2, ensure_ascii=False))
        return 0
    except KeyboardInterrupt:
        print("Stopped.", flush=True)
        return 0
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError, wave.Error) as err:
        print(f"Voice agent error: {err}", file=sys.stderr)
        return 1


def stop(*_):
    raise KeyboardInterrupt


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, stop)
    sys.exit(main())
