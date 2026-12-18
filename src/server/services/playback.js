import { EventEmitter } from "node:events";
import { PREFETCH_COUNT, AUTO_SPEAKER_TV } from "../utilities/config.js";
import { logger } from "../utilities/logger.js";

const log = logger(`playback`);

const speakerLog = logger(`speaker`);
const songName = item => (item ? `${item.track.Name}${item.track.Artist ? ` by ${item.track.Artist}` : ``}` : `nothing`);

/**
 * Ties the QueueEngine to the active speaker (a browser page or the TV app).
 * The server never plays audio: it tells the speaker what to load and keeps the
 * authoritative status/position from the speaker's reports.
 *
 * Emits: `change` ({ positionOnly }), `toast` ({ type, message }), `queueEnded` (the item that played last).
 * `stalled` is set while the speaker reports it is stuck buffering or was paused by something other than us.
 */
export class Playback extends EventEmitter {
  constructor({ engine, cache, history = null, loudness = null, now = Date.now, autoTv = AUTO_SPEAKER_TV }) {
    super();
    this.engine = engine;
    this.cache = cache;
    this.history = history;
    this.loudness = loudness;
    this._loaded = null; // { key, queueId } of what the speaker was last told to load
    this._now = now;
    this.autoTv = autoTv;
    this.status = `idle`; // idle | loading | playing | paused | ended
    this.wantPlay = true;
    this.stalled = false;
    this.positionMs = 0;
    this.durationMs = 0;
    this.atServerTime = now();
    this.volume = 100;
    this.speakers = []; // registered order
    this.activeId = null;
    this._loadToken = 0;
    this._failures = 0;
    this._badTracks = new Set();
    engine.on(`change`, () => this._prefetch());
    // A measurement that lands mid-song applies from the next play, so the level never jumps during a track
  }

  // ---- speakers ----

  get speaker() {
    return this.speakers.find(s => s.id === this.activeId) ?? null;
  }

  // The first speaker becomes active; later ones wait on standby until a host selects them.
  // A TV takes over from a plain browser speaker, because at a party the TV should win.
  registerSpeaker(socket, name, kind) {
    const previous = this.speaker;
    const isTv = kind === `tv`;
    this.speakers = this.speakers.filter(s => s.id !== socket.id);
    this.speakers.push({ id: socket.id, name: name || `Speaker`, kind: isTv ? `tv` : `browser`, socket });
    const tvTakeover = this.autoTv && isTv && previous?.kind !== `tv`;
    const standby = previous && previous.id !== socket.id && !tvTakeover;
    speakerLog.info(`speaker registered`, { name: name || socket.id, kind: isTv ? `tv` : `browser`, active: !standby, count: this.speakers.length });
    if (standby) return this._changed();
    this.activeId = socket.id;
    this._speakerChanged(previous);
  }

  // The TV has no profile, so its remote may only drive playback while it is the active speaker
  isActiveTv(socketId) {
    return this.activeId === socketId && this.speaker?.kind === `tv`;
  }

  control(socketId, action) {
    if (!this.isActiveTv(socketId)) return false;
    const actions = { playpause: () => this.toggle(), next: () => this.next(), prev: () => this.prev() };
    if (!Object.hasOwn(actions, action)) return false;
    actions[action]();
    return true;
  }

  selectSpeaker(id) {
    const next = this.speakers.find(s => s.id === id);
    if (!next) return false;
    if (next.id === this.activeId) return true;
    const previous = this.speaker;
    this.activeId = next.id;
    speakerLog.info(`speaker selected`, { name: next.name, from: previous?.name ?? `none` });
    this._speakerChanged(previous);
    return true;
  }

  removeSpeaker(socketId) {
    const wasActive = this.activeId === socketId;
    const before = this.speakers.length;
    const leaving = this.speakers.find(s => s.id === socketId);
    if (leaving) speakerLog.info(`speaker left`, { name: leaving.name, active: wasActive });
    this.speakers = this.speakers.filter(s => s.id !== socketId);
    if (wasActive) {
      this.activeId = this.speakers[this.speakers.length - 1]?.id ?? null;
      speakerLog.info(this.speaker ? `falling back to another speaker` : `no speaker connected`, this.speaker ? { name: this.speaker.name } : undefined);
      this._speakerChanged(null);
    } else if (this.speakers.length !== before) {
      this._changed();
    }
  }

  _speakerChanged(previous) {
    if (previous && previous.id !== this.speaker?.id) previous.socket.emit(`speaker:pause`);
    this.stalled = false;
    if (this.engine.current && this.status !== `idle` && this.status !== `ended`) {
      const pos = this.getPositionMs();
      this._load(pos, this.wantPlay);
    }
    this._changed();
  }

  _send(event, payload) {
    this.speaker?.socket.emit(event, payload);
  }

  // ---- state ----

  getPositionMs() {
    if (this.status !== `playing`) return this.positionMs;
    const pos = this.positionMs + (this._now() - this.atServerTime);
    return this.durationMs ? Math.min(pos, this.durationMs) : pos;
  }

  state() {
    return {
      status: this.status,
      playing: !this.stalled && (this.status === `playing` || (this.status === `loading` && this.wantPlay)),
      stalled: this.stalled,
      positionMs: this.getPositionMs(),
      durationMs: this.durationMs,
      volume: this.volume,
      speaker: this.speaker?.name ?? null,
      speakerCount: this.speakers.length,
      speakers: this.speakers.map(({ id, name, kind }) => ({ id, name, kind, active: id === this.activeId }))
    };
  }

  /** Whether the party wants music right now, paused by nobody; this is what survives a restart. */
  wantsToPlay() {
    return this.wantPlay && this.status !== `idle` && this.status !== `ended`;
  }

  _changed(positionOnly = false) {
    this.emit(`change`, { positionOnly });
  }

  _toast(message) {
    this.emit(`toast`, { type: `error`, message });
  }

  _setPosition(ms) {
    this.positionMs = ms;
    this.atServerTime = this._now();
  }

  // ---- loading ----

  async _load(positionMs = 0, autoplay = true) {
    const item = this.engine.current;
    const token = ++this._loadToken;
    this.stalled = false;
    if (!item) {
      this._send(`speaker:pause`);
      this.status = `idle`;
      this._setPosition(0);
      this.durationMs = 0;
      this._changed();
      return;
    }
    this.wantPlay = autoplay;
    this.status = `loading`;
    this._setPosition(positionMs);
    this.durationMs = (item.track.Length || 0) * 1000;
    this._changed();

    log.debug(`loading`, { song: songName(item), at: Math.round(positionMs / 1000) + `s`, autoplay });
    const started = this._now();
    let media;
    try {
      media = await this.cache.ensure(item.track);
    } catch (err) {
      if (token !== this._loadToken) return;
      return this._failed(item, err);
    }
    if (token !== this._loadToken) return;
    this._failures = 0;
    if (!this.speaker) {
      log.warn(`ready but no speaker connected`, { song: songName(item) });
      this._toast(`No speaker connected. Open /speaker on the PC or the TV app.`);
      return; // stays `loading`; a speaker registering re-triggers the load
    }
    this.status = this.wantPlay ? `playing` : `paused`;
    this._setPosition(positionMs);
    this.loudness?.schedule(media.key, media.path);
    this._loaded = { key: media.key, queueId: item.queueId };
    log.info(this.wantPlay ? `now playing` : `loaded paused`, { song: songName(item), speaker: this.speaker.name, tookMs: this._now() - started });
    this._send(`speaker:load`, {
      url: `/media/${media.key}`,
      queueId: item.queueId,
      positionMs,
      autoplay: this.wantPlay,
      gainDb: this.loudness?.gainFor(media.key) ?? 0
    });
    this._send(`speaker:volume`, { level: this.volume });
    this._changed();
    this._prefetch();
  }

  /** Tell the speaker the loudness gain of what it is playing (a measurement finished or the setting changed). */
  refreshGain() {
    if (!this._loaded || this._loaded.queueId !== this.engine.current?.queueId) return;
    this._send(`speaker:gain`, { queueId: this._loaded.queueId, gainDb: this.loudness?.gainFor(this._loaded.key) ?? 0 });
  }

  _failed(item, err) {
    log.error(`couldn't play song`, { song: songName(item), type: item.track.Type, error: err.message });
    this._badTracks.add(`${item.track.Type}:${item.track.ID}`);
    this._toast(`Couldn't play "${item.track.Name}", skipping it`);
    this._failures += 1;
    if (this._failures > this.engine.length) {
      this.status = `ended`;
      this._failures = 0;
      this._changed();
      return;
    }
    // On repeat-song a broken track would loop forever, so skip with a plain next().
    const next = this.engine.repeat === `song` ? this.engine.next() : this.engine.advance()?.item;
    if (next) this._load(0, true);
    else {
      this.status = `ended`;
      this._changed();
    }
  }

  /** Warm the cache for the current and next songs, e.g. once yt-dlp is ready after a restore. */
  warm() {
    this._prefetch();
  }

  _prefetch() {
    const current = this.engine.current;
    if (!current || this.status === `idle`) return;
    const tracks = [current, ...this.engine.upcoming(PREFETCH_COUNT)]
      .map(i => i.track)
      .filter(t => !this._badTracks.has(`${t.Type}:${t.ID}`));
    Promise.allSettled(tracks.map(t => this.cache.resolve(t))).then(results => {
      this.cache.setPinned(results.filter(r => r.status === `fulfilled`).map(r => r.value.key));
    });
    // Skip the current track; _load is already ensuring it.
    this.cache.prefetch(tracks.slice(1));
  }

  // ---- speaker -> server ----

  onPosition(socketId, { positionMs, durationMs, queueId } = {}) {
    if (this.speaker?.id !== socketId) return;
    if (queueId && queueId !== this.engine.current?.queueId) return;
    if (this.status !== `playing` && this.status !== `paused`) return;
    if (Number.isFinite(positionMs)) this._setPosition(positionMs);
    if (Number.isFinite(durationMs) && durationMs > 0) this.durationMs = durationMs;
    if (this.status === `playing`) this.history?.progress(this.engine.current, positionMs, durationMs);
    this._changed(true);
  }

  onEnded(socketId, { queueId } = {}) {
    if (this.speaker?.id !== socketId) return;
    if (queueId && queueId !== this.engine.current?.queueId) return;
    this.history?.finish(`completed`, this.engine.current);
    const last = this.engine.current;
    log.info(`song ended`, { song: songName(last) });
    const next = this.engine.advance();
    if (next) this._load(0, true);
    else {
      this.status = `ended`;
      this._setPosition(this.durationMs);
      this._changed();
      this.emit(`queueEnded`, last);
    }
  }

  onError(socketId, { message } = {}) {
    if (this.speaker?.id !== socketId) return;
    const item = this.engine.current;
    speakerLog.warn(`speaker reported an error`, { speaker: this.speaker.name, error: message || `unknown` });
    if (item) this._failed(item, new Error(message || `speaker error`));
  }

  onSpeakerState(socketId, { queueId, state } = {}) {
    if (this.speaker?.id !== socketId) return;
    if (queueId && queueId !== this.engine.current?.queueId) return;
    const stalled = state === `stalled`;
    if (!stalled && state !== `playing`) return;
    if (stalled === this.stalled) return;
    this.stalled = stalled;
    const fields = { speaker: this.speaker.name, song: songName(this.engine.current), at: Math.round(this.getPositionMs() / 1000) + `s` };
    if (stalled) speakerLog.warn(`speaker stalled`, fields);
    else speakerLog.info(`speaker recovered`, fields);
    this._changed();
  }

  // ---- controls ----

  pause() {
    this.wantPlay = false;
    this.stalled = false;
    if (this.status === `playing`) {
      this._setPosition(this.getPositionMs());
      this.status = `paused`;
      this._send(`speaker:pause`);
    }
    this._changed();
  }

  /** Pick up a restored queue: paused at the saved spot, loading into a speaker once one is there (playing if it was before). */
  restore({ positionMs = 0, volume = this.volume, playing = false } = {}) {
    const item = this.engine.current;
    this.volume = volume;
    if (!item) return;
    // Old saves have no playing flag and stay paused
    this.wantPlay = playing === true;
    this.status = `paused`;
    this._loaded = null;
    this._setPosition(positionMs);
    this.durationMs = (item.track.Length || 0) * 1000;
    this._changed();
    this._prefetch();
  }

  resume() {
    this.wantPlay = true;
    if (this.status === `paused` && this._loaded?.queueId !== this.engine.current?.queueId) {
      this._load(this.positionMs, true);
    } else if (this.status === `paused`) {
      this._setPosition(this.positionMs);
      this.status = `playing`;
      this._send(`speaker:resume`);
      this._changed();
    } else if (this.status === `idle` || this.status === `ended`) {
      if (this.engine.current) this._load(0, true);
    } else {
      this._changed();
    }
  }

  toggle() {
    if (this.status === `playing` || (this.status === `loading` && this.wantPlay)) this.pause();
    else this.resume();
  }

  seek(positionMs) {
    if (!this.engine.current || this.status === `idle`) return;
    let ms = Math.max(0, positionMs);
    if (this.durationMs) ms = Math.min(ms, this.durationMs);
    if (this.status === `ended`) return this._load(ms, true);
    this._setPosition(ms);
    this._send(`speaker:seek`, { positionMs: ms });
    this._changed();
  }

  setVolume(level) {
    this.volume = Math.max(0, Math.min(100, Math.round(Number(level)) || 0));
    this._send(`speaker:volume`, { level: this.volume });
    this._changed();
  }

  next() {
    if (!this.engine.next()) return;
    this.history?.finish(`skipped`);
    this._load(0, true);
  }

  prev() {
    // Like most players: restart the song if it's already well underway.
    if (this.getPositionMs() > 3000 || !this.engine.prev()) {
      if (this.engine.current) this.seek(0);
      return;
    }
    this.history?.finish(`skipped`);
    this._load(0, true);
  }

  jumpTo(queueId) {
    if (!this.engine.jumpTo(queueId)) return;
    this.history?.finish(`skipped`);
    this._load(0, true);
  }

  /** Call after items were added; starts playback if nothing is playing. */
  afterAdd(items) {
    if (!items.length) return;
    if (this.status === `idle` || this.status === `ended`) {
      this.engine.jumpTo(items[0].queueId);
      this._load(0, true);
    }
  }

  /** Call after engine.remove(). */
  afterRemove(result) {
    if (!result?.wasCurrent) return;
    this.history?.finish(`skipped`);
    this._load(0, this.wantPlay);
  }

  clear() {
    this.history?.finish(`skipped`);
    this.engine.clear();
    this._send(`speaker:pause`);
    this._load();
  }
}
