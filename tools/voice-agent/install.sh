#!/usr/bin/env bash
# Run as the intended unprivileged Pi user. Installs files, never starts the mic.
set -euo pipefail
umask 077
if [[ ${EUID} -eq 0 ]]; then
  echo "Run as your normal user, not with sudo." >&2
  exit 1
fi
for tool in python3 arecord curl unzip; do
  command -v "$tool" >/dev/null || { echo "Missing dependency: $tool" >&2; exit 1; }
done
source_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
target="$HOME/.local/share/sakina-voice"
config="$HOME/.config/sakina-voice"
model="vosk-model-small-en-us-0.15"
mkdir -p "$target/models" "$config" "$HOME/.config/systemd/user"
python3 -m venv "$target/.venv"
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
install -m 600 "$source_dir/agent.py" "$target/agent.py"
if [[ ! -e "$config/agent.env" ]]; then
  install -m 600 "$source_dir/agent.env.example" "$config/agent.env"
fi
install -m 644 "$source_dir/sakina-voice.service" "$HOME/.config/systemd/user/sakina-voice.service"
echo "Installed. Microphone service has not been started or enabled."
echo "Run $target/.venv/bin/python $target/agent.py --help"
