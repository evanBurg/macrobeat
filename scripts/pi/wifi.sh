#!/usr/bin/env bash
# Adds a password-only wifi network next to the ones the Pi already knows (DietPi only). Usage: pnpm pi:wifi
set -euo pipefail
umask 077
DB=/var/lib/dietpi/dietpi-wifi.db
CONF=/etc/wpa_supplicant/wpa_supplicant.conf
stop() { echo "STOPPED: $*" >&2; exit 1; }
[ -f /boot/dietpi/func/dietpi-wifidb ] || stop "this only works on DietPi"
[ "$(id -u)" = 0 ] || exec sudo bash "$0" "$@"

read -rp "Wifi name (exact, capitals matter): " ssid
read -rsp "Password (hidden): " key; echo
read -rsp "Same password again: " again; echo
[ -n "$ssid" ] || stop "no name, nothing changed"
[ "$key" = "$again" ] || stop "the passwords don't match, nothing changed"
n=$(printf %s "$key" | wc -c)
[ "$n" -ge 8 ] && [ "$n" -le 63 ] || stop "a wifi password is 8 to 63 characters, nothing changed"

declare -a aWIFI_SSID=() aWIFI_KEY=() aWIFI_KEYMGR=()
source "$DB"
slot=
for i in 0 1 2 3 4; do [ "${aWIFI_SSID[$i]:-}" = "$ssid" ] && { slot=$i; break; }; done
if [ -z "$slot" ]; then for i in 1 2 3 4; do [ -z "${aWIFI_SSID[$i]:-}" ] && { slot=$i; break; }; done; fi
[ -n "$slot" ] || stop "all wifi slots are full"
[ "$slot" != 0 ] || stop "that is the first wifi the Pi was set up with, nothing changed"

q() { printf "'%s'" "${1//\'/\'\\\'\'}"; }
new=$(mktemp)
trap 'rm -f "$new"' EXIT
while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in
    "aWIFI_SSID[$slot]="*) line="aWIFI_SSID[$slot]=$(q "$ssid")" ;;
    "aWIFI_KEY[$slot]="*) line="aWIFI_KEY[$slot]=$(q "$key")" ;;
    "aWIFI_KEYMGR[$slot]="*) line="aWIFI_KEYMGR[$slot]='WPA-PSK'" ;;
  esac
  printf '%s\n' "$line"
done < "$DB" > "$new"

cp -p "$DB" "$DB.before"; cp -p "$CONF" "$CONF.before"
restore() { cat "$DB.before" > "$DB"; cat "$CONF.before" > "$CONF"; rm -f "$DB.before" "$CONF.before"; stop "$1, put the old settings back"; }
want=$(($(grep -c '^network=' "$CONF") + 1))
[ -n "${aWIFI_SSID[$slot]:-}" ] && want=$((want - 1))
home=$(sed -n '/^network=/,/^}/p;/^}/q' "$CONF")
cat "$new" > "$DB"
# DietPi's tool fails when stdin is a terminal and its output is hidden
/boot/dietpi/func/dietpi-wifidb 1 < /dev/null > /dev/null 2>&1 || restore "DietPi could not apply it"
[ "$(grep -c '^network=' "$CONF")" = "$want" ] || restore "the result looked wrong"
[ "$(sed -n '/^network=/,/^}/p;/^}/q' "$CONF")" = "$home" ] || restore "the home wifi entry changed"
rm -f "$DB.before" "$CONF.before"
sync
echo "DONE: saved. The Pi now knows $want wifi networks and will use this one when it's in range."
