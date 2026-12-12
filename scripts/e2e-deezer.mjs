// Metadata check against a running server:
//   node scripts/e2e-deezer.mjs [baseUrl]
// Searches Deezer, plays a Deezer track through a fake speaker (206 on the media URL), then queues a messy
// YouTube title and waits for its queue item to get clean fields and a square cover.
import { io } from "socket.io-client";

// Defaults to the e2e port, never the dev server on 5000
const base = process.argv[2] || "http://localhost:5088";
const check = (ok, message) => {
  if (!ok) throw new Error(`FAIL: ${message}`);
  console.log(`ok   ${message}`);
};
const once = (socket, event, ms = 15000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
    socket.once(event, data => {
      clearTimeout(timer);
      resolve(data);
    });
  });
const search = async (query, services) => {
  const started = Date.now();
  const res = await (await fetch(`${base}/api/search/${encodeURIComponent(query)}?services=${encodeURIComponent(JSON.stringify(services))}`)).json();
  return { res, ms: Date.now() - started };
};

const speaker = io(base);
const guest = io(base);
const done = code => {
  speaker.close();
  guest.close();
  process.exit(code);
};
setTimeout(() => {
  console.log("TIMEOUT");
  done(1);
}, 240000);

try {
  const { res: deezer, ms } = await search("m83 midnight city", ["deezer"]);
  const top = deezer[0];
  console.log(`deezer search -> ${deezer.length} results in ${ms} ms; top: ${top.title} | ${top.artist} | ${top.album}`);
  console.log(`  cover: ${top.image}`);
  check(top.album === "Hurry up, We're Dreaming", "top result is the original album, not the remix EP");
  check(/1000x1000/.test(top.image), "cover is 1000x1000");
  const cover = await fetch(top.image);
  check(cover.ok && cover.headers.get("content-type").startsWith("image/"), "cover URL serves an image");

  await Promise.all([speaker, guest].map(socket => (socket.connected ? null : once(socket, "connect"))));
  const png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(100, 7)]);
  guest.emit("init", { id: "e2e-deezer" });
  await once(guest, "init");
  guest.emit("identify", { id: "e2e-deezer", username: "e2e-deezer", icon: `data:image/png;base64,${png.toString("base64")}` });
  const init = await once(guest, "init");
  console.log("init sources:", JSON.stringify(init.sources));
  check(init.sources?.deezer === true && typeof init.sources.spotify?.on === "boolean", "init carries source capabilities");

  speaker.emit("speaker:register", { name: "e2e-deezer" });
  const loaded = once(speaker, "speaker:load", 180000);
  const queued = Date.now();
  guest.emit("queue", { ID: top.id, Type: "deezer", Name: top.title, Artist: top.artist, Album: top.album, Image: top.image, Length: top.lengthS });
  const load = await loaded;
  console.log(`speaker:load after ${Date.now() - queued} ms`, load.url);
  const range = await fetch(base + load.url, { headers: { Range: "bytes=0-99" } });
  await range.arrayBuffer();
  console.log("Range GET ->", range.status, range.headers.get("content-range"));
  check(range.status === 206, "media URL answers a Range request with 206");

  const { res: yt } = await search("Daft Punk - One More Time (Official Video)", ["youtube"]);
  const video = yt.find(v => /one more time/i.test(v.title) && /daft punk/i.test(`${v.title} ${v.artist}`)) || yt[0];
  console.log(`queueing youtube: ${video.title} | ${video.artist} (${video.lengthS}s)`);
  const updated = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout waiting for enriched queue item")), 60000);
    guest.on("queue:state", state => {
      const item = state.queue.find(entry => entry.ID === video.id && entry.Name !== video.title);
      if (item) {
        clearTimeout(timer);
        resolve(item);
      }
    });
  });
  const started = Date.now();
  guest.emit("queue", { ID: video.id, Type: "youtube", Name: video.title, Artist: video.artist, Album: "Unknown", Image: video.image, Length: video.lengthS });
  const item = await updated;
  console.log(`enriched after ${Date.now() - started} ms:`, JSON.stringify({ Name: item.Name, Artist: item.Artist, Album: item.Album, Image: item.Image }));
  check(item.Name === "One More Time", `clean name (${item.Name})`);
  check(item.Artist === "Daft Punk", `clean artist (${item.Artist})`);
  check(!!item.Album && item.Album !== "Unknown", `album (${item.Album})`);
  check(/1000x1000/.test(item.Image), "square 1000x1000 cover");
  console.log("PASS");
  done(0);
} catch (e) {
  console.log(e.message);
  done(1);
}
