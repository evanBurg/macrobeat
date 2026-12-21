import "dotenv/config";
import express from "express";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { Server as SocketServer } from "socket.io";
import { searchroutes, userroutes, mediaroutes, historyroutes, partyroutes, statusroutes, chatroutes, playlistroutes, settingsroutes, lyricsroutes, similarroutes, albumroutes, plexroutes } from "./src/server/routes/index.js";
import { User, Song } from "./src/server/models/index.js";
import { db } from "./src/server/models/db.js";
import { createDbBackup } from "./src/server/services/db-backup.js";
import { createLibrarySync } from "./src/server/services/library-sync.js";
import {
  resolveToYouTube,
  rematchToYouTube,
  lookupTrackFields,
  enrichSong,
  QueueEngine,
  Playback,
  HistoryRecorder,
  AudioCache,
  downloadAudio,
  plexservice,
  ensureYtdlp,
  updateYtdlpInBackground,
  fetchInfo,
  permissions,
  identity,
  social,
  chat,
  playlists,
  settings,
  lyrics,
  reactions as reactionsService,
  linkQueue,
  createVoteSkip,
  createPresenceGrace,
  createActionDedup,
  createIntake,
  duplicateMessage,
  createAutoplay,
  Loudness,
  createParty,
  createHostSecret,
  createHostClaim,
  createDeviceLinks,
  createQueueStore,
  advertiseMdns,
  friendlyUrl,
  startHttps
} from "./src/server/services/index.js";
import pkg from "./package.json" with { type: "json" };
import { util, config, avatarPresets } from "./src/server/utilities/index.js";
import { cleanTrack, cleanTracks } from "./src/server/utilities/track.js";
import { createRateLimiter } from "./src/server/utilities/rate-limit.js";
import { logger, httpLogger, printPrivate } from "./src/server/utilities/logger.js";

const log = logger(`server`);
const socketLog = logger(`socket`);
const queueLog = logger(`queue`);
const playbackLog = logger(`playback`);
const speakerLog = logger(`speaker`);
const partyLog = logger(`party`);

const app = express();
const port = config.PORT;

const engine = new QueueEngine();
const loudness = new Loudness({ enabled: () => settings.get(`normalizeVolume`) });
const cache = new AudioCache({
  download: (url, dir, key) => (url.startsWith(`plex:`) ? plexservice.download(url.slice(5), dir, key) : downloadAudio(url, dir, key)),
  onCached: (key, file) => loudness.schedule(key, file)
});
cache.registerResolver(`spotify`, resolveToYouTube, rematchToYouTube);
cache.registerResolver(`deezer`, resolveToYouTube, rematchToYouTube);
cache.registerResolver(`plex`, track => (plexservice.isPartKey(track.ID) ? `plex:${track.ID}` : null));
const history = new HistoryRecorder({ onChange: () => emitHistoryChanged(), onLibraryChange: () => emitLibraryChanged() });
const Player = new Playback({ engine, cache, history, loudness });
const queueStore = createQueueStore({ engine, player: Player });
const party = createParty({ friendlyUrl: config.MDNS_ENABLED && !config.PUBLIC_URL ? friendlyUrl() : null });
const voteSkip = createVoteSkip();
const deviceLinks = createDeviceLinks();
const reactions = reactionsService.createReactions();
const autoplay = createAutoplay();
const linkLimiter = createRateLimiter({ max: 3, windowMs: 60 * 1000 });
const nameOf = id => (id ? User.findUser(id)?.user_name || `someone` : `Macrobeat`);
const songList = items => items.map(item => item.track.Name).join(`, `);
const intake = createIntake({ engine, settings, nameOf });
const hostSecret = createHostSecret({ getJoinUrl: party.joinUrl });
const hostClaim = createHostClaim({ hostSecret });

app.use(httpLogger);
app.use(express.json({ limit: `5mb` }));

app.use(`/api/search`, searchroutes);
app.use(`/api`, userroutes({ isOnline: id => onlineIds.has(id) }));
app.use(`/api`, historyroutes);
app.use(`/api`, partyroutes(party));
app.use(`/api`, statusroutes);
app.use(`/api`, chatroutes);
app.use(`/api`, playlistroutes);
app.use(`/api`, similarroutes);
app.use(`/api`, albumroutes);
app.use(`/api`, plexroutes);
app.use(`/api`, settingsroutes({ capabilities: () => ({ loudness: loudness.available() }) }));
app.use(`/api`, lyricsroutes({ findTrack: queueId => engine.items.find(it => it.queueId === queueId)?.track }));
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
// Queue and library updates are JSON that shrinks a lot, so bigger messages are compressed
const io = new SocketServer(server, { maxHttpBufferSize: 4e6, perMessageDeflate: { threshold: 2048 } });

const HEARTBEAT_MS = 5000;
const BROADCAST_EVERY_MS = 2000;
// Someone who puts their phone away stays listed this long
const PRESENCE_GRACE_MS = 15 * 60 * 1000;

const onlineIds = new Set();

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
    queueLog.warn(`url metadata lookup failed`, { song: item.track.Name, error: e.message });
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
      queueLog.warn(`queue metadata lookup failed`, { song: item.track.Name, error: e.message });
    }
  });

// Queue items go to guests as the flat song object plus queueId/addedBy
const serializeItem = item => ({
  ...item.track,
  queueId: item.queueId,
  addedBy: item.addedBy,
  addedAt: item.addedAt
});

// Long parties pile up played songs; phones get the recent ones and everything still to come
const PLAYED_SENT = 50;

// Profiles of everyone who added a song, online or not, so "added by" survives them leaving
const getQueuePeople = items => User.findPresent([...new Set(items.map(item => item.addedBy).filter(Boolean))]);

const getQueueState = () => {
  const { items, index } = engine.window(PLAYED_SENT);
  return { queue: items.map(serializeItem), people: getQueuePeople(items), currentSong: index, repeat: engine.repeat };
};

const getPresence = () => ({ users: User.findPresent([...onlineIds]) });

const getPlayback = () => {
  const state = Player.state();
  return { ...state, positionMs: Math.round(state.positionMs) };
};

const emitQueue = (to = io) => to.emit(`queue:state`, getQueueState());

const emitPresence = (to = io) => {
  to.emit(`presence`, getPresence());
  if (to === io) syncVotes();
};

const emitSettings = (to = io) => to.emit(`settings:changed`, { settings: settings.all() });

let lastVotesKey = ``;

const emitVotes = (to = io) => {
  const state = voteSkip.state(onlineIds.size, settings.all());
  if (to === io) lastVotesKey = JSON.stringify(state);
  to.emit(`skip:votes`, state);
};

// Votes follow the current song and the people online; skips once enough agree
const syncVotes = () => {
  const options = settings.all();
  voteSkip.follow(engine.current?.queueId);
  voteSkip.prune(onlineIds);
  if (!options.voteSkip) voteSkip.reset();
  if (JSON.stringify(voteSkip.state(onlineIds.size, options)) !== lastVotesKey) emitVotes();
  if (options.voteSkip && voteSkip.reached(onlineIds.size, options)) Player.next();
};

let lyricsTimer = null;

// Wait for track details to settle before warming the lyrics of the current and next song
const scheduleLyricsPrefetch = () => {
  clearTimeout(lyricsTimer);
  lyricsTimer = setTimeout(() => {
    if (settings.get(`lyrics`)) [engine.current, ...engine.upcoming(1)].filter(Boolean).forEach(item => lyrics.prefetch(item.track));
  }, 1500);
  lyricsTimer.unref();
};

// Everything except the position decides whether a speaker tick is worth broadcasting
const playbackKey = ({ status, playing, durationMs, volume, speaker, speakerCount, speakers }) =>
  JSON.stringify([status, playing, durationMs, volume, speaker, speakerCount, speakers]);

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
  emitSettings(socket);
  emitVotes(socket);
};

const actionDedup = createActionDedup();

const presenceGrace = createPresenceGrace({
  graceMs: PRESENCE_GRACE_MS,
  onExpire: id => {
    if (socketsOf(id).length) return;
    onlineIds.delete(id);
    User.touch(id);
    emitPresence();
  }
});

const setOnline = id => {
  presenceGrace.cancel(id);
  onlineIds.add(id);
  emitPresence();
};

// Kicks and removals take effect at once, with no grace period
const setOffline = id => {
  presenceGrace.cancel(id);
  onlineIds.delete(id);
};

const toClientUser = user => ({
  id: user.unique_id,
  user: user.user_name,
  avatarVersion: user.avatar_version,
  avatarPreset: user.avatar_preset,
  role: user.account_type
});

const socketsOf = userId => [...io.sockets.sockets.values()].filter(s => s.userId === userId);

// A null audience is everyone
const emitTo = (userIds, event, payload) =>
  userIds ? io.sockets.sockets.forEach(s => userIds.includes(s.userId) && s.emit(event, payload)) : io.emit(event, payload);

const toast = (to, message, type = `error`) => to.emit(`toast`, { type, message });

const dropBanned = (socket, userId) => {
  socket.emit(`kicked`, { userKicked: userId, Kicker: null });
  socket.disconnect(true);
};


engine.on(`change`, () => {
  queueStore.schedule();
  emitQueue();
  syncVotes();
  scheduleLyricsPrefetch();
  prepareSimilar();
});

// The speaker reports its position about once a second; guests only hear about it in the heartbeat
Player.on(`change`, ({ positionOnly }) => {
  queueStore.schedule();
  if (positionOnly && playbackKey(Player.state()) === lastPlaybackKey) return;
  emitPlayback();
});

setInterval(() => {
  if (Player.status === `playing`) emitPlayback();
}, HEARTBEAT_MS);

Player.on(`toast`, toast => io.emit(`toast`, toast));

// While the last song in the queue plays, the similar song after it is picked, given catalog art and downloaded,
// so it starts straight away when the queue runs out
let similarPick = null;

const prepareSimilar = () => {
  const current = engine.current;
  if (!settings.get(`autoplaySimilar`) || !current || engine.upcoming(1).length > 0) return;
  if (similarPick?.afterQueueId === current.queueId) return;
  const pickTrack = async () => {
    const track = await autoplay.pick({ last: current.track, queued: engine.items.map(item => item.track) });
    if (!track) return null;
    const fields = await lookupTrackFields(track).catch(() => null);
    const ready = fields ? { ...track, ...fields } : track;
    cache.prefetch([ready]);
    return ready;
  };
  similarPick = { afterQueueId: current.queueId, track: pickTrack().catch(() => null) };
};

// Out of songs: with autoplay on, queue a related one unless something else got queued meanwhile
Player.on(`queueEnded`, async last => {
  if (!settings.get(`autoplaySimilar`)) return;
  const early = similarPick?.afterQueueId === last.queueId ? similarPick.track : null;
  similarPick = null;
  const track = (await early) ?? (await autoplay.pick({ last: last.track, queued: engine.items.map(item => item.track) }));
  const stillEnded = Player.status === `ended` && engine.current?.queueId === last.queueId && engine.upcoming(1).length === 0;
  if (!track || !stillEnded || !settings.get(`autoplaySimilar`)) return;
  const items = engine.addMany([track], null);
  Player.afterAdd(items);
  enrichQueueItems(items);
});

const librarySync = createLibrarySync({ load: () => Song.getLibrary() });

// Phones keep the library on the device, so they only hear what changed
const sendLibraryChanges = () => {
  const delta = librarySync.change();
  if (!delta) return;
  io.sockets.sockets.forEach(s => (s.libraryVersion = delta.version));
  io.emit(`library:delta`, delta);
};

// Songs get added to the library as they play, so tell everyone at most once per BROADCAST_EVERY_MS
const emitHistoryChanged = util.throttle(() => io.emit(`history:changed`), BROADCAST_EVERY_MS);
const emitLibraryChanged = util.throttle(sendLibraryChanges, BROADCAST_EVERY_MS);
const emitPlaylistsChanged = util.throttle(() => io.emit(`playlists:changed`), 1000);

// Changes on every restart, so a TV left running picks up new code by reloading
const bootId = crypto.randomUUID();

io.on(`connection`, socket => {
  socket.emit(`server:hello`, { bootId });
  socketLog.debug(`connected`, { socket: socket.id, address: socket.handshake.address });
  emitAll(socket);

  // The client sends its id with every (re)connect, so it is known before any other event
  // A device still on a profile that was merged away switches to the merged one and reloads
  const movedTo = id => {
    const to = typeof id === `string` ? User.aliasOf(id) : null;
    if (to) socket.emit(`link:done`, { id: to });
    return !!to;
  };

  const handshakeId = socket.handshake.auth?.id;
  if (typeof handshakeId === `string` && handshakeId && !movedTo(handshakeId)) {
    const known = User.findUser(handshakeId);
    if (known?.banned) dropBanned(socket, handshakeId);
    else {
      socket.userId = handshakeId;
      if (permissions.isIdentified(known)) setOnline(handshakeId);
      socketLog.info(`connected`, { who: known?.user_name || `new guest`, socket: socket.id });
    }
  }

  // The whole library only goes to a phone whose saved copy is out of date
  const libraryFor = to => {
    sendLibraryChanges();
    const { songs, version } = librarySync.current();
    const stale = to.libraryVersion !== version;
    to.libraryVersion = version;
    return stale ? { library: songs, libraryVersion: version } : { libraryVersion: version };
  };

  const loggedIn = (guest, to = socket) => ({
    User: toClientUser(guest),
    loggedIn: true,
    ...libraryFor(to),
    settings: settings.all(),
    capabilities: { loudness: loudness.available() }
  });

  // Every event goes through the permission rules, checked against the user's current role.
  // Clients that want delivery confirmed send (data, { actionId }, ack); handlers still get just (data, user).
  const on = (event, handler) => {
    if (!permissions.RULES[event]) throw new Error(`no permission rule for ${event}`);
    socket.on(event, (...args) => {
      const ack = typeof args.at(-1) === `function` ? args.pop() : null;
      const [data, meta] = args;
      const reply = result => ack?.(result);
      const user = socket.userId ? User.findUser(socket.userId) : null;
      if (user?.banned) return dropBanned(socket, user.unique_id);
      const verdict = permissions.authorize(event, user);
      if (!verdict.ok) {
        // Not identified yet (a reconnect still in flight): let the client retry instead of scolding
        if (ack && !permissions.isIdentified(user)) return reply({ ok: false, retry: true });
        socketLog.debug(`denied`, { event, who: user?.user_name || `unknown`, reason: verdict.message });
        toast(socket, verdict.message);
        return reply({ ok: false });
      }
      if (!actionDedup.claim(user?.unique_id || socket.id, meta?.actionId)) return reply({ ok: true });
      handler(data ?? undefined, user);
      reply({ ok: true });
    });
  };

  on(`ping:check`, () => {});

  on(`init`, ({ id, libraryVersion } = {}) => {
    if (!id || typeof id !== `string` || movedTo(id)) return;
    socket.userId = id;
    socket.libraryVersion = typeof libraryVersion === `string` ? libraryVersion : null;
    const user = User.findOrCreate(id);
    if (user.banned) return dropBanned(socket, id);

    if (permissions.isIdentified(user)) {
      const guest = identity.electHost(user);
      User.touch(id);
      setOnline(id);
      socket.emit(`init`, loggedIn(guest));
    } else {
      //Notify the front end that the user needs to identify themselves
      socket.emit(`init`, {
        User: null,
        loggedIn: false
      });
    }
  });

  // A name is enough; the avatar stays as it is unless a preset or an upload is sent
  on(`identify`, (data = {}) => {
    const id = socket.userId || data.id;
    if (!socket.userId && movedTo(id)) return;
    if (!id || typeof id !== `string`) return toast(socket, `Couldn't tell who you are. Refresh and try again`);
    const profile = identity.parseIdentify(data);
    if (profile.error) return toast(socket, profile.error);
    const existing = User.findOrCreate(id);
    if (existing.banned) return dropBanned(socket, id);
    socket.userId = id;
    const joining = !permissions.isIdentified(existing);
    const user = identity.electHost(identity.applyProfile(id, profile));
    if (joining) chat.startFresh(id);
    socketLog.info(joining ? `joined the party` : `updated their profile`, { who: user.user_name, role: user.account_type });
    User.touch(id);
    setOnline(id);
    emitQueue();
    // A linked person's other devices pick up the new name and picture too
    socketsOf(id).forEach(s => s.emit(`init`, loggedIn(user, s)));
  });

  on(`getupdate`, () => emitAll(socket));

  // A phone that missed a change asks for the whole library again
  on(`library:get`, () => {
    const { songs, version } = librarySync.current();
    socket.libraryVersion = version;
    socket.emit(`library:full`, { songs, version });
  });

  on(`kickuser`, ({ userId } = {}, host) => {
    const target = typeof userId === `string` ? User.findUser(userId) : null;
    if (!permissions.isIdentified(target)) return toast(socket, `Couldn't find that person`);
    if (target.unique_id === host.unique_id) return toast(socket, `You can't kick yourself`);
    User.setBanned(target.unique_id, true);
    socketsOf(target.unique_id).forEach(s => dropBanned(s, target.unique_id));
    setOffline(target.unique_id);
    emitPresence();
    if (social.clearStatus(host, target.unique_id).cleared) io.emit(`status:changed`, { userId: target.unique_id, status: null });
  });

  // Unlike a kick this forgets them entirely; they can come back as someone new
  on(`user:remove`, ({ userId } = {}, host) => {
    const target = typeof userId === `string` ? User.findUser(userId) : null;
    if (!target) return toast(socket, `Couldn't find that person`);
    if (target.unique_id === host.unique_id) return toast(socket, `You can't remove yourself`);
    if (permissions.isHost(target) && User.countHosts() <= 1) return toast(socket, `There must always be at least one host`);
    User.removeUser(target.unique_id);
    socketsOf(target.unique_id).forEach(s => s.emit(`user:removed`));
    setOffline(target.unique_id);
    emitPresence();
    io.emit(`status:changed`, { userId: target.unique_id, status: null });
  });

  on(`user:unban`, ({ userId } = {}) => {
    if (typeof userId === `string` && User.findUser(userId)) User.setBanned(userId, false);
  });

  on(`user:setRole`, ({ userId, role } = {}) => {
    const target = typeof userId === `string` ? User.findUser(userId) : null;
    const verdict = permissions.canSetRole(target, role, User.countHosts());
    if (!verdict.ok) return toast(socket, verdict.message);
    if (target.account_type === role) return;
    User.setRole(target.unique_id, role);
    emitPresence();
    socketsOf(target.unique_id).forEach(s =>
      toast(s, role === permissions.HOST ? `You're now a host` : `You're no longer a host`, `info`)
    );
  });

  on(`host:claim`, ({ secret } = {}, user) => {
    if (permissions.isHost(user)) {
      toast(socket, `You're already a host`, `info`);
      return socket.emit(`host:claimed`);
    }
    const verdict = hostClaim.check({ userId: user.unique_id, address: socket.handshake.address, secret });
    if (!verdict.ok) {
      toast(socket, verdict.message);
      return socket.emit(`host:claimFailed`);
    }
    User.setRole(user.unique_id, permissions.HOST);
    emitPresence();
    socketsOf(user.unique_id).forEach(s => toast(s, `You're now a host`, `info`));
    socket.emit(`host:claimed`);
  });

  on(`link:create`, (data, user) => {
    const result = deviceLinks.create(user.unique_id);
    if (!result.ok) return toast(socket, result.message);
    partyLog.info(`link code made`, { who: user.user_name });
    socket.emit(`link:code`, { code: result.code, expiresAt: result.expiresAt });
  });

  // Folds one person into another and moves their devices over
  const foldInto = (fromId, toId) => {
    const merged = User.merge(fromId, toId);
    engine.reassign(fromId, toId);
    voteSkip.rename(fromId, toId);
    const moved = socketsOf(fromId);
    moved.forEach(s => (s.userId = toId));
    setOffline(fromId);
    if (moved.length) setOnline(toId);
    moved.forEach(s => s.emit(`link:done`, { id: toId }));
    socketsOf(toId).filter(s => !moved.includes(s)).forEach(s => s.emit(`init`, loggedIn(merged, s)));
    io.emit(`status:changed`, { userId: fromId, status: null });
    emitQueue();
    emitPresence();
    emitHistoryChanged();
    emitLibraryChanged();
    emitPlaylistsChanged();
    queueStore.flush();
    return merged;
  };

  // The device sending this becomes the code owner's person: its profile folds into theirs
  on(`link:redeem`, ({ code } = {}) => {
    const fromId = socket.userId;
    if (!fromId) return toast(socket, `Couldn't tell who you are. Refresh and try again`);
    const result = deviceLinks.redeem(code, fromId);
    if (!result.ok) {
      socket.emit(`link:failed`, { message: result.message });
      return toast(socket, result.message);
    }
    const ownerId = result.ownerId;
    const old = User.findUser(fromId);
    try {
      const merged = foldInto(fromId, ownerId);
      partyLog.info(`linked a device`, { who: merged.user_name, was: old?.user_name || `new guest` });
    } catch (err) {
      partyLog.error(`couldn't link devices`, { error: err.message });
      socket.emit(`link:failed`, { message: `Couldn't link the devices` });
      toast(socket, `Couldn't link the devices`);
    }
  });

  on(`user:merge`, ({ fromId, intoId } = {}, host) => {
    const find = id => (typeof id === `string` ? User.findUser(id) : null);
    const from = find(fromId);
    const into = find(intoId);
    const verdict = permissions.canMerge(from, into);
    if (!verdict.ok) return toast(socket, verdict.message);
    try {
      foldInto(from.unique_id, into.unique_id);
    } catch (err) {
      partyLog.error(`couldn't merge people`, { error: err.message });
      return toast(socket, `Couldn't merge them`);
    }
    partyLog.info(`merged two people`, { by: host.user_name, from: from.user_name, into: into.user_name });
    toast(socket, `Merged into ${into.user_name}`, `info`);
  });

  // ---- queue ----
  // `announce` is off where the caller sends its own "Added n from X" toast
  const finishAdd = ({ items, duplicates, limited }, requested, user, announce = true) => {
    if (limited) toast(socket, limited);
    if (duplicates.length) toast(socket, duplicateMessage(duplicates, requested), items.length ? `info` : `error`);
    if (!items.length) return items;
    queueLog.info(`added`, { by: user.user_name, count: items.length, songs: songList(items) });
    if (announce) toast(socket, items.length === 1 ? `Added ${items[0].track.Name}` : `Added ${items.length} songs`, `info`);
    Player.afterAdd(items);
    enrichQueueItems(items);
    return items;
  };

  on(`queue`, (song, user) => {
    const track = cleanTrack(song);
    if (!track) return socket.emit(`queueError`);
    finishAdd(intake.add(user, [track]), 1, user);
  });

  on(`queueMultiple`, (songArray, user) => {
    const tracks = cleanTracks(songArray);
    if (!tracks.length) return socket.emit(`queueError`);
    finishAdd(intake.add(user, tracks), tracks.length, user);
  });

  on(`queueUrl`, async (data, user) => {
    const url = util.asObject(data).url;
    if (typeof url !== `string` || url.length > 2000) return toast(socket, `That doesn't look like a link`);
    if (!linkLimiter.take(user.unique_id)) return toast(socket, `Slow down, you can paste 3 links a minute`);
    try {
      const result = await linkQueue.linkToTracks(url);
      if (!result.tracks) return toast(socket, result.message, result.type);
      const items = finishAdd(intake.add(user, result.tracks), result.tracks.length, user, !result.playlist);
      if (result.playlist && items.length) toast(socket, `Added ${items.length} songs from ${result.playlist}`, `info`);
    } catch (e) {
      queueLog.warn(`couldn't read a pasted link`, { by: user.user_name, error: e.message });
      toast(socket, `Couldn't read that link`);
    }
  });

  on(`playNext`, (song, user) => {
    // A song already in the queue moves up instead of being added twice
    const queued = song?.queueId && engine.items.find(it => it.queueId === song.queueId);
    if (queued) {
      const verdict = permissions.canRemove(user, queued);
      if (!verdict.ok) return toast(socket, `Only hosts can move songs others added`);
      queueLog.info(`moved up next`, { by: user.user_name, song: queued.track.Name });
      engine.moveNext(queued.queueId);
      return;
    }
    const track = cleanTrack(song);
    if (!track) return socket.emit(`playNextError`);
    finishAdd(intake.playNext(user, [track]), 1, user);
  });

  on(`playNextMultiple`, (songArray, user) => {
    const tracks = cleanTracks(songArray);
    if (!tracks.length) return socket.emit(`playNextError`);
    finishAdd(intake.playNext(user, tracks), tracks.length, user);
  });

  on(`removeFromQueue`, (song, user) => {
    if (!song || !song.queueId) return socket.emit(`queueError`);
    const item = engine.items.find(it => it.queueId === song.queueId);
    if (item) {
      const verdict = permissions.canRemove(user, item);
      if (!verdict.ok) return toast(socket, verdict.message);
      queueLog.info(`removed`, { by: user.user_name, song: item.track.Name });
    }
    Player.afterRemove(engine.remove(song.queueId));
  });

  on(`removeFromQueueMultiple`, (songs, user) => {
    const ids = new Set((Array.isArray(songs) ? songs : []).map(song => song?.queueId).filter(Boolean));
    const { allowed, denied } = permissions.splitRemovable(user, engine.items.filter(it => ids.has(it.queueId)));
    if (denied) toast(socket, `Only hosts can remove songs others added`);
    if (!allowed.length) return;
    queueLog.info(`removed`, { by: user.user_name, count: allowed.length, songs: songList(allowed) });
    Player.afterRemove(engine.removeMany(allowed.map(it => it.queueId)));
  });

  on(`reorder`, (newQueue, user) => {
    const order = Array.isArray(newQueue) ? newQueue : [];
    const verdict = permissions.canReorder(user, engine.items, engine.resolveOrder(order));
    if (!verdict.ok) return toast(socket, verdict.message);
    queueLog.info(`reordered`, { by: user.user_name });
    engine.reorder(order);
  });

  on(`clearQueue`, (data, user) => {
    queueLog.info(`cleared the queue`, { by: user.user_name, songs: engine.length });
    Player.clear();
    queueStore.flush();
  });

  on(`shuffle`, (data, user) => {
    queueLog.info(`shuffled`, { by: user.user_name });
    engine.shuffle();
  });

  on(`repeat`, (data, user) => {
    engine.cycleRepeat();
    queueLog.info(`repeat changed`, { by: user.user_name, repeat: engine.repeat });
  });

  on(`jumpTo`, ({ queueId } = {}, user) => {
    playbackLog.info(`jumped to a song`, { by: user.user_name, song: engine.items.find(it => it.queueId === queueId)?.track.Name ?? queueId });
    Player.jumpTo(queueId);
  });

  // ---- transport ----
  // Tells everyone else only when the music really started or stopped, not on a repeated press
  const transport = (event, user, action) => {
    const verdict = permissions.canPause(user, settings.get(`guestsCanPause`));
    if (!verdict.ok) {
      playbackLog.info(`blocked a guest pause`, { by: user.user_name, event });
      return toast(socket, verdict.message);
    }
    const before = Player.wantsToPlay();
    action();
    const after = Player.wantsToPlay();
    if (before === after) return playbackLog.debug(`${event} changed nothing`, { by: user.user_name, status: Player.status });
    playbackLog.info(after ? `hit play` : `paused`, { by: user.user_name, event, song: engine.current?.track.Name });
    const message = after ? `${user.user_name} hit play` : `${user.user_name} paused`;
    io.sockets.sockets.forEach(s => s.userId !== user.unique_id && toast(s, message, `info`));
  };

  on(`play`, (data, user) => transport(`play`, user, () => Player.resume()));

  on(`pause`, (data, user) => transport(`pause`, user, () => Player.pause()));

  on(`playpause`, (data, user) => transport(`playpause`, user, () => Player.toggle()));

  on(`volume`, (volume, user) => {
    Player.setVolume(volume);
    playbackLog.debug(`volume`, { by: user.user_name, level: Player.volume });
  });

  on(`prevTrack`, (data, user) => {
    playbackLog.info(`previous`, { by: user.user_name, from: engine.current?.track.Name });
    Player.prev();
  });

  on(`nextTrack`, (data, user) => {
    playbackLog.info(`skipped`, { by: user.user_name, song: engine.current?.track.Name });
    Player.next();
  });

  on(`scrub`, (data, user) => {
    const ms = data && Number.isFinite(data.positionMs) ? data.positionMs : Number(data && data.timestamp) * 1000;
    if (Number.isFinite(ms)) {
      playbackLog.info(`seeked`, { by: user.user_name, to: Math.round(ms / 1000) + `s` });
      Player.seek(ms);
    } else {
      socket.emit(`scrubError`);
    }
  });

  on(`skip:vote`, (data, user) => {
    if (!settings.get(`voteSkip`)) return toast(socket, `Vote to skip is off`);
    const current = engine.current;
    const { queueId } = util.asObject(data);
    if (!current || (queueId && queueId !== current.queueId)) return;
    voteSkip.follow(current.queueId);
    voteSkip.toggle(user.unique_id);
    playbackLog.debug(`skip vote`, { by: user.user_name, song: current.track.Name });
    syncVotes();
  });

  on(`react`, (data, user) => {
    const { emoji, sticker } = util.asObject(data);
    const result = sticker !== undefined ? reactions.sticker(user.unique_id, sticker) : reactions.react(user.unique_id, emoji);
    if (!result.ok) return toast(socket, result.message);
    io.emit(`reaction`, result.reaction);
  });

  on(`settings:update`, (data, user) => {
    const result = settings.update(data);
    if (!result.ok) return toast(socket, result.message);
    partyLog.info(`setting changed`, { by: user.user_name, key: result.key, value: result.value });
    emitSettings();
    if (result.key === `normalizeVolume`) {
      if (result.value) loudness.scheduleUnmeasured();
      Player.refreshGain();
    }
    if (result.key === `lyrics`) scheduleLyricsPrefetch();
    if (result.key === `autoplaySimilar`) prepareSimilar();
    syncVotes();
  });

  // ---- library ----
  on(`addToLibrary`, song => {
    if (song && song.Type && song.ID) {
      try {
        const record = Song.toRecord(song);
        Song.save(record, socket.userId);
        sendLibraryChanges();
        enrichSong(record, () => sendLibraryChanges());
      } catch (err) {
        log.error(`couldn't save to the library`, { error: err.message });
        socket.emit(`addToLibraryError`);
      }
    } else {
      socket.emit(`addToLibraryError`);
    }
  });

  on(`addToLibraryMultiple`, (songArray, user) => {
    const records = cleanTracks(songArray).slice(0, 100).map(Song.toRecord);
    if (!records.length) return socket.emit(`addToLibraryError`);
    try {
      records.forEach(record => Song.save(record, user.unique_id));
      sendLibraryChanges();
      records.forEach(record => enrichSong(record, () => sendLibraryChanges()));
    } catch (err) {
      log.error(`couldn't save to the library`, { error: err.message });
      socket.emit(`addToLibraryError`);
    }
  });

  on(`removeFromLibrary`, song => {
    if (song && song.Type && song.ID) {
      Song.remove(song.ID, song.Type);
      sendLibraryChanges();
    } else {
      socket.emit(`removeFromLibraryError`);
    }
  });

  const removeMany = songArray => {
    const ids = Array.isArray(songArray) ? songArray.map(song => song.ID).filter(Boolean) : [];

    if (ids.length > 0) {
      Song.removeMany(ids);
      sendLibraryChanges();
    } else {
      socket.emit(`removeFromLibraryError`);
    }
  };

  on(`removeArtistFromLibrary`, removeMany);

  on(`removeAlbumFromLibrary`, removeMany);

  on(`setArtistImage`, ({ name, image }) => {
    Song.setArtistImage(name, image);
    sendLibraryChanges();
  });

  on(`setAlbumImage`, ({ name, image }) => {
    Song.setAlbumImage(name, image);
    sendLibraryChanges();
  });

  // ---- statuses, chat and pokes ----
  on(`status:set`, data => {
    const result = social.setStatus(socket.userId, data);
    if (!result.ok) return toast(socket, result.message);
    io.emit(`status:changed`, { userId: socket.userId, status: result.status });
  });

  on(`status:clear`, (data, user) => {
    const result = social.clearStatus(user, util.asObject(data).userId);
    if (!result.ok) return toast(socket, result.message);
    if (result.cleared) io.emit(`status:changed`, { userId: result.userId, status: null });
  });

  on(`chat:send`, (data, user) => {
    const result = chat.send(user, data);
    if (!result.ok) return toast(socket, result.message);
    emitTo(chat.audience(result.message), `chat:message`, result.message);
  });

  on(`chat:delete`, (data, user) => {
    const result = chat.remove(user, util.asObject(data).id);
    if (!result.ok) return toast(socket, result.message);
    emitTo(chat.audience(result), `chat:deleted`, { id: result.id });
  });

  on(`chat:read`, (data, user) => chat.markRead(user.unique_id, data));

  on(`poke`, (data, user) => {
    const result = social.poke(user.unique_id, util.asObject(data).userId);
    if (!result.ok) return toast(socket, result.message);
    emitTo([result.to], `poked`, { from: user.unique_id });
  });

  // ---- playlists ----
  const playlistResult = (result, onOk) => {
    if (!result.ok) return toast(socket, result.message);
    emitPlaylistsChanged();
    onOk?.(result);
  };

  on(`playlist:create`, (data, user) =>
    playlistResult(playlists.create(user, data), ({ id, name }) => socket.emit(`playlist:created`, { id, name }))
  );

  on(`playlist:rename`, (data, user) => playlistResult(playlists.rename(user, data)));

  on(`playlist:delete`, (data, user) => playlistResult(playlists.remove(user, data)));

  on(`playlist:addTracks`, (data, user) =>
    playlistResult(playlists.addTracks(user, data), ({ added, name }) => toast(socket, `Added ${added} to ${name}`, `info`))
  );

  on(`playlist:removeTrack`, (data, user) => playlistResult(playlists.removeTrack(user, data)));

  on(`playlist:removeTracks`, (data, user) => playlistResult(playlists.removeTracks(user, data)));

  on(`playlist:reorder`, (data, user) => playlistResult(playlists.reorder(user, data)));

  on(`playlist:queue`, (data, user) => {
    const result = playlists.tracksToQueue(data);
    if (!result.ok) return toast(socket, result.message);
    const items = finishAdd(intake.add(user, result.tracks), result.tracks.length, user, false);
    if (items.length) toast(socket, `Queued ${items.length} from ${result.name}`, `info`);
  });

  on(`playlist:saveDay`, (data, user) =>
    playlistResult(playlists.saveDay(user, data), ({ id, name }) => socket.emit(`playlist:created`, { id, name }))
  );

  // ---- speaker protocol ----
  on(`speaker:select`, ({ speakerId } = {}, user) => {
    speakerLog.debug(`speaker select`, { by: user.user_name, speaker: speakerId });
    if (!Player.selectSpeaker(speakerId)) toast(socket, `That speaker isn't connected`);
  });

  on(`speaker:register`, ({ name, kind } = {}) => Player.registerSpeaker(socket, name, kind));

  on(`speaker:position`, data => Player.onPosition(socket.id, data));

  on(`speaker:ended`, data => Player.onEnded(socket.id, data));

  on(`speaker:error`, data => Player.onError(socket.id, data));

  on(`speaker:state`, data => Player.onSpeakerState(socket.id, util.asObject(data)));

  on(`speaker:control`, ({ action } = {}) => {
    if (!Player.control(socket.id, action)) return toast(socket, `Only the TV can use the remote`);
    playbackLog.info(`tv remote`, { action, status: Player.status });
  });

  socket.on(`disconnect`, reason => {
    socketLog.info(`disconnected`, { who: socket.userId ? nameOf(socket.userId) : `device`, socket: socket.id, reason });
    Player.removeSpeaker(socket.id);
    if (socket.userId) {
      const stillHere = [...io.sockets.sockets.values()].some(s => s.userId === socket.userId);
      if (!stillHere && onlineIds.has(socket.userId)) {
        presenceGrace.schedule(socket.userId);
        syncVotes();
      }
    }
  });
});

ensureYtdlp()
  .then(() => {
    Player.warm();
    updateYtdlpInBackground();
  })
  .catch(err => log.error(`yt-dlp unavailable, playback will fail`, { error: err.message }));

cache.evict();

const DAY_MS = 24 * 3600 * 1000;
const pruneChat = () => chat.prune();
pruneChat();
setInterval(pruneChat, DAY_MS).unref();
setInterval(
  () => social.sweepExpired().forEach(userId => io.emit(`status:changed`, { userId, status: null })),
  60 * 1000
).unref();

party.watch(() => io.emit(`party:changed`));

User.healAliases();
queueStore.restore();
if (process.env.DB_FILE !== `:memory:`) createDbBackup({ db, dir: path.join(config.DATA_DIR, `backups`), log: logger(`backup`) }).start();

const reassigned = User.reassignRetiredPresets(avatarPresets.findPreset, avatarPresets.randomPreset);
if (reassigned) log.info(`gave people a new avatar after the preset set changed`, { count: reassigned });

server.listen(port, () => {
  log.info(`listening`, { port, version: pkg.version });
  printPrivate(`host link (keep private): ${hostSecret.claimUrl()}`);
  const stopMdns = advertiseMdns({ port, version: pkg.version });
  const stopHttps = startHttps({ app, io });
  const shutdown = () => {
    stopMdns();
    stopHttps();
    queueStore.flush();
    setTimeout(() => process.exit(0), 300).unref();
  };
  process.on(`SIGINT`, shutdown);
  process.on(`SIGTERM`, shutdown);
});
