import "dotenv/config";
import express from "express";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { Server as SocketServer } from "socket.io";
import { searchroutes, userroutes, mediaroutes, historyroutes } from "./src/server/routes/index.js";
import { User, Song } from "./src/server/models/index.js";
import {
  spotifyservice,
  resolveToYouTube,
  rematchToYouTube,
  lookupTrackFields,
  enrichSong,
  QueueEngine,
  Playback,
  HistoryRecorder,
  AudioCache,
  ensureYtdlp,
  updateYtdlpInBackground,
  fetchInfo
} from "./src/server/services/index.js";
import { util, config, avatar } from "./src/server/utilities/index.js";

const app = express();
const port = config.PORT;

const engine = new QueueEngine();
const cache = new AudioCache();
cache.registerResolver(`spotify`, resolveToYouTube, rematchToYouTube);
cache.registerResolver(`deezer`, resolveToYouTube, rematchToYouTube);
const history = new HistoryRecorder({ onChange: () => emitHistoryChanged(), onLibraryChange: () => emitLibraryChanged() });
const Player = new Playback({ engine, cache, history });

app.use(express.json({ limit: `5mb` }));

app.use(`/api/search`, searchroutes);
app.use(`/api/user`, userroutes);
app.use(`/api`, historyroutes);
app.use(`/media`, mediaroutes(cache));

const indexHtml = path.join(config.DIST_DIR, `index.html`);
app.use(express.static(config.DIST_DIR, { index: false }));

// Every page (/, /speaker, /tv) is the same single-page app.
app.get(`/{*splat}`, (req, res) => {
  if (!fs.existsSync(indexHtml)) return res.status(503).send(`Frontend not built. Run pnpm build (or pnpm dev).`);
  res.set(`Cache-Control`, `no-cache`);
  res.sendFile(indexHtml);
});

const server = http.createServer(app);
// Profile pictures arrive as base64 data URLs of up to 2 MB
const io = new SocketServer(server, { maxHttpBufferSize: 4e6 });

const HEARTBEAT_MS = 5000;
const BROADCAST_EVERY_MS = 2000;

let users = [];

const TRACK_FIELDS = [`ID`, `Type`, `Name`, `Artist`, `Album`, `Image`, `ArtistImage`, `Length`];
const PLAYABLE = [`youtube`, `soundcloud`, `bandcamp`, `spotify`, `deezer`, `url`];

const cleanTrack = song => {
  if (!song || !song.ID || !PLAYABLE.includes(song.Type)) return null;
  if (song.Type === `url` && !util.isHttpUrl(song.ID)) return null;
  const track = {};
  TRACK_FIELDS.forEach(field => {
    if (song[field] !== undefined) track[field] = song[field];
  });
  return track;
};

// Custom URL tracks arrive with the URL as their name; fill in the real details from yt-dlp
const enrichUrlTrack = async item => {
  if (item.track.Type !== `url` || item.track.Name !== item.track.ID) return;
  try {
    const info = await fetchInfo(item.track.ID);
    engine.updateTrack(item.queueId, {
      Name: info.title || item.track.Name,
      Artist: info.uploader || info.channel || item.track.Artist,
      Length: Math.round(info.duration || 0),
      Image: info.thumbnail || item.track.Image
    });
  } catch (e) {
    util.log(`url metadata lookup failed: ${e.message}`);
  }
};

// YouTube and URL titles are messy: swap in clean title, artist, album and square cover when a catalog agrees
const enrichQueueItems = items =>
  items.forEach(async item => {
    try {
      await enrichUrlTrack(item);
      const fields = await lookupTrackFields(item.track);
      if (fields) engine.updateTrack(item.queueId, fields);
    } catch (e) {
      util.log(`queue metadata lookup failed: ${e.message}`);
    }
  });

const cleanTracks = songs => (Array.isArray(songs) ? songs.map(cleanTrack).filter(Boolean) : []);

// Queue items go to guests as the flat song object plus queueId/addedBy
const serializeItem = item => ({
  ...item.track,
  queueId: item.queueId,
  addedBy: item.addedBy,
  addedAt: item.addedAt
});

const getQueueState = () => ({
  queue: engine.items.map(serializeItem),
  currentSong: engine.index,
  repeat: engine.repeat
});

const getPresence = () => ({ users });

const getPlayback = () => {
  const state = Player.state();
  return { ...state, positionMs: Math.round(state.positionMs) };
};

const emitQueue = (to = io) => to.emit(`queue:state`, getQueueState());

const emitPresence = (to = io) => to.emit(`presence`, getPresence());

// Everything except the position decides whether a speaker tick is worth broadcasting
const playbackKey = ({ status, playing, durationMs, volume, speaker, speakerCount }) =>
  JSON.stringify([status, playing, durationMs, volume, speaker, speakerCount]);

let lastPlaybackKey = ``;

const emitPlayback = (to = io) => {
  const playback = getPlayback();
  if (to === io) lastPlaybackKey = playbackKey(playback);
  to.emit(`playback`, playback);
};

const emitAll = socket => {
  emitQueue(socket);
  emitPresence(socket);
  emitPlayback(socket);
};

const setUser = guest => {
  users = users.filter(usr => usr.id !== guest.id);
  users.push(guest);
  emitPresence();
};

const toClientUser = ({ id, name, avatarVersion }) => ({ id, user: name, avatarVersion });

engine.on(`change`, () => emitQueue());

// The speaker reports its position about once a second; guests only hear about it in the heartbeat
Player.on(`change`, ({ positionOnly }) => {
  if (positionOnly && playbackKey(Player.state()) === lastPlaybackKey) return;
  emitPlayback();
});

setInterval(() => {
  if (Player.status === `playing`) emitPlayback();
}, HEARTBEAT_MS);

Player.on(`toast`, toast => io.emit(`toast`, toast));

const getLibrary = () => Song.getLibrary();

// Songs get added to the library as they play, so tell everyone at most once per BROADCAST_EVERY_MS
const emitHistoryChanged = util.throttle(() => io.emit(`history:changed`), BROADCAST_EVERY_MS);
const emitLibraryChanged = util.throttle(() => io.emit(`reloadLibrary`, getLibrary()), BROADCAST_EVERY_MS);

io.on(`connection`, socket => {
  emitAll(socket);

  const loggedIn = guest => ({
    User: toClientUser(guest),
    loggedIn: true,
    library: getLibrary(),
    sources: { deezer: true, spotify: spotifyservice.status() }
  });

  socket.on(`init`, ({ id } = {}) => {
    if (!id) return;
    socket.userId = id;
    const user = User.findOrCreate(id);

    if (user.user_name && user.user_name.trim() && user.avatar_version > 0) {
      const guest = { id, name: user.user_name, avatarVersion: user.avatar_version };
      socket.username = guest.name;
      setUser(guest);
      socket.emit(`init`, loggedIn(guest));
    } else {
      //Notify the front end that the user needs to identify themselves
      socket.emit(`init`, {
        User: null,
        loggedIn: false
      });
    }
  });

  socket.on(`kickuser`, ({ userKicked, Kicker }) => {
    //if(Kicker is admin)
    io.emit(`kicked`, { userKicked, Kicker });
  });

  socket.on(`identify`, (data = {}) => {
    const id = socket.userId || data.id;
    const name = typeof data.username === `string` ? data.username.trim() : ``;
    if (!name || !data.icon || !id) return;
    const image = avatar.decodeDataUrl(data.icon);
    if (!image) return socket.emit(`toast`, { type: `error`, message: `Profile picture must be a PNG, JPEG, WebP or GIF under 2 MB` });
    User.findOrCreate(id);
    const user = User.updateProfile(id, name, image);
    const guest = { id, name, avatarVersion: user.avatar_version };
    socket.username = name;
    setUser(guest);
    socket.emit(`init`, loggedIn(guest));
  });

  // ---- queue ----
  socket.on(`queue`, song => {
    const track = cleanTrack(song);
    if (!track) return socket.emit(`queueError`);
    const items = [engine.add(track, socket.userId)];
    Player.afterAdd(items);
    enrichQueueItems(items);
  });

  socket.on(`queueMultiple`, songArray => {
    const tracks = cleanTracks(songArray);
    if (!tracks.length) return socket.emit(`queueError`);
    const items = engine.addMany(tracks, socket.userId);
    Player.afterAdd(items);
    enrichQueueItems(items);
  });

  socket.on(`playNext`, song => {
    const track = cleanTrack(song);
    if (!track) return socket.emit(`playNextError`);
    const items = [engine.playNext(track, socket.userId)];
    Player.afterAdd(items);
    enrichQueueItems(items);
  });

  socket.on(`playNextMultiple`, songArray => {
    const tracks = cleanTracks(songArray);
    if (!tracks.length) return socket.emit(`playNextError`);
    const items = engine.playNextMany(tracks, socket.userId);
    Player.afterAdd(items);
    enrichQueueItems(items);
  });

  socket.on(`removeFromQueue`, song => {
    if (!song || !song.queueId) return socket.emit(`queueError`);
    Player.afterRemove(engine.remove(song.queueId));
  });

  socket.on(`reorder`, newQueue => engine.reorder(Array.isArray(newQueue) ? newQueue : []));

  socket.on(`shuffle`, () => engine.shuffle());

  socket.on(`repeat`, () => engine.cycleRepeat());

  socket.on(`jumpTo`, ({ queueId } = {}) => Player.jumpTo(queueId));

  // ---- transport ----
  socket.on(`play`, () => Player.resume());

  socket.on(`volume`, volume => Player.setVolume(volume));

  socket.on(`playpause`, () => Player.toggle());

  socket.on(`prevTrack`, () => Player.prev());

  socket.on(`nextTrack`, () => Player.next());

  socket.on(`scrub`, data => {
    const ms = data && Number.isFinite(data.positionMs) ? data.positionMs : Number(data && data.timestamp) * 1000;
    if (Number.isFinite(ms)) {
      Player.seek(ms);
    } else {
      socket.emit(`scrubError`);
    }
  });

  // ---- library ----
  socket.on(`addToLibrary`, song => {
    if (song && song.Type && song.ID) {
      try {
        const record = Song.toRecord(song);
        Song.save(record, socket.userId);
        io.emit(`reloadLibrary`, getLibrary());
        enrichSong(record, () => io.emit(`reloadLibrary`, getLibrary()));
      } catch (err) {
        util.log(err.message);
        socket.emit(`addToLibraryError`);
      }
    } else {
      socket.emit(`addToLibraryError`);
    }
  });

  socket.on(`removeFromLibrary`, song => {
    if (song && song.Type && song.ID) {
      Song.remove(song.ID, song.Type);
      io.emit(`reloadLibrary`, getLibrary());
    } else {
      socket.emit(`removeFromLibraryError`);
    }
  });

  const removeMany = songArray => {
    const ids = Array.isArray(songArray) ? songArray.map(song => song.ID).filter(Boolean) : [];

    if (ids.length > 0) {
      Song.removeMany(ids);
      io.emit(`reloadLibrary`, getLibrary());
    } else {
      socket.emit(`removeFromLibraryError`);
    }
  };

  socket.on(`removeArtistFromLibrary`, removeMany);

  socket.on(`removeAlbumFromLibrary`, removeMany);

  socket.on(`setArtistImage`, ({ name, image }) => {
    Song.setArtistImage(name, image);
    io.emit(`reloadLibrary`, getLibrary());
  });

  socket.on(`setAlbumImage`, ({ name, image }) => {
    Song.setAlbumImage(name, image);
    io.emit(`reloadLibrary`, getLibrary());
  });

  // ---- speaker protocol ----
  socket.on(`speaker:register`, ({ name } = {}) => Player.registerSpeaker(socket, name));

  socket.on(`speaker:position`, data => Player.onPosition(socket.id, data));

  socket.on(`speaker:ended`, data => Player.onEnded(socket.id, data));

  socket.on(`speaker:error`, data => Player.onError(socket.id, data));

  socket.on(`disconnect`, () => {
    Player.removeSpeaker(socket.id);
    if (socket.userId) {
      const stillHere = [...io.sockets.sockets.values()].some(s => s.userId === socket.userId);
      if (!stillHere) {
        users = users.filter(usr => usr.id !== socket.userId);
        emitPresence();
      }
    }
  });

  socket.on(`getupdate`, () => emitAll(socket));
});

ensureYtdlp()
  .then(() => updateYtdlpInBackground())
  .catch(err => util.log(`yt-dlp unavailable, playback will fail: ${err.message}`));

cache.evict();
spotifyservice.probe();

server.listen(port, () => {
  util.log(`listening on port ${port}`);
});
