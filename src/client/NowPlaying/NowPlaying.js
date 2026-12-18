import {
  IoChevronDown, IoChevronForward, IoEllipsisHorizontal, IoList, IoMusicalNotes, IoPause, IoPlay,
  IoPlaySkipBack, IoPlaySkipForward, IoRepeat, IoShuffle, IoVolumeMedium
} from "react-icons/io5";
import React, { Component } from "react";
import { AnimatePresence } from "motion/react";
import { AppContext } from "../AppContext";
import { motion } from "motion/react";
import { UserAvatar } from "../Components/avatar";
import { artistLine } from "../Components/songText";
import DragSheet from "../Components/DragSheet";
import { ScrollLock, overlay } from "../Components/motion";
import { BackClose } from "../Components/backStack";
import Marquee from "../Components/Marquee";
import VolumeSlider from "../Components/VolumeSlider";
import { Backdrop, Stage } from "../Components/Stage";
import WaveScrubber from "../Components/WaveScrubber";
import { AutoPick, PICKED, isAutoPick } from "../Components/AutoPick";
import PullToQueue from "./PullToQueue";
import MoreSheet from "./MoreSheet";
import { votesFor } from "../Party/partyTools";
import { LyricsPanel } from "../Lyrics/LyricsView";
import FloatingReactions from "../Reactions/FloatingReactions";
import { wheelVolume } from "../shortcuts";
import "./NowPlaying.css";

const Ctl = ({ className = "", ...props }) => (
  <motion.button type="button" className={`np-ctl ${className}`} whileTap={{ scale: 0.88 }} {...props} />
);

const REPEAT_LABEL = { queue: "Repeat queue", song: "Repeat song" };

class NowPlaying extends Component {
  constructor(props) {
    super(props);

    this.state = { timestamp: this.getTimestamp(), lyricsOpen: false, moreOpen: false };
  }

  // Server position plus the time since it arrived, so the bar moves between heartbeats
  getTimestamp = () => {
    const { positionMs, receivedAt, ticking, duration } = this.props;
    const ms = positionMs + (ticking ? performance.now() - receivedAt : 0);
    return duration > 0 ? Math.min(ms / 1000, duration) : ms / 1000;
  };

  tick = () => this.setState({ timestamp: this.getTimestamp() });

  timer = null;

  startTimer = () => {
    if (!this.timer) this.timer = setInterval(this.tick, 250);
  };

  stopTimer = () => {
    clearInterval(this.timer);
    this.timer = null;
  };

  componentDidMount() {
    if (this.props.ticking) this.startTimer();
  }

  componentWillUnmount() {
    this.stopTimer();
  }

  getSong = context =>
    context && context.Queue && !context.Queue.Empty ? context.Queue.CurrentSong : null;

  componentDidUpdate(prevProps) {
    if (prevProps.receivedAt !== this.props.receivedAt || prevProps.duration !== this.props.duration || prevProps.ticking !== this.props.ticking) {
      this.tick();
    }

    if (prevProps.ticking !== this.props.ticking) {
      this.props.ticking ? this.startTimer() : this.stopTimer();
    }
  }

  setVolume = (ctx, value) => ctx.socket.emit("volume", value);

  wheel = { delta: 0, volume: null, at: 0 };

  // Trackpads send many tiny wheel events, so they add up to one notch before the volume moves
  wheelVolume = (ctx, e) => {
    const now = performance.now();
    const fresh = now - this.wheel.at < 1000 && this.wheel.volume !== null;
    this.wheel.delta += e.deltaY;
    if (Math.abs(this.wheel.delta) < 40) return;
    const next = wheelVolume(fresh ? this.wheel.volume : Number(this.props.volume) || 0, this.wheel.delta);
    this.wheel = { delta: 0, volume: next, at: now };
    this.setVolume(ctx, next);
  };

  renderMeta(song, context) {
    const adder = song.addedBy && context.userById(song.addedBy);
    return (
      <div className="np-meta">
        <Marquee className="np-song">{song.Name || "Unknown track"}</Marquee>
        {artistLine(song) && <Marquee className="np-artist">{artistLine(song)}</Marquee>}
        {!adder && isAutoPick(song) && (
          <div className="np-chip np-chip-auto">
            <AutoPick />
            <span>{PICKED}</span>
          </div>
        )}
        {adder && (
          <div className="np-chip">
            <UserAvatar profile id={adder.id} name={adder.name} version={adder.avatarVersion} size={24} />
            <span>Added by {adder.name || adder.user || "a guest"}</span>
          </div>
        )}
      </div>
    );
  }

  renderSpeaker(context) {
    const active = (context.speakers || []).find(s => s.active);
    if (!active) return null;
    return (
      <div className="np-speaker" title="Playing on this speaker">
        <IoVolumeMedium />
        <span>{active.name}</span>
      </div>
    );
  }

  renderNext(context) {
    const next = context.Queue.NextSong;
    return (
      <div className="np-footer">
        <motion.button type="button" className="np-next" onClick={context.openQueue} whileTap={{ scale: 0.98 }}>
          <div className="np-next-art" style={next && next.Image ? { backgroundImage: `url("${next.Image}")` } : null}>
            {!(next && next.Image) && <IoMusicalNotes />}
          </div>
          <div className="np-next-text">
            <div className="np-next-label">{next ? "Up next" : "End of queue"}</div>
            {next && <div className="np-next-title">{next.Name}</div>}
            {next && <div className="np-next-artist">{artistLine(next)}</div>}
          </div>
          <IoList className="np-next-icon" />
          <IoChevronForward className="np-next-icon" />
        </motion.button>
      </div>
    );
  }

  renderControls(context) {
    const { duration, playing } = this.props;
    const repeat = context.repeatState;
    const loading = !(duration > 0);
    const host = context.isHost;
    return (
      <div className={`np-controls ${host ? "" : "np-controls-guest"}`}>
        {host && (
          <Ctl className="np-ctl-small" aria-label="Shuffle" onClick={() => context.socket.emit("shuffle")}>
            <IoShuffle />
          </Ctl>
        )}
        {host && (
          <Ctl aria-label="Previous track" disabled={!context.Queue.LastSong} onClick={() => context.Queue.LastTrack()}>
            <IoPlaySkipBack />
          </Ctl>
        )}
        <Ctl
          className="np-play"
          aria-label={context.canPause ? (playing ? "Pause" : "Play") : playing ? "Playing" : "Paused"}
          title={context.canPause ? undefined : "Only the host can pause right now"}
          disabled={loading || !context.canPause}
          onClick={context.playPause}
        >
          {loading ? <span className="np-spin" /> : playing ? <IoPause /> : <IoPlay />}
        </Ctl>
        {host && (
          <Ctl aria-label="Next track" disabled={!context.Queue.NextSong} onClick={() => context.Queue.SkipTrack()}>
            <IoPlaySkipForward />
          </Ctl>
        )}
        {host && (
          <Ctl
            className={`np-ctl-small ${repeat ? "np-ctl-on" : ""}`}
            aria-label={REPEAT_LABEL[repeat] || "Repeat off"}
            aria-pressed={!!repeat}
            onClick={() => context.socket.emit("repeat")}
          >
            <IoRepeat />
            {repeat === "song" && <span className="np-ctl-badge">1</span>}
          </Ctl>
        )}
      </div>
    );
  }

  renderTools(context, song) {
    const votes = context.settings.voteSkip ? votesFor(context.skipVotes, song.queueId).votes.length : 0;
    return (
      <button type="button" className="np-icon-btn" aria-label={votes ? `Actions. ${votes} skip votes` : "Actions"} title="More" onClick={() => this.setState({ moreOpen: true })}>
        <IoEllipsisHorizontal />
        {votes > 0 && <span className="np-more-badge">{votes}</span>}
      </button>
    );
  }

  // Hiding lyrics on the TV hides them on phones too, so this phone's toggle starts over
  setTvLyrics = (context, value) => {
    context.setSetting("lyrics", value);
    if (!value) this.setState({ lyricsOpen: false });
  };

  renderBody(context, song) {
    const { duration, playing, ticking } = this.props;
    const spinning = duration > 0 && playing;
    const showLyrics = this.state.lyricsOpen && context.settings.lyrics;
    return (
      <div className="np-body">
        {showLyrics ? (
          <div className="np-stage-wrap">
            <LyricsPanel song={song} seconds={this.state.timestamp} />
          </div>
        ) : (
          <div className="np-stage-wrap">
            <Stage image={song.Image} spinning={spinning} />
          </div>
        )}
        <div className="np-details">
          {this.renderMeta(song, context)}
          <WaveScrubber
            seed={song.queueId || song.ID || song.Name}
            position={this.state.timestamp}
            duration={duration}
            ticking={ticking}
            readOnly={!context.isHost}
            onSeek={s => context.Queue.Seek(s)}
          />
          {this.renderControls(context)}
          {context.isHost && (
            <div className="np-volume" onWheel={e => this.wheelVolume(context, e)}>
              <VolumeSlider value={Number(this.props.volume) || 0} onChange={v => this.setVolume(context, v)} />
            </div>
          )}
          {this.renderSpeaker(context)}
        </div>
        {this.renderNext(context)}
      </div>
    );
  }

  render() {
    return (
      <AppContext.Consumer>
        {context => {
          const song = context.loading ? null : this.getSong(context);

          return (
            <DragSheet
              className="np"
              onDismiss={this.props.toggleNowPlaying}
              {...overlay().panel}
            >
              {start => (
                <>
                  <ScrollLock />
                  <BackClose onClose={this.props.toggleNowPlaying} />
                  <Backdrop image={song ? song.Image : ""} />
                  <FloatingReactions socket={context.socket} variant="phone" />
                  <PullToQueue onOpen={context.openQueue} onDragDown={start}>
                    <div className="np-header np-grab" onPointerDown={start}>
                      <button type="button" className="np-icon-btn" aria-label="Close" title="Close" onClick={this.props.toggleNowPlaying}>
                        <IoChevronDown />
                      </button>
                      <div className="np-title">
                        Now Playing
                      </div>
                      <div className="np-actions">
                        {song && this.renderTools(context, song)}
                      </div>
                    </div>
                    {context.loading ? (
                      <div className="np-loading"><span className="np-spin" /></div>
                    ) : song ? (
                      this.renderBody(context, song)
                    ) : (
                      <div className="np-empty">
                        <IoMusicalNotes className="np-empty-icon" />
                        <div>Nothing playing yet</div>
                        <div style={{ fontSize: 13, opacity: 0.7 }}>Add a song from Search to get the party started</div>
                      </div>
                    )}
                  </PullToQueue>
                  <AnimatePresence>
                    {this.state.moreOpen && song && (
                      <MoreSheet
                        key="more"
                        song={song}
                        lyricsOpen={this.state.lyricsOpen}
                        onLyricsPhone={() => this.setState(state => ({ lyricsOpen: !state.lyricsOpen }))}
                        onLyricsTv={value => this.setTvLyrics(context, value)}
                        onClose={() => this.setState({ moreOpen: false })}
                      />
                    )}
                  </AnimatePresence>
                </>
              )}
            </DragSheet>
          );
        }}
      </AppContext.Consumer>
    );
  }
}

export default NowPlaying;
