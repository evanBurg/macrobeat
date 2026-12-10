import React, { Component } from "react";
import io from "socket.io-client";
import { SpeakerClient } from "./SpeakerClient";
import "../Components/ui.css";

const styles = {
  page: {
    minHeight: "100vh",
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 24,
    padding: 24,
    background: "#111",
    color: "white",
    fontFamily: "'Raleway', sans-serif",
    textAlign: "center"
  },
  start: { fontSize: "2rem", padding: "28px 56px", borderRadius: 60, border: 0, cursor: "pointer", background: "#4174d0", color: "white" },
  art: { width: "min(60vw, 60vh)", height: "min(60vw, 60vh)", objectFit: "cover", borderRadius: 16, boxShadow: "0 10px 40px rgba(0,0,0,0.6)" },
  title: { fontSize: "2.2rem", fontWeight: 600, margin: 0 },
  artist: { fontSize: "1.4rem", opacity: 0.75, margin: 0 },
  small: { opacity: 0.6, fontSize: "1rem" }
};

class Speaker extends Component {
  constructor(props) {
    super(props);
    this.socket = io();
    this.client = new SpeakerClient({
      socket: this.socket,
      name: props.name || (window.location.pathname.startsWith("/tv") ? "TV" : "Browser"),
      onChange: patch => this.setState(patch)
    });
    this.state = { started: false, blocked: false, queue: [], currentSong: -1, playing: false, speaker: null };
  }

  componentDidMount() {
    this.socket.on("queue:state", ({ queue, currentSong }) => this.setState({ queue, currentSong }));
    this.socket.on("playback", ({ playing, speaker }) => this.setState({ playing, speaker }));
    // The Android TV app (and ?speaker=1) can autoplay, so no click is needed there.
    if (this.props.autostart) this.client.start();
  }

  componentWillUnmount() {
    this.client.stop();
    this.socket.close();
  }

  render() {
    const { started, blocked, queue, currentSong, playing } = this.state;
    const song = queue[currentSong];

    if (!started) {
      return (
        <div style={styles.page}>
          <h1>Macrobeat speaker</h1>
          <button style={styles.start} onClick={() => this.client.start()}>
            Start speaker
          </button>
          <div style={styles.small}>Click once so the browser allows audio, then leave this page open.</div>
        </div>
      );
    }

    return (
      <div style={styles.page}>
        {song ? (
          <>
            <img style={styles.art} src={song.Image} alt="" />
            <h2 style={styles.title}>{song.Name}</h2>
            <p style={styles.artist}>{song.Artist}</p>
          </>
        ) : (
          <h2 style={styles.title}>Nothing playing. Queue a song from your phone.</h2>
        )}
        {blocked && (
          <button style={styles.start} onClick={() => this.client.play()}>
            Tap to enable audio
          </button>
        )}
        <div style={styles.small}>{playing ? "Playing" : "Paused"} - this device is the speaker</div>
      </div>
    );
  }
}

export default Speaker;
