// Drives the TV party screen against a running server:
//   node scripts/e2e-tv.mjs <baseUrl> seed [query]   queue 3 short songs as a guest and stay connected (Ctrl+C to stop)
//   node scripts/e2e-tv.mjs <baseUrl> join <name>    join as another guest for a few seconds
//   node scripts/e2e-tv.mjs <baseUrl> remote         check speaker:control is refused from a browser speaker
// Needs network for the search. Use a throwaway data directory.
import { io } from "socket.io-client";

const [base, mode = "seed", arg] = [process.argv[2], process.argv[3], process.argv[4]];
if (!base) throw new Error("usage: node scripts/e2e-tv.mjs <baseUrl> seed|join|remote");

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const once = (socket, event, ms = 20000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
    socket.once(event, data => {
      clearTimeout(timer);
      resolve(data);
    });
  });

const guest = async name => {
  const id = `tv-${name.toLowerCase()}`;
  const socket = io(base);
  await once(socket, "connect");
  socket.emit("init", { id });
  await once(socket, "init");
  socket.emit("identify", { id, username: name });
  await once(socket, "init");
  return socket;
};

if (mode === "join") {
  const socket = await guest(arg || "Sam");
  await wait(8000);
  socket.close();
} else if (mode === "remote") {
  const speaker = io(base);
  await once(speaker, "connect");
  speaker.emit("speaker:register", { name: "Laptop" });
  const toast = once(speaker, "toast", 3000);
  speaker.emit("speaker:control", { action: "next" });
  console.log("toast from a browser speaker:", await toast);
  speaker.close();
} else {
  const socket = await guest("Maya");
  const queries = ["short test tone", "10 second countdown", "ten seconds of silence"];
  for (const query of queries) {
    const results = await (await fetch(`${base}/api/search/${encodeURIComponent(query)}?services=${encodeURIComponent('["youtube"]')}`)).json();
    const song = results.find(s => s.lengthS >= 20 && s.lengthS < 240);
    if (!song) continue;
    console.log("queueing", song.title, `(${song.lengthS}s)`);
    socket.emit("queue", { ID: song.id, Type: "youtube", Name: song.title, Artist: song.artist, Album: "Unknown", Image: song.image, Length: song.lengthS });
    await wait(500);
  }
  console.log("seeded; staying connected");
  await new Promise(() => {});
}
process.exit(0);
