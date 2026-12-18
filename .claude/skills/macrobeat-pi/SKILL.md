---
name: macrobeat-pi
description: Help Kev manage the Raspberry Pi 3B that runs Macrobeat as a wall-mounted party screen. Use when he asks about the Pi, its Bluetooth speaker, the kiosk screen, Pi logs or status, or moving data to it. Works over SSH.
---

# Managing the Macrobeat Pi

The Pi is the only server in this setup: Node server, a full screen Chromium party screen (`cage`) and a Bluetooth speaker. The whole setup and its reasoning are in [docs/raspberry-pi.md](../../../docs/raspberry-pi.md), and the scripts are in `scripts/pi/`. Ask Kev for the Pi's `user@host` if you don't have it, and run things with `ssh <user@host> '...'` from the repo folder on the Pi (`~/macrobeat`).

## Look first

- `ssh <pi> 'cd ~/macrobeat && pnpm pi:status'` shows services, wifi, speaker, memory, temperature, throttling and server health. Start here.
- Server log: `journalctl -u macrobeat -n 100 --no-pager`, or `grep -E "WARN|ERROR" ~/macrobeat/data/logs/*.log`.
- Party screen: `journalctl -u macrobeat-kiosk -n 100 --no-pager`. Speaker reconnects: `journalctl -u macrobeat-bt -n 50 --no-pager`.
- Speaker: `pnpm pi:bt status`. Output problem: `pnpm pi:bt default`.

## Things that change state

- Do these only when Kev asks: `sudo systemctl restart macrobeat` (it drops everyone's connection mid-song, so check `pnpm pi:status` and ask if a party might be on), restarting `macrobeat-kiosk`, `pnpm pi:install`, `pnpm pi:bt pair|forget`, rebooting.
- Pairing needs the speaker in pairing mode, so Kev has to do that first. `pnpm pi:bt scan` then `pnpm pi:bt pair "<name>"`.
- Moving data from the PC is `pnpm pi:migrate <user@pi>` run on the PC with the PC server stopped, and `pnpm pi:push-dist <user@pi>` to ship a client build. Both are in the doc.
- Screen hours live in `~/.config/macrobeat/pi.conf` (`SCREEN_OFF`, `SCREEN_ON`). The speaker is saved there too (`BT_MAC`, `BT_NAME`).

## Never

- Never print, cat, copy or log `.env`, the YouTube cookies file or anything in `data/tls`. To check a setting exists, `grep -c '^NAME=' .env` and report the count, not the value.
- Don't touch `data/` on the Pi or stop the server unless Kev asks. Don't edit `/boot/firmware/config.txt` or `cmdline.txt` by hand; re-run `pnpm pi:install`, which backs them up (`*.macrobeat-backup`).
- Writing rules from the [code-style skill](../macrobeat-code-style/SKILL.md) apply: no em or en dashes, short and plain.
