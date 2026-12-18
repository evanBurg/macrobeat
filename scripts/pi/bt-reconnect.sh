#!/usr/bin/env bash
# Keeps the paired Bluetooth speaker connected. Run by macrobeat-bt.service.
set -u
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

while true; do
  mac="$(conf_get BT_MAC "")"
  name="$(conf_get BT_NAME "")"
  if [[ -n "$mac" ]] && ! bt_connected "$mac"; then
    bluetoothctl power on > /dev/null 2>&1
    if timeout 25 bluetoothctl connect "$mac" > /dev/null 2>&1; then
      echo "connected to ${name:-$mac}"
      set_default_sink "$mac" "$name" || echo "connected, but couldn't set the default sink yet"
    fi
  fi
  sleep 30
done
