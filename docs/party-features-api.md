# Party features API

Server contract for the host-controlled party toggles and the features behind them. Socket events go through the usual
permission rules (`src/server/services/permissions.js`); a refused action shows up as a `toast` event
(`{ type: "error" | "info", message }`) on the sender's socket only.

## Settings

Stored on the server in `party_settings`; hosts change them, everyone reads them.

| Key | Type | Default | Meaning |
| --- | --- | --- | --- |
| `fairQueue` | boolean | `false` | Guests' "Add to queue" round-robins by adder |
| `voteSkip` | boolean | `true` | Guests vote to skip the current song |
| `voteSkipPercent` | integer 10-100, step 5 | `50` | Share of online named users that must vote |
| `voteSkipMin` | integer 1-20 | `2` | Fewest votes that can ever skip |
| `lyrics` | boolean | `false` | Lyrics endpoint answers and lyrics are prefetched |
| `autoplaySimilar` | boolean | `false` | When the queue runs out, queue a related song |
| `normalizeVolume` | boolean | `true` | Send a loudness `gainDb` to the speaker (needs ffmpeg on the server) |
| `blockDuplicates` | boolean | `true` | Guests can't queue a song that is already coming up |
| `showJoinUrl` | boolean | `false` | Show the join link as text under the QR on the TV |

- `GET /api/settings` (public): `{ settings: { ...all keys }, capabilities: { loudness: boolean } }`.
  `capabilities.loudness` is false when ffmpeg wasn't found, in which case `normalizeVolume` has no effect.
- `init` (after login) also carries `settings` and `capabilities`.
- Socket `settings:update { key, value }` (host only). Unknown keys, wrong types, out-of-range or off-step numbers are
  refused with an error toast and nothing changes.
- Server broadcasts `settings:changed { settings }` after every change, and sends it to a socket when it connects or sends
  `getupdate` (the TV never sends `init`, so it learns the settings that way).

## Fair queue

When `fairQueue` is on, a guest's `queue` and `queueMultiple` (and `playlist:queue`, `queueUrl`) insert round-robin by
adder. Each upcoming song counts as its adder's nth song; a new song goes after the last upcoming song whose round is not
later than its own. The current song and the one after it never move, and each person's own order is kept.

Hosts' adds, `playNext`, `playNextMultiple` (by anyone), `reorder`, drags and `moveNext` bypass it. The queue broadcast is the
usual `queue:state`.

## Vote to skip

- `skip:vote` (member), optional payload `{ queueId }` (ignored if it isn't the current song): toggles your vote.
  Toast `Vote to skip is off` when the setting is off.
- Broadcast `skip:votes { queueId, votes: [userId], needed }`: sent on every change, on song change (empty `votes`), when
  people come and go, when settings change, and to a socket when it connects or sends `getupdate`.
- `needed = max(voteSkipMin, ceil(online * voteSkipPercent / 100))`, where `online` is the number of online identified
  users. At exactly 50% it is a strict majority instead: `floor(online / 2) + 1`. With the defaults: 1 online needs 2 (so a lone
  guest can't vote-skip), 2 needs 2, 3 needs 2, 4 needs 3, 5 needs 3.
- Votes from people who go offline are dropped. `needed` is recomputed live; when the votes meet it (a vote, someone leaving,
  or a setting change) the song skips through the normal `next` path. Votes reset when the current queueId changes.
  Hosts keep using `nextTrack`, which is unchanged.

## Lyrics

- `GET /api/lyrics?queueId=<id>` or `?artist=&title=&album=&duration=` (seconds). Always `200`:
  `{ synced: [{ timeMs, line }] | null, plain: string | null, source: "lrclib", enabled: boolean }`.
  With `lyrics` off it returns nulls and `enabled: false`. `404` for an unknown queueId or missing title, `502` if LRCLIB
  can't be reached.
- `synced` is sorted by time. A `line` can be an empty string (an instrumental gap): show nothing.
- Source is LRCLIB (`/api/get`, then `/api/search` scored by duration within 3 s, synced preferred). Hits are cached for 30
  days, misses for one day. The current and next song are prefetched when `lyrics` is on.

## Autoplay similar

When the current song ends with nothing after it and `autoplaySimilar` is on, the server picks a song from YouTube Music's
up-next radio for the last played song, skipping anything played in the last 2 hours or already queued, and queues it with
`addedBy: null` and `autoplay: true` on the track. Queue items arrive in `queue:state` as before, so the client shows
"Macrobeat picked this" when `addedBy` is null and `autoplay` is true. If nothing is found it stops quietly.

## Normalize volume

- `speaker:load` now has `gainDb` (number, 0 when unknown, ffmpeg is missing or the setting is off): apply it on the
  speaker's GainNode as `10 ** (gainDb / 20)`. Range -12 to +6.
- Songs are measured once after they are cached, so the first play of a fresh song can carry `0`. When a measurement
  finishes for the loaded song, or `normalizeVolume` is toggled, the server sends `speaker:gain { queueId, gainDb }` to
  the active speaker; apply it if `queueId` is still playing.

## Duplicate guard

With `blockDuplicates` on, a guest's `queue`, `queueMultiple`, `playNext`, `playNextMultiple`, `playlist:queue` and
`queueUrl` skip a song (same `Type:ID`) that is already upcoming, meaning after the current song, so played songs and the
playing song don't count. The toast is `Already in the queue (added by X)` for one song (`X` is `Macrobeat` for autoplay
picks), or `Skipped N already in the queue` (type `info` when something else was added) for several. Hosts bypass it.

## Reactions

`react { emoji }` (member), emoji one of `🔥 ❤️ 😂 👏 🙌 🎉 💃 🤯`. Broadcast `reaction { emoji, userId, at }` (ms). Nothing is
stored. An unknown emoji gets an error toast. More than 6 per 10 s per user are dropped silently.

## Pasted links

`queueUrl { url }` (member), 3 per minute per user (`Slow down, you can paste 3 links a minute`).

| Link | Result |
| --- | --- |
| YouTube / YouTube Music playlist (`list=`, not an `RD`, `UU`, `LM`, `FL` or `WL` mix) | Up to 100 songs via yt-dlp `--flat-playlist`, queued through the normal path; toast `info` `Added N songs from <title>` |
| Spotify track | oEmbed title (and the page's artist and album) matched to a YouTube song, no Spotify account needed |
| Spotify playlist or album | toast `info` `Spotify playlists and albums can't be read here. Paste a YouTube playlist instead.` |
| Other Spotify links | error toast |
| Any other http(s) link (video, SoundCloud, Bandcamp, ...) | A `url` track, like the Search page's paste box |
| Anything else | error toast |

## Album search

- `GET /api/albums?service=<ytmusic|deezer|plex>&q=<query>&limit=<n>` (member, `x-macrobeat-user` header). `limit` defaults to 12, max 24.
  Returns `[{ id, title, artist, image, year, count, source }]` where `source` is the service name and `year` and `count`
  (tracks) can be `null`. An unknown service, an empty `q` or Plex when it is not set up returns `[]`. `502` if the source fails.
- `GET /api/albums/<service>/<id>` (member). Returns `{ id, title, artist, image, tracks }`, where `tracks` are normal search results
  in album order and every track's `album` is the album `title`. Track `source` stays the playable type (`deezer`, `youtube`, `plex`).
  `400` for a bad id (digits only for Deezer and Plex, `[A-Za-z0-9_-]{1,64}` for YT Music), `404` when the album is not found, `502` when the source fails.
- Searches are cached for 10 minutes and album details for an hour; failures are never cached.

## Events and endpoints at a glance

| Direction | Name | Access |
| --- | --- | --- |
| client to server | `settings:update { key, value }` | host |
| client to server | `skip:vote { queueId? }`, `react { emoji }`, `queueUrl { url }` | member |
| server to clients | `settings:changed { settings }`, `skip:votes { queueId, votes, needed }`, `reaction { emoji, userId, at }` | |
| server to speaker | `speaker:load` (+ `gainDb`), `speaker:gain { queueId, gainDb }` | |
| REST | `GET /api/settings`, `GET /api/lyrics` | public |
| REST | `GET /api/albums`, `GET /api/albums/<service>/<id>` | member |

Server config: `FFMPEG_PATH` (optional, otherwise `ffmpeg` on PATH; without ffmpeg loudness is off).
