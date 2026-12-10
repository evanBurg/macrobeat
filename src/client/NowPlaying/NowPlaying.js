import {
  IoChevronDown, IoChevronForward, IoList, IoMusicalNotes, IoPause, IoPlay,
  IoPlaySkipBack, IoPlaySkipForward, IoRepeat, IoShuffle
} from "react-icons/io5";
import React, { Component } from "react";
import { AppContext } from "../AppContext";
import { AnimatePresence, motion } from "motion/react";
import { avatarUrl } from "../Components/avatar";
import { DEFAULT_ACCENT, getAccent } from "../Components/accent";
import Equalizer from "../Components/Equalizer";
import Marquee from "../Components/Marquee";
import VolumeSlider from "../Components/VolumeSlider";
import WaveScrubber from "../Components/WaveScrubber";
import "./NowPlaying.css";

const Cover = ({ image }) => {
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    setFailed(false);
    if (!image) return;
    const img = new Image();
    img.onerror = () => setFailed(true);
    img.src = image;
  }, [image]);

  return (
    <AnimatePresence initial={false}>
      <motion.div
        key={image || "none"}
        className="np-cover"
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.04 }}
        transition={{ duration: 0.5 }}
      >
        {image && !failed ? (
          <div className="np-cover-img" style={{ backgroundImage: `url("${image}")` }} />
        ) : (
          <div className="np-cover-empty"><IoMusicalNotes /></div>
        )}
      </motion.div>
    </AnimatePresence>
  );
};

const Backdrop = ({ image }) => (
  <div className="np-bg">
    <AnimatePresence initial={false}>
      {image && (
        <motion.div
          key={image}
          className="np-bg-img"
          style={{ backgroundImage: `url("${image}")` }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.9 }}
        />
      )}
    </AnimatePresence>
  </div>
);

const Ctl = ({ className = "", ...props }) => (
  <motion.button type="button" className={`np-ctl ${className}`} whileTap={{ scale: 0.88 }} {...props} />
);

const REPEAT_LABEL = { queue: "Repeat queue", song: "Repeat song" };

class NowPlaying extends Component {
  constructor(props) {
    super(props);

    this.state = {
      accent: DEFAULT_ACCENT,
      timestamp: this.getTimestamp()
    };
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

  image = null;

  syncAccent = context => {
    const song = this.getSong(context);
    const image = song ? song.Image : "";
    if (image === this.image) return;
    this.image = image;
    getAccent(image).then(accent => {
      if (this.image === image && !this.unmounted) this.setState({ accent });
    });
  };

  unmounted = false;

  componentDidMount() {
    if (this.props.ticking) this.startTimer();
  }

  componentWillUnmount() {
    this.unmounted = true;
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

  renderMeta(song, context) {
    const adder = song.addedBy && (context.users || []).find(u => u.id === song.addedBy);
    return (
      <div className="np-meta">
        <Marquee className="np-song">{song.Name || "Unknown track"}</Marquee>
        <Marquee className="np-artist">{song.Artist || "Unknown artist"}</Marquee>
        {song.Album && <Marquee className="np-album">{song.Album}</Marquee>}
        {adder && (
          <div className="np-chip">
            <img src={avatarUrl(adder.id, adder.avatarVersion)} alt="" />
            <span>Added by {adder.name || adder.user || "a guest"}</span>
          </div>
        )}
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
            {next && <div className="np-next-artist">{next.Artist}</div>}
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
    return (
      <div className="np-controls">
        <Ctl className="np-ctl-small" aria-label="Shuffle" onClick={() => context.socket.emit("shuffle")}>
          <IoShuffle />
        </Ctl>
        <Ctl aria-label="Previous track" disabled={!context.Queue.LastSong} onClick={() => context.Queue.LastTrack()}>
          <IoPlaySkipBack />
        </Ctl>
        <Ctl
          className="np-play"
          aria-label={playing ? "Pause" : "Play"}
          disabled={loading}
          onClick={() => context.Queue.PlayPause()}
        >
          {loading ? <span className="np-spin" /> : playing ? <IoPause /> : <IoPlay />}
        </Ctl>
        <Ctl aria-label="Next track" disabled={!context.Queue.NextSong} onClick={() => context.Queue.SkipTrack()}>
          <IoPlaySkipForward />
        </Ctl>
        <Ctl
          className={`np-ctl-small ${repeat ? "np-ctl-on" : ""}`}
          aria-label={REPEAT_LABEL[repeat] || "Repeat off"}
          aria-pressed={!!repeat}
          onClick={() => context.socket.emit("repeat")}
        >
          <IoRepeat />
          {repeat === "song" && <span className="np-ctl-badge">1</span>}
        </Ctl>
      </div>
    );
  }

  renderBody(context, song) {
    const { duration, playing, ticking } = this.props;
    const spinning = duration > 0 && playing;
    return (
      <div className="np-body">
        <div className="np-stage-wrap">
          <div className={`np-stage ${spinning ? "np-spinning" : ""}`}>
            <div className="np-vinyl">
              <div className="np-vinyl-disc">
                <div className="np-vinyl-label" style={song.Image ? { backgroundImage: `url("${song.Image}")` } : null}>
                  <div className="np-vinyl-hole" />
                </div>
              </div>
            </div>
            <Cover image={song.Image} />
          </div>
        </div>
        <div className="np-details">
          {this.renderMeta(song, context)}
          <WaveScrubber
            seed={song.queueId || song.ID || song.Name}
            position={this.state.timestamp}
            duration={duration}
            ticking={ticking}
            onSeek={s => context.Queue.Seek(s)}
          />
          {this.renderControls(context)}
          <div className="np-volume">
            <VolumeSlider value={Number(this.props.volume) || 0} onChange={v => this.setVolume(context, v)} />
          </div>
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
          this.syncAccent(context);
          const { accent } = this.state;
          const style = {
            "--accent": accent.color,
            "--accent-rgb": accent.rgb.join(", "),
            "--on-accent": accent.text
          };

          return (
            <div className="np" style={style}>
              <Backdrop image={song ? song.Image : ""} />
              <div className="np-scroll">
                <div className="np-header">
                  <button type="button" className="np-icon-btn" aria-label="Close" onClick={this.props.toggleNowPlaying}>
                    <IoChevronDown />
                  </button>
                  <div className="np-title">
                    {song && <Equalizer active={this.props.duration > 0 && this.props.playing} size={14} />}
                    Now Playing
                  </div>
                  <button type="button" className="np-icon-btn" aria-label="Open queue" onClick={context.openQueue}>
                    <IoList />
                  </button>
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
              </div>
            </div>
          );
        }}
      </AppContext.Consumer>
    );
  }
}

export default NowPlaying;
