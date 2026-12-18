import React, { Component } from "react";
import { IoChevronBack, IoMusicalNotes, IoPencil, IoPlay, IoShareOutline, IoShuffle, IoTrash } from "react-icons/io5";
import { AnimatePresence } from "motion/react";
import DragSheet from "../Components/DragSheet";
import { AppContext } from "../AppContext";
import { ScrollLock, overlay } from "../Components/motion";
import { BackClose } from "../Components/backStack";
import { UserAvatar } from "../Components/avatar";
import SkeletonRows from "../Components/SkeletonRows";
import Empty from "../Components/Empty";
import { Header } from "../Components/WrapperComponents";
import { plural } from "../Library/libraryTools";
import Collage from "./Collage";
import TrackList from "./TrackList";
import SelectionScope from "../Components/SelectionScope";
import SelectButton from "../Components/SelectButton";
import ExportSheet from "./ExportSheet";
import { positionsOf } from "../Components/selection";
import { applyOrder, canEditPlaylist, reorderOrder } from "./playlistTools";
import "./playlists.css";

// One saved playlist: header, play actions and the songs
class PlaylistDetail extends Component {
  static contextType = AppContext;

  state = { playlist: null, status: "loading", renaming: null, confirming: false, exporting: false };

  unmounted = false;

  load = async () => {
    try {
      const response = await fetch(`/api/playlists/${this.props.id}`);
      if (response.status === 404) {
        this.context.notify("That playlist was deleted");
        return this.props.onClose();
      }
      if (!response.ok) throw new Error(`Playlist ${response.status}`);
      const playlist = await response.json();
      if (!this.unmounted) this.setState({ playlist, status: "ready" });
    } catch {
      if (!this.unmounted && !this.state.playlist) this.setState({ status: "error" });
    }
  };

  componentDidMount() {
    this.load();
    this.context.socket.on("playlists:changed", this.load);
  }

  componentWillUnmount() {
    this.unmounted = true;
    this.context.socket.off("playlists:changed", this.load);
  }

  emit = (event, payload) => this.context.socket.emit(event, { id: this.props.id, ...payload });

  move = (from, to) => {
    const order = reorderOrder(this.state.playlist.tracks.length, from, to);
    this.setState(({ playlist }) => ({ playlist: { ...playlist, tracks: applyOrder(playlist.tracks, order) } }));
    this.emit("playlist:reorder", { order });
  };

  remove = position => {
    this.setState(({ playlist }) => ({ playlist: { ...playlist, tracks: playlist.tracks.filter((_, i) => i !== position), trackCount: playlist.trackCount - 1 } }));
    this.emit("playlist:removeTrack", { position });
  };

  removeMany = positions => {
    const drop = new Set(positions);
    this.setState(({ playlist }) => ({ playlist: { ...playlist, tracks: playlist.tracks.filter((_, i) => !drop.has(i)), trackCount: playlist.trackCount - drop.size } }));
    this.emit("playlist:removeTracks", { positions });
  };

  rename = () => {
    const name = (this.state.renaming || "").trim();
    const current = this.state.playlist.name;
    this.setState({ renaming: null });
    if (!name || name === current) return;
    this.setState(({ playlist }) => ({ playlist: { ...playlist, name } }));
    this.emit("playlist:rename", { name });
  };

  delete = () => {
    this.emit("playlist:delete", {});
    this.props.onClose();
  };

  render() {
    const { onClose } = this.props;
    const { playlist, status, renaming, confirming, exporting } = this.state;
    const ctx = this.context;
    const editable = canEditPlaylist(playlist, ctx.userID, ctx.isHost);
    const empty = playlist && playlist.tracks.length === 0;

    return (
      <DragSheet className="pl-view" onDismiss={onClose} {...overlay().panel}>
{start => (
<>
        <ScrollLock />
        <BackClose onClose={onClose} />
        <div className="pl-scroll">
          <div className="pl-bar" onPointerDown={start}>
            <button type="button" className="cv-btn" aria-label="Back" title="Back" onPointerDown={e => e.stopPropagation()} onClick={onClose}><IoChevronBack /></button>
            {editable && <button type="button" className="cv-btn" aria-label="Delete playlist" title="Delete playlist" onPointerDown={e => e.stopPropagation()} onClick={() => this.setState({ confirming: true })}><IoTrash /></button>}
          </div>

          {confirming && (
            <div className="pq-confirm pl-confirm" role="alertdialog" aria-label="Delete this playlist?">
              <span>Delete this playlist?</span>
              <button type="button" className="mb-button" onClick={() => this.setState({ confirming: false })}>Cancel</button>
              <button type="button" className="mb-button pq-danger" onClick={this.delete}>Delete</button>
            </div>
          )}

          {status === "error" && (
            <Empty icon={IoMusicalNotes} title="Couldn't load this playlist" hint="Check your connection and try again">
              <button type="button" className="mb-button" onClick={this.load}>Retry</button>
            </Empty>
          )}

          {status === "loading" && <SkeletonRows count={6} />}

          {playlist && (
            <SelectionScope id="playlist" songs={playlist.tracks} onRemove={editable ? songs => this.removeMany(positionsOf(songs, playlist.tracks)) : undefined}>
              <div className="pl-hero">
                <Collage className="pl-hero-art" covers={playlist.covers} />
                <div className="pl-meta">
                  <div className="cv-kind">Playlist</div>
                  {renaming === null ? (
                    <div className="pl-title">
                      <Header className="pl-name">{playlist.name}</Header>
                      {editable && <button type="button" className="pl-edit" aria-label="Rename playlist" title="Rename playlist" onClick={() => this.setState({ renaming: playlist.name })}><IoPencil /></button>}
                    </div>
                  ) : (
                    <input
                      className="mb-input pl-rename"
                      aria-label="Playlist name"
                      autoFocus
                      value={renaming}
                      maxLength={60}
                      onChange={e => this.setState({ renaming: e.target.value })}
                      onBlur={this.rename}
                      onKeyDown={e => e.key === "Enter" && e.target.blur()}
                    />
                  )}
                  <div className="pl-by">
                    {playlist.createdBy && <UserAvatar profile id={playlist.createdBy.id} name={playlist.createdBy.name} version={playlist.createdBy.avatarVersion} size={20} />}
                    <span>{playlist.createdBy ? playlist.createdBy.name : "Someone who left"} · {plural(playlist.tracks.length, "song")}</span>
                  </div>
                  <div className="pl-actions">
                    <button type="button" className="mb-button mb-button-primary" disabled={empty} onClick={() => this.emit("playlist:queue", {})}><IoPlay /> Play all</button>
                    <button type="button" className="mb-button" disabled={empty} onClick={() => this.emit("playlist:queue", { shuffle: true })}><IoShuffle /> Shuffle</button>
                    <button type="button" className="mb-button" disabled={empty} onClick={() => this.setState({ exporting: true })}><IoShareOutline /> Export</button>
                    <SelectButton />
                  </div>
                </div>
              </div>
              <div className="pl-tracks">
                {empty ? (
                  <Empty icon={IoMusicalNotes} title="No songs yet" hint="Use Add to playlist on any song" />
                ) : (
                  <TrackList tracks={playlist.tracks} editable={editable} onMove={this.move} onRemove={this.remove} onRemoveMany={this.removeMany} />
                )}
              </div>
            </SelectionScope>
          )}
        </div>
        <AnimatePresence>
          {exporting && <ExportSheet key="export" title="Export playlist" endpoint={`/api/playlists/${this.props.id}/export`} tracks={playlist.tracks} onClose={() => this.setState({ exporting: false })} />}
        </AnimatePresence>
</>
)}
      </DragSheet>
    );
  }
}

export default PlaylistDetail;
