#!/usr/bin/env bash
# Turns the display off and on. Usage: screen.sh [apply|on|off|status]
# "apply" (the timer runs it every few minutes) picks on or off from SCREEN_OFF and SCREEN_ON in the pi config.
set -u
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

find_socket() {
  local s
  for s in "$XDG_RUNTIME_DIR"/wayland-*; do
    [[ -S "$s" ]] && { basename "$s"; return 0; }
  done
  return 1
}

# Under cage the screen belongs to the compositor, so ask it with wlr-randr first. The others only matter on odd setups.
set_power() {
  local state="$1" sock out
  if command -v wlr-randr > /dev/null 2>&1 && sock="$(find_socket)"; then
    out="$(WAYLAND_DISPLAY="$sock" wlr-randr 2> /dev/null | awk '/^[^ ]/ {print $1; exit}')"
    if [[ -n "$out" ]] && WAYLAND_DISPLAY="$sock" wlr-randr --output "$out" "--$state" 2> /dev/null; then
      echo "screen $state (wlr-randr)"; return 0
    fi
  fi
  if command -v vcgencmd > /dev/null 2>&1 && vcgencmd display_power "$([[ $state == on ]] && echo 1 || echo 0)" > /dev/null 2>&1; then
    echo "screen $state (vcgencmd)"; return 0
  fi
  if command -v ddcutil > /dev/null 2>&1 && ddcutil setvcp d6 "$([[ $state == on ]] && echo 1 || echo 4)" > /dev/null 2>&1; then
    echo "screen $state (ddcutil)"; return 0
  fi
  echo "couldn't change the screen (is the kiosk running?)" >&2
  return 1
}

desired() {
  local off on now
  off="$(conf_get SCREEN_OFF 17:00)"; on="$(conf_get SCREEN_ON 09:00)"
  off="$((10#${off%:*} * 60 + 10#${off#*:}))"; on="$((10#${on%:*} * 60 + 10#${on#*:}))"
  now="$((10#$(date +%H) * 60 + 10#$(date +%M)))"
  if ((off == on)); then echo on
  elif ((off < on)); then ((now >= off && now < on)) && echo off || echo on
  else ((now >= off || now < on)) && echo off || echo on
  fi
}

case "${1:-apply}" in
  apply) set_power "$(desired)" ;;
  on | off) set_power "$1" ;;
  status) echo "should be: $(desired) (off $(conf_get SCREEN_OFF 17:00), on $(conf_get SCREEN_ON 09:00))" ;;
  *) echo "usage: screen.sh [apply|on|off|status]"; exit 1 ;;
esac
