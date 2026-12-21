# Macrobeat on a Raspberry Pi 3B

A Pi on the wall with a monitor: it runs the Macrobeat server, shows the party screen (`/tv`) at 720p in full screen Chromium, acts as the speaker, and plays through a Bluetooth speaker. It is the only server, and it's wifi only.

It's a small computer, so the party screen runs in a low power mode (`?lite=1`) that keeps the look but trims what a Pi 3B can't draw smoothly. One Pi handles one party's worth of phones fine; the first song search or download is just a bit slower than on a PC.

## What to buy

- Raspberry Pi 3B (1 GB, 64-bit).
- The official 2.5 A power supply. Phone chargers cause under-voltage, which shows up as stutters and random reboots.
- A good SD card (A1/A2 rated, 32 GB+) or, better, a USB SSD/stick for the OS. Cards die from constant writes; the setup keeps logs in memory to help.
- A **5 GHz USB wifi dongle with a driver built into Linux** (nothing to compile). Known good chipsets: MediaTek MT7612U (Alfa AWUS036ACM, Netgear A6210) and MT7921AU (Alfa AWUS036AXML, Comfast CF-953AX). Avoid cheap Realtek RTL8812/8821 dongles, which need out of tree drivers.
- A **Bluetooth 5 USB dongle**. Realtek RTL8761B ones (TP-Link UB500, ASUS USB-BT500) work in the kernel with no extra setup.
- A short **USB extension cable** for the Bluetooth dongle. Keep it a few centimetres away from the wifi dongle and the Pi so they don't drown each other out.
- An HDMI cable to the monitor, and a Bluetooth speaker.

Why dongles and not the built in radios: the Pi 3B's wifi and Bluetooth share one chip and antenna, which makes audio stutter, and the built in wifi is 2.4 GHz only, the same band Bluetooth uses. The install turns them off once the dongles are in.

## Flash and first boot

1. Flash **DietPi 64-bit** (Raspberry Pi 3 image) with the Raspberry Pi Imager or Balena Etcher. It's a minimal Debian with no desktop, which leaves more memory for Chromium. If it ever gives you trouble, Raspberry Pi OS Lite (64-bit) works with the same scripts.
2. Before first boot, edit `dietpi.txt` on the card: set `AUTO_SETUP_NET_WIFI_ENABLED=1`, your wifi name and password in `/boot/dietpi-wifi.txt`, and `AUTO_SETUP_NET_HOSTNAME=macrobeat`. Or plug in a keyboard and monitor for the first boot and use `dietpi-config`. For Raspberry Pi OS, the Imager's settings gear sets wifi, a user and SSH.
3. Plug in the wifi dongle and the Bluetooth dongle. Join your wifi **through the dongle** (the onboard wifi is still on at this point, so it also works for now). When it's up, you should be able to `ssh <user>@macrobeat.local`.
4. Give the Pi a fixed address in your router (a DHCP reservation), since DNS will point at it.

The default DietPi login is `root`/`dietpi`. The install script refuses to run as root, so make a normal user with sudo first (`adduser party && usermod -aG sudo party`), log in as that user and use it from here on.

## Install

On the Pi:

```bash
sudo apt-get update && sudo apt-get install -y git
git clone https://github.com/evanBurg/macrobeat.git
cd macrobeat
bash scripts/pi/install.sh
```

It installs Node 22, pnpm, ffmpeg, Chromium, cage, PipeWire, BlueZ, yt-dlp, deno and zram swap, sets up the services and builds the app. It only edits what's missing, backs up `config.txt` and `cmdline.txt` first (`*.macrobeat-backup`), and is safe to re-run (`pnpm pi:install` afterwards). It doesn't restart a running server.

Boot config it sets:

- `gpu_mem=128` and the `vc4-kms-v3d` driver, which cage needs.
- `video=HDMI-A-1:1280x720@60` on the kernel command line. That fixes the display at 720p before anything draws, for the console and the party screen alike.
- `dtoverlay=disable-wifi` and `dtoverlay=disable-bt`, but **only if** a USB wifi dongle is already online (and a USB Bluetooth dongle present). If not, it tells you and leaves the onboard ones on, so you never lock yourself out.

If the Pi stops showing up on your network after that first reboot, the dongle probably got a different interface name now that the onboard wifi is gone (DietPi saves wifi settings per interface). Plug in a keyboard and monitor and redo the wifi in `dietpi-config` > Network Options. If the build runs out of memory, build on your PC and push it over (below).

Then reboot: `sudo reboot`. The party screen comes up by itself.

## Move your party over

On your PC (the Pi must already have the repo cloned at `~/macrobeat`):

1. Stop the PC server.
2. `pnpm pi:migrate <user@macrobeat.local>`

It takes a safe snapshot of the database, then copies the rest of `data/` (profiles, history, playlists, host secret, certificate), your `.env` and the YouTube cookies file (to `~/.config/macrobeat/youtube-cookies.txt` on the Pi, mode 600, and it points `YTDLP_COOKIES` at it). It never prints any secrets. The audio cache and logs stay behind. Afterwards, on the Pi: `sudo systemctl restart macrobeat`. Skim the copied `.env` for PC-only values (`YTDLP_PATH`, `PUBLIC_URL`).

To update the app later: `git pull && pnpm install --frozen-lockfile` on the Pi, then either build it there (`PI_REBUILD=1 pnpm pi:install`) or, kinder to a 1 GB Pi, build on the PC with `pnpm pi:push-dist <user@macrobeat.local>`. Restart the server after server changes: `sudo systemctl restart macrobeat`.

## Your own address and HTTPS

Phones reach the Pi at `http://<pi-ip>:5000` or `http://macrobeat.local:5000`. To keep using `tunes.evenburgers.com`, point its DNS record at the Pi's IP. For HTTPS, the certificate from `pnpm cert` lives in `data/tls` and `.env` has `HTTPS_DOMAIN` and `HTTPS_PORT` (see the README); the migrate step brings both across. Port 443 works, the service is allowed to bind it. If you need a fresh certificate, run `pnpm cert` on the Pi.

## Another wifi, and keeping the same address

`pnpm pi:wifi` on the Pi (DietPi only) adds a wifi network next to the ones it knows, so you can set up the next place before you move it. It asks for the name and password, and the Pi uses whichever network is in range.

Phones remember who someone is per address, so a new address makes everyone join again. To keep the old one, add these to `~/.config/macrobeat/pi.conf`:

```
FIXED_IP=192.168.1.50
FIXED_IP_WIFI=Office Wifi|Office Wifi 5G
```

and `LAN_ADDRESS=192.168.1.50` to `.env` so the QR code uses it. On those networks the Pi takes that address as well as the one the router gives it, but only when nothing else is using it; it checks every minute (`journalctl -u macrobeat-ip`). A DHCP reservation in the router is still the best fix, since the router doesn't know about this and could give the address to someone else.

If someone does end up in the party twice, a host can fix it: People, tap the extra one, Merge into someone.

## Pair the speaker

Put the speaker in pairing mode, then on the Pi:

```bash
pnpm pi:bt scan                 # lists names and addresses
pnpm pi:bt pair "JBL Flip"      # name (part of it is fine) or the address
```

Pairing trusts the speaker, connects it and makes it the audio output. A small service reconnects it on boot and every 30 seconds if it drops, so after a power cut it finds its way back by itself once the speaker is switched on. Other commands: `pnpm pi:bt status`, `pnpm pi:bt default` (set it as the output again), `pnpm pi:bt forget`.

## Everyday commands

| Command | What it does |
|---|---|
| `pnpm pi:status` | services, wifi signal, speaker, memory, temperature, power problems, server health |
| `pnpm pi:wifi` | add a wifi network |
| `pnpm pi:bt ...` | scan, pair, status, forget, default |
| `sudo systemctl restart macrobeat` | restart the server |
| `sudo systemctl restart macrobeat-kiosk` | restart the party screen |
| `journalctl -u macrobeat -f` | server output (the full log is also in `data/logs/`) |
| `journalctl -u macrobeat-kiosk -f` | party screen and Chromium output |

The screen turns off at 17:00 and on at 09:00 Eastern time (music keeps playing). Change `SCREEN_OFF` and `SCREEN_ON` in `~/.config/macrobeat/pi.conf`; the schedule is checked every 5 minutes. It asks the compositor to switch the output off (`wlr-randr`), which is the method that works under cage; `vcgencmd` and `ddcutil` are only tried as a fallback, and many monitors ignore them.

## Troubleshooting

**No sound.** `pnpm pi:status`: is the speaker connected and the audio out a `bluez` sink? If not, `pnpm pi:bt default`. If the speaker is connected but silent, check its volume, and that the party screen is the speaker (open Settings on a phone). The browser starts sound without a tap because of `--autoplay-policy=no-user-gesture-required`; a normal browser on a laptop blocks that until you click, which is why `/tv` can be silent there.

**Choppy audio.** Check `pnpm pi:status` for under-voltage or a hot Pi, and the wifi signal. Move the Bluetooth dongle further from the wifi dongle on its extension cable. Both dongles share the Pi 3's one USB bus, so a big download at the same moment can nudge audio; it's fine for one stream.

**Black screen or no party screen.** `journalctl -u macrobeat-kiosk -e`. Make sure the server answers (`pnpm pi:status`; the screen waits for it), that `config.txt` has `dtoverlay=vc4-kms-v3d` and that you rebooted since the install. A screen that's off for the night stays dark until 09:00 or `~/macrobeat/scripts/pi/screen.sh on`.

**Under-voltage (lightning bolt, stutters, reboots).** Use the official 2.5 A supply and a short, thick cable. `pnpm pi:status` shows "under-voltage" if it has happened since boot.

**Server won't start.** `journalctl -u macrobeat -e`. It restarts itself after a crash; if `dist/` is missing, push a build from your PC.

**Running out of memory.** `pnpm pi:status` shows memory and swap. zram swap is on; if it is still struggling, check how many songs are downloading at once.
