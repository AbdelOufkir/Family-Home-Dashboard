import io
from contextlib import contextmanager
from types import SimpleNamespace
import json
import struct
import unittest
from unittest.mock import Mock, patch
import urllib.error
import wave

from hybrid import (FRAME_BYTES, MAX_FRAMES, CommandCapture, RemoteRecognizer,
                    WakeGate, canonical_wav, NoRedirect, remote_listen)

SILENCE = bytes(FRAME_BYTES)
VOICE = struct.pack("<h", 2000) * (FRAME_BYTES // 2)
URL = "https://sakina.example.com/api/voice/transcribe"
TOKEN = "ab" * 32


class WakeTests(unittest.TestCase):
    def test_detection_rearms_after_low_score_and_cooldown(self):
        gate = WakeGate()
        self.assertFalse(gate.observe(.2, 0))
        self.assertTrue(gate.observe(.8, 1))
        self.assertFalse(gate.observe(.9, 4))
        self.assertFalse(gate.observe(.1, 4.1))
        self.assertTrue(gate.observe(.9, 4.2))
        self.assertFalse(gate.observe(float("nan"), 5))

    def test_cooldown(self):
        gate = WakeGate()
        self.assertTrue(gate.observe(.8, 1))
        self.assertFalse(gate.observe(.1, 1.1))
        self.assertFalse(gate.observe(.8, 1.2))
        self.assertTrue(gate.observe(.8, 3.1))


class CaptureTests(unittest.TestCase):
    def test_silence_never_uploaded(self):
        capture = CommandCapture()
        for _ in range(30):
            capture.feed(SILENCE)
        self.assertTrue(capture.done)
        self.assertEqual(capture.audio(), b"")

    def test_onset_and_stop(self):
        capture = CommandCapture()
        for frame in [SILENCE]*3 + [VOICE]*5 + [SILENCE]*8:
            capture.feed(frame)
        self.assertTrue(capture.done)
        self.assertEqual(capture.audio(), SILENCE*3 + VOICE*5 + SILENCE*8)

    def test_brief_click_then_silence(self):
        capture = CommandCapture()
        for frame in [VOICE] + [SILENCE]*29:
            capture.feed(frame)
        self.assertTrue(capture.done)
        self.assertEqual(capture.audio(), b"")

    def test_hard_cap(self):
        capture = CommandCapture()
        for _ in range(MAX_FRAMES):
            capture.feed(VOICE)
        self.assertTrue(capture.done)
        self.assertEqual(len(capture.audio()), FRAME_BYTES*MAX_FRAMES)
        with self.assertRaises(ValueError):
            capture.feed(VOICE)

    def test_canonical_wave(self):
        data = canonical_wav(VOICE)
        with wave.open(io.BytesIO(data)) as f:
            self.assertEqual((f.getframerate(),f.getnchannels(),f.getsampwidth()), (16000,1,2))
            self.assertEqual(f.readframes(f.getnframes()), VOICE)
        with self.assertRaises(ValueError):
            canonical_wav(b"")
        with self.assertRaises(ValueError):
            canonical_wav(VOICE*(MAX_FRAMES+1))


class RemoteTests(unittest.TestCase):
    def test_validates_origin_and_token(self):
        for url in ("http://example.com/api/voice/transcribe", "https://example.com/other",
                    "https://user:password@example.com/api/voice/transcribe",
                    URL+"?x=1", URL+"#fragment"):
            with self.assertRaises(ValueError):
                RemoteRecognizer(url, TOKEN)
        with self.assertRaises(ValueError):
            RemoteRecognizer(URL, "1234")

    def test_posts_only_canonical_audio_and_returns_text(self):
        opener = Mock()
        opener.open.return_value = io.BytesIO(json.dumps({"transcript":"what time is it"}).encode())
        recognizer = RemoteRecognizer(URL, TOKEN, opener=opener)
        self.assertEqual(recognizer.transcribe(VOICE), "what time is it")
        request = opener.open.call_args.args[0]
        self.assertEqual(request.full_url, URL)
        self.assertEqual(request.method, "POST")
        self.assertEqual(request.get_header("Authorization"), f"Bearer {TOKEN}")
        self.assertEqual(request.data, canonical_wav(VOICE))
        self.assertEqual(opener.open.call_args.kwargs["timeout"], 20)

    def test_no_retry_and_no_redirect(self):
        opener = Mock()
        opener.open.side_effect = urllib.error.HTTPError(URL, 429, "limited", {}, io.BytesIO())
        with self.assertRaisesRegex(RuntimeError, "429"):
            RemoteRecognizer(URL, TOKEN, opener).transcribe(VOICE)
        opener.open.assert_called_once()
        self.assertIsNone(NoRedirect().redirect_request(None,None,307,"",{},URL))

    def test_rejects_malformed_and_large_responses(self):
        for body in (b"no json", b"[]", b'{"transcript":42}', b"a"*16385):
            opener = Mock()
            opener.open.return_value = io.BytesIO(body)
            with self.assertRaises(ValueError):
                RemoteRecognizer(URL, TOKEN, opener).transcribe(VOICE)


class LivePrivacyTests(unittest.TestCase):
    def test_cloud_receives_only_post_wake_audio_after_mic_closed(self):
        pre_wake = struct.pack("<h", 3000) * (FRAME_BYTES // 2)
        activation = struct.pack("<h", 4000) * (FRAME_BYTES // 2)
        opened = False
        attempts = 0

        @contextmanager
        def fake_stream(*_):
            nonlocal opened, attempts
            attempts += 1
            if attempts > 1:
                raise KeyboardInterrupt
            opened = True
            try:
                yield iter([pre_wake, activation] + [VOICE]*4 + [SILENCE]*8)
            finally:
                opened = False

        detector = Mock()
        detector.score.side_effect = [.1, .9]
        recognizer = Mock()

        def transcribe(pcm):
            self.assertFalse(opened)
            self.assertEqual(pcm, VOICE*4 + SILENCE*8)
            return "what time is it"

        recognizer.transcribe.side_effect = transcribe
        args = SimpleNamespace(device="fake", threshold=.5, speech_threshold=-42, show_transcripts=False)
        with patch("hybrid.stream", fake_stream), patch("hybrid.time.sleep"), patch("builtins.print"):
            with self.assertRaises(KeyboardInterrupt):
                remote_listen(args, detector, recognizer)
        recognizer.transcribe.assert_called_once()
        self.assertEqual(detector.score.call_count, 2)


if __name__ == "__main__":
    unittest.main()
