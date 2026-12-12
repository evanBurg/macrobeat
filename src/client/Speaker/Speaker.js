import React, { Component } from "react";
import io from "socket.io-client";
import { SpeakerClient } from "./SpeakerClient";
import { DEFAULT_ACCENT, applyAccent, getAccent } from "../Components/accent";
import { UserAvatar } from "../Components/avatar";
import { AutoPick, PICKED, isAutoPick } from "../Components/AutoPick";
import FloatingReactions from "../Reactions/FloatingReactions";
import FloatingChat from "./FloatingChat";
import { AnimatePresence, motion } from "motion/react";
import { overlay } from "../Components/motion";
import TvLyrics, { WithLyrics } from "../Lyrics/TvLyrics";
import { prefetchLyrics } from "../Lyrics/useLyrics";
import { DEFAULT_SETTINGS, hostVoteLabel, votesFor } from "../Party/partyTools";
import { artistLine } from "../Components/songText";
import { Backdrop, Stage } from "../Components/Stage";
import Marquee from "../Components/Marquee";
import WaveScrubber from "../Components/WaveScrubber";
import { JoinCard, JoinUrl } from "./JoinCard";
import { UpNext } from "./UpNext";
import { Here } from "./Here";
import { Notices } from "./Notices";
import { isQueueEnded, tonightRecap } from "./endOfQueue";
import { keepAwake } from "./wakeLock";
import { remoteKeyName, FOCUS_BACK, FOCUS_FORWARD } from "./remoteKeys";
import { IoPlay, IoPause, IoQrCode } from "react-icons/io5";
import "../Components/ui.css";
import "./Speaker.css";

const NEXT_COUNT = 3;
const NEXT_COUNT_WITH_URL = 2;
// A crowd gets the room of one Up Next row so their faces can stay big
const CROWD = 6;
const JOIN_NOTICE_MS = 3000;
const CONTROLS_MS = 6000;
const END_DELAY_MS = 4000;
const SIMILAR_WAIT_MS = 15000;
const SHIFT_MS = 3 * 60 * 1000;
// Small offsets in tenths of a vw, so static elements never sit on the same pixels for long
const SHIFTS = [[0, 0], [6, 4], [-6, 2], [4, -5], [-4, -3]];

class Speaker extends Component {
  constructor(props) {
    super(props);
    this.socket = io();
    this.client = new SpeakerClient({
      socket: this.socket,
      name: props.tv ? "TV" : "Browser",
      kind: props.tv ? "tv" : undefined,
      onChange: patch => this.setState(patch)
    });
    this.state = {
      started: false, blocked: false, queue: [], queuePeople: {}, currentSong: -1, playing: false, speaker: null,
      users: [], positionMs: 0, durationMs: 0, receivedAt: performance.now(), status: "idle", tick: 0,
      party: null, notices: [], qrOpen: false, controls: false, focus: 0, shift: 0,
      settings: DEFAULT_SETTINGS, skipVotes: null, finished: false, gaveUp: false, lastSong: null, recap: ""
    };
  }

  image = null;
  userIds = null;
  noticeSeq = 0;
  timeouts = new Set();

  componentDidMount() {
    const { tv } = this.props;
    this.socket.on("queue:state", this.onQueue);
    this.socket.on("playback", ({ status, playing, speaker, positionMs, durationMs }) =>
      this.setState({ status, playing, speaker, positionMs: positionMs || 0, durationMs: durationMs || 0, receivedAt: performance.now() })
    );
    this.socket.on("presence", this.onPresence);
    this.socket.on("settings:changed", ({ settings }) => this.setState({ settings: { ...DEFAULT_SETTINGS, ...settings } }));
    this.socket.on("skip:votes", skipVotes => this.setState({ skipVotes }));
    this.socket.emit("getupdate");
    this.timer = setInterval(() => this.setState(s => ({ tick: s.tick + 1 })), 250);
    // The Android TV app (and ?speaker=1) can autoplay, so no click is needed there.
    if (this.props.autostart) this.client.start();
    if (!tv) return;
    this.socket.on("connect", this.loadParty);
    // A restarted server may carry new code and art, and nobody is there to refresh the TV by hand
    this.socket.on("server:hello", ({ bootId }) => {
      if (this.bootId && bootId !== this.bootId) window.location.reload();
      this.bootId = bootId;
    });
    this.socket.on("party:changed", this.loadParty);
    this.loadParty();
    this.releaseWake = keepAwake();
    window.macrobeatTv = { onKey: this.onKey };
    window.addEventListener("keydown", this.onKeyDown);
    this.shiftTimer = setInterval(() => this.setState(s => ({ shift: (s.shift + 1) % SHIFTS.length })), SHIFT_MS);
  }

  componentDidUpdate() {
    this.syncEnd();
    this.warmNext();
    const song = this.state.queue[this.state.currentSong];
    const image = song ? song.Image : "";
    if (image === this.image) return;
    this.image = image;
    getAccent(image).then(accent => this.image === image && applyAccent(accent));
  }

  // The next song's cover, accent colour and lyrics load while this one plays, so the change is instant
  warmNext() {
    const { queue, currentSong, settings } = this.state;
    const next = queue[currentSong + 1];
    const key = next ? next.queueId || next.ID : null;
    if (!key || key === this.warmed) return;
    this.warmed = key;
    if (next.Image) {
      new Image().src = next.Image;
      getAccent(next.Image);
    }
    if (this.props.tv && settings.lyrics) prefetchLyrics(next);
  }

  // Four seconds after the queue runs dry the TV leaves the finished song; a new song brings it back
  syncEnd() {
    if (!this.props.tv) return;
    const { status, queue, currentSong } = this.state;
    const ended = isQueueEnded(status, queue, currentSong);
    if (ended === this.wasEnded) return;
    this.wasEnded = ended;
    clearTimeout(this.endTimer);
    clearTimeout(this.giveUpTimer);
    if (!ended) return this.setState({ finished: false, gaveUp: false });
    const lastSong = queue[currentSong];
    this.endTimer = setTimeout(() => {
      this.setState({ finished: true, lastSong });
      this.loadRecap();
      this.giveUpTimer = setTimeout(() => this.setState({ gaveUp: true }), SIMILAR_WAIT_MS);
    }, END_DELAY_MS);
  }

  loadRecap = () => {
    fetch("/api/history?limit=100")
      .then(res => res.json())
      .then(({ items }) => this.setState({ recap: tonightRecap(items) }))
      .catch(() => {});
  };

  componentWillUnmount() {
    clearTimeout(this.endTimer);
    clearTimeout(this.giveUpTimer);
    clearInterval(this.timer);
    clearInterval(this.shiftTimer);
    this.timeouts.forEach(clearTimeout);
    this.releaseWake?.();
    window.removeEventListener("keydown", this.onKeyDown);
    if (window.macrobeatTv?.onKey === this.onKey) delete window.macrobeatTv;
    this.client.stop();
    this.socket.close();
  }

  later(fn, ms) {
    const id = setTimeout(() => {
      this.timeouts.delete(id);
      fn();
    }, ms);
    this.timeouts.add(id);
  }

  loadParty = () => {
    fetch("/api/party")
      .then(res => res.json())
      .then(party => this.setState({ party }))
      .catch(() => {});
  };

  notify(text, ms, avatar, tail) {
    const id = ++this.noticeSeq;
    this.setState(s => ({ notices: [...s.notices, { id, text, tail, avatar }] }));
    this.later(() => this.setState(s => ({ notices: s.notices.filter(n => n.id !== id) })), ms);
  }

  // People who added songs stay known after they leave, so "added by" survives
  onQueue = ({ queue, currentSong, people }) =>
    this.setState(({ queuePeople }) => ({ queue, currentSong, queuePeople: { ...queuePeople, ...Object.fromEntries((people || []).map(u => [u.id, u])) } }));

  onPresence = ({ users }) => {
    const before = this.userIds;
    this.userIds = new Set(users.map(u => u.id));
    this.setState({ users });
    if (!before || !this.props.tv) return;
    const joined = users.filter(u => !before.has(u.id) && u.name);
    if (joined.length === 0) return;
    const [first] = joined;
    const text = joined.length > 1 ? `${first.name} and ${joined.length - 1} more joined` : `${first.name} joined`;
    this.notify(text, JOIN_NOTICE_MS, { id: first.id, name: first.name, version: first.avatarVersion });
  };

  position = () => {
    const { positionMs, receivedAt, status, durationMs } = this.state;
    const ms = positionMs + (status === "playing" ? performance.now() - receivedAt : 0);
    return durationMs > 0 ? Math.min(ms, durationMs) / 1000 : ms / 1000;
  };

  // ---- remote ----

  targets() {
    const { autostart } = this.props;
    return [...(autostart ? ["playpause"] : []), "qr"];
  }

  control(action) {
    if (this.props.autostart) this.socket.emit("speaker:control", { action });
  }

  showControls() {
    clearTimeout(this.controlsTimer);
    this.setState({ controls: true });
    this.controlsTimer = setTimeout(() => this.setState({ controls: false }), CONTROLS_MS);
    this.timeouts.add(this.controlsTimer);
  }

  activate(target) {
    if (target === "playpause") this.control("playpause");
    if (target === "qr") this.setState({ qrOpen: true });
  }

  onKey = name => {
    if (name === "MEDIA_PLAY_PAUSE") return this.control("playpause");
    if (name === "MEDIA_NEXT") return this.control("next");
    if (name === "MEDIA_PREVIOUS") return this.control("prev");
    const { qrOpen, controls } = this.state;
    if (qrOpen) return name === "DPAD_CENTER" && this.setState({ qrOpen: false });
    // The first press only wakes the controls, so a stray press never acts
    if (!controls) return this.showControls();
    this.showControls();
    const targets = this.targets();
    const focus = Math.min(this.state.focus, targets.length - 1);
    if (name === "DPAD_CENTER") return this.activate(targets[focus]);
    if (FOCUS_BACK.includes(name)) this.setState({ focus: Math.max(0, focus - 1) });
    if (FOCUS_FORWARD.includes(name)) this.setState({ focus: Math.min(targets.length - 1, focus + 1) });
  };

  onKeyDown = e => {
    if (e.key === "Escape") return this.setState({ qrOpen: false });
    const name = remoteKeyName(e.key);
    if (!name || e.repeat) return;
    e.preventDefault();
    this.onKey(name);
  };

  // ---- render ----

  renderControls() {
    const { controls, focus, playing } = this.state;
    const targets = this.targets();
    const at = Math.min(focus, targets.length - 1);
    const cls = target => `sp-ctl ${controls && targets[at] === target ? "sp-ctl-focus" : ""}`;
    return (
      <div className={`sp-controls ${controls ? "sp-controls-on" : ""}`}>
        {this.props.autostart && (
          <button type="button" tabIndex={-1} className={cls("playpause")} onClick={() => this.control("playpause")}>
            {playing ? <IoPause /> : <IoPlay />}
            {playing ? "Pause" : "Play"}
          </button>
        )}
        <button type="button" tabIndex={-1} className={cls("qr")} onClick={() => this.activate("qr")}>
          <IoQrCode />
          Show QR fullscreen
        </button>
      </div>
    );
  }

  userById = id => this.state.users.find(u => u.id === id) || this.state.queuePeople[id];

  renderSkipVotes(song) {
    const { settings, skipVotes } = this.state;
    const { votes, needed } = votesFor(skipVotes, song.queueId);
    if (!settings.voteSkip || votes.length === 0) return null;
    return <div className="sp-skip" role="status">{hostVoteLabel({ votes: votes.length, needed })}</div>;
  }

  renderSong(song) {
    const { tv } = this.props;
    const { settings } = this.state;
    if (!tv) return this.renderNow(song, null);
    return <WithLyrics song={song} enabled={settings.lyrics}>{rows => this.renderNow(song, rows)}</WithLyrics>;
  }

  renderNow(song, rows) {
    const { playing, durationMs } = this.state;
    const adder = song.addedBy && this.userById(song.addedBy);
    return (
      <div className={`sp-now ${rows ? "sp-now-lyrics" : ""}`}>
        <motion.div layout="position" className="sp-stage-wrap">
          <motion.div layout className="sp-stage-box">
            <Stage image={song.Image} spinning={durationMs > 0 && playing} />
          </motion.div>
          {this.props.tv && this.renderControls()}
        </motion.div>
        <motion.div layout="position" className="sp-details">
          <motion.div key={song.queueId || song.ID} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <div className="sp-label">
            {!this.props.tv && "Now playing"}
            {adder && (
              <span className="sp-chip">
                <UserAvatar id={adder.id} name={adder.name} version={adder.avatarVersion} size="calc(var(--u) * 2.2)" className="sp-ua" />
                Added by {adder.name || "a guest"}
              </span>
            )}
            {!adder && isAutoPick(song) && (
              <span className="sp-chip">
                <AutoPick size="calc(var(--u) * 2.2)" />
                {PICKED}
              </span>
            )}
          </div>
          <Marquee className="sp-song">{song.Name || "Unknown track"}</Marquee>
          {artistLine(song) && <Marquee className="sp-artist">{artistLine(song)}</Marquee>}
          </motion.div>
        </motion.div>
        {rows && <TvLyrics rows={rows} seconds={this.position()} />}
        <motion.div layout="position" className="sp-wave">
          <WaveScrubber seed={song.queueId || song.ID || song.Name} position={this.position()} duration={durationMs / 1000} ticking={this.state.status === "playing"} onSeek={() => {}} />
          {this.props.tv && this.renderSkipVotes(song)}
        </motion.div>
      </div>
    );
  }

  renderSide() {
    const { tv } = this.props;
    const { party, queue, currentSong, users, settings } = this.state;
    const count = (settings.showJoinUrl ? NEXT_COUNT_WITH_URL : NEXT_COUNT) - (users.length > CROWD ? 1 : 0);
    return (
      <aside className="sp-side">
        {tv && party && (
          <>
            <JoinCard url={party.joinUrl} label="Scan to add songs" />
            {settings.showJoinUrl && <JoinUrl url={party.joinUrl} />}
          </>
        )}
        <UpNext songs={queue.slice(currentSong + 1, currentSong + 1 + count)} more={Math.max(0, queue.length - currentSong - 1 - count)} userById={this.userById} />
        <Here users={users} />
      </aside>
    );
  }

  renderIdle() {
    const { tv } = this.props;
    const { party, settings } = this.state;
    if (!tv) return <h2 className="sp-idle">Nothing playing. Queue a song from your phone.</h2>;
    return (
      <div className="sp-hero">
        <h1 className="sp-hero-name">{party?.name || "Macrobeat"}</h1>
        {party && (
          <>
            <JoinCard url={party.joinUrl} label="Scan to start the party" large />
            {settings.showJoinUrl && <JoinUrl url={party.joinUrl} large />}
          </>
        )}
        <Here users={this.state.users} />
      </div>
    );
  }

  renderEnd() {
    const { party, settings, lastSong, recap, gaveUp, users } = this.state;
    const similar = settings.autoplaySimilar && !gaveUp;
    const adder = lastSong && lastSong.addedBy && this.userById(lastSong.addedBy);
    return (
      <div className="sp-hero sp-end">
        <h1 className={`sp-hero-name ${similar ? "sp-pick" : ""}`}>{similar ? "Picking something similar…" : "Queue's empty"}</h1>
        {party && (
          <>
            <JoinCard url={party.joinUrl} label={similar ? "Scan to add songs" : "Scan to keep the party going"} large />
            {settings.showJoinUrl && <JoinUrl url={party.joinUrl} large />}
          </>
        )}
        {lastSong && (
          <div className="sp-last">
            <span className="sp-last-label">Last played</span>
            <div className="sp-last-art" style={lastSong.Image ? { backgroundImage: `url("${lastSong.Image}")` } : null} />
            <div className="sp-last-text">
              <div className="sp-last-title">{lastSong.Name || "Unknown track"}</div>
              <div className="sp-last-artist">{artistLine(lastSong)}</div>
            </div>
            {adder && <UserAvatar id={adder.id} name={adder.name} version={adder.avatarVersion} size="calc(var(--u) * 2.6)" className="sp-ua" />}
          </div>
        )}
        {recap && <div className="sp-recap">{recap}</div>}
        <Here users={users} />
      </div>
    );
  }

  renderQr() {
    const { party, settings } = this.state;
    return (
      <div className="sp-qr-full" onClick={() => this.setState({ qrOpen: false })}>
        <JoinCard url={party.joinUrl} label="Scan to add songs" large />
        {settings.showJoinUrl && <JoinUrl url={party.joinUrl} large />}
      </div>
    );
  }

  render() {
    const { tv } = this.props;
    const { started, blocked, queue, currentSong, qrOpen, party, notices, shift, finished, status } = this.state;
    const song = queue[currentSong];
    const ended = isQueueEnded(status, queue, currentSong);
    const showEnd = tv && finished && ended;

    if (!tv && !started) {
      return (
        <div className="sp sp-start">
          <Backdrop image="" />
          <h1 className="sp-start-title">Macrobeat speaker</h1>
          <button type="button" className="sp-start-btn" onClick={() => this.client.start()}>
            Start speaker
          </button>
          <div className="sp-small">Click once so the browser allows audio, then leave this page open.</div>
        </div>
      );
    }

    const [dx, dy] = SHIFTS[shift];
    return (
      <div className="sp">
        <Backdrop image={song && !showEnd ? song.Image : ""} />
        {(!song || showEnd) && <div className="sp-ambient" />}
        <div className="sp-content" style={{ "--dx": `${dx / 10}vw`, "--dy": `${dy / 10}vw` }}>
          {!tv && ended ? (
            <h2 className="sp-idle sp-ended">Queue's empty</h2>
          ) : song ? (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={showEnd ? "end" : "play"} className="sp-swap" {...overlay().scrim}>
                {showEnd ? this.renderEnd() : (
                  <div className="sp-layout">
                    {this.renderSong(song)}
                    {this.renderSide()}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          ) : (
            this.renderIdle()
          )}
        </div>
        {tv && <Notices items={notices} />}
        {tv && this.state.settings.chatOnTv && <FloatingChat socket={this.socket} userById={this.userById} />}
        {tv && <FloatingReactions socket={this.socket} variant="tv" userById={this.userById} />}
        {qrOpen && party && this.renderQr()}
        {blocked && (
          <button type="button" className="sp-start-btn sp-blocked" onClick={() => this.client.play()}>
            Tap to enable audio
          </button>
        )}
      </div>
    );
  }
}

export default Speaker;
