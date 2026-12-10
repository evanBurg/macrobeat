// Party features against a running server (fresh data dir, so the first person to join is the host):
//   node scripts/e2e-party.mjs <baseUrl> [youtubePlaylistUrl]
// Settings, fair queue, duplicate guard, reactions, lyrics, loudness gain, vote to skip and pasted links.
// Needs yt-dlp, and ffmpeg (FFMPEG_PATH) on the server for the loudness step.
import { io } from "socket.io-client";

const base = process.argv[2];
if (!base) {
  console.log("usage: node scripts/e2e-party.mjs <baseUrl> [youtubePlaylistUrl]");
  process.exit(2);
}
const playlistUrl = process.argv[3] || "https://www.youtube.com/playlist?list=PLddqVkSFQOKDjuKu4M3Gz87VtzMdIC_7f";

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const check = (ok, message) => {
  if (!ok) throw new Error(`FAIL: ${message}`);
  console.log(`ok   ${message}`);
};
const until = async (fn, message, ms = 120000) => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const value = fn();
    if (value) return value;
    await wait(100);
  }
  throw new Error(`FAIL: timed out waiting for ${message}`);
};
const get = async path => (await fetch(base + path)).json();

const runId = Date.now().toString(36);
const icon = `data:image/png;base64,${Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(200, 7)]).toString("base64")}`;
const person = (key, ordinal) => {
  const socket = io(base);
  const p = { key, id: `e2e-party-${key}-${runId}`, name: `Party ${key} ${runId}`, socket, toasts: [], events: {}, queue: [], current: -1, votes: null, init: null };
  socket.on("toast", t => p.toasts.push(t));
  socket.on("queue:state", s => {
    p.queue = s.queue;
    p.current = s.currentSong;
  });
  socket.on("skip:votes", v => (p.votes = v));
  ["settings:changed", "reaction"].forEach(event => {
    p.events[event] = [];
    socket.on(event, data => p.events[event].push(data));
  });
  p.ordinal = ordinal;
  return p;
};
const [h, a, b] = [person("h", 0), person("a", 1), person("b", 2)];
const speaker = io(base);
const loads = [];
const gains = [];
speaker.on("speaker:load", payload => loads.push(payload));
speaker.on("speaker:gain", payload => gains.push(payload));

const close = () => [h.socket, a.socket, b.socket, speaker].forEach(s => s.close());
const toastLike = (p, text, from = 0) => p.toasts.slice(from).find(t => t.message.includes(text));
const ids = p => p.queue.map(s => s.ID);
const fake = name => ({ ID: `fake-${runId}-${name}`, Type: "youtube", Name: name, Artist: "E2E", Album: "Unknown", Image: "", Length: 100 });
const idOf = name => fake(name).ID;
const change = async (key, value) => {
  const seen = h.events["settings:changed"].length;
  h.socket.emit("settings:update", { key, value });
  const event = await until(() => h.events["settings:changed"][seen], `settings:changed for ${key}`);
  return event.settings;
};

try {
  await until(() => [h, a, b].every(p => p.socket.connected) && speaker.connected, "sockets connected");
  for (const p of [h, a, b]) {
    p.socket.emit("init", { id: p.id });
    await wait(150);
    p.socket.emit("identify", { id: p.id, username: p.name, icon });
    p.socket.once("init", init => (p.init = init));
    await until(() => p.init?.loggedIn, `${p.name} identified`);
  }
  check(h.init.User.role === "host" && a.init.User.role === "user", "first person is host, the others guests");
  check(h.init.settings.fairQueue === false && h.init.settings.voteSkip === true && h.init.settings.lyrics === false, "init carries settings");
  check(h.init.capabilities.loudness === true, "server found ffmpeg (capabilities.loudness)");

  // Settings
  const rest = await get("/api/settings");
  check(rest.settings.voteSkipPercent === 50 && rest.settings.voteSkipMin === 2 && rest.capabilities.loudness === true, "GET /api/settings is public");
  const guestSeen = a.events["settings:changed"].length;
  a.socket.emit("settings:update", { key: "fairQueue", value: true });
  await until(() => toastLike(a, "Only hosts can change party settings"), "guest settings update refused");
  check((await get("/api/settings")).settings.fairQueue === false && a.events["settings:changed"].length === guestSeen, "guest update changed nothing");
  const toastsBefore = h.toasts.length;
  h.socket.emit("settings:update", { key: "voteSkipPercent", value: 52 });
  h.socket.emit("settings:update", { key: "nope", value: true });
  h.socket.emit("settings:update", { key: "lyrics", value: "yes" });
  await until(() => h.toasts.length >= toastsBefore + 3, "three rejected host updates");
  check((await get("/api/settings")).settings.voteSkipPercent === 50, "out-of-range, unknown and mistyped values are rejected");
  const all = await change("fairQueue", true);
  check(all.fairQueue === true && (await get("/api/settings")).settings.fairQueue === true, "host toggles fairQueue and everyone hears settings:changed");
  check(a.events["settings:changed"].at(-1).settings.fairQueue === true, "guests receive the broadcast");

  // Two real songs up front: they are the protected current and next song, and the speaker plays them later
  const search = await get(`/api/search/${encodeURIComponent("short test tone")}?services=${encodeURIComponent('["youtube"]')}`);
  const songs = search.filter(s => s.lengthS >= 20 && s.lengthS < 600).slice(0, 2);
  check(songs.length === 2, `found two short songs (${songs.map(s => `${s.title} ${s.lengthS}s`).join(", ")})`);
  const real = songs.map(s => ({ ID: s.id, Type: "youtube", Name: s.title, Artist: s.artist, Album: "Unknown", Image: s.image, Length: s.lengthS }));
  h.socket.emit("queueMultiple", real);
  await until(() => a.queue.length === 2, "two real songs queued");

  // Fair queue: a bursts three, b two
  a.socket.emit("queueMultiple", ["a1", "a2", "a3"].map(fake));
  await until(() => a.queue.length === 5, "a's burst queued");
  b.socket.emit("queueMultiple", ["b1", "b2"].map(fake));
  await until(() => a.queue.length === 7, "b's burst queued");
  const order = ids(a).slice(2).map(id => id.replace(`fake-${runId}-`, ""));
  check(order.join() === "a1,b1,a2,b2,a3", `fair queue interleaves the two guests (${order.join(" ")})`);
  check(ids(a).slice(0, 2).join() === real.map(t => t.ID).join(), "the current and next songs did not move");
  h.socket.emit("queue", fake("h1"));
  await until(() => a.queue.length === 8, "host song queued");
  check(ids(a).at(-1) === idOf("h1"), "host adds bypass the fair queue and append");
  const lastBefore = ids(a).join();
  b.socket.emit("playNext", fake("b-next"));
  await until(() => a.queue.length === 9, "guest play next queued");
  check(ids(a)[1] === idOf("b-next") && ids(a).filter(id => id !== idOf("b-next")).join() === lastBefore, "play next bypasses the fair queue");
  await change("fairQueue", false);

  // Duplicate guard
  const mark = b.toasts.length;
  b.socket.emit("queue", fake("a1"));
  const dup = await until(() => toastLike(b, "Already in the queue", mark), "duplicate toast");
  check(dup.message === `Already in the queue (added by ${a.name})` && a.queue.length === 9, `duplicate refused: "${dup.message}"`);
  b.socket.emit("queueMultiple", [fake("a2"), fake("b9"), fake("b9")]);
  await until(() => a.queue.length === 10, "multi-add added the one fresh song");
  check(toastLike(b, "Skipped 2 already in the queue", mark), "multi-add reports the skipped count");
  h.socket.emit("queue", fake("a1"));
  await until(() => a.queue.length === 11, "host duplicate accepted");
  check(true, "hosts bypass the duplicate guard");

  // Reactions
  const rSeen = a.events.reaction.length;
  b.socket.emit("react", { emoji: "🔥" });
  const reaction = await until(() => a.events.reaction[rSeen], "reaction broadcast");
  check(reaction.emoji === "🔥" && reaction.userId === b.id && Number.isFinite(reaction.at), "reaction reaches everyone with the sender");
  b.socket.emit("react", { emoji: "💩" });
  await until(() => toastLike(b, "isn't available"), "invalid emoji refused");
  for (let i = 0; i < 10; i++) b.socket.emit("react", { emoji: "🎉" });
  await wait(600);
  check(a.events.reaction.length - rSeen === 6, `rate limit allows 6 per 10 s (${a.events.reaction.length - rSeen} arrived)`);

  // Lyrics
  const off = await get("/api/lyrics?artist=Daft%20Punk&title=One%20More%20Time&duration=320");
  check(off.enabled === false && off.synced === null, "lyrics are off by default");
  await change("lyrics", true);
  const lyrics = await get("/api/lyrics?artist=Daft%20Punk&title=One%20More%20Time&album=Discovery&duration=320");
  check(lyrics.source === "lrclib" && lyrics.synced?.length > 20 && lyrics.synced[0].timeMs >= 0 && typeof lyrics.synced[0].line === "string", `lyrics: ${lyrics.synced?.length} synced lines, first "${lyrics.synced?.find(l => l.line)?.line}"`);
  check((await get(`/api/lyrics?queueId=${a.queue[0].queueId}`)).enabled === true, "lyrics by queueId resolve the queued song");
  await change("lyrics", false);

  // Loudness: the speaker caches a song, ffmpeg measures it, the next speaker:load carries a gain
  const realItem = n => a.queue.find(song => song.ID === real[n].ID);
  speaker.emit("speaker:register", { name: "e2e-party" });
  await until(() => loads.length >= 1, "first speaker:load (song downloaded)");
  console.log(`     first load gainDb=${loads[0].gainDb}`);
  const reload = async n => {
    const seen = loads.length;
    h.socket.emit("jumpTo", { queueId: realItem(n).queueId });
    return until(() => loads[seen], `song ${n + 1} loaded`);
  };
  await reload(1);
  await reload(0);
  await wait(4000);
  const load = await reload(1);
  const gain = load.gainDb || gains.find(g => g.queueId === realItem(1).queueId)?.gainDb;
  check(gain !== 0 && Math.abs(gain) <= 12, `a measured song loads with gainDb=${gain} (queueId ${load.queueId === realItem(1).queueId ? "matches" : "differs"})`);
  await change("normalizeVolume", false);
  check((await reload(1)).gainDb === 0, "gainDb is 0 when normalizeVolume is off");
  await change("normalizeVolume", true);
  check((await reload(1)).gainDb === gain, "and comes back when it is on again");
  await reload(0);

  // Vote to skip with three people online
  await until(() => a.queue.length > 0 && a.current === 0 && a.votes?.queueId === a.queue[0].queueId, "votes follow the current song");
  const first = a.queue[0].queueId;
  a.socket.emit("skip:vote", {});
  await until(() => h.votes?.votes.length === 1, "first vote broadcast");
  check(h.votes.needed === 2 && h.votes.queueId === first && h.votes.votes[0] === a.id, "one of three votes, two needed");
  await change("voteSkipPercent", 100);
  await until(() => b.votes?.needed === 3, "threshold recomputed live");
  check(b.votes.votes.length === 1, "100% needs all three, vote kept");
  await change("voteSkipPercent", 50);
  await until(() => b.votes?.needed === 2, "threshold back to two");
  b.socket.emit("skip:vote", {});
  await until(() => a.current === 1, "second vote skipped the song");
  await until(() => a.votes?.queueId === a.queue[1].queueId && a.votes.votes.length === 0, "votes reset for the next song");
  check(true, "vote skip moved to the next song and reset the votes");

  // Pasted links
  const queued = a.queue.length;
  b.socket.emit("queueUrl", { url: playlistUrl });
  const added = await until(() => b.toasts.find(t => /^Added \d+ songs from /.test(t.message)), "playlist toast", 90000);
  const n = Number(added.message.match(/\d+/)[0]);
  await until(() => a.queue.length === queued + n, `${n} playlist songs queued`);
  check(n >= 1 && added.type === "info", `"${added.message}" and the queue grew by ${n}`);
  const mark2 = b.toasts.length;
  b.socket.emit("queueUrl", { url: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M" });
  const spotify = await until(() => toastLike(b, "Spotify playlists can't be read", mark2), "spotify playlist message");
  check(spotify.type === "info", "Spotify playlist link gets the friendly message");
  b.socket.emit("queueUrl", { url: "nope" });
  b.socket.emit("queueUrl", { url: playlistUrl });
  await until(() => toastLike(b, "Slow down", mark2), "link rate limit");
  check(true, "a fourth link within a minute is rate limited");
  const beforeTrack = a.queue.length;
  h.socket.emit("queueUrl", { url: "https://open.spotify.com/track/0DiWol3AO6WpXZgp0goxAV" });
  await until(() => a.queue.length === beforeTrack + 1, "Spotify track queued", 60000);
  const matched = a.queue.at(-1);
  check(matched.Type === "youtube" && /one more time/i.test(matched.Name), `Spotify track link matched on YouTube: ${matched.Artist} - ${matched.Name}`);

  console.log("PASS");
  close();
  process.exit(0);
} catch (err) {
  console.log(err.message);
  close();
  process.exit(1);
}
