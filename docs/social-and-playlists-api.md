# Social and playlists API

Server contract for statuses, chat (one room with whispers), pokes and playlists. Socket events go through the usual
permission rules (`src/server/services/permissions.js`); a failed check or validation shows up as a `toast` event
(`{ type: "error", message }`) on the sender's socket only.

Conventions:

- Times are ms since epoch. `userId` is the same id as `User.id` in presence.
- REST endpoints marked **member** need the `x-macrobeat-user: <your id>` header (same trust as `/api/users`) and a named,
  unbanned user, otherwise `403`.
- Avatars: `/api/user/:id/avatar?v=<avatarVersion>`.

## Drawing format

Used by statuses and chat.

```json
{ "w": 256, "h": 192, "strokes": [{ "c": 3, "s": 2, "p": [10, 10, 12, 14, 30, 20] }] }
```

- `w` is exactly 256 and `h` is 192 (128 is still accepted, from the old 2:1 pad).
- `c` is a palette index, integer 0-7. The palette lives in the client.
- `s` is the brush size: 1, 2 or 4.
- `p` is a flat list `[x0, y0, x1, y1, ...]` of integers, `0..256` for x and `0..h` for y (inclusive). At least one
  point; a single point is a dot.
- At most 200 strokes, 2,000 points across all strokes, and 24 KB of JSON. An empty `strokes` list is invalid.
- Send `drawing` as `null` or leave it out for "no drawing". An invalid drawing is rejected with a toast.

## Statuses

One per user. Text is trimmed, whitespace runs collapse to one space and control characters are removed, then it must be
at most 40 characters. A status may be text, a drawing, or both (at least one). It expires 12 hours after it was set.

A status object: `{ text: string ("" when none), drawing: Drawing|null, updatedAt, expiresAt }`.

Socket events (client to server):

| Event | Payload | Access |
| --- | --- | --- |
| `status:set` | `{ text?, drawing? }` | member. 10 sets per 10 minutes per user |
| `status:clear` | `{ userId? }` | member. Without `userId` clears your own. Clearing someone else's needs a host |

Server to client, to everyone:

- `status:changed { userId, status }`. `status` is a status object, or `null` when cleared, expired or the user was kicked.
  Expiry is swept about once a minute, so also hide a status client-side once `expiresAt` has passed.

REST:

- `GET /api/statuses` returns `[{ userId, text, drawing, updatedAt, expiresAt }]` for active statuses (newest first;
  banned users are left out). No header needed.

## Chat

There is one room for everyone. A **whisper** is a message with `to` set: only the sender and that person ever receive or
fetch it. Hosts cannot see other people's whispers.

Message: `{ id, from, to: null | userId, text, drawing: Drawing|null, createdAt }`. `text` is `""` when absent. `createdAt`
is unique per message and increasing, so it doubles as a paging cursor and a read mark.

Text rules: up to 500 characters after cleanup (control characters removed, runs of spaces collapsed, single line breaks
kept, three or more line breaks become two, trimmed). At least one of text or drawing is required.

Socket events (client to server):

| Event | Payload | Access |
| --- | --- | --- |
| `chat:send` | `{ to?, text?, drawing? }` | member. `to` (optional) must be an existing, non-banned user other than you. 8 messages per 10 s per user |
| `chat:delete` | `{ id }` | member. The author may delete any of their own messages, whispers included. Hosts may delete room messages, never whispers |
| `chat:read` | `{ upTo }` | member. Marks everything in your timeline up to `upTo` (a `createdAt`) as read. Never moves backwards |

Server to client:

- `chat:message <Message>`. Room messages go to everyone, whispers only to the sender's and recipient's sockets (the
  sender gets their own message back this way too, so render from this event).
- `chat:deleted { id }`. Same audience as the message it removes.

REST (**member**):

- `GET /api/chat/room?before=<ms>&limit=50` returns `{ items: Message[], nextBefore: number|null, users: [{ id, name, avatarVersion }] }` (`users` names everyone
  in the page, including people who have since left). The timeline is the
  room messages plus the whispers you sent or received, interleaved by time. `items` are oldest first within the page,
  taken from the newest messages older than `before`. To load older history, pass `nextBefore` as `before`; `null` means
  you reached the start. `limit` defaults to 50, max 100.
- `GET /api/chat/unread` returns `{ unread: number }`: messages from other people in your timeline (room messages and
  whispers to you) newer than your `chat:read` mark. Refetch after `chat:message` / `chat:read` as needed, or count
  locally.

History is kept for 30 days (everything older, whispers included, is pruned on startup and daily).

## Pokes

| Event | Payload | Access |
| --- | --- | --- |
| `poke` | `{ userId }` | member. Target must exist, not be banned, and not be you. 1 per sender-target pair per 30 s, and 20 per sender per hour |

Server to client, to the target's sockets only: `poked { from: userId }`. Nothing is stored; the sender gets a toast if
a limit is hit.

## Playlists

Playlists are shared: everyone sees all of them. Any member can create one and add songs. Only the creator or a host can
rename, remove songs, reorder or delete (the others get a toast).

Tracks are the usual shape `{ ID, Type, Name, Artist, Album, Image, ArtistImage, Length }` and are cleaned like queued
songs (unplayable types are dropped). Songs already in a playlist are skipped when adding. Limits: name 1-60 characters
(whitespace collapsed), at most 500 songs per playlist and 200 per `playlist:addTracks`.

Playlist summary:

```
{ id, name, createdBy: { id, name, avatarVersion } | null, createdAt, updatedAt,
  savedFromDay: "YYYY-MM-DD" | null, trackCount, covers: string[] }
```

`covers` holds the images of the first 4 songs (songs without an image are skipped, so it may be shorter).

Socket events (client to server), all member access with ownership checked inside where noted:

| Event | Payload | Notes |
| --- | --- | --- |
| `playlist:create` | `{ name, tracks? }` | Replies to the sender with `playlist:created { id, name }` |
| `playlist:rename` | `{ id, name }` | creator or host |
| `playlist:delete` | `{ id }` | creator or host |
| `playlist:addTracks` | `{ id, tracks }` | anyone. Sender gets an info toast "Added N to name" |
| `playlist:removeTrack` | `{ id, position }` | creator or host. Later positions shift down by one |
| `playlist:reorder` | `{ id, order }` | creator or host. `order` lists every current position exactly once in the new order: the new track at index `i` is the old track at `order[i]` |
| `playlist:queue` | `{ id, shuffle? }` | Queues every song for the sender (`addedBy` is the sender), optionally shuffled. Info toast on success; an error toast if the playlist is empty |
| `playlist:saveDay` | `{ day, name? }` | Creates a real playlist from a daily playlist. Default name is like `Wed, Dec 9 2026`. Replies with `playlist:created { id, name }`. Refused if that day is already saved, had no qualified plays, or is older than 30 days |

Server to client, to everyone: `playlists:changed` (no payload, at most once per second). Refetch the list and any open
playlist.

REST (no header needed):

- `GET /api/playlists` returns `PlaylistSummary[]`, most recently updated first.
- `GET /api/playlists/:id` returns the summary plus `tracks: [{ ...track, position, addedBy: userId|null, addedAt }]` in
  order. `404` if it doesn't exist.

### Daily playlists

Derived from play history on demand and never stored. A play qualifies when it completed or played for 30 s or more.
Days are the server's local calendar days, the last 30 (today included). Unsaved days simply drop out after 30 days;
saving one with `playlist:saveDay` copies it into a normal playlist (`savedFromDay` set). If that playlist is later
deleted, the day shows as unsaved again while it is still within 30 days.

- `GET /api/playlists/daily` returns `[{ day: "YYYY-MM-DD", label: "Wed, Dec 9", trackCount, covers, saved }]`, newest
  day first, only days with at least one qualified play. `trackCount` counts distinct songs.
- `GET /api/playlists/daily/:day` returns `{ day, label, saved, tracks }` with de-duplicated tracks in play order (first
  play wins). `404` for a malformed day or one outside the last 30 days.
