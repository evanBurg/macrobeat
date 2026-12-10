import React, { Component } from "react";
import { IoCheckmarkCircle, IoChevronBack, IoMusicalNotes, IoPlay, IoSaveOutline, IoShuffle } from "react-icons/io5";
import { motion } from "motion/react";
import { AppContext } from "../AppContext";
import { ScrollLock, overlay } from "../Components/motion";
import SongRow from "../Components/SongRow";
import SkeletonRows from "../Components/SkeletonRows";
import Empty from "../Components/Empty";
import { Header } from "../Components/WrapperComponents";
import { plural, shuffled } from "../Library/libraryTools";
import Collage from "./Collage";
import { dayName, expiryText, toTrack } from "./playlistTools";
import "./playlists.css";

// One day's plays, which can be saved as a playlist before it expires
class DayDetail extends Component {
  static contextType = AppContext;

  state = { data: null, status: "loading", saving: false };

  unmounted = false;

  load = async () => {
    try {
      const response = await fetch(`/api/playlists/daily/${this.props.day}`);
      if (response.status === 404) {
        this.context.notify("That day is gone");
        return this.props.onClose();
      }
      if (!response.ok) throw new Error(`Day ${response.status}`);
      const data = await response.json();
      if (!this.unmounted) this.setState({ data, status: "ready" });
    } catch {
      if (!this.unmounted && !this.state.data) this.setState({ status: "error" });
    }
  };

  created = ({ name }) => {
    if (!this.state.saving) return;
    this.context.notify(`Saved as ${name}`);
    this.setState(({ data }) => ({ saving: false, data: { ...data, saved: true } }));
  };

  failed = ({ type }) => type !== "info" && this.state.saving && this.setState({ saving: false });

  componentDidMount() {
    this.load();
    const { socket } = this.context;
    socket.on("playlist:created", this.created);
    socket.on("playlists:changed", this.load);
    socket.on("toast", this.failed);
  }

  componentWillUnmount() {
    this.unmounted = true;
    const { socket } = this.context;
    socket.off("playlist:created", this.created);
    socket.off("playlists:changed", this.load);
    socket.off("toast", this.failed);
  }

  save = () => {
    this.setState({ saving: true });
    this.context.socket.emit("playlist:saveDay", { day: this.props.day });
  };

  queue = songs => {
    const { Queue, notify } = this.context;
    if (!Queue || songs.length === 0) return;
    Queue.AddSongsToQueue(songs.map(toTrack));
    notify(`Added ${plural(songs.length, "song")} to the queue`);
  };

  render() {
    const { day, onClose } = this.props;
    const { data, status, saving } = this.state;
    const tracks = data ? data.tracks : [];
    const covers = tracks.map(t => t.Image).filter(Boolean).slice(0, 4);

    return (
      <motion.div className="pl-view" {...overlay().panel}>
        <ScrollLock />
        <div className="pl-scroll">
          <div className="pl-bar">
            <button type="button" className="cv-btn" aria-label="Back" onClick={onClose}><IoChevronBack /></button>
          </div>
          {status === "error" && (
            <Empty icon={IoMusicalNotes} title="Couldn't load this day" hint="Check your connection and try again">
              <button type="button" className="mb-button" onClick={this.load}>Retry</button>
            </Empty>
          )}
          {status === "loading" && <SkeletonRows count={6} />}
          {data && (
            <>
              <div className="pl-hero">
                <Collage className="pl-hero-art" covers={covers} />
                <div className="pl-meta">
                  <div className="cv-kind">Your day</div>
                  <Header className="pl-name">{dayName(day)}</Header>
                  <div className="pl-by">
                    <span>{plural(tracks.length, "song")}{!data.saved && ` · ${expiryText(day)}`}</span>
                  </div>
                  <div className="pl-actions">
                    <button type="button" className="mb-button mb-button-primary pl-wide" disabled={data.saved || saving} onClick={this.save}>
                      {data.saved ? <><IoCheckmarkCircle /> Saved</> : <><IoSaveOutline /> {saving ? "Saving..." : "Save as playlist"}</>}
                    </button>
                    <button type="button" className="mb-button" onClick={() => this.queue(tracks)}><IoPlay /> Play all</button>
                    <button type="button" className="mb-button" onClick={() => this.queue(shuffled(tracks))}><IoShuffle /> Shuffle</button>
                  </div>
                </div>
              </div>
              <div className="pl-tracks">
                {tracks.map(track => <SongRow key={`${track.Type}:${track.ID}`} song={track} />)}
              </div>
            </>
          )}
        </div>
      </motion.div>
    );
  }
}

export default DayDetail;
