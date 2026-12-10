import React, { Component } from "react";
import io from "socket.io-client";
import { SpeakerClient } from "./SpeakerClient";
import { DEFAULT_ACCENT, applyAccent, getAccent } from "../Components/accent";
import { avatarUrl } from "../Components/avatar";
import { Backdrop, Stage } from "../Components/Stage";
import Equalizer from "../Components/Equalizer";
import Marquee from "../Components/Marquee";
import WaveScrubber from "../Components/WaveScrubber";
import "../Components/ui.css";
import "./Speaker.css";

const NEXT_COUNT = 3;

class Speaker extends Component {
  constructor(props) {
    super(props);
    this.socket = io();
    this.client = new SpeakerClient({
      socket: this.socket,
      name: props.name || (window.location.pathname.startsWith("/tv") ? "TV" : "Browser"),
      onChange: patch => this.setState(patch)
    });
    this.state = {
      started: false, blocked: false, queue: [], currentSong: -1, playing: false, speaker: null,
      users: [], positionMs: 0, durationMs: 0, receivedAt: performance.now(), status: "idle", tick: 0
    };
  }

  image = null;

  componentDidMount() {
    this.socket.on("queue:state", ({ queue, currentSong }) => this.setState({ queue, currentSong }));
    this.socket.on("playback", ({ status, playing, speaker, positionMs, durationMs }) =>
      this.setState({ status, playing, speaker, positionMs: positionMs || 0, durationMs: durationMs || 0, receivedAt: performance.now() })
    );
    this.socket.on("presence", ({ users }) => this.setState({ users }));
    this.socket.emit("getupdate");
    this.timer = setInterval(() => this.setState(s => ({ tick: s.tick + 1 })), 250);
    // The Android TV app (and ?speaker=1) can autoplay, so no click is needed there.
    if (this.props.autostart) this.client.start();
  }

  componentDidUpdate() {
    const song = this.state.queue[this.state.currentSong];
    const image = song ? song.Image : "";
    if (image === this.image) return;
    this.image = image;
    getAccent(image).then(accent => this.image === image && applyAccent(accent));
  }

  componentWillUnmount() {
    clearInterval(this.timer);
    this.client.stop();
    this.socket.close();
  }

  position = () => {
    const { positionMs, receivedAt, status, durationMs } = this.state;
    const ms = positionMs + (status === "playing" ? performance.now() - receivedAt : 0);
    return durationMs > 0 ? Math.min(ms, durationMs) / 1000 : ms / 1000;
  };

  renderNext(upcoming) {
    return (
      <div className="sp-next">
        <div className="sp-next-label">Up next</div>
        {upcoming.length === 0 ? (
          <div className="sp-next-empty">Queue a song from your phone</div>
        ) : (
          <div className="sp-next-list">
            {upcoming.map((song, i) => (
              <div className="sp-next-item" key={song.queueId || i}>
                <div className="sp-next-art" style={song.Image ? { backgroundImage: `url("${song.Image}")` } : null} />
                <div className="sp-next-text">
                  <div className="sp-next-title">{song.Name}</div>
                  <div className="sp-next-artist">{song.Artist}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  renderSong(song) {
    const { users, playing, durationMs } = this.state;
    const adder = song.addedBy && users.find(u => u.id === song.addedBy);
    return (
      <>
        <div className="sp-stage-wrap">
          <Stage image={song.Image} spinning={durationMs > 0 && playing} />
        </div>
        <div className="sp-details">
          <div className="sp-label"><Equalizer active={playing} size={18} /> Now playing</div>
          <Marquee className="sp-song">{song.Name || "Unknown track"}</Marquee>
          <Marquee className="sp-artist">{song.Artist || "Unknown artist"}</Marquee>
          {song.Album && <Marquee className="sp-album">{song.Album}</Marquee>}
          {adder && (
            <div className="sp-chip">
              <img src={avatarUrl(adder.id, adder.avatarVersion)} alt="" />
              <span>Added by {adder.name || "a guest"}</span>
            </div>
          )}
          <div className="sp-wave">
            <WaveScrubber seed={song.queueId || song.ID || song.Name} position={this.position()} duration={durationMs / 1000} ticking={this.state.status === "playing"} onSeek={() => {}} />
          </div>
        </div>
      </>
    );
  }

  render() {
    const { started, blocked, queue, currentSong, playing } = this.state;
    const song = queue[currentSong];

    if (!started) {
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

    return (
      <div className="sp">
        <Backdrop image={song ? song.Image : ""} />
        <div className="sp-main">
          {song ? this.renderSong(song) : <h2 className="sp-idle">Nothing playing. Queue a song from your phone.</h2>}
        </div>
        {song && this.renderNext(queue.slice(currentSong + 1, currentSong + 1 + NEXT_COUNT))}
        {blocked && (
          <button type="button" className="sp-start-btn sp-blocked" onClick={() => this.client.play()}>
            Tap to enable audio
          </button>
        )}
        <div className="sp-small sp-status">{playing ? "Playing" : "Paused"} - this device is the speaker</div>
      </div>
    );
  }
}

export default Speaker;
