import React, { Component } from "react";
import { IoMusicalNotes } from "react-icons/io5";
import { AppContext } from "../AppContext";
import Sheet from "../Components/Sheet";
import Empty from "../Components/Empty";
import SongRow from "../Components/SongRow";
import SkeletonRows from "../Components/SkeletonRows";
import { detailLine } from "../Components/songText";
import Song from "../View Models/Song";
import { plural } from "../Library/libraryTools";
import "./similar.css";

// Songs like the one you picked, from YouTube Music's radio
class SimilarSheet extends Component {
  static contextType = AppContext;

  state = { songs: null, status: "loading" };

  unmounted = false;

  load = async () => {
    this.setState({ status: "loading" });
    try {
      const response = await fetch("/api/similar", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-macrobeat-user": this.context.userID },
        body: JSON.stringify({ track: this.props.track })
      });
      if (!response.ok) throw new Error(`Similar ${response.status}`);
      const results = await response.json();
      if (!this.unmounted) this.setState({ songs: results.map(result => new Song(result, result.source)), status: "ready" });
    } catch {
      if (!this.unmounted) this.setState({ status: "error" });
    }
  };

  componentDidMount() {
    this.load();
  }

  componentWillUnmount() {
    this.unmounted = true;
  }

  addAll = () => {
    const { songs } = this.state;
    this.context.Queue.AddSongsToQueue(songs);
    this.context.notify(`Added ${plural(songs.length, "song")} to the queue`);
    this.props.onClose();
  };

  render() {
    const { track, onClose } = this.props;
    const { songs, status } = this.state;

    return (
      <Sheet title={`Similar to ${track.Name}`} onClose={onClose} className="sim-sheet">
        {status === "loading" && <SkeletonRows count={6} />}
        {status === "error" && (
          <Empty icon={IoMusicalNotes} title="Couldn't find similar songs" hint="YouTube Music didn't answer. Try again in a bit">
            <button type="button" className="mb-button" onClick={this.load}>Retry</button>
          </Empty>
        )}
        {status === "ready" && songs.length === 0 && (
          <Empty icon={IoMusicalNotes} title="Nothing similar found" hint="Try a different song" />
        )}
        {status === "ready" && songs.length > 0 && (
          <>
            <button type="button" className="mb-button mb-button-primary sim-all" onClick={this.addAll}>Add all to queue</button>
            {songs.map(song => (
              <SongRow key={song.ID} song={song} type="searchSong" subtitle={detailLine(song)} />
            ))}
          </>
        )}
      </Sheet>
    );
  }
}

export default SimilarSheet;
