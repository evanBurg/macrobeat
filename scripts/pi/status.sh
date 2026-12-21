#!/usr/bin/env bash
# One screen of Pi health. Usage: pnpm pi:status
set -u
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

row() { printf '  %-12s %s\n' "$1" "$2"; }

say "Services"
for u in macrobeat macrobeat-kiosk macrobeat-bt macrobeat-screen.timer bluetooth; do
  s="$(systemctl is-active "$u" 2> /dev/null || true)"
  row "$u" "$s"
done
if pactl info > /dev/null 2>&1; then row "pipewire" "answering (pulse socket ok)"; else row "pipewire" "not answering for this user"; fi

say ""; say "Wifi"
found=0
for p in /sys/class/net/*/phy80211; do
  [[ -e "$p" ]] || continue
  i="$(basename "$(dirname "$p")")"; found=1
  link="$(iw dev "$i" link 2> /dev/null || true)"
  ssid="$(sed -n 's/^[[:space:]]*SSID: //p' <<< "$link")"
  sig="$(sed -n 's/^[[:space:]]*signal: //p' <<< "$link")"
  freq="$(sed -n 's/^[[:space:]]*freq: //p' <<< "$link")"
  bus="onboard"; [[ "$(readlink -f "/sys/class/net/$i/device")" == */usb* ]] && bus="usb"
  row "$i ($bus)" "${ssid:-not connected} ${sig:+$sig }${freq:+${freq} MHz }$(ip -4 -o addr show "$i" | awk '{print $4}' | head -n 1)"
done
[[ "$found" == 1 ]] || row "wifi" "no wifi interface found"

fixed="$(conf_get FIXED_IP "")"
if [[ -n "$fixed" ]]; then
  if ip -4 -o addr | grep -qF " $fixed/"; then row "fixed ip" "$fixed (in use)"; else row "fixed ip" "$fixed (not now, only on: $(conf_get FIXED_IP_WIFI "none set"))"; fi
fi

say ""; say "Bluetooth speaker"
mac="$(conf_get BT_MAC "")"
if [[ -z "$mac" ]]; then row "speaker" "none saved (pnpm pi:bt scan)"
elif bt_connected "$mac"; then row "speaker" "$(conf_get BT_NAME "$mac") connected"
else row "speaker" "$(conf_get BT_NAME "$mac") NOT connected"; fi
row "audio out" "$(pactl get-default-sink 2> /dev/null || echo unknown)"

say ""; say "Pi"
row "memory" "$(free -m | awk '/^Mem:/ {printf "%d MB used of %d MB, %d MB available", $3, $2, $7}')"
row "swap" "$(free -m | awk '/^Swap:/ {printf "%d MB used of %d MB", $3, $2}')"
if command -v vcgencmd > /dev/null 2>&1; then
  row "temperature" "$(vcgencmd measure_temp 2> /dev/null | cut -d= -f2)"
  t="$(vcgencmd get_throttled 2> /dev/null | cut -d= -f2)"
  if [[ -n "$t" ]]; then
    v=$((t)); flags=""
    ((v & 0x1)) && flags+="under-voltage-now "
    ((v & 0x2)) && flags+="freq-capped-now "
    ((v & 0x4)) && flags+="throttled-now "
    ((v & 0x8)) && flags+="soft-temp-limit-now "
    ((v & 0x10000)) && flags+="under-voltage-happened "
    ((v & 0x20000)) && flags+="freq-capped-happened "
    ((v & 0x40000)) && flags+="throttled-happened "
    ((v & 0x80000)) && flags+="soft-temp-limit-happened "
    row "throttling" "${flags:-none} ($t)"
  fi
elif [[ -r /sys/class/thermal/thermal_zone0/temp ]]; then
  row "temperature" "$(awk '{printf "%.1f C", $1/1000}' /sys/class/thermal/thermal_zone0/temp)"
fi
row "disk" "$(df -h / | awk 'NR==2 {print $4 " free of " $2}')"
row "screen" "$("$SCRIPT_DIR/screen.sh" status)"

say ""; say "Server"
port="$(grep -E '^PORT=' "$REPO_DIR/.env" 2> /dev/null | tail -n 1 | cut -d= -f2 | tr -d '"\r ' || true)"
code="$(curl -s -o /dev/null -m 5 -w '%{http_code}' "http://localhost:${port:-5000}/" || true)"
if [[ "$code" == "200" ]]; then row "http" "answering on port ${port:-5000}"; else row "http" "not answering (code ${code:-none})"; fi
