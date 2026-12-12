---
name: macrobeat-test-server
description: Run an isolated Macrobeat server with its own build and data to test a change, fake a party of guests over sockets, and check it in a browser, without touching Kev's live server on port 5000. Use before verifying any server or client change in the running app.
---

# Testing Macrobeat next to a live party

Kev's real server runs on port 5000 from the repo root, serving `dist/` and using `data/`. Everything here stays away from those three things.

## 1. Build to scratch

```bash
pnpm exec vite build --outDir <scratch>/dist-test --emptyOutDir
```

Never `pnpm build` (it rewrites `dist/`, which the live server serves).

## 2. Start a server on your own port

```bash
rm -rf <scratch>/data-test        # fresh party: the first person to identify becomes host
PORT=5091 DATA_DIR=<scratch>/data-test DIST_DIR=<scratch>/dist-test node server.js
```

Run it in the background and stop it when you're done. Pick a port that isn't 5000 or 5173; parallel agents each take their own (5091, 5092, ...). The server reads `.env` itself (yt-dlp, ffmpeg, cookies); never print it.

## 3. Fake guests

A Node script with socket.io-client from the repo:

```js
import { io } from "file:///G:/repos/macrobeat/node_modules/socket.io-client/build/esm-debug/index.js";

const guest = (id, username, avatarPreset) => {
  const socket = io("http://localhost:5091", { auth: { id } });
  socket.on("connect", () => {
    socket.emit("init");
    socket.emit("identify", { username, avatarPreset });
  });
  return socket;
};
```

- Presets are in `src/server/utilities/avatar-presets.js` (for example `cat-frog-hat`).
- Actions take an optional third argument `{ actionId }` and an ack: `socket.emit("chat:send", { text }, { actionId: "a1" }, ack => ...)`. Read `server.js` for event names and payloads.
- Songs come from the app's own search: `GET /api/search/<query>?services=ytmusic&limit=5` (copy the headers `src/client/Search/Search.js` sends).
- Opening `/tv` in a browser registers it as the speaker, so songs actually play and durations are known.

## 4. Look at it

- Phone: 375x812 (or 390x844 at 3x for screenshots). TV: 1920x1080 on `/tv`.
- New browser profiles go through the profile screen first; type a name and submit.
- The desktop app's browser pane throttles animation while it's hidden, so motion-driven drags and fades can look frozen. That's the pane, not the app. For screenshots or animation checks, drive the installed Chrome with `playwright-core` (`executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe"`) from a scratch folder.
- Synthetic touch: dispatch `PointerEvent`s with `pointerType: "touch"` and `TouchEvent`s built from `new Touch({...})`. Long-press is pointerdown, wait about 600ms, pointerup.

## 5. Clean up and report

Stop your server, reset any viewport emulation, and say what you verified, how, and what you couldn't (real phones, notifications, background behaviour).
