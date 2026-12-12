import React, { Component } from "react";
import { IoCopyOutline, IoLogoYoutube } from "react-icons/io5";
import { AppContext } from "../AppContext";
import Sheet from "../Components/Sheet";
import { copyText } from "../Components/shareLink";
import { plural } from "../Library/libraryTools";
import { partLabel, songListText } from "./playlistTools";
import "./playlists.css";

// Matches a playlist to YouTube 50 songs at a time and hands back link(s) to open there
class ExportSheet extends Component {
  static contextType = AppContext;

  state = { parts: [], done: 0, total: this.props.tracks.length, unmatched: 0, status: "loading" };

  unmounted = false;

  run = async () => {
    this.setState({ parts: [], done: 0, unmatched: 0, status: "loading" });
    try {
      let from = 0;
      let total = this.props.tracks.length;
      while (from < total) {
        const response = await fetch(`${this.props.endpoint}?from=${from}`, { headers: { "x-macrobeat-user": this.context.userID } });
        if (!response.ok) throw new Error(`Export ${response.status}`);
        const part = await response.json();
        if (this.unmounted) return;
        total = part.total;
        from += Math.max(part.count, 1);
        this.setState(state => ({
          parts: part.url ? [...state.parts, { url: part.url, from: part.from, count: part.count }] : state.parts,
          done: Math.min(from, total),
          total,
          unmatched: state.unmatched + part.unmatched
        }));
      }
      this.setState({ status: "ready" });
    } catch {
      if (!this.unmounted) this.setState({ status: "error" });
    }
  };

  componentDidMount() {
    this.run();
  }

  componentWillUnmount() {
    this.unmounted = true;
  }

  copy = async () => {
    const ok = await copyText(songListText(this.props.tracks));
    this.context.notify(ok ? "Song list copied" : "Couldn't copy the list");
  };

  render() {
    const { title, onClose } = this.props;
    const { parts, done, total, unmatched, status } = this.state;
    const loading = status === "loading";

    return (
      <Sheet title={title} onClose={onClose}>
        <div className="pl-export">
          {parts.map(part => (
            <a key={part.from} className="mb-button mb-button-primary" href={part.url} target="_blank" rel="noopener noreferrer">
              <IoLogoYoutube /> {partLabel(part, parts)}
            </a>
          ))}
          {loading && <div className="pl-note">Matching songs on YouTube... {done} of {total}</div>}
          {status === "error" && (
            <div className="pl-note">Couldn't finish matching. <button type="button" className="pl-link" onClick={this.run}>Try again</button></div>
          )}
          {!loading && status !== "error" && parts.length === 0 && <div className="pl-note">None of these songs could be matched on YouTube.</div>}
          {parts.length > 0 && <p className="pl-export-tip">On YouTube, tap Save on the playlist to keep it.</p>}
          {!loading && unmatched > 0 && <div className="pl-note">{plural(unmatched, "song")} couldn't be matched.</div>}
          <button type="button" className="mb-button" onClick={this.copy}><IoCopyOutline /> Copy song list</button>
          <p className="pl-export-tip">Paste the list into a playlist transfer tool to move it to other apps.</p>
        </div>
      </Sheet>
    );
  }
}

export default ExportSheet;
