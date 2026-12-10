import "dotenv/config";
import express from "express";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { Server as SocketServer } from "socket.io";
import { searchroutes, userroutes, mediaroutes } from "./src/server/routes/index.js";
import { User, Song } from "./src/server/models/index.js";
import {
  spotifyservice,
  QueueEngine,
  Playback,
  AudioCache,
  ensureYtdlp,
  updateYtdlpInBackground,
  fetchInfo
} from "./src/server/services/index.js";
import { util, config } from "./src/server/utilities/index.js";

const app = express();
const port = config.PORT;

const engine = new QueueEngine();
const cache = new AudioCache();
const Player = new Playback({ engine, cache });

app.use(express.json({ limit: `5mb` }));

app.use(`/api/search`, searchroutes);
app.use(`/api/user`, userroutes);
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
const io = new SocketServer(server);

let users = [];
let lastUpdate = 0;

const TRACK_FIELDS = [`ID`, `Type`, `Name`, `Artist`, `Album`, `Image`, `ArtistImage`, `Length`];
const PLAYABLE = [`youtube`, `soundcloud`, `bandcamp`, `spotify`, `url`];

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
const enrichUrlTracks = items =>
  items
    .filter(item => item.track.Type === `url` && item.track.Name === item.track.ID)
    .forEach(async item => {
      try {
        const info = await fetchInfo(item.track.ID);
        item.track.Name = info.title || item.track.Name;
        item.track.Artist = info.uploader || info.channel || item.track.Artist;
        item.track.Length = Math.round(info.duration || 0);
        item.track.Image = info.thumbnail || item.track.Image;
        updateClients();
      } catch (e) {
        util.log(`url metadata lookup failed: ${e.message}`);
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

const getUpdate = () => {
  const state = Player.state();
  return {
    queue: engine.items.map(serializeItem),
    currentSong: engine.index,
    playing: state.playing,
    status: state.status,
    users,
    timestamp: state.positionMs / 1000,
    duration: state.durationMs / 1000,
    repeat: engine.repeat,
    volume: state.volume,
    speaker: state.speaker
  };
};

const updateClients = () => {
  lastUpdate = Date.now();
  io.emit(`update`, getUpdate());
};

// The speaker reports its position about once a second; everything else is sent right away
Player.on(`change`, ({ positionOnly }) => {
  if (positionOnly && Date.now() - lastUpdate < 900) return;
  updateClients();
});

Player.on(`toast`, toast => io.emit(`toast`, toast));

const getLibrary = () => Song.getLibrary();

const addSongToLibrary = async song => {
  let { Name: title, Artist: artist, Album: album, Image: image } = song;

  try {
    if (song.Type === `youtube` && spotifyservice.isLoggedIn()) {
      //Attempt to get better album art
      const tracks = await spotifyservice.search(title);
      let best = null;
      let bestScore = 0;
      tracks.forEach(track => {
        const score = util.diceCoefficient(title, track.title);
        if (score > bestScore) {
          best = track;
          bestScore = score;
        }
      });
      if (best) {
        album = best.album;
        image = best.image;
      }
    }
  } catch (e) {
    util.log(e.message);
  }

  let artistImage = undefined;
  try {
    artistImage = await spotifyservice.attemptFindArtistImage(artist);
  } catch (e) {
    util.log(e.message);
  }

  return {
    id: song.ID,
    title,
    artist,
    album,
    image,
    lengthS: song.Length,
    source: song.Type,
    artistImage: artistImage || undefined
  };
};

io.on(`connection`, socket => {
  socket.emit(`update`, getUpdate());

  const loggedIn = guest => ({
    User: guest,
    loggedIn: true,
    library: getLibrary(),
    spotify: spotifyservice.isLoggedIn()
  });

  socket.on(`init`, ({ id } = {}) => {
    if (!id) return;
    socket.userId = id;
    const user = User.findOrCreate(id);

    if (user.user_name && user.user_name.trim() && user.profile_pic && user.profile_pic.trim()) {
      users = users.filter(usr => usr.id !== id && !!usr.id);
      const guest = {
        user: user.user_name,
        img: user.profile_pic,
        id
      };
      socket.username = guest.user;
      users.push(guest);
      socket.emit(`init`, loggedIn(guest));
    } else {
      //Notify the front end that the user needs to identify themselves
      socket.emit(`init`, {
        User: null,
        loggedIn: false
      });
    }
    updateClients();
  });

  socket.on(`kickuser`, ({ userKicked, Kicker }) => {
    //if(Kicker is admin)
    io.emit(`kicked`, { userKicked, Kicker });
  });

  socket.on(`identify`, data => {
    const id = socket.userId || data.id;
    if (data.username && data.icon && id) {
      users = users.filter(usr => usr.id !== id && usr.id);
      const userData = {
        user: data.username,
        img: data.icon,
        id
      };
      users.push(userData);
      User.findOrCreate(id);
      User.updateProfile(id, userData.user, userData.img);
      socket.username = data.username;
      socket.emit(`init`, loggedIn(userData));
    }

    updateClients();
  });

  // ---- queue ----
  socket.on(`queue`, song => {
    const track = cleanTrack(song);
    if (!track) return socket.emit(`queueError`);
    const items = [engine.add(track, socket.userId)];
    Player.afterAdd(items);
    enrichUrlTracks(items);
  });

  socket.on(`queueMultiple`, songArray => {
    const tracks = cleanTracks(songArray);
    if (!tracks.length) return socket.emit(`queueError`);
    Player.afterAdd(engine.addMany(tracks, socket.userId));
  });

  socket.on(`playNext`, song => {
    const track = cleanTrack(song);
    if (!track) return socket.emit(`playNextError`);
    const items = [engine.playNext(track, socket.userId)];
    Player.afterAdd(items);
    enrichUrlTracks(items);
  });

  socket.on(`playNextMultiple`, songArray => {
    const tracks = cleanTracks(songArray);
    if (!tracks.length) return socket.emit(`playNextError`);
    Player.afterAdd(engine.playNextMany(tracks, socket.userId));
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
  socket.on(`addToLibrary`, async song => {
    if (song && song.Type && song.ID) {
      try {
        Song.save(await addSongToLibrary(song), socket.userId);
        io.emit(`reloadLibrary`, getLibrary());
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
        users = users.filter(usr => usr.id !== socket.userId && usr.id);
        updateClients();
      }
    }
  });

  socket.on(`getupdate`, () => socket.emit(`update`, getUpdate()));
});

ensureYtdlp()
  .then(() => updateYtdlpInBackground())
  .catch(err => util.log(`yt-dlp unavailable, playback will fail: ${err.message}`));

cache.evict();

server.listen(port, () => {
  util.log(`listening on port ${port}`);
});
