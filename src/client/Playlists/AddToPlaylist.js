import React, { Component } from "react";
import { IoAdd, IoMusicalNotes } from "react-icons/io5";
import { AppContext } from "../AppContext";
import Sheet from "../Components/Sheet";
import Collage from "./Collage";
import NamePrompt from "./NamePrompt";
import { chunk, toTrack } from "./playlistTools";
import { plural } from "../Library/libraryTools";
import "./playlists.css";

// Pick a playlist for some songs, or start a new one with them
class AddToPlaylist extends Component {
  static contextType = AppContext;

  state = { playlists: null, error: false, naming: false };

  unmounted = false;
  pending = null;

  load = async () => {
    try {
      const response = await fetch("/api/playlists");
      if (!response.ok) throw new Error(`Playlists ${response.status}`);
      const playlists = await response.json();
      if (!this.unmounted) this.setState({ playlists, error: false });
    } catch {
      if (!this.unmounted) this.setState({ error: true });
    }
  };

  componentDidMount() {
    this.load();
    this.context.socket.on("playlist:created", this.created);
  }

  componentWillUnmount() {
    this.unmounted = true;
    this.context.socket.off("playlist:created", this.created);
  }

  tracks = () => this.props.tracks.map(toTrack);

  created = ({ id, name }) => {
    if (!this.pending) return;
    const rest = chunk(this.pending).slice(1);
    rest.forEach(tracks => this.context.socket.emit("playlist:addTracks", { id, tracks }));
    this.pending = null;
    this.context.notify(`Created ${name} with ${plural(this.props.tracks.length, "song")}`);
    this.props.onClose();
  };

  add = playlist => {
    chunk(this.tracks()).forEach(tracks => this.context.socket.emit("playlist:addTracks", { id: playlist.id, tracks }));
    this.props.onClose();
  };

  create = name => {
    const tracks = this.tracks();
    this.pending = tracks;
    this.context.socket.emit("playlist:create", { name, tracks: chunk(tracks)[0] });
  };

  renderList() {
    const { playlists, error } = this.state;
    if (error) return <div className="pl-note">Couldn't load playlists. <button type="button" className="pl-link" onClick={this.load}>Retry</button></div>;
    if (!playlists) return [0, 1, 2].map(i => <div key={i} className="pl-pick"><div className="skeleton pl-pick-art" /><div className="skeleton pl-sk-line" /></div>);
    return playlists.map(playlist => (
      <button type="button" key={playlist.id} className="pl-pick" onClick={() => this.add(playlist)}>
        <Collage className="pl-pick-art" covers={playlist.covers} />
        <span className="pl-pick-text">
          <span className="pl-pick-name">{playlist.name}</span>
          <span className="pl-pick-sub">{plural(playlist.trackCount, "song")}</span>
        </span>
      </button>
    ));
  }

  render() {
    const { title = "Add to playlist", tracks, onClose } = this.props;
    if (this.state.naming) return <NamePrompt onSubmit={this.create} onClose={() => this.setState({ naming: false })} />;
    return (
      <Sheet title={title} onClose={onClose}>
        <div className="pl-sub">{tracks.length === 1 ? tracks[0].Name : plural(tracks.length, "song")}</div>
        <button type="button" className="pl-pick pl-pick-new" onClick={() => this.setState({ naming: true })}>
          <span className="pl-pick-art pl-new-art"><IoAdd /></span>
          <span className="pl-pick-text"><span className="pl-pick-name">New playlist</span></span>
        </button>
        {this.renderList()}
        {this.state.playlists && this.state.playlists.length === 0 && (
          <div className="pl-note"><IoMusicalNotes /> No playlists yet. Start one above.</div>
        )}
      </Sheet>
    );
  }
}

export default AddToPlaylist;
