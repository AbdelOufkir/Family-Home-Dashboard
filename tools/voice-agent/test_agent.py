import json
import struct
import tempfile
import unittest
from pathlib import Path
import wave
from unittest.mock import Mock, patch

from agent import (BLOCK, RATE, CommandRegistry, VoskEngine, WakeSession,
                   arecord_args, audio_levels, capture, parse_args, wav_pcm,
                   word_error_rate)


def result(text, conf=0.9):
    return {"text": text, "result": [{"word": word, "conf": conf} for word in text.split()]}


class DiagnosticsTests(unittest.TestCase):
    def test_silence_levels(self):
        levels = audio_levels(b"\0\0" * RATE)
        self.assertEqual(levels, {"seconds": 1.0, "peak_dbfs": None,
                                 "rms_dbfs": None, "clipped_percent": 0.0})

    def test_clipping_and_loudness(self):
        levels = audio_levels(struct.pack("<hhhh", -32768, 32767, 0, 0))
        self.assertEqual(levels["peak_dbfs"], 0.0)
        self.assertAlmostEqual(levels["rms_dbfs"], -3.0, places=1)
        self.assertEqual(levels["clipped_percent"], 50.0)

    def test_wer(self):
        self.assertEqual(word_error_rate("Hey, Sakina!", "hey sakina"), 0)
        self.assertEqual(word_error_rate("one two", "one three"), 0.5)
        self.assertEqual(word_error_rate("one two", ""), 1)
        self.assertEqual(word_error_rate("one", "one two three"), 2)
        with self.assertRaises(ValueError):
            word_error_rate("", "anything")

    def test_pcm_wav_validation(self):
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / "test.wav"
            for rate in (RATE, 44100):
                with wave.open(str(file), "wb") as out:
                    out.setparams((1, 2, rate, 0, "NONE", "not compressed"))
                    out.writeframes(b"\0\0" * 100)
                if rate == RATE:
                    self.assertEqual(wav_pcm(file), b"\0\0" * 100)
                else:
                    with self.assertRaises(ValueError):
                        wav_pcm(file)

    def test_named_capture_device_and_duration(self):
        args = arecord_args("plughw:CARD=ATR4697USB,DEV=0", 8)
        self.assertEqual(args[3], "plughw:CARD=ATR4697USB,DEV=0")
        self.assertEqual(args[-2:], ["-d", "8"])

    @patch("agent.subprocess.run")
    def test_short_capture_rejected(self, run):
        run.return_value.stdout = b"\0\0"
        with self.assertRaisesRegex(ValueError, "incomplete"):
            capture("default", 2)
        self.assertEqual(run.call_args.kwargs["timeout"], 12)

    def test_cli_config(self):
        with patch.dict("os.environ", {"SAKINA_AUDIO_DEVICE":"hw:TEST"}):
            self.assertEqual(parse_args(["diagnose"]).device, "hw:TEST")

    def test_transcribes_multiple_segments(self):
        rec = Mock()
        rec.AcceptWaveform.side_effect = [True, False]
        rec.Result.return_value = json.dumps({"text": "hey sakina"})
        rec.FinalResult.return_value = json.dumps({"text": "help"})
        engine = VoskEngine.__new__(VoskEngine)
        engine.recognizer = lambda: rec
        self.assertEqual(engine.transcribe(b"\0" * (BLOCK * 2)), "hey sakina help")


class WakeTests(unittest.TestCase):
    def setUp(self):
        self.session = WakeSession(["hey sakina"])

    def test_background_rejected(self):
        for text in ("television is on", "they said hey sakina", "hey", "sakina"):
            self.assertEqual(self.session.accept(result(text), 1), ("ignored", None))

    def test_low_or_missing_confidence_rejected(self):
        self.assertEqual(self.session.accept(result("hey sakina", 0.5), 1), ("ignored", None))
        self.assertEqual(self.session.accept({"text":"hey sakina"}, 1), ("ignored", None))

    def test_same_utterance(self):
        self.assertEqual(self.session.accept(result("hey sakina help"), 1), ("command", "help"))
        self.assertEqual(self.session.accept(result("help"), 2), ("ignored", None))

    def test_two_step_window(self):
        self.assertEqual(self.session.accept(result("hey sakina"), 1), ("wake", None))
        self.assertEqual(self.session.accept(result(""), 2), ("ignored", None))
        self.assertEqual(self.session.accept(result("help"), 3), ("command", "help"))
        self.assertEqual(self.session.accept(result("help"), 4), ("ignored", None))

    def test_timeout(self):
        self.session.accept(result("hey sakina"), 1)
        self.assertTrue(self.session.expire(9))
        self.assertEqual(self.session.accept(result("help"), 10), ("ignored", None))

    def test_alias_explicit(self):
        session = WakeSession(["hey sakina", "hey sakeena"])
        self.assertEqual(session.accept(result("hey sakeena help"), 1), ("command", "help"))

    def test_invalid_wake(self):
        with self.assertRaises(ValueError):
            WakeSession(["hey"])


class RegistryTests(unittest.TestCase):
    def test_only_registered_commands(self):
        registry = CommandRegistry()
        handler = Mock(return_value="hello")
        registry.register("help", ["help"], handler)
        self.assertEqual(registry.dispatch("Help!"), ("help", "hello"))
        self.assertEqual(registry.dispatch("run arbitrary shell")[0], "unsupported")
        handler.assert_called_once_with()
        with self.assertRaises(ValueError):
            registry.register("other", ["help"], handler)


if __name__ == "__main__":
    unittest.main()
