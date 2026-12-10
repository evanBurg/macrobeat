// Social features and playlists against a running server:
//   node scripts/e2e-social.mjs <baseUrl> [query]
// Three guests: status, room chat, whispers, pokes, a playlist queued for one of them, then a scripted
// speaker plays it so today's daily playlist shows up, gets saved and flips to saved.
import { io } from "socket.io-client";

const base = process.argv[2];
if (!base) {
  console.log("usage: node scripts/e2e-social.mjs <baseUrl> [query]");
  process.exit(2);
}
const query = process.argv[3] || "short test tone";

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const once = (socket, event, ms = 120000) =>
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
const get = async (path, user) => (await fetch(base + path, { headers: user ? { "x-macrobeat-user": user } : {} })).json();
const collect = (socket, event) => {
  const seen = [];
  socket.on(event, data => seen.push(data));
  return seen;
};

const runId = Date.now().toString(36);
const people = ["a", "b", "c"].map(k => ({ id: `e2e-social-${k}-${runId}`, name: `Soc ${k.toUpperCase()} ${runId}`, socket: io(base) }));
const [a, b, c] = people;
const speaker = io(base);
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

const png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(200, 7)]);
const icon = `data:image/png;base64,${png.toString("base64")}`;
const dot = { w: 256, h: 128, strokes: [{ c: 2, s: 2, p: [5, 5, 40, 40] }] };

const close = () => [...people.map(p => p.socket), speaker].forEach(s => s.close());

try {
  const search = await get(`/api/search/${encodeURIComponent(query)}?services=${encodeURIComponent('["youtube"]')}`);
  const songs = search.filter(s => s.lengthS >= 20 && s.lengthS < 600).slice(0, 2);
  check(songs.length === 2, `found two short songs (${songs.map(s => `${s.title} ${s.lengthS}s`).join(", ")})`);
  const tracks = songs.map(s => ({ ID: s.id, Type: "youtube", Name: s.title, Artist: s.artist, Album: "Unknown", Image: s.image, Length: s.lengthS }));

  await Promise.all([...people.map(p => p.socket), speaker].map(s => (s.connected ? null : once(s, "connect"))));
  speaker.emit("speaker:register", { name: "e2e-social" });
  for (const p of people) {
    p.socket.emit("init", { id: p.id });
    await once(p.socket, "init");
    p.socket.emit("identify", { id: p.id, username: p.name, icon });
    check((await once(p.socket, "init")).loggedIn, `${p.name} identified`);
  }

  // Status
  const statusSeen = people.map(p => once(p.socket, "status:changed"));
  a.socket.emit("status:set", { text: "  vibing   hard  ", drawing: dot });
  const changes = await Promise.all(statusSeen);
  check(changes.every(c => c.userId === a.id && c.status.text === "vibing hard" && c.status.drawing.strokes.length === 1), "status:set broadcast to all three");
  const statuses = await get("/api/statuses");
  check(statuses.some(s => s.userId === a.id && s.text === "vibing hard" && s.drawing), "/api/statuses lists it");
  const cleared = once(b.socket, "status:changed");
  a.socket.emit("status:clear", {});
  check((await cleared).status === null, "status:clear broadcasts null");

  // Room chat and whispers
  const roomSeen = people.map(p => once(p.socket, "chat:message"));
  a.socket.emit("chat:send", { text: "hello room", drawing: dot });
  const room = await Promise.all(roomSeen);
  check(room.every(m => m.text === "hello room" && m.to === null && m.from === a.id && m.drawing), "room message reached everyone");

  const cWhispers = collect(c.socket, "chat:message");
  const aWhispers = collect(a.socket, "chat:message");
  const bWhisper = once(b.socket, "chat:message");
  a.socket.emit("chat:send", { to: b.id, text: "psst" });
  const whisper = await bWhisper;
  await wait(800);
  check(whisper.to === b.id && whisper.text === "psst", "whisper reached the recipient");
  check(aWhispers.some(m => m.text === "psst"), "whisper echoed to the sender");
  check(cWhispers.length === 0, "third user got nothing");
  const timelineOf = async p => (await get("/api/chat/room?limit=50", p.id)).items.map(m => m.text);
  check((await timelineOf(a)).join() === "hello room,psst" && (await timelineOf(b)).join() === "hello room,psst", "timeline interleaves for both participants");
  check((await timelineOf(c)).join() === "hello room", "third user's timeline has no whisper");
  check((await fetch(base + "/api/chat/room")).status === 403, "chat endpoint needs the user header");
  check((await get("/api/chat/unread", b.id)).unread === 2, "b has 2 unread");
  b.socket.emit("chat:read", { upTo: whisper.createdAt });
  await wait(300);
  check((await get("/api/chat/unread", b.id)).unread === 0, "chat:read clears unread");

  const deleted = once(b.socket, "chat:deleted");
  c.socket.emit("chat:delete", { id: whisper.id });
  await wait(300);
  a.socket.emit("chat:delete", { id: whisper.id });
  check((await deleted).id === whisper.id, "only the author deletes a whisper");

  // Poke
  const poked = once(b.socket, "poked");
  a.socket.emit("poke", { userId: b.id });
  check((await poked).from === a.id, "poke arrived");

  // Playlist
  const created = once(a.socket, "playlist:created");
  const changed = once(c.socket, "playlists:changed");
  a.socket.emit("playlist:create", { name: `E2E ${runId}` });
  const { id: playlistId } = await created;
  await changed;
  a.socket.emit("playlist:addTracks", { id: playlistId, tracks });
  await wait(500);
  const playlist = await get(`/api/playlists/${playlistId}`);
  check(playlist.tracks.length === 2 && playlist.createdBy.id === a.id, "playlist has both tracks");
  const listed = await get("/api/playlists");
  check(listed.some(p => p.id === playlistId && p.trackCount === 2), "/api/playlists lists it");
  b.socket.emit("playlist:delete", { id: playlistId });
  await wait(300);
  check((await get(`/api/playlists/${playlistId}`)).id === playlistId, "a non-owner can't delete it");

  // Queue it as b and play it on the scripted speaker
  const loaded = [];
  speaker.on("speaker:load", async ({ queueId }) => {
    const length = songs[loaded.length].lengthS;
    loaded.push(queueId);
    await wait(200);
    for (let s = 1; s <= length; s++) speaker.emit("speaker:position", { positionMs: s * 1000, durationMs: length * 1000, queueId });
    await wait(200);
    speaker.emit("speaker:ended", { queueId });
  });
  b.socket.emit("playlist:queue", { id: playlistId });

  const deadline = Date.now() + 90000;
  let daily = [];
  while (Date.now() < deadline) {
    await wait(500);
    daily = await get("/api/playlists/daily");
    if (daily.find(d => d.day === today)?.trackCount >= 2) break;
  }
  const entry = daily.find(d => d.day === today);
  check(entry && entry.trackCount >= 2 && entry.saved === false, `daily list has today (${today}) with ${entry?.trackCount} songs, unsaved`);
  const history = await get("/api/history?limit=10");
  check(history.items.filter(i => i.addedBy?.id === b.id).length === 2, "queued songs were added by the sender");
  const day = await get(`/api/playlists/daily/${today}`);
  check(day.tracks.length === entry.trackCount && songs.every(s => day.tracks.some(t => t.ID === s.id)), "daily/:day lists the played songs");

  const saved = once(c.socket, "playlist:created");
  c.socket.emit("playlist:saveDay", { day: today });
  const { id: savedId } = await saved;
  const after = await get("/api/playlists/daily");
  check(after.find(d => d.day === today)?.saved === true, "saved flipped to true");
  const savedPlaylist = await get(`/api/playlists/${savedId}`);
  check(savedPlaylist.savedFromDay === today && savedPlaylist.tracks.length === entry.trackCount, "saveDay made a real playlist");

  console.log("PASS");
  close();
  process.exit(0);
} catch (err) {
  console.log(err.message);
  close();
  process.exit(1);
}
