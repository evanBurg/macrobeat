// Play history check against a running server:
//   node scripts/e2e-history.mjs [baseUrl] [query]
// Queues two short songs and plays them as a scripted speaker (position reports, then speaker:ended),
// then checks history:changed, /api/history, reloadLibrary and /api/stats.
import { io } from "socket.io-client";

// Defaults to the e2e port, never the dev server on 5000
const base = process.argv[2] || "http://localhost:5088";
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
const get = async path => (await fetch(base + path)).json();

const png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(200, 7)]);
const icon = `data:image/png;base64,${png.toString("base64")}`;
const runId = Date.now().toString(36);
const guestId = `e2e-history-${runId}`;
const guestName = `Hist ${runId}`;

const search = await get(`/api/search/${encodeURIComponent(query)}?services=${encodeURIComponent('["youtube"]')}`);
const songs = search.filter(s => s.lengthS >= 20 && s.lengthS < 600).slice(0, 2);
check(songs.length === 2, `found two short songs (${songs.map(s => `${s.title} ${s.lengthS}s`).join(", ")})`);

const speaker = io(base);
const guest = io(base);
let events = 0;
let libraryReloads = 0;
guest.on("history:changed", () => events++);
guest.on("reloadLibrary", () => libraryReloads++);

try {
  await Promise.all([once(speaker, "connect"), once(guest, "connect")]);
  speaker.emit("speaker:register", { name: "e2e-history" });
  guest.emit("init", { id: guestId });
  await once(guest, "init");
  guest.emit("identify", { id: guestId, username: guestName, icon });
  const identified = await once(guest, "init");
  check(identified.loggedIn, "guest identified");

  // The scripted speaker "plays" each track by reporting a position every simulated second
  speaker.on("speaker:load", async ({ queueId }) => {
    const index = loaded.length;
    loaded.push(queueId);
    const length = songs[index].lengthS;
    await wait(200);
    for (let s = 1; s <= length; s++) speaker.emit("speaker:position", { positionMs: s * 1000, durationMs: length * 1000, queueId });
    await wait(200);
    speaker.emit("speaker:ended", { queueId });
  });
  const loaded = [];

  const changed = once(guest, "history:changed");
  const reloaded = once(guest, "reloadLibrary");
  songs.forEach(song =>
    guest.emit("queue", {
      ID: song.id, Type: "youtube", Name: song.title, Artist: song.artist, Album: "Unknown", Image: song.image, Length: song.lengthS
    })
  );

  await changed;
  check(true, "history:changed arrived");
  const library = await reloaded;
  check(library.some(s => s.id === songs[0].id), "reloadLibrary carried the played song");

  const deadline = Date.now() + 60000;
  let history;
  while (Date.now() < deadline) {
    await wait(500);
    history = await get("/api/history?limit=50");
    if (history.items.filter(i => i.addedBy?.id === guestId).length >= 2) break;
  }
  const mine = history.items.filter(i => i.addedBy?.id === guestId);
  check(mine.length === 2, `/api/history shows both plays added by the guest (${mine.length})`);
  check(mine.every(i => i.completed && !i.skipped && i.addedBy.name === guestName), "plays are completed with the guest as addedBy");
  check(mine.map(i => i.track.ID).sort().join() === songs.map(s => s.id).sort().join(), "history lists the queued songs");
  check(history.nextBefore === null || typeof history.nextBefore === "number", "nextBefore is null or a number");
  const page = await get(`/api/history?limit=1`);
  check(page.items.length === 1, "limit is respected");

  const tracks = await get("/api/stats");
  const ids = list => list.map(t => t.ID);
  check(ids(tracks.recentlyPlayed).includes(songs[0].id), "stats.recentlyPlayed lists the song");
  check(tracks.mostPlayed.some(m => m.track.ID === songs[0].id && m.plays >= 1), "stats.mostPlayed lists the song");
  check(ids(tracks.recentlyAdded).includes(songs[0].id), "stats.recentlyAdded lists the song (library gained it)");
  check(tracks.topContributors.some(c => c.user.id === guestId && c.plays >= 2), "stats.topContributors lists the guest");
  check(tracks.recentlyPlayed.every(t => ["ID", "Type", "Name", "Artist", "Album", "Image", "ArtistImage", "Length"].every(k => k in t)), "tracks have the full shape");
  console.log(`history:changed x${events}, reloadLibrary x${libraryReloads}`);
  console.log("PASS");
  speaker.close();
  guest.close();
  process.exit(0);
} catch (err) {
  console.log(err.message);
  speaker.close();
  guest.close();
  process.exit(1);
}
