// End-to-end check that the queue survives a server restart:
//   DATA_DIR=<scratch dir> node scripts/e2e-persist.mjs
// Starts the server on port 5199, queues 3 songs, plays one briefly, stops the server and starts it again.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { io } from "socket.io-client";

const PORT = 5199;
const base = `http://localhost:${PORT}`;
const dataDir = process.env.DATA_DIR || path.join(os.tmpdir(), `macrobeat-persist-e2e`);
fs.rmSync(dataDir, { recursive: true, force: true });

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const fail = message => {
  console.log(`FAIL: ${message}`);
  process.exit(1);
};
const timeout = setTimeout(() => fail(`timed out`), 240000);

const start = () => {
  const child = spawn(process.execPath, [`--disable-warning=ExperimentalWarning`, `server.js`], {
    env: { ...process.env, PORT: String(PORT), MDNS: `off`, HOST_SECRET: ``, DATA_DIR: dataDir },
    stdio: [`ignore`, `inherit`, `inherit`]
  });
  child.exited = new Promise(resolve => child.once(`exit`, (code, signal) => resolve({ code, signal })));
  return child;
};

const waitUp = async () => {
  for (let i = 0; i < 60; i++) {
    try {
      await fetch(`${base}/api/party`);
      return;
    } catch {
      await wait(500);
    }
  }
  fail(`server never came up`);
};

const connect = () => {
  const socket = io(base, { transports: [`websocket`] });
  const state = { socket, queue: null, playback: null };
  socket.on(`queue:state`, q => (state.queue = q));
  socket.on(`playback`, p => (state.playback = p));
  return state;
};

const until = async (what, check) => {
  for (let i = 0; i < 200; i++) {
    const value = check();
    if (value) return value;
    await wait(100);
  }
  fail(`waiting for ${what}`);
};

// ---- first run ----
let child = start();
await waitUp();

const search = await (await fetch(`${base}/api/search/${encodeURIComponent(`short test tone`)}?services=${encodeURIComponent(`["youtube"]`)}`)).json();
const songs = search.filter(s => s.lengthS > 0 && s.lengthS < 600).slice(0, 3);
if (songs.length < 3) fail(`search returned ${songs.length} usable songs`);

const guest = connect();
const speaker = io(base, { transports: [`websocket`] });
speaker.on(`connect`, () => speaker.emit(`speaker:register`, { name: `e2e` }));
let loaded = null;
speaker.on(`speaker:load`, msg => (loaded = msg));

await until(`guest connection`, () => guest.socket.connected);
guest.socket.emit(`identify`, { id: `e2e-persist`, username: `e2e-persist` });
await until(`identify`, () => guest.queue);
await wait(300);
songs.forEach(song =>
  guest.socket.emit(`queue`, { ID: song.id, Type: `youtube`, Name: song.title, Artist: song.artist, Album: `Unknown`, Image: song.image, Length: song.lengthS })
);
await until(`3 queued songs`, () => guest.queue?.queue.length === 3);
await until(`speaker:load`, () => loaded);
speaker.emit(`speaker:position`, { positionMs: 4000, durationMs: songs[0].lengthS * 1000, queueId: loaded.queueId });
await until(`playing at 4s`, () => guest.playback?.status === `playing` && guest.playback.positionMs >= 4000);
guest.socket.emit(`playpause`);
await until(`paused`, () => guest.playback?.status === `paused`);

const before = { ids: guest.queue.queue.map(s => s.queueId), current: guest.queue.currentSong, position: guest.playback.positionMs };
console.log(`before restart:`, before);

// A hard kill (Windows) only leaves the last debounced write, so give it time to land
await wait(2500);
child.kill(`SIGTERM`);
const exit = await Promise.race([child.exited, wait(5000).then(() => null)]);
if (!exit) {
  child.kill(`SIGKILL`);
  await child.exited;
}
console.log(`server stopped:`, exit ?? `killed`);
[guest.socket, speaker].forEach(s => s.close());

// ---- second run ----
child = start();
await waitUp();
const after = connect();
await until(`queue:state`, () => after.queue && after.playback);

const ids = after.queue.queue.map(s => s.queueId);
console.log(`after restart:`, { ids, current: after.queue.currentSong, status: after.playback.status, position: after.playback.positionMs });
if (JSON.stringify(ids) !== JSON.stringify(before.ids)) fail(`queueIds differ`);
if (after.queue.currentSong !== before.current) fail(`current song differs`);
if (after.playback.status !== `paused`) fail(`expected paused, got ${after.playback.status}`);
if (Math.abs(after.playback.positionMs - before.position) > 1500) fail(`position ${after.playback.positionMs} vs ${before.position}`);

after.socket.close();
child.kill(`SIGKILL`);
await child.exited;
clearTimeout(timeout);
console.log(`PASS`);
