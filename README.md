# Macrobeat

A LAN party jukebox. Guests join from their phones by scanning a QR code, search YouTube Music, Deezer, YouTube and SoundCloud, and everyone queues songs into one shared queue. The audio plays on a speaker device: any browser open at `/speaker`, or the Android TV app, which also shows a party screen at `/tv`.

![Macrobeat on a phone](docs/screenshots/hero.png)

![The TV party screen](docs/screenshots/tv.png)

> Looking for the original 2019 version? It lives on the [`legacy`](https://github.com/evanBurg/macrobeat/tree/legacy) branch, kept as it was so the old build can always be checked out. This branch (`master`) is Macrobeat 2.

## Features

* **Host role.** The first person to join is a host. A secret host link lets someone else take over. Hosts can manage people (promote, demote, remove).
* **Party settings.** Hosts toggle these any time:
  * Fair queue (guests' songs take turns)
  * Limit Play Next (guests get a few Play Nexts per stretch of time)
  * Vote to skip (adjustable percentage and minimum votes)
  * Lyrics (synced, from LRCLIB)
  * Similar songs (autoplay a related track when the queue runs out)
  * Even out volume (needs ffmpeg)
  * Block duplicates
  * Show join link (on the TV)
* **Search one platform at a time.** YouTube Music by default, with sorting, recent searches and cached results. Albums show above songs on YT Music, Deezer and Plex; tap one to see its tracks. Long-press any song to select several and queue, play next, shuffle in, or add them to a playlist at once.
* **Find similar.** From any song's menu, see songs like it as a normal search.
* **Social.** Statuses with drawings, one chat room with whispers and doodles, pokes, and emoji and sticker reactions that float up the TV.
* **Playlists.** Shared playlists, plus daily playlists. Export any playlist to YouTube, or copy it as a song list for other apps.
* **Media controls.** Now playing shows in the phone's notification and lock screen (and desktop media controls), with play, pause and, for hosts, skip and seek. Each person can turn it off.
* **Made for a real party.** Phones that sleep stay in Who's here for 15 minutes, actions taken while reconnecting are retried instead of lost, and the queue survives a server restart.
* **History.** What played, when and who added it.
* **Self-filling library.** Everything played is kept and enriched with artwork and metadata, ready to browse and search.
* **Paste a link.** YouTube playlists (up to 100 songs), YouTube, SoundCloud and Bandcamp links, and Spotify song links (played from YouTube, no Spotify account needed).
* **Avatars.** Pick a preset avatar or draw your own.

## Requirements

* Node 22 or newer and [pnpm](https://pnpm.io/installation)
* [yt-dlp](https://github.com/yt-dlp/yt-dlp), found via `YTDLP_PATH`, then your PATH. If neither has it, the server downloads it to `data/bin` and keeps it updated. A copy you can write to (for example in `~/.local/bin`) is kept updated too; a system package is left alone.
* Optional: [ffmpeg](https://ffmpeg.org/) for "Even out volume" (`FFMPEG_PATH`, or on PATH). Without it that toggle does nothing.

On Windows: `winget install yt-dlp.yt-dlp` and `winget install Gyan.FFmpeg`.

No MongoDB and no mpv. Everything is stored in a local SQLite file at `data/macrobeat.db`.

## Install and run

```
pnpm install
cp .env.example .env    # optional, the defaults are fine
pnpm build
pnpm start
```

The console prints the join URL (the address guests open) and the private host link. Then open `/speaker` on the device that should play music and click "Start speaker", or launch the [Android TV app](android-tv/README.md). Audio only plays while a speaker is connected.

For development run `pnpm dev`, which runs the server and the Vite dev server together. Vite serves the app on 5173 and proxies to the server, so set `PUBLIC_PORT=5173` in `.env` to make the join URL and QR code point at it.

## Configuration

Set these in `.env` (see [.env.example](.env.example)).

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `5000` | Port the server listens on |
| `QUERY_LIMIT` | `15` | Default results per search when the caller doesn't ask (the app asks for 30) |
| `YTDLP_PATH` | (auto) | Path to yt-dlp; otherwise PATH, then `data/bin` |
| `YTDLP_COOKIES` | empty | A cookies.txt from a signed-in YouTube session, for when YouTube asks to confirm you're not a bot (or your age) |
| `YTDLP_COOKIES_FROM_BROWSER` | empty | Read those cookies from a browser instead, for example `firefox` |
| `FFMPEG_PATH` | (PATH) | Path to ffmpeg, for "Even out volume" |
| `AUDIO_CACHE_MB` | `2048` | Max size of the downloaded audio cache |
| `PUBLIC_URL` | (auto LAN IP) | Full address shown in the QR code, overrides detection |
| `LAN_ADDRESS` | (auto) | Which address the QR code uses when the machine has several; ignored while it doesn't have that one |
| `PUBLIC_PORT` | `PORT` | Port guests reach the app on (5173 in dev) |
| `PARTY_NAME` | `Macrobeat` | Party name shown in the app and advertised over mDNS |
| `HOST_SECRET` | generated | Secret for the host link; empty generates one into `data/host-secret.txt` |
| `MDNS` | `on` | `off` stops all mDNS: the `_macrobeat._tcp` advert for the Android TV app and the friendly name |
| `MDNS_HOST` | `macrobeat` | Friendly name the network resolves to this machine (`macrobeat.local`); `.local` is added for you |
| `AUTO_SPEAKER_TV` | `on` | A TV takes over from a browser speaker; `off` is first come, first served |
| `DATA_DIR` | `./data` | Where the database, cache, host secret and yt-dlp live |
| `DB_FILE` | `<DATA_DIR>/macrobeat.db` | SQLite file override (`:memory:` in tests) |
| `DIST_DIR` | `./dist` | Built client to serve; lets a test server use its own build without touching `dist/` |
| `HTTPS_DOMAIN` | empty | A domain you own that points at this machine, for real HTTPS (see below) |
| `HTTPS_PORT` | `443` | Port for HTTPS when `HTTPS_DOMAIN` is set |
| `PLEX_URL` | empty | Address of your Plex Media Server, for example `http://127.0.0.1:32400`. List several, comma separated (home and public), and whichever answers is used |
| `PLEX_TOKEN` | empty | Plex token; with `PLEX_URL` it turns on Plex search (see below) |
| `LOG_LEVEL` | `info` | How much the console shows: `debug`, `info`, `warn` or `error`. The log file always gets everything |
| `LOG_DIR` | `<DATA_DIR>/logs` | Where the daily log files go |

## Plex

Set `PLEX_URL` and `PLEX_TOKEN` and Plex shows up as a place to search, so people can queue songs from your own music library. Plex songs play the original file (no YouTube matching). MP3, AAC and FLAC play everywhere; Apple Lossless (ALAC) files usually won't play in Chrome. In Plex Web, open any item, choose Get Info, View XML, and copy the `X-Plex-Token` from that URL. The token stays on the server: phones only ever see the song info and artwork Macrobeat passes along.

## Nicer address and installing the app

The server also answers to `http://macrobeat.local:5000` (change the name with `MDNS_HOST`) and logs it at startup. It works on iPhones, Macs and Windows; Android's support for `.local` names is hit and miss, which is why the join QR code stays on the IP address. Set `PORT=80` (may need admin rights or `setcap`) and the address drops the port: `http://macrobeat.local`. The join link, QR code and TV app discovery all follow the port.

Phones only offer to install a web app from a secure address, and plain `http://` on the LAN isn't one. On Android, open `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, enable it, add the server address (for example `http://192.168.1.20:5000`), and relaunch Chrome. Macrobeat then shows an Install app row in Settings. Where the browser won't offer it (iPhone, no flag), Settings shows a short how-to for Add to Home Screen instead. Installed this way, Android still opens it in a Chrome tab rather than its own window; real HTTPS fixes that.

### Real HTTPS on your home network

If you own a domain, Macrobeat can serve a proper Let's Encrypt certificate on it while staying LAN only:

1. In your DNS, add an A record like `party.example.com` pointing at this machine's LAN IP (on Cloudflare, set it to DNS only, not proxied). Outside your network that address leads nowhere. A DHCP reservation in your router keeps the IP from changing.
2. Set `HTTPS_DOMAIN=party.example.com` in `.env`.
3. Run `pnpm cert`. It prints a TXT record; add it in your DNS, press Enter, and the certificate is saved in `data/tls`. Delete the TXT record afterwards.
4. Restart the server. It serves `https://party.example.com` on port 443 next to the usual `http://` address, and only answers home network addresses. Allow port 443 in your firewall for private networks.

Certificates last about 90 days. Run `pnpm cert` again before then; the server logs a reminder in the last two weeks and picks up the new certificate without a restart. The join QR code stays on plain `http://` so guests never see a certificate warning.

## Host link

The server prints a secret host link at startup:

```
host link (keep private): http://192.168.1.20:5173/host/aB3dE5gH7jK9mN2p
```

Open it on a phone, after setting a name, and you're a host. The secret is saved in `data/host-secret.txt` so the link survives restarts; set `HOST_SECRET` (3 characters or more) to pick your own. Anyone with the link can become a host, so only share it with people you trust. It's convenience-level security for a LAN party, not real authentication.

## Logs

The console shows one short line per event, like `21:04:12 INFO  playback paused  by=Kev`. Everything, including debug detail (every request, yt-dlp downloads with timings, searches, cache hits), also goes to `data/logs/macrobeat-YYYY-MM-DD.log`, one file per day, kept for 7 days. Handy for figuring out what went wrong after a party: `grep -E "WARN|ERROR" data/logs/*.log`. Set `LOG_LEVEL=debug` to see it all live. Secrets, Plex tokens, cookies and the host link are masked everywhere except the startup host link line, which only goes to the console.

The database backs itself up once a day to `data/backups/macrobeat-YYYY-MM-DD.db`, keeping the last 7. To restore one, stop the server and copy it over `data/macrobeat.db` (delete `data/macrobeat.db-wal` and `data/macrobeat.db-shm` too).

## Android TV app

A thin native shell that finds the server over mDNS, then shows the `/tv` party screen full screen and plays the audio. It supports remote keys (play/pause, next, previous) and can be sideloaded over adb wireless pairing. Build and install steps are in [android-tv/README.md](android-tv/README.md).

## Development

```
pnpm test    # vitest, uses an in-memory database
pnpm lint    # eslint
```

CI runs lint, test and build on every push and pull request, plus an Android debug build.

Working on it with an AI coding agent? Start with [CLAUDE.md](CLAUDE.md). It covers the layout, the conventions, how to test safely next to a live party, and the code style this project wants. Step-by-step skills for agents live in [.claude/skills](.claude/skills).

End-to-end scripts talk to a running server: `node scripts/e2e-<name>.mjs <baseUrl>`. Run them against a **fresh** server with its own `DATA_DIR` (the first person to join becomes the host), for example `DATA_DIR=/tmp/mb-e2e PORT=5055 pnpm start`. Some need yt-dlp, network access or ffmpeg on the server; see the header of each script.

Layout:

* `server.js` startup, sockets and HTTP
* `src/server/{models,routes,services,utilities}` SQLite models, Express routes, party logic, helpers (tests sit next to the code)
* `src/client/<feature folders>` the React app (Home, Search, Speaker, Party, Settings, ...)
* `docs/` API contracts: [social and playlists](docs/social-and-playlists-api.md), [party features](docs/party-features-api.md)
* `scripts/` e2e scripts and `brand/` icon generator
* `android-tv/` the Android TV shell
* [Run it on a Raspberry Pi 3B](docs/raspberry-pi.md) as a wall-mounted party screen and server

## Credits

* App icon: Phosphor Icons (MIT), see [scripts/brand/LICENSE-phosphor.txt](scripts/brand/LICENSE-phosphor.txt)
* Avatars: Lorelei by Lisa Wischofsky and Notionists by Zoish (CC0 1.0, via [DiceBear](https://www.dicebear.com)); Croodles by Vijay Verma (CC BY 4.0)
* Emoji: [Blobmoji](https://github.com/C1710/blobmoji) by C1710, based on Google Noto Emoji (Apache-2.0)
* Synced lyrics: [LRCLIB](https://lrclib.net)
* Search and artwork: the Deezer and iTunes APIs
* Audio: [yt-dlp](https://github.com/yt-dlp/yt-dlp)

## Authors

* **Evan Burgess** - original version and Macrobeat 2: front end UI/UX and player logic - [evanBurg](https://github.com/evanBurg)

## License

This project is licensed under the MIT License, see the [LICENSE](LICENSE) file for details.
