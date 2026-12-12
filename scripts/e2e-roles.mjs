// Roles, kick/ban, speaker standby and profile checks against a running server:
//   node scripts/e2e-roles.mjs [baseUrl] [query]
// Needs a FRESH data directory (the first person to identify becomes the host) and network for the search.
// DATA_DIR must point at the server's data directory too: the host claim scenario reads host-secret.txt from it.
import fs from "node:fs";
import path from "node:path";
import { io } from "socket.io-client";

const base = process.argv[2] || "http://localhost:5088";
const query = process.argv[3] || "short test tone";

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const once = (socket, event, ms = 20000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
    socket.once(event, data => {
      clearTimeout(timer);
      resolve(data);
    });
  });
const check = (ok, message) => {
  if (!ok) throw new Error(`FAIL: ${message}`);
  console.log(`ok   ${message}`);
};
const getJson = async (path, user) => {
  const res = await fetch(base + path, { headers: user ? { "x-macrobeat-user": user } : {} });
  return { status: res.status, body: res.status === 200 ? await res.json() : null };
};

const runId = Date.now().toString(36);
const ids = { one: `roles-one-${runId}`, two: `roles-two-${runId}`, ghost: `roles-ghost-${runId}` };

const search = await (await fetch(`${base}/api/search/${encodeURIComponent(query)}?services=${encodeURIComponent(`["youtube"]`)}`)).json();
const song = search.filter(s => s.lengthS >= 20 && s.lengthS < 600)[0];
const track = { ID: song.id, Type: `youtube`, Name: song.title, Artist: song.artist, Album: `Unknown`, Image: song.image, Length: song.lengthS };

const one = io(base);
const two = io(base);
const ghost = io(base);
const speakerA = io(base);
const speakerB = io(base);
const sockets = [one, two, ghost, speakerA, speakerB];

// Whatever the server last broadcast, as seen by the second guest
const seen = { queue: null, playback: null, presence: null };
two.on(`queue:state`, state => (seen.queue = state));
two.on(`playback`, state => (seen.playback = state));
two.on(`presence`, state => (seen.presence = state));

const log = { A: [], B: [] };
const speak = (socket, name) => {
  socket.on(`speaker:load`, msg => {
    log[name].push([`load`, msg.queueId]);
    socket.emit(`speaker:position`, { positionMs: 1000, durationMs: song.lengthS * 1000, queueId: msg.queueId });
  });
  [`pause`, `seek`, `volume`, `resume`].forEach(kind => socket.on(`speaker:${kind}`, () => log[name].push([kind])));
};
speak(speakerA, `A`);
speak(speakerB, `B`);

// Sends an event and expects exactly the toast the server should answer with
const rejected = async (socket, event, payload, message) => {
  const toast = once(socket, `toast`);
  socket.emit(event, payload);
  const got = await toast;
  check(got.type === `error` && got.message === message, `${event} -> toast "${got.message}"`);
};
const settle = () => wait(400);
const roleOf = id => seen.presence?.users.find(u => u.id === id)?.role;
const queueIds = () => seen.queue.queue.map(i => i.queueId);
const identify = async (socket, id, data) => {
  socket.emit(`init`, { id });
  await once(socket, `init`);
  socket.emit(`identify`, { id, ...data });
  return once(socket, `init`);
};

try {
  await Promise.all(sockets.map(s => once(s, `connect`, 5000).catch(() => {})));

  // ---- before anyone has a profile ----
  await rejected(ghost, `queue`, track, `Set up your profile first`);
  await rejected(ghost, `volume`, 10, `Set up your profile first`);
  ghost.emit(`init`, { id: ids.ghost });
  const fresh = await once(ghost, `init`);
  check(fresh.loggedIn === false && fresh.User === null, `unidentified init is not logged in`);

  // ---- identify: a name alone is enough, and every rejection explains itself ----
  await rejected(ghost, `identify`, { id: ids.ghost, username: `   ` }, `Pick a name`);
  await rejected(ghost, `identify`, { id: ids.ghost, username: `x`.repeat(41) }, `Names can be at most 40 characters`);
  await rejected(ghost, `identify`, { id: ids.ghost, username: `Ghost`, icon: `data:text/html;base64,PGI+` }, `Profile picture must be a PNG, JPEG, WebP or GIF under 2 MB`);
  await rejected(ghost, `identify`, { id: ids.ghost, username: `Ghost`, avatarPreset: `nope` }, `That avatar doesn't exist`);

  const manifest = (await getJson(`/api/avatars`)).body;
  check(manifest.avatars.length > 0 && manifest.credits.length > 0, `GET /api/avatars returns the manifest`);

  const first = await identify(one, ids.one, { username: `One ${runId}` });
  check(first.loggedIn && first.User.user === `One ${runId}`, `identify with only a username succeeds`);
  check(first.User.role === `host`, `the first person to identify is the host`);
  check(manifest.avatars.some(a => a.id === first.User.avatarPreset) && first.User.avatarVersion >= 1, `new user already has a random preset (${first.User.avatarPreset})`);
  check(Object.keys(first.User).sort().join() === `avatarPreset,avatarVersion,id,role,user`, `init User payload shape`);

  const second = await identify(two, ids.two, { username: `Two ${runId}`, avatarPreset: manifest.avatars[5].id });
  check(second.User.role === `user`, `the second person is a guest`);
  check(second.User.avatarPreset === manifest.avatars[5].id && second.User.avatarVersion > 1, `identify with avatarPreset sets it and bumps the version`);
  await settle();
  check(Object.keys(seen.presence.users[0]).sort().join() === `avatarPreset,avatarVersion,id,name,role`, `presence user payload shape`);
  check(roleOf(ids.one) === `host` && roleOf(ids.two) === `user`, `presence carries roles`);

  const avatar = await fetch(`${base}/api/user/${ids.two}/avatar?v=${second.User.avatarVersion}`, { redirect: `manual` });
  check(avatar.status === 302 && avatar.headers.get(`location`) === manifest.avatars[5].file, `avatar redirects to the preset file`);

  const people = await getJson(`/api/users`, ids.one);
  check(people.status === 200 && people.body.length === 2 && people.body.every(u => `online` in u && `lastSeen` in u), `GET /api/users works for the host`);
  check((await getJson(`/api/users`, ids.two)).status === 403, `GET /api/users is 403 for a guest`);
  check((await getJson(`/api/users`)).status === 403, `GET /api/users is 403 without a header`);

  // ---- speakers: first is active, the second stands by ----
  speakerA.emit(`speaker:register`, { name: `Speaker A` });
  await settle();
  speakerB.emit(`speaker:register`, { name: `Speaker B` });
  await settle();
  const listed = seen.playback.speakers.map(s => `${s.name}:${s.active}`).join();
  check(listed === `Speaker A:true,Speaker B:false`, `second speaker is standby (${listed})`);
  const bId = seen.playback.speakers.find(s => s.name === `Speaker B`).id;
  await rejected(two, `speaker:select`, { speakerId: bId }, `Only hosts can choose the speaker`);
  check(seen.playback.speakers.find(s => s.id === bId).active === false, `guest could not change the speaker`);

  // ---- a queue with the host's songs and one of the guest's ----
  one.emit(`queue`, track);
  one.emit(`queue`, track);
  one.emit(`queue`, track);
  two.emit(`queue`, { ...track, ID: `${track.ID}-guest` });
  while (!seen.queue || seen.queue.queue.length < 4) await wait(100);
  check(seen.queue.queue.map(i => i.addedBy).join() === [ids.one, ids.one, ids.one, ids.two].join(), `queue holds three host songs and one guest song`);
  while (seen.playback.status !== `playing`) await wait(200);
  const [h1, h2, h3, g1] = queueIds();
  const snapshot = () => JSON.stringify([seen.queue, seen.playback.volume]);

  // ---- guest cannot use host controls ----
  const before = snapshot();
  const loads = log.A.length;
  const events = log.A.length + log.B.length;
  await rejected(two, `nextTrack`, undefined, `Only hosts can skip tracks`);
  await rejected(two, `prevTrack`, undefined, `Only hosts can skip tracks`);
  await rejected(two, `scrub`, { positionMs: 5000 }, `Only hosts can seek`);
  await rejected(two, `volume`, 20, `Only hosts can change the volume`);
  await rejected(two, `repeat`, undefined, `Only hosts can change repeat`);
  await rejected(two, `shuffle`, undefined, `Only hosts can shuffle the queue`);
  await rejected(two, `jumpTo`, { queueId: h3 }, `Only hosts can jump to a song`);
  await rejected(two, `clearQueue`, undefined, `Only hosts can clear the queue`);
  await rejected(two, `kickuser`, { userId: ids.one }, `Only hosts can kick people`);
  await rejected(two, `user:setRole`, { userId: ids.two, role: `host` }, `Only hosts can change roles`);
  await rejected(two, `user:unban`, { userId: ids.one }, `Only hosts can unban people`);
  await settle();
  check(snapshot() === before, `nothing changed (queue, current song, repeat, volume)`);
  check(log.A.length + log.B.length === events && log.A.length === loads, `the speakers were not told to do anything`);
  check((await getJson(`/api/users`, ids.one)).body.every(u => !u.banned), `nobody was banned`);

  // ---- guest queue ownership ----
  await rejected(two, `removeFromQueue`, { queueId: h2 }, `Only hosts can remove songs others added`);
  await rejected(two, `reorder`, [h1, h3, h2, g1], `Only hosts can reorder songs others added`);
  await settle();
  check(queueIds().join() === [h1, h2, h3, g1].join(), `host songs are untouched`);
  two.emit(`reorder`, [g1, h1, h2, h3]);
  await settle();
  check(queueIds().indexOf(g1) < 3 && queueIds().filter(id => id !== g1).join() === [h1, h2, h3].join(), `a guest can move their own song and the host's order is kept (now at ${queueIds().indexOf(g1)})`);
  two.emit(`removeFromQueue`, { queueId: g1 });
  await settle();
  check(!queueIds().includes(g1) && queueIds().length === 3, `a guest can remove their own song`);

  // ---- claim the host role with the secret link ----
  const claimEvents = [];
  [`host:claimed`, `host:claimFailed`].forEach(event => two.on(event, () => claimEvents.push(event)));
  await rejected(ghost, `host:claim`, { secret: `whatever` }, `Set up your profile first`);
  await rejected(two, `host:claim`, { secret: `definitely-wrong-secret` }, `That host link isn't valid`);
  await settle();
  check(claimEvents.join() === `host:claimFailed` && roleOf(ids.two) === `user`, `a wrong secret fails and the guest stays a guest`);
  check(!JSON.stringify(seen.presence).includes(`host-secret`), `presence has no secret`);
  const secret = fs.readFileSync(path.join(process.env.DATA_DIR || `data`, `host-secret.txt`), `utf8`).trim();
  check(!JSON.stringify(await (await fetch(`${base}/api/party`)).json()).includes(secret), `/api/party does not leak the secret`);
  const claimToast = once(two, `toast`);
  const claimed = once(two, `host:claimed`);
  two.emit(`host:claim`, { secret });
  await claimed;
  const claimMessage = await claimToast;
  check(claimMessage.type === `info` && claimMessage.message === `You're now a host`, `the right secret makes a host and says so`);
  await settle();
  check(roleOf(ids.two) === `host`, `presence shows the claimed host`);
  const repeatClaim = once(two, `toast`);
  two.emit(`host:claim`, { secret });
  check((await repeatClaim).message === `You're already a host`, `claiming again is harmless`);
  one.emit(`user:setRole`, { userId: ids.two, role: `user` });
  await settle();
  check(roleOf(ids.two) === `user`, `reset the guest for the next scenario`);

  // ---- grant the host role ----
  let granted = once(two, `toast`);
  one.emit(`user:setRole`, { userId: ids.two, role: `host` });
  check((await granted).message === `You're now a host`, `the new host is told`);
  await settle();
  check(roleOf(ids.two) === `host`, `presence shows the new host`);

  two.emit(`volume`, 40);
  await settle();
  check(seen.playback.volume === 40, `host volume works (${seen.playback.volume})`);
  const repeatBefore = seen.queue.repeat;
  two.emit(`repeat`);
  await settle();
  check(seen.queue.repeat !== repeatBefore, `host repeat works (${seen.queue.repeat})`);
  const seeks = log.A.filter(e => e[0] === `seek`).length;
  two.emit(`scrub`, { positionMs: 5000 });
  await settle();
  check(log.A.filter(e => e[0] === `seek`).length === seeks + 1, `host seek reaches the speaker`);
  two.emit(`shuffle`);
  await settle();
  check(queueIds()[0] === h1 && queueIds().length === 3, `host shuffle keeps the current song first`);
  two.emit(`nextTrack`);
  await settle();
  check(seen.queue.currentSong === 1, `host skip works (song ${seen.queue.currentSong})`);
  two.emit(`removeFromQueue`, { queueId: queueIds()[2] });
  await settle();
  check(queueIds().length === 2, `host can remove songs others added`);

  // ---- the last host cannot step down ----
  one.emit(`user:setRole`, { userId: ids.one, role: `user` });
  await settle();
  check(roleOf(ids.one) === `user`, `with two hosts, one can step down`);
  await rejected(two, `user:setRole`, { userId: ids.two, role: `user` }, `There must always be at least one host`);
  check(roleOf(ids.two) === `host`, `the last host kept the role`);
  await rejected(one, `shuffle`, undefined, `Only hosts can shuffle the queue`);
  await rejected(two, `kickuser`, { userId: ids.two }, `You can't kick yourself`);
  granted = once(one, `toast`);
  two.emit(`user:setRole`, { userId: ids.one, role: `host` });
  check((await granted).message === `You're now a host`, `the host role can be granted again`);

  // ---- kick, ban, unban ----
  const kicked = once(one, `kicked`);
  const gone = once(one, `disconnect`);
  two.emit(`kickuser`, { userId: ids.one });
  check((await kicked).userKicked === ids.one, `the kicked user is told`);
  await gone;
  check(true, `the kicked user is disconnected`);
  check((await getJson(`/api/users`, ids.two)).body.find(u => u.id === ids.one).banned === true, `the kicked user is banned`);

  const back = io(base);
  sockets.push(back);
  back.emit(`init`, { id: ids.one });
  await once(back, `kicked`);
  check(true, `a banned user gets kicked again on init`);

  two.emit(`user:unban`, { userId: ids.one });
  await settle();
  const again = io(base);
  sockets.push(again);
  again.emit(`init`, { id: ids.one });
  const welcome = await once(again, `init`);
  check(welcome.loggedIn && welcome.User.id === ids.one, `an unbanned user can come back`);

  // ---- choose the active speaker ----
  const selected = await new Promise(resolve => {
    two.on(`playback`, pb => pb.speakers.find(s => s.id === bId)?.active && resolve(pb));
    two.emit(`speaker:select`, { speakerId: bId });
  });
  check(selected.speaker === `Speaker B` && selected.speakers.filter(s => s.active).length === 1, `a host can select the standby speaker`);
  await settle();
  check(log.A.some(e => e[0] === `pause`) && log.B.some(e => e[0] === `load`), `the old speaker paused and the new one loaded the song`);
  await rejected(two, `speaker:select`, { speakerId: `ghost` }, `That speaker isn't connected`);

  console.log(`PASS`);
} catch (err) {
  console.log(err.message);
  process.exitCode = 1;
} finally {
  sockets.forEach(s => s.close());
  process.exit(process.exitCode || 0);
}
