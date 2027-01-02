# Sakina Voice Agent (experimental)

An independent Python process for the Pi running the cloud-hosted or local
Sakina display. **Recommended deployment: hybrid**, with the Pi running only
acoustic wake detection and bounded command capture. See [Hybrid setup](#hybrid-setup)
below. The original offline Vosk path remains an optional benchmark and fallback
for development.

### Original offline benchmark

The offline benchmark needs no Node build, browser permissions, API credentials, or cloud speech service. It captures 16 kHz mono PCM through ALSA and uses
Vosk's small English model locally. Audio is processed in memory, not
recorded to disk or sent to a server. Benchmarks print the transcript locally;
the service logs event names only, never raw audio or recognized phrases.
A terminal user can still save the diagnostic output, so use test phrases.

## Install (Raspberry Pi OS 64-bit)

From a checked-out copy of the repository on the Pi:

```sh
sudo apt-get update
sudo apt-get install -y alsa-utils python3-venv curl unzip
bash tools/voice-agent/install.sh
```

The installer uses a user-owned virtual environment, installs Vosk 0.3.45
and downloads the 40 MB [small English model](https://alphacephei.com/vosk/models)
from the upstream HTTPS endpoint. The model is Apache-2.0. Installation needs
internet; recognition does not. The installer does not start or enable the
microphone service and preserves an existing agent configuration. No dashboard
database, Chromium profile, or system audio configuration is modified.

Select the appropriate device using `arecord -l`. For the ATR4697-USB:

```sh
export SAKINA_AUDIO_DEVICE=plughw:CARD=ATR4697USB,DEV=0
cd ~/.local/share/sakina-voice
.venv/bin/python agent.py diagnose --seconds 8
```

The report includes peak and RMS levels in dBFS (0 is clipping; null is digital
silence) and the proportion of clipped samples. A loud recording is not the
same as successful speech recognition; measure both.

## Speech recognition benchmark

```sh
.venv/bin/python agent.py benchmark --seconds 8 --reference "hey sakina what time is it"
```

Wait for the "Speak now" prompt. Results include the actual transcript,
recognition time after capture, and word error rate (WER = word-level edit
distance divided by reference length; lower is better, and it can exceed 100%).
This also accepts existing 16 kHz mono PCM WAV files up to 60 seconds:

```sh
.venv/bin/python agent.py benchmark --wav /tmp/mic-agc.wav
```

Collect several trials per distance with TV off and on. Include the kids'
voices if they want to participate. Try "hey sakina", "what time is it",
and "when is maghrib" (the latter is a recognition test only, not a command).
Record the conditions, exact reference, reported transcript, WER and
clipping. Check CPU and memory with `top` and `free -h` while the dashboard runs.

## Experimental live activation (foreground only at first)

```sh
.venv/bin/python agent.py listen --show-transcripts
```

Say "Hey Sakina", pause for the wake event, and then say "what time is it"
within 8 seconds. Or use both in one utterance. "Help" is also supported.
These commands return local text in the terminal only, not spoken or on-screen
responses. Press Ctrl+C to stop.

This is a **Vosk transcription-based baseline**, not a trained Sakina acoustic
wake-word model. English Vosk may not know the name Sakina or Islamic terms.
First measure how the chosen model actually transcribes the name with the
benchmark; if it consistently produces an alternative, try a specific alias:

```sh
.venv/bin/python agent.py listen --wake-phrase "hey sakina" --wake-phrase "hey sakeena" --show-transcripts
```

Only exact recognized prefixes with sufficient per-word confidence activate a
session; partial matches are ignored. Do not treat that confidence as
speaker identity. A TV uttering a recognized phrase can activate it.
The command registry explicitly allows only local clock/help actions; there
is no arbitrary shell execution, privileged operation, or network API.

Run 20 deliberate wake trials across useful distances and at least 30
minutes of ordinary TV/noise without speaking the wake phrase. Track true
activations, missed activations and false wakes. As initial targets, aim for
at least 18 of 20 intended wakes and zero false wakes during the 30-minute
trial; these are provisional validation goals, not a guarantee of reliability.
Do not leave continuous capture running if recognition is unreliable.

## Opt-in user service

The installer places a user unit and an example config at
`~/.config/sakina-voice/agent.env`. Change `SAKINA_AUDIO_DEVICE` from
`default` to the stable ALSA name. Set `SAKINA_WAKE_PHRASE` only after
benchmarking. Stop the foreground agent before starting the service.

```sh
nano ~/.config/sakina-voice/agent.env
systemctl --user daemon-reload
systemctl --user start sakina-voice
journalctl --user -u sakina-voice -f
# Stop explicitly to release the microphone:
systemctl --user stop sakina-voice
```

The user service requires a working user systemd session and capture device
access. It runs as the normal user, not root. If the user session ends,
the service may stop. It will **not** auto-enable itself at login; defer
persistent use until the playback guard and visible mute controls exist.
Use the microphone's physical disconnect or stop the process to disable
capture. There is no remote listening endpoint.

## Next integration milestones

- Calibrate the acoustic detector below and train a custom wake model; introduce noise suppression/effective echo cancellation.
- Extend the device-authenticated transcription transport below to a least-privilege command transport. Never reuse a parent PIN or expose a local control port publicly.
- Connect read-only commands such as prayer times, homework, and flight
  countdown through registered dashboard capabilities.
- Reuse the wall's existing audio arbitration and speech preferences,
  including KittenTTS; add listening/processing feedback and parent mute.
  Suppress wake detection while Adhan, Quran, Adhkar or announcements play.
- Add Arabic/multilingual recognition and evaluate pronunciation accuracy.

Until these milestones, the prototype does not integrate with the wall or
interrupt/resume media. For household privacy discuss continuous local
capture with family members and keep the background service off during
initial testing.

## Development tests

```sh
cd tools/voice-agent
python3 -m unittest -v
```

Tests use fake recognition results and synthetic PCM; no model, internet or
microphone is required. Real ARM64 installation, speech accuracy, CPU/RAM and
TV rejection must be verified on hardware.


## Hybrid setup

### Architecture and privacy

- The Pi continuously computes wake scores locally, using openWakeWord with
  ONNX Runtime. It does not load Vosk in the hybrid process.
- Wake-only tests use a temporary pretrained **Hey Jarvis** classifier and make
  no network requests during recognition. It is not a Sakina model.
- Cloud mode is a separate foreground command, disabled unless explicitly
  selected. It captures at most eight seconds **after** the acoustic wake;
  no pre-wake audio is sent. A simple energy gate drops silence and short
  clicks and ends the capture after a pause. It is not speaker verification
  or background-TV rejection. A false activation can still upload speech.
- The microphone stream is closed before the cloud request and reopened
  afterward. The agent does not retry failed uploads or queue old audio.
- The existing Sakina server authorizes the request with a voice-only device
  token and validates size, PCM format and upload rate. It delegates
  transcription via a provider interface to OpenAI. It does not write audio
  or transcripts to its database, filesystem or application logs.
  The upstream provider processes the submitted clip under its applicable
  API data handling and retention policy; do not assume zero upstream retention.
- No new cloud storage, service, or always-on home computer is required.
  Transcription is a metered API, separate from a ChatGPT subscription.
  Keep the feature off until household members are informed and the custom
  acoustic model has been calibrated. The existing systemd service is still
  the offline development baseline; **do not enable unattended cloud capture**.
  Playback suppression and visible mute controls are still required.

### 1. Test the acoustic engine on the Pi (no API credentials required)

From the checked-out repository:

```sh
bash tools/voice-agent/install.sh --thin --with-wake
cd ~/.local/share/sakina-voice
export SAKINA_AUDIO_DEVICE=plughw:CARD=ATR4697USB,DEV=0
.venv/bin/python hybrid.py wake-test --seconds 30
```

Say "Hey Jarvis" several times with a pause between repetitions. The test
reports detection count, score, inference time, audio duration and elapsed
time. Run with TV noise but no intended wake words to check false positives:

```sh
.venv/bin/python hybrid.py wake-test --seconds 1800
```

Check memory and CPU using top/free while Chromium runs. The default score
threshold is 0.5, tunable with --threshold. Compare multiple tests before
changing it; a higher value usually reduces false wakes but misses more
intended wakes. The installer uses official openWakeWord v0.5.1 ONNX feature
and demo assets, downloaded by HTTPS and checked for expected file length
(upstream does not publish digests for these assets). The ONNX-only install
omits openWakeWord's unused Linux TFLite dependency so it can work on newer
Python versions where TFLite wheels are unavailable. It needs compatible
ARM64 binary wheels; installation and load are checked on the Pi itself.
Existing offline Vosk installs remain intact; --thin skips their installation
on new devices.

### 2. Train and validate "Hey Sakina"

The custom model is **not bundled or trained yet**. Use the upstream
[custom model training notebook](https://colab.research.google.com/drive/1q1oe2zOyZp7UsB3jJiQ1IFn8z5YfjwEb?usp=sharing)
or the [advanced training workflow](https://github.com/dscripka/openWakeWord/tree/v0.6.0/notebooks)
with target phrase "hey sakina". Use synthetic training data with a range
of voices, accents, speaking rates and noise; verify the pronunciation
before training. Include phonetic hard negatives such as "hey, see that",
"hey, Sabrina", and other near misses. Do not upload private household
recordings to a training notebook. Keep a separate real-microphone evaluation
set; collect consent before any optional local recording. Training can use
temporary compute outside the Pi. The output should be an ONNX binary
classifier compatible with the v0.5.1 shared feature models.

Copy only the trusted trained .onnx artifact to the Pi, for example to
~/.local/share/sakina-voice/models/openwakeword/hey_sakina.onnx.
Run the local test before enabling cloud mode:

```sh
.venv/bin/python hybrid.py wake-test --wake-model models/openwakeword/hey_sakina.onnx --seconds 60
```

Test at different distances and with different voices. Run at least 20
intended wake trials and a separate 30-minute TV/conversation negative
session. The provisional targets are at least 18/20 successful activations
and zero false wakes in that initial negative session, followed by longer
soak testing. A few successful detections do not establish production accuracy.

### 3. Optional cloud transcription setup (after backend deploy)

Set these environment variables in Sakina's existing Render service:

| Variable | Value |
|---|---|
| VOICE_TRANSCRIPTION_ENABLED | true (explicit opt-in; omit or false to disable) |
| VOICE_DEVICE_TOKEN | a dedicated random 64-character hexadecimal secret |
| OPENAI_API_KEY | a project API key for the OpenAI transcription provider, only on the server |
| VOICE_TRANSCRIPTION_MODEL | optional; default gpt-transcribe |

Generate a new token locally with openssl rand -hex 32, and enter it in the
server environment and Pi prompt below. Never put it in Git, chat, or the parent
PIN. Do not change an existing key or reuse the PIN. Use the provider's own
account budget/rate controls as an additional cost guard. Sakina's in-memory
limiter allows one in-flight request, 12/minute and 300/rolling day; this
limit resets on server restart. The route stays disabled if configuration
is incomplete. It intentionally bypasses parent session authentication
only for its own endpoint, and never grants parent privileges.

On the Pi, configure the **trusted deployed Sakina HTTPS origin** in the
current terminal (the following domain is a placeholder):

```sh
export SAKINA_VOICE_URL=https://YOUR-SAKINA-HOST/api/voice/transcribe
read -rs -p 'Voice device token: ' SAKINA_VOICE_TOKEN; echo
export SAKINA_VOICE_TOKEN
.venv/bin/python hybrid.py remote-benchmark --seconds 5 --reference "what time is it" --confirm-cloud
```

That intentionally uploads one five-second test clip. Compare transcript,
word error rate and cloud round-trip latency with the offline benchmark.
No custom wake model is required for this single deliberate test.

After successful custom wake tests, an attended live test is available:

```sh
.venv/bin/python hybrid.py remote-listen --wake-model models/openwakeword/hey_sakina.onnx --show-transcripts --confirm-cloud
```

Wait for "wake: listening for command" before speaking. Only existing local
clock/help test commands are available; dashboard actions and spoken responses
are not wired yet. Ctrl+C stops capture. Unset SAKINA_VOICE_TOKEN from the
terminal when finished. Do not use this foreground prototype while the
dashboard is playing Adhan, Quran, Adhkar or other audio.
