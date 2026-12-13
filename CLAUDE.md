# Working on Macrobeat

Macrobeat is a LAN party jukebox: phones queue songs, a speaker device (a browser at `/speaker` or the Android TV app at `/tv`) plays them. Node 22 + Express + Socket.IO + SQLite on the server, React 19 + Vite on the client. Read the [README](README.md) for features and setup.

The owner is Kev. He throws real parties with this, often with the server running while you work. The rules below exist because of that.

## Never break the live party

- **Kev's live server is his.** It runs with `pnpm start` from the repo root on port 5000 and uses the real `data/` folder (friends' names, chat, history, cookies). Don't connect to it, don't start, stop or restart it, and don't touch `data/` unless Kev asks. When he asks you to restart it, run `pnpm build` first, then restart it, and tell him what came back up.
- **`pnpm build` rewrites `dist/`, which the live server serves.** For testing, build to a scratch folder instead: `pnpm exec vite build --outDir <scratch>/dist --emptyOutDir`.
- **Test on your own port with your own data:** `PORT=5091 DATA_DIR=<scratch>/data DIST_DIR=<scratch>/dist node server.js`. The first person to identify on a fresh data dir becomes host. Never identify a test user on the real server for the same reason. The [test-server skill](.claude/skills/macrobeat-test-server/SKILL.md) has the full recipe, including faking guests over sockets.
- **Secrets:** never print, log, commit or upload `.env` values (`HOST_SECRET`, `PLEX_TOKEN`, paths), the YouTube cookies file, or anything in `data/tls` (certificate keys). The host link the server prints is private too.
- **Tell Kev what his server needs after a change:** a phone refresh after `pnpm build` for client-only changes, or a restart for server changes.

## Layout

- `server.js` is the entry: HTTP routes, the socket handlers, playback wiring.
- `src/server/{models,routes,services,utilities}` with `index.js` barrels. Party logic lives in `services/` as small modules with tests beside them (`queue-engine.js`, `queue-intake.js`, `permissions.js`, `presence-grace.js`, ...).
- `src/client/` keeps feature folders (`Components/`, `NowPlaying/`, `Search/`, `Speaker/`, `Party/`, `Playlists/`, `View Models/`, ...). `app.js` holds the app state and the context everything reads.
- `docs/` has API contracts, `scripts/` has e2e scripts, `android-tv/` is the TV shell.

## How things fit together

- **Socket events go through `on()` in `server.js`.** It resolves the user, checks `src/server/services/permissions.js` (every event needs a rule there, plus a line in `permissions.test.js`), acks, and dedupes retried actions.
- **The client's socket `emit` is wrapped by the outbox** (`src/client/outbox.js`): actions retry with jitter through reconnects. Just call `socket.emit(event, data)`.
- **Party settings** are declared once in `src/server/services/settings.js` (`SCHEMA`), mirrored in `DEFAULT_SETTINGS` in `src/client/Party/partyTools.js`, and shown in `src/client/Settings/PartySettings.js`. New party features should be host toggles, off by default unless Kev says otherwise.
- **Presence:** someone whose phone sleeps is still at the party for 15 minutes (`presence-grace.js`). Anything that counts people, vote skip included, uses `onlineIds`, which includes that window. Never count only live sockets.
- **Network name and install:** `services/mdns.js` advertises `_macrobeat._tcp` for the TV app and answers for `MDNS_HOST` (`macrobeat.local`). The join URL and QR stay on the IP. The install card and Settings row live in `src/client/Install/` (`beforeinstallprompt` is captured at import time), and only work from a secure origin or a phone with Chrome's insecure-origin flag.
- **Search providers** live in `src/server/services/*-service.js` and are fanned out in `src/server/routes/search-routes.js`. Everything plays through yt-dlp; Deezer songs, and old saved Spotify songs, are matched to YouTube for playback. Plex (`plex-service.js`, only when `PLEX_URL` and `PLEX_TOKEN` are set) streams the original file from the user's own server, with the token kept server-side; art goes through `/api/plex/art`.

## Code style

Follow the [code-style skill](.claude/skills/macrobeat-code-style/SKILL.md). The short version:

- Keep the structure and style already there: 2-space indent, arrow functions, small modules, class components where a file already uses them, one CSS file per feature folder using the variables in `src/client/theme.css`, `motion/react` for animation, `react-icons/io5` for icons. No sweeping reformats.
- Comments are rare and one line, and only explain a non-obvious why.
- **Never use em dashes or en dashes**, anywhere: code, comments, UI copy, commits, PRs, docs. Use a comma, colon, parentheses or two sentences.
- UI copy is short, casual and friendly.
- Pure logic goes in small modules with a colocated `*.test.js` (vitest).

## Checking your work

- `pnpm test` (vitest, in-memory database) and `pnpm lint` must pass.
- For anything visible, check it in a browser at phone size (375x812) against your own test server, and the TV at 1920x1080 on `/tv`. Say plainly what you could and couldn't verify. Real-phone behaviour (touch gestures, notifications, background reconnects) usually can't be checked from a desktop browser.

## Git

- Branch `master` is Macrobeat 2. Branch `legacy` is the original 2019 app, frozen for reference: don't change it.
- Commit only paths you reviewed: `git add -- <paths> && git commit -- <paths>`, never a bare `git commit -a`. Several agents may share the working tree.
- Commit messages: one plain sentence or two about what changed for the people using the app.
- PRs: a short lowercase title and up to three casual, non-technical sentences. No checklists or test-plan sections.

## Working style Kev likes

- For big pieces of work, plan, then hand the coding to parallel subagents on disjoint files, and review each diff yourself before committing.
- Ask before anything outward-facing or hard to undo (pushing to someone else's repo, deleting branches or data, publishing).
- Keep answers to him short and plain: what changed, what he needs to do, what's left.
