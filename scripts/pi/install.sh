#!/usr/bin/env bash
# Sets up a Raspberry Pi (DietPi or Raspberry Pi OS Lite, 64-bit, Debian bookworm/trixie) to run Macrobeat as a
# wall-mounted party screen. Safe to re-run. First run: bash scripts/pi/install.sh, later: pnpm pi:install
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
export PATH="$HOME/.local/bin:$PATH"
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0

say() { printf '%s\n' "$*"; }
step() { printf '\n== %s\n' "$*"; }
warn() { printf '[!!] %s\n' "$*" >&2; }
fail() { printf '[xx] %s\n' "$*" >&2; exit 1; }

[[ "$(id -u)" -ne 0 ]] || fail "Run this as your normal user (with sudo access), not root."
[[ "$(uname -m)" == "aarch64" ]] || warn "This is $(uname -m), not 64-bit ARM. Continuing, but the Pi setup expects arm64."
command -v apt-get > /dev/null || fail "This needs a Debian based OS (DietPi or Raspberry Pi OS)."
sudo -v

ME="$(id -un)"
MY_UID="$(id -u)"
MY_HOME="$HOME"
NEEDS_REBOOT=0
mkdir -p "$HOME/.local/bin" "$HOME/.config/macrobeat"

step "Packages"
sudo apt-get update
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y \
  ca-certificates curl git unzip rsync iw \
  ffmpeg chromium cage seatd wlr-randr \
  libpam-systemd dbus-user-session \
  pipewire pipewire-pulse wireplumber libspa-0.2-bluetooth pulseaudio-utils \
  bluez iputils-arping

step "Node 22"
if command -v node > /dev/null && [[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ]]; then
  say "node $(node -v) is already here"
else
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y nodejs
fi
corepack enable --install-directory "$HOME/.local/bin"
say "pnpm will come from the packageManager field in package.json"

step "Memory: zram swap and RAM logs"
if swapon --noheadings --show=NAME | grep -q zram; then
  say "zram swap is already on"
else
  if sudo DEBIAN_FRONTEND=noninteractive apt-get install -y zram-tools; then
    printf 'ALGO=zstd\nPERCENT=50\nPRIORITY=100\n' | sudo tee /etc/default/zramswap > /dev/null
    sudo systemctl enable zramswap.service > /dev/null 2>&1 || true
    sudo systemctl restart zramswap.service || warn "zramswap didn't start, check it after a reboot"
  else
    warn "zram-tools didn't install. On DietPi you can turn zram on in dietpi-config > Performance Options."
  fi
fi
if systemctl is-enabled dphys-swapfile > /dev/null 2>&1; then
  sudo systemctl disable --now dphys-swapfile || true
  say "turned off the SD card swapfile"
fi
if [[ -f /boot/dietpi.txt ]]; then
  say "DietPi keeps /var/log in RAM already (DietPi-RAMlog), skipping log2ram"
elif apt-cache policy log2ram 2> /dev/null | grep -q 'Candidate: [^(]'; then
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y log2ram || warn "log2ram didn't install, skipping"
else
  say "log2ram isn't in your apt sources, skipping (optional, it only spares the SD card some writes)"
fi

step "yt-dlp and deno"
if [[ ! -x "$HOME/.local/bin/yt-dlp" ]] && ! command -v yt-dlp > /dev/null; then
  curl -fL -o "$HOME/.local/bin/yt-dlp" https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux_aarch64
  chmod +x "$HOME/.local/bin/yt-dlp"
else
  say "yt-dlp is already here (the server keeps a writable copy up to date by itself)"
fi
if ! command -v deno > /dev/null; then
  curl -fsSL https://deno.land/install.sh | DENO_INSTALL="$HOME/.local" sh -s -- -y --no-modify-path
else
  say "deno is already here"
fi

step "Groups and login session"
for g in video render audio input bluetooth _seatd seat; do
  if getent group "$g" > /dev/null; then sudo usermod -aG "$g" "$ME"; fi
done
sudo systemctl enable --now bluetooth.service
sudo systemctl enable seatd.service > /dev/null 2>&1 || true
# DietPi ships with logind masked, and cage and PipeWire both need a login session
if [[ "$(systemctl is-enabled systemd-logind.service 2> /dev/null || true)" == masked ]]; then
  sudo systemctl unmask systemd-logind.service
  say "turned on systemd-logind (DietPi has it off)"
fi
sudo systemctl start dbus.service systemd-logind.service
sudo loginctl enable-linger "$ME"

step "Boot config (720p, GPU memory, onboard radios)"
BOOT_DIR="/boot"
[[ -f /boot/firmware/config.txt ]] && BOOT_DIR="/boot/firmware"
CONFIG="$BOOT_DIR/config.txt"
CMDLINE="$BOOT_DIR/cmdline.txt"
[[ -f "$CONFIG" ]] || fail "Couldn't find config.txt in /boot or /boot/firmware"

backup() {
  local f="$1" b="$1.macrobeat-backup"
  if [[ ! -f "$b" ]]; then sudo cp "$f" "$b"; say "backed up $f to $b"; fi
}
ADDED=""
add_line() {
  if ! grep -qxF "$1" "$CONFIG"; then
    backup "$CONFIG"
    if [[ -z "$ADDED" ]]; then printf '\n[all]\n# Added by Macrobeat (scripts/pi/install.sh)\n' | sudo tee -a "$CONFIG" > /dev/null; ADDED=1; fi
    echo "$1" | sudo tee -a "$CONFIG" > /dev/null
    say "added $1"
    NEEDS_REBOOT=1
  fi
}

if grep -qE '^gpu_mem=' "$CONFIG"; then
  if ! grep -qxF 'gpu_mem=128' "$CONFIG"; then
    backup "$CONFIG"
    sudo sed -i 's/^gpu_mem=.*/gpu_mem=128/' "$CONFIG"
    say "set gpu_mem=128"
    NEEDS_REBOOT=1
  fi
else
  add_line "gpu_mem=128"
fi
if grep -qE '^dtoverlay=vc4-fkms-v3d' "$CONFIG"; then
  warn "config.txt uses vc4-fkms-v3d. Macrobeat wants the full KMS driver (vc4-kms-v3d) for cage."
fi
grep -qE '^dtoverlay=vc4-(f)?kms-v3d' "$CONFIG" || add_line "dtoverlay=vc4-kms-v3d"

usb_wifi_up() {
  local p i dev
  for p in /sys/class/net/*/phy80211 /sys/class/net/*/wireless; do
    [[ -e "$p" ]] || continue
    i="$(basename "$(dirname "$p")")"
    dev="$(readlink -f "/sys/class/net/$i/device" 2> /dev/null || true)"
    if [[ "$dev" == */usb* ]] && ip -4 addr show "$i" 2> /dev/null | grep -q 'inet '; then echo "$i"; return 0; fi
  done
  return 1
}
usb_bt_present() {
  local h dev
  for h in /sys/class/bluetooth/hci*; do
    [[ -e "$h" ]] || continue
    dev="$(readlink -f "$h/device" 2> /dev/null || true)"
    [[ "$dev" == */usb* ]] && return 0
  done
  return 1
}

if WIFI_IF="$(usb_wifi_up)"; then
  say "USB wifi dongle is up as $WIFI_IF, so the onboard wifi can go"
  add_line "dtoverlay=disable-wifi"
else
  warn "No USB wifi dongle with an IP address found, so I'm NOT turning the onboard wifi off (you'd lose SSH)."
  warn "Plug the dongle in, join your wifi through it, then re-run this script. Or add dtoverlay=disable-wifi to $CONFIG yourself."
fi
if usb_bt_present; then
  say "USB Bluetooth dongle found, so the onboard Bluetooth can go"
  add_line "dtoverlay=disable-bt"
else
  warn "No USB Bluetooth dongle found, so I'm leaving the onboard Bluetooth on. Plug one in and re-run this script."
fi

# video= on the kernel command line fixes 720p before any compositor starts, and applies to cage and the console alike
if [[ -f "$CMDLINE" ]]; then
  if ! grep -q 'video=HDMI-A-1' "$CMDLINE"; then
    backup "$CMDLINE"
    sudo sed -i '1 s/[[:space:]]*$/ video=HDMI-A-1:1280x720@60/' "$CMDLINE"
    say "set the display to 1280x720 on the kernel command line"
    NEEDS_REBOOT=1
  fi
else
  warn "No cmdline.txt found, so I couldn't set 720p. Add video=HDMI-A-1:1280x720@60 to your kernel command line."
fi

step "App"
cd "$REPO_DIR"
[[ -f .env ]] || { cp .env.example .env; say "made .env from .env.example (pnpm pi:migrate can replace it with your PC's)"; }
chmod 600 .env
pnpm install --frozen-lockfile
if [[ -f dist/index.html ]] && [[ "${PI_REBUILD:-0}" != 1 ]]; then
  say "dist/ is already built (set PI_REBUILD=1 to rebuild it here)"
elif ! NODE_OPTIONS=--max-old-space-size=640 pnpm build; then
  warn "The build failed (a Pi 3 only has 1 GB, so that's common)."
  warn "Build on your PC instead: pnpm pi:push-dist <user@pi-host>"
fi

step "Services"
render() {
  sed "s|@USER@|$ME|g; s|@UID@|$MY_UID|g; s|@HOME@|$MY_HOME|g; s|@REPO@|$REPO_DIR|g" "$1" | sudo tee "/etc/systemd/system/$(basename "$1")" > /dev/null
}
chmod +x "$SCRIPT_DIR"/*.sh
for f in "$SCRIPT_DIR"/systemd/*; do render "$f"; done
# The screen schedule and log times follow the Pi's clock, so it needs the party's timezone (override with PI_TZ)
PI_TZ="${PI_TZ:-America/Toronto}"
if [[ "$(timedatectl show -p Timezone --value 2> /dev/null)" != "$PI_TZ" ]]; then
  sudo timedatectl set-timezone "$PI_TZ" && say "Timezone set to $PI_TZ"
fi
[[ -f "$HOME/.config/macrobeat/pi.conf" ]] || printf 'SCREEN_OFF=17:00\nSCREEN_ON=09:00\n' > "$HOME/.config/macrobeat/pi.conf"
sudo systemctl daemon-reload
sudo systemctl enable macrobeat.service macrobeat-kiosk.service macrobeat-bt.service macrobeat-screen.timer macrobeat-ip.timer
sudo systemctl start macrobeat-bt.service macrobeat-screen.timer macrobeat-ip.timer
if ! systemctl is-active --quiet macrobeat.service; then sudo systemctl start macrobeat.service; fi

step "Done"
say "The server is $(systemctl is-active macrobeat.service). A re-run never restarts it mid-party; to pick up new code or a changed unit:"
say "  sudo systemctl restart macrobeat"
if [[ "$NEEDS_REBOOT" == 1 ]]; then
  say "Boot config changed, so reboot to get the party screen up:  sudo reboot"
else
  say "Start the party screen now with:  sudo systemctl start macrobeat-kiosk"
fi
say "Next: pair your speaker with  pnpm pi:bt scan  then  pnpm pi:bt pair <name>"
