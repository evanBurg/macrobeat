#!/usr/bin/env bash
# Shared helpers for the Pi scripts. Source this, don't run it.

PI_CONF="${MACROBEAT_PI_CONF:-$HOME/.config/macrobeat/pi.conf}"
# iw lives in sbin, which a normal user's PATH leaves out on Debian
export PATH="$HOME/.local/bin:$PATH:/usr/sbin:/sbin"
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"

if [[ -t 1 ]]; then
  C_RED=$'\e[31m'; C_GRN=$'\e[32m'; C_YEL=$'\e[33m'; C_DIM=$'\e[2m'; C_OFF=$'\e[0m'
else
  C_RED=""; C_GRN=""; C_YEL=""; C_DIM=""; C_OFF=""
fi

say() { printf '%s\n' "$*"; }
ok() { printf '%s[ok]%s %s\n' "$C_GRN" "$C_OFF" "$*"; }
warn() { printf '%s[!!]%s %s\n' "$C_YEL" "$C_OFF" "$*" >&2; }
fail() { printf '%s[xx]%s %s\n' "$C_RED" "$C_OFF" "$*" >&2; exit 1; }

conf_get() {
  local key="$1" default="${2:-}" line
  line="$(grep -E "^${key}=" "$PI_CONF" 2>/dev/null | tail -n 1 || true)"
  if [[ -n "$line" ]]; then printf '%s' "${line#*=}"; else printf '%s' "$default"; fi
}

conf_set() {
  local key="$1" value="$2" tmp
  mkdir -p "$(dirname "$PI_CONF")"
  touch "$PI_CONF"
  tmp="$(mktemp)"
  grep -vE "^${key}=" "$PI_CONF" > "$tmp" || true
  printf '%s=%s\n' "$key" "$value" >> "$tmp"
  cat "$tmp" > "$PI_CONF"
  rm -f "$tmp"
}

conf_unset() {
  local tmp
  [[ -f "$PI_CONF" ]] || return 0
  tmp="$(mktemp)"
  grep -vE "^$1=" "$PI_CONF" > "$tmp" || true
  cat "$tmp" > "$PI_CONF"
  rm -f "$tmp"
}

bt_connected() {
  bluetoothctl info "$1" 2>/dev/null | grep -q 'Connected: yes'
}

# Makes the Bluetooth speaker the default PipeWire sink. Retries while PipeWire catches up after a connect.
set_default_sink() {
  local mac="$1" name="${2:-}" under sink id tries=0
  under="${mac//:/_}"
  while ((tries < 10)); do
    sink="$(pactl list short sinks 2>/dev/null | awk '{print $2}' | grep -i "$under" | head -n 1 || true)"
    if [[ -n "$sink" ]]; then
      pactl set-default-sink "$sink" 2>/dev/null && return 0
    fi
    if [[ -n "$name" ]]; then
      id="$(wpctl status 2>/dev/null | sed -n '/Sinks:/,/Sources:/p' | grep -F "$name" | grep -oE '[0-9]+\.' | head -n 1 | tr -d '.' || true)"
      if [[ -n "$id" ]]; then wpctl set-default "$id" 2>/dev/null && return 0; fi
    fi
    tries=$((tries + 1))
    sleep 2
  done
  return 1
}
