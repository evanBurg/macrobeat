#!/usr/bin/env bash
# Starts cage with a full screen Chromium on the party screen. Run by macrobeat-kiosk.service.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

port="$(grep -E '^PORT=' "$REPO_DIR/.env" 2>/dev/null | tail -n 1 | cut -d= -f2 | tr -d '"\r ' || true)"
port="${port:-5000}"

until curl -fs -o /dev/null "http://localhost:$port/"; do sleep 2; done

browser="$(command -v chromium || command -v chromium-browser || true)"
[[ -n "$browser" ]] || fail "chromium isn't installed"

profile="$HOME/.config/macrobeat/chromium"
mkdir -p "$profile"
# After a power cut Chromium would show a "restore pages" bar
if [[ -f "$profile/Default/Preferences" ]]; then
  sed -i 's/"exit_type":"Crashed"/"exit_type":"Normal"/; s/"exited_cleanly":false/"exited_cleanly":true/' "$profile/Default/Preferences" || true
fi

exec cage -s -- "$browser" \
  --kiosk \
  --ozone-platform=wayland \
  --user-data-dir="$profile" \
  --disk-cache-dir=/tmp/macrobeat-chromium-cache \
  --window-size=1280,720 --window-position=0,0 --force-device-scale-factor=1 \
  --autoplay-policy=no-user-gesture-required \
  --noerrdialogs --disable-infobars --no-first-run \
  --disable-session-crashed-bubble --disable-features=Translate \
  --password-store=basic --check-for-update-interval=31536000 \
  "http://localhost:$port/tv?speaker=1&lite=1"
