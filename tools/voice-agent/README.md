# Sakina Voice Agent (experimental, phase 1)

An independent Python process for the Pi running the cloud-hosted or local
Sakina display. No Node build, browser permissions, API credentials, or cloud
speech service is needed. It captures 16 kHz mono PCM through ALSA and uses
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

- Choose/calibrate an actual acoustic wake-word detector if this baseline
  is unreliable; introduce noise suppression/effective echo cancellation.
- Add a device-authenticated, least-privilege command transport to Sakina's
  backend. Never reuse a parent PIN or expose a local control port publicly.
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
