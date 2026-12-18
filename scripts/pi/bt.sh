#!/usr/bin/env bash
# Pair and manage the Bluetooth speaker. Usage: pnpm pi:bt <scan|pair|status|forget|default> [name or MAC]
set -u
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

command -v bluetoothctl > /dev/null || fail "bluetoothctl isn't installed (run pnpm pi:install)"

MAC_RE='^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$'

resolve() {
  local q="$1" matches count
  if [[ "$q" =~ $MAC_RE ]]; then echo "${q^^}"; return 0; fi
  matches="$(bluetoothctl devices | awk -v q="${q,,}" '{ mac=$2; $1=""; $2=""; n=tolower(substr($0,3)); if (index(n,q)) print mac "\t" substr($0,3) }')"
  count="$(printf '%s' "$matches" | grep -c . || true)"
  if [[ "$count" -eq 0 ]]; then fail "No device matching \"$q\". Run: pnpm pi:bt scan"; fi
  if [[ "$count" -gt 1 ]]; then warn "More than one match, use the address:"; printf '%s\n' "$matches" >&2; exit 1; fi
  printf '%s' "$matches" | cut -f1
}

device_name() { bluetoothctl info "$1" 2> /dev/null | sed -n 's/^[[:space:]]*Name: //p' | head -n 1; }

cmd_scan() {
  say "Put your speaker in pairing mode. Scanning for 10 seconds..."
  bluetoothctl power on > /dev/null
  bluetoothctl --timeout 10 scan on > /dev/null 2>&1
  say ""
  say "Found:"
  bluetoothctl devices | awk '{ mac=$2; $1=""; $2=""; printf "  %s  %s\n", mac, substr($0,3) }'
  say ""
  say "Pair one with: pnpm pi:bt pair <name or address>"
}

cmd_pair() {
  [[ $# -ge 1 ]] || fail "Usage: pnpm pi:bt pair <name or MAC>"
  local mac name
  mac="$(resolve "$*")" || exit 1
  name="$(device_name "$mac")"
  say "Pairing with ${name:-$mac} ($mac)..."
  bluetoothctl power on > /dev/null
  { echo "agent NoInputNoOutput"; echo "default-agent"; echo "pair $mac"; sleep 10; echo "quit"; } | bluetoothctl > /dev/null 2>&1
  bluetoothctl info "$mac" | grep -q 'Paired: yes' || fail "Pairing didn't work. Is the speaker still in pairing mode? Try again."
  bluetoothctl trust "$mac" > /dev/null
  say "Connecting..."
  timeout 25 bluetoothctl connect "$mac" > /dev/null 2>&1 || fail "Paired, but couldn't connect. Try: pnpm pi:bt default"
  name="$(device_name "$mac")"
  conf_set BT_MAC "$mac"
  conf_set BT_NAME "$name"
  if set_default_sink "$mac" "$name"; then
    ok "${name:-$mac} is paired and is now the audio output. It will reconnect by itself after reboots."
  else
    warn "Connected, but PipeWire hasn't shown the speaker as an output yet. Try: pnpm pi:bt default"
  fi
}

cmd_status() {
  local mac name
  mac="$(conf_get BT_MAC "")"; name="$(conf_get BT_NAME "")"
  if [[ -z "$mac" ]]; then say "No speaker saved yet. Run: pnpm pi:bt scan"; return 0; fi
  say "Speaker: ${name:-unknown} ($mac)"
  if bt_connected "$mac"; then ok "connected"; else warn "not connected (the reconnect service retries every 30 s)"; fi
  say "Default output: $(pactl get-default-sink 2> /dev/null || echo unknown)"
  say "Reconnect service: $(systemctl is-active macrobeat-bt.service 2> /dev/null || true)"
}

cmd_forget() {
  local mac
  mac="$(conf_get BT_MAC "")"
  [[ -n "$mac" ]] || { say "Nothing saved."; return 0; }
  bluetoothctl disconnect "$mac" > /dev/null 2>&1
  bluetoothctl remove "$mac" > /dev/null 2>&1
  conf_unset BT_MAC; conf_unset BT_NAME
  ok "Forgot $mac"
}

cmd_default() {
  local mac name
  mac="$(conf_get BT_MAC "")"; name="$(conf_get BT_NAME "")"
  [[ -n "$mac" ]] || fail "No speaker saved yet. Run: pnpm pi:bt pair <name>"
  bt_connected "$mac" || { say "Connecting..."; timeout 25 bluetoothctl connect "$mac" > /dev/null 2>&1 || true; }
  set_default_sink "$mac" "$name" && ok "${name:-$mac} is the audio output" || fail "Couldn't find the speaker as an audio output. Is it connected?"
}

sub="${1:-}"
[[ $# -gt 0 ]] && shift
case "$sub" in
  scan) cmd_scan ;;
  pair) cmd_pair "$@" ;;
  status) cmd_status ;;
  forget) cmd_forget ;;
  default) cmd_default ;;
  *) say "Usage: pnpm pi:bt <scan | pair <name or MAC> | status | forget | default>" ;;
esac
