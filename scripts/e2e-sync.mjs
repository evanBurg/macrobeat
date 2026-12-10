// Real-time sync check against a running server:
//   node scripts/e2e-sync.mjs [baseUrl] [query] [seconds]
// Two guests and a speaker: checks queue:state / presence / playback and the avatar route,
// then counts what a guest receives while a track plays.
import { io } from "socket.io-client";

// Defaults to the e2e port, never the dev server on 5000
const base = process.argv[2] || "http://localhost:5088";
const query = process.argv[3] || "short test tone";
const seconds = Number(process.argv[4]) || 15;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const once = (socket, event, ms = 10000) =>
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

// A PNG-looking blob of roughly the size of a phone photo thumbnail
const png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(60000, 7)]);
const icon = `data:image/png;base64,${png.toString("base64")}`;
const runId = Date.now().toString(36);

const search = await (await fetch(`${base}/api/search/${encodeURIComponent(query)}?services=${encodeURIComponent('["youtube"]')}`)).json();
const song = search.filter(s => s.lengthS > 30 && s.lengthS < 600)[0];
const track = { ID: song.id, Type: "youtube", Name: song.title, Artist: song.artist, Album: "Unknown", Image: song.image, Length: song.lengthS };

const speaker = io(base);
const alice = io(base);
const bob = io(base);
const sockets = [speaker, alice, bob];
const stats = { events: 0, bytes: 0, byEvent: {} };
let counting = false;
bob.onAny((event, ...args) => {
  if (!counting) return;
  const bytes = JSON.stringify(args).length;
  stats.events += 1;
  stats.bytes += bytes;
  stats.byEvent[event] = stats.byEvent[event] || { events: 0, bytes: 0 };
  stats.byEvent[event].events += 1;
  stats.byEvent[event].bytes += bytes;
});

let ticker = null;
speaker.on("speaker:load", msg => {
  console.log("speaker:load", msg.url);
  let positionMs = msg.positionMs || 0;
  clearInterval(ticker);
  ticker = setInterval(() => {
    positionMs += 1000;
    speaker.emit("speaker:position", { positionMs, durationMs: song.lengthS * 1000, queueId: msg.queueId });
  }, 1000);
});
speaker.on("connect", () => speaker.emit("speaker:register", { name: "e2e-sync" }));

try {
  await Promise.all(sockets.map(s => once(s, "connect")));

  // every connection gets all three events up front
  const bobFirst = once(bob, "presence");
  bob.emit("getupdate");
  const initial = await bobFirst;
  check(Array.isArray(initial.users), "presence has a users array");

  // identify alice with a picture, bob without one (bob only watches)
  const named = new Promise(resolve =>
    bob.on("presence", p => p.users.some(u => u.name === `Alice ${runId}`) && resolve(p))
  );
  alice.emit("init", { id: `alice-${runId}` });
  await once(alice, "init");
  alice.emit("identify", { id: `alice-${runId}`, username: `Alice ${runId}`, icon });
  const init = await once(alice, "init");
  const presence = await named;
  const me = presence.users.find(u => u.name === `Alice ${runId}`);
  check(!!me && Number.isInteger(me.avatarVersion) && me.avatarVersion > 0, `presence lists Alice with avatarVersion ${me?.avatarVersion}`);
  check(Object.keys(me).sort().join() === "avatarPreset,avatarVersion,id,name,role", "presence users carry exactly id, name, avatarVersion, avatarPreset, role");
  check(!/data:|base64/.test(JSON.stringify(presence)), "presence has no image data");
  check(init.User?.avatarVersion === me.avatarVersion && !("img" in init.User), "init User carries avatarVersion, not img");

  const res = await fetch(`${base}/api/user/${me.id}/avatar?v=${me.avatarVersion}`);
  const body = Buffer.from(await res.arrayBuffer());
  check(res.status === 200 && res.headers.get("content-type") === "image/png", `avatar GET ${res.status} ${res.headers.get("content-type")}`);
  check(body.equals(png), "avatar bytes round-trip");
  check(/immutable/.test(res.headers.get("cache-control") || ""), `cache-control with ?v=: ${res.headers.get("cache-control")}`);
  check((await fetch(`${base}/api/user/nobody-${runId}/avatar`)).status === 404, "avatar 404 for unknown user");

  // rejected uploads
  const bad = once(alice, "toast");
  alice.emit("identify", { id: `alice-${runId}`, username: "Alice", icon: `data:text/html;base64,${Buffer.from("<b>x</b>").toString("base64")}` });
  check((await bad).type === "error", "non-image upload is rejected with a toast");

  // names survive a reconnect
  const again = io(base);
  sockets.push(again);
  await once(again, "connect");
  again.emit("init", { id: `alice-${runId}` });
  const back = await once(again, "init");
  check(back.loggedIn && back.User.user === `Alice ${runId}`, `reconnect keeps the name: ${back.User?.user}`);
  again.close();
  await wait(200);

  // queue
  const queued = once(bob, "queue:state");
  alice.emit("queue", track);
  const q = await queued;
  check(q.queue.length >= 1 && q.queue[0].Name === track.Name && q.queue[0].addedBy === `alice-${runId}`, `queue:state arrived (${q.queue.length} item)`);
  check(Object.keys(q).sort().join() === "currentSong,queue,repeat", "queue:state shape");
  for (let i = 0; i < 4; i++) alice.emit("queue", track);

  const playing = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("never started playing")), 120000);
    bob.on("playback", pb => {
      if (pb.status === "playing") {
        clearTimeout(timer);
        resolve(pb);
      }
    });
  });
  check(Object.keys(playing).sort().join() === "durationMs,playing,positionMs,speaker,speakerCount,speakers,status,volume", "playback shape");

  await wait(1500);
  console.log(`counting what a guest receives for ${seconds}s of playback...`);
  counting = true;
  await wait(seconds * 1000);
  counting = false;
  console.log(JSON.stringify({ seconds, ...stats }, null, 2));
  check(!stats.byEvent.update, "no legacy update events");
  check(stats.events <= seconds, `guest got ${stats.events} events in ${seconds}s`);
  console.log("PASS");
} catch (err) {
  console.log(err.message);
  process.exitCode = 1;
} finally {
  clearInterval(ticker);
  sockets.forEach(s => s.close());
  process.exit(process.exitCode || 0);
}
