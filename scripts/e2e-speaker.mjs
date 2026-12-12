// End-to-end smoke test against a running server:
//   node scripts/e2e-speaker.mjs [baseUrl] [query]
// Registers as a speaker, queues the first YouTube result and checks /media Range support.
import { io } from "socket.io-client";

// Defaults to the e2e port, never the dev server on 5000
const base = process.argv[2] || "http://localhost:5088";
const query = process.argv[3] || "short test tone";

const search = await (await fetch(`${base}/api/search/${encodeURIComponent(query)}?services=${encodeURIComponent('["youtube"]')}`)).json();
const song = search.filter(s => s.lengthS > 0 && s.lengthS < 600)[0];
console.log("search ->", search.length, "results; queueing:", song.title, `(${song.lengthS}s)`);

const speaker = io(base);
const guest = io(base);
const done = (code, msg) => {
  console.log(msg);
  speaker.close();
  guest.close();
  process.exit(code);
};
setTimeout(() => done(1, "TIMEOUT waiting for speaker:load"), 120000);

speaker.on("connect", () => speaker.emit("speaker:register", { name: "e2e" }));
speaker.on("speaker:volume", v => console.log("speaker:volume", v));
speaker.on("speaker:load", async msg => {
  console.log("speaker:load", msg);
  const r = await fetch(base + msg.url, { headers: { Range: "bytes=0-99" } });
  const buf = await r.arrayBuffer();
  console.log("Range GET", msg.url, "->", r.status, r.headers.get("content-range"), r.headers.get("content-type"), buf.byteLength, "bytes");
  if (r.status !== 206) return done(1, "FAIL: expected 206");
  // a few position ticks, then seek and pause
  speaker.emit("speaker:position", { positionMs: 1000, durationMs: song.lengthS * 1000, queueId: msg.queueId });
  guest.once("update", () => {});
  guest.emit("playpause");
  setTimeout(() => done(0, "PASS"), 500);
});
speaker.on("speaker:pause", () => console.log("speaker:pause"));

guest.on("toast", t => console.log("toast", t));
guest.on("connect", () => {
  guest.emit("init", { id: "e2e-user" });
  guest.once("init", () => {
    guest.emit("identify", { id: "e2e-user", username: "e2e-user" });
    guest.once("init", () =>
      guest.emit("queue", {
        ID: song.id, Type: "youtube", Name: song.title, Artist: song.artist, Album: "Unknown", Image: song.image, Length: song.lengthS
      })
    );
  });
});
