#!/usr/bin/env bash
# Holds FIXED_IP next to the router's address while on one of the FIXED_IP_WIFI networks. Run as root by macrobeat-ip.timer.
set -u
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

want="$(conf_get FIXED_IP "")"
[[ -n "$want" ]] || exit 0

to_int() { local a b c d; IFS=. read -r a b c d <<< "$1"; echo $(((a << 24) + (b << 16) + (c << 8) + d)); }
same_subnet() { local shift=$((32 - $3)); (($(to_int "$1") >> shift == $(to_int "$2") >> shift)); }

iface="$(ip -4 route show default | awk '{for (i = 1; i < NF; i++) if ($i == "dev") {print $(i + 1); exit}}')"
[[ -n "$iface" ]] || exit 0
ssid="$(iw dev "$iface" link 2> /dev/null | sed -n 's/^[[:space:]]*SSID: //p')"
addresses="$(ip -4 -o addr show dev "$iface" | awk '{print $4}')"
others="$(grep -vF "$want/" <<< "$addresses" || true)"
held=0
grep -qF "$want/" <<< "$addresses" && held=1

if [[ -z "$ssid" || "|$(conf_get FIXED_IP_WIFI "")|" != *"|$ssid|"* ]]; then
  if [[ "$held" == 1 && -n "$others" ]]; then ip addr del "$(grep -F "$want/" <<< "$addresses" | head -n 1)" dev "$iface"; fi
  exit 0
fi
[[ "$held" == 0 ]] || exit 0

own="$(head -n 1 <<< "$others")"
[[ -n "$own" ]] || exit 0
prefix="${own#*/}"
same_subnet "$want" "${own%/*}" "$prefix" || { warn "$want doesn't fit on $ssid (this Pi got $own), leaving it alone"; exit 0; }
arping -D -q -c 3 -w 4 -I "$iface" "$want" || { warn "something else on $ssid is using $want, trying again in a minute"; exit 0; }
ip addr add "$want/$prefix" dev "$iface" || exit 1
arping -U -q -c 2 -w 3 -I "$iface" "$want" || true
ok "using $want on $ssid"
