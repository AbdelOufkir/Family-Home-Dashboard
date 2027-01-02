#!/usr/bin/env bash
# Run as the intended unprivileged Pi user. Installs files, never starts the mic.
set -euo pipefail
umask 077
with_wake=false
thin=false
for arg in "$@"; do
  case "$arg" in
    --with-wake) with_wake=true ;;
    --thin) thin=true ;;
    *) echo "Usage: bash install.sh [--with-wake] [--thin]" >&2; exit 2 ;;
  esac
done
if [[ ${EUID} -eq 0 ]]; then
  echo "Run as your normal user, not with sudo." >&2
  exit 1
fi
for tool in python3 arecord curl; do
  command -v "$tool" >/dev/null || { echo "Missing dependency: $tool" >&2; exit 1; }
done
source_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
target="$HOME/.local/share/sakina-voice"
config="$HOME/.config/sakina-voice"
model="vosk-model-small-en-us-0.15"
mkdir -p "$target/models" "$config" "$HOME/.config/systemd/user"
python3 -m venv "$target/.venv"
if ! "$thin"; then
  command -v unzip >/dev/null || { echo "Missing dependency: unzip" >&2; exit 1; }
  "$target/.venv/bin/python" -m pip install -r "$source_dir/requirements.txt"
  if [[ ! -d "$target/models/$model" ]]; then
    staging="$(mktemp -d "$target/models/.download.XXXXXX")"
    trap 'rm -rf -- "$staging"' EXIT
    curl --fail --location --proto '=https' --proto-redir '=https' \
      --connect-timeout 15 --max-time 300 --retry 2 \
      "https://alphacephei.com/vosk/models/$model.zip" -o "$staging/model.zip"
    unzip -q "$staging/model.zip" -d "$staging"
    test -f "$staging/$model/am/final.mdl"
    mv -- "$staging/$model" "$target/models/"
  fi
  test -f "$target/models/$model/am/final.mdl"
fi
if "$with_wake"; then
  "$target/.venv/bin/python" -m pip install --only-binary=:all: -r "$source_dir/requirements-wake-onnx.txt"
  "$target/.venv/bin/python" -m pip install --only-binary=:all: --no-deps openwakeword==0.6.0
  wake_dir="$target/models/openwakeword"
  mkdir -p "$wake_dir"
  download_model() {
    local name="$1" size="$2" tmp
    if [[ -f "$wake_dir/$name" ]] && [[ "$(wc -c < "$wake_dir/$name")" -eq "$size" ]]; then
      return
    fi
    tmp="$(mktemp "$wake_dir/.download.XXXXXX")"
    if ! curl --fail --location --proto '=https' --proto-redir '=https' \
      --connect-timeout 15 --max-time 120 --retry 2 \
      "https://github.com/dscripka/openWakeWord/releases/download/v0.5.1/$name" -o "$tmp" ||
      [[ "$(wc -c < "$tmp")" -ne "$size" ]]; then
      rm -f -- "$tmp"
      echo "Wake model download failed: $name" >&2
      return 1
    fi
    mv -- "$tmp" "$wake_dir/$name"
  }
  download_model melspectrogram.onnx 1087958
  download_model embedding_model.onnx 1326578
  download_model hey_jarvis_v0.1.onnx 1271370
fi
install -m 600 "$source_dir/hybrid.py" "$target/hybrid.py"
install -m 600 "$source_dir/agent.py" "$target/agent.py"
if [[ ! -e "$config/agent.env" ]]; then
  install -m 600 "$source_dir/agent.env.example" "$config/agent.env"
fi
if ! "$thin"; then
  install -m 644 "$source_dir/sakina-voice.service" "$HOME/.config/systemd/user/sakina-voice.service"
fi
if "$with_wake"; then
  (cd "$target" && .venv/bin/python -c 'from hybrid import AcousticWakeDetector, DEMO_MODEL, FRAME_BYTES; AcousticWakeDetector(DEMO_MODEL).score(bytes(FRAME_BYTES))')
fi
echo "Installed. Microphone service has not been started or enabled."
echo "Run $target/.venv/bin/python $target/hybrid.py --help (hybrid) or agent.py --help (offline tests)."
