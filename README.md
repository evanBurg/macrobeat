# Macrobeat

Macrobeat is an all in one cloud streaming interface for YouTube, Soundcloud, Bandcamp, Spotify and more to come soon.
It allows users to search all services inside the interface and add to a global playing queue and the music will play out of whichever device has the speaker page open
It requires minimal setup and has a great interface.

## Getting Started

These instructions will get you a copy of the project up and running on your local machine.


### Prerequisites

You must have NodeJS 22 or newer and pnpm installed for this project to function.

NodeJS is offered on their [site](https://nodejs.org/en/download/), and pnpm can be installed with `npm install -g pnpm` (see [pnpm.io](https://pnpm.io/installation))

Macrobeat uses [yt-dlp](https://github.com/yt-dlp/yt-dlp) to fetch audio. It is found automatically: first the `YTDLP_PATH` env variable, then your PATH, and if neither has it the server downloads the standalone binary into `data/bin` on first run (and keeps that copy updated).
If you'd rather install it yourself, Windows users can run `winget install yt-dlp.yt-dlp`.

No MPV and no MongoDB are needed anymore. Songs and the library are stored in a local SQLite file at `data/macrobeat.db`.

Test installation by issuing these commands:
```
node -v
pnpm -v
```
You should have no errors and see both versions

### Installing

1. Clone the repo
2. Run `pnpm install` to install the node packages
3. Copy `.env.example` to `.env` (the defaults are fine)
4. Run `pnpm build`
5. Run `pnpm start` (or `pnpm dev` while developing, which runs the server and the Vite dev server together)
6. On the device that should play the music (the PC, or a TV browser), open `/speaker` on the server and click "Start speaker". Audio only plays while a speaker page is open.

Out of the box, Macrobeat supports YouTube, Soundcloud and Bandcamp with no configuration.
Spotify search can be enabled by creating an app at https://developer.spotify.com/dashboard/ and setting the `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` env variables to its Client ID and Client Secret. Nothing else is needed: no redirect URI and no user login.
Spotify is only used for search and artwork. When a Spotify song is queued, Macrobeat finds the matching YouTube video (cached after the first time) and plays that audio, while still showing Spotify's title and art. Results and lookups are cached and rate limited, so a busy party won't get you blocked by Spotify.

You should now see a print in the terminal saying it's listening on a specific port.
If you point any browsers on your local network to the server's IP and port you should be asked for a display name and icon.

### Host link

The first person to join becomes the host. If someone else needs the keys (say you're on the couch and the PC is across the room), the server prints a secret host link when it starts:

```
host link (keep private): http://192.168.1.20:5173/host/aB3dE5gH7jK9mN2p
```

Open it on a phone, after setting a name, and you're a host. The secret is saved in `data/host-secret.txt` so the link survives restarts. To pick your own, set `HOST_SECRET` in `.env` (3 characters or more). Anyone with the link can become a host, so only share it with people you trust. It's convenience-level security for a LAN party, not real authentication.

### Party toggles

Hosts switch these on and off at any time (stored on the server). Details for developers are in [docs/party-features-api.md](docs/party-features-api.md).

* **Fair queue** (off): guests' songs take turns instead of piling up behind one person.
* **Vote to skip** (on): guests vote, and the song skips when enough of the people online agree (50% and at least 2 by default, both adjustable).
* **Lyrics** (off): synced lyrics from LRCLIB for the TV and Now Playing.
* **Autoplay similar** (off): when the queue runs out, a related song from YouTube Music is added.
* **Even out volume** (on): measures each song's loudness with ffmpeg and evens it out on the speaker. Needs ffmpeg on PATH or `FFMPEG_PATH`.
* **Block duplicates** (on): a song that is already coming up can't be queued twice by guests.

Emoji reactions are always on, and guests can paste a YouTube playlist link (up to 100 songs), a YouTube, SoundCloud or Bandcamp link, or a Spotify song link to queue it.


## Built With

* React - Front end framework
* NodeJS & Express - Back end framework
* MPV - Audio playback from the command line
* YoutubeDL - Expose streams for the audio playback


## Credits

* App icon: Phosphor Icons (MIT), see [scripts/brand/LICENSE-phosphor.txt](scripts/brand/LICENSE-phosphor.txt)


## Authors

* **Evan Burgess** - *Front End UI/UX and Player Logic* - [evanBurg](https://github.com/evanBurg)


## License

This project is licensed under the MIT License - see the [LICENSE.md](LICENSE.md) file for details


## Acknowledgments

* Hat tip to anyone whose code was used
* Inspiration
* etc
