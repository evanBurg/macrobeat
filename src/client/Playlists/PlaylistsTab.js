import React, { Component } from "react";
import { AnimatePresence } from "motion/react";
import { IoAdd, IoCheckmarkCircle, IoMusicalNotes } from "react-icons/io5";
import { AppContext } from "../AppContext";
import { UserAvatar } from "../Components/avatar";
import Empty from "../Components/Empty";
import ScrollRow from "../Components/ScrollRow";
import { plural } from "../Library/libraryTools";
import Collage from "./Collage";
import PlaylistDetail from "./PlaylistDetail";
import DayDetail from "./DayDetail";
import NamePrompt from "./NamePrompt";
import { dayName, expiryText } from "./playlistTools";
import "./playlists.css";

const CardSkeletons = () => [0, 1, 2].map(i => <div key={i} className="pl-card" aria-hidden="true"><div className="skeleton pl-card-art" /><div className="skeleton pl-sk-line" /></div>);

// Library's Playlists segment: the last month of days, then everyone's saved playlists
class PlaylistsTab extends Component {
  static contextType = AppContext;

  state = { playlists: null, days: null, error: false, openId: null, openDay: null, naming: false };

  unmounted = false;
  creating = false;

  fetchJson = async url => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} ${response.status}`);
    return response.json();
  };

  load = async () => {
    try {
      const [playlists, days] = await Promise.all([this.fetchJson("/api/playlists"), this.fetchJson("/api/playlists/daily")]);
      if (!this.unmounted) this.setState({ playlists, days, error: false });
    } catch {
      if (!this.unmounted) this.setState(state => (state.playlists ? null : { error: true }));
    }
  };

  created = ({ id }) => {
    if (!this.creating) return;
    this.creating = false;
    this.setState({ openId: id, naming: false });
  };

  componentDidMount() {
    this.load();
    this.context.socket.on("playlists:changed", this.load);
    this.context.socket.on("playlist:created", this.created);
  }

  componentWillUnmount() {
    this.unmounted = true;
    this.context.socket.off("playlists:changed", this.load);
    this.context.socket.off("playlist:created", this.created);
  }

  create = name => {
    this.creating = true;
    this.context.socket.emit("playlist:create", { name });
  };

  renderDays() {
    const { days } = this.state;
    return (
      <section className="pl-section">
        <h2 className="pl-head">Your days</h2>
        <ScrollRow className="pl-days">
          {!days && <CardSkeletons />}
          {days && days.length === 0 && <div className="pl-note">Songs you play each day collect here for a month.</div>}
          {days && days.map(day => (
            <button type="button" key={day.day} className="pl-card" onClick={() => this.setState({ openDay: day.day })}>
              <Collage className="pl-card-art" covers={day.covers} />
              <span className="pl-card-name">{dayName(day.day)}{day.saved && <IoCheckmarkCircle className="pl-saved" aria-label="Saved" />}</span>
              <span className="pl-card-sub">{plural(day.trackCount, "song")}</span>
              {!day.saved && <span className="pl-card-hint">{expiryText(day.day)}</span>}
            </button>
          ))}
        </ScrollRow>
      </section>
    );
  }

  renderPlaylists() {
    const { playlists } = this.state;
    return (
      <section className="pl-section">
        <div className="pl-head-row">
          <h2 className="pl-head">Playlists</h2>
          <button type="button" className="hm-qr" onClick={() => this.setState({ naming: true })}><IoAdd /> New playlist</button>
        </div>
        {!playlists && <div className="pl-grid"><CardSkeletons /></div>}
        {playlists && playlists.length === 0 && <Empty icon={IoMusicalNotes} title="No playlists yet" hint="Save a day above, or start a new one" />}
        {playlists && playlists.length > 0 && (
          <div className="pl-grid">
            {playlists.map(playlist => (
              <button type="button" key={playlist.id} className="pl-card" onClick={() => this.setState({ openId: playlist.id })}>
                <Collage className="pl-card-art" covers={playlist.covers} />
                <span className="pl-card-name">{playlist.name}</span>
                <span className="pl-card-sub pl-card-by">
                  {playlist.createdBy && <UserAvatar id={playlist.createdBy.id} name={playlist.createdBy.name} version={playlist.createdBy.avatarVersion} size={16} />}
                  {plural(playlist.trackCount, "song")}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    );
  }

  render() {
    const { error, openId, openDay, naming, playlists } = this.state;
    if (error && !playlists) {
      return (
        <Empty icon={IoMusicalNotes} title="Couldn't load playlists" hint="Check your connection and try again">
          <button type="button" className="mb-button" onClick={this.load}>Retry</button>
        </Empty>
      );
    }
    return (
      <div className="pl">
        {this.renderDays()}
        {this.renderPlaylists()}
        <AnimatePresence>
          {openId !== null && <PlaylistDetail key={openId} id={openId} onClose={() => this.setState({ openId: null })} />}
          {openDay && <DayDetail key={openDay} day={openDay} onClose={() => this.setState({ openDay: null })} />}
          {naming && <NamePrompt key="name" onSubmit={this.create} onClose={() => this.setState({ naming: false })} />}
        </AnimatePresence>
      </div>
    );
  }
}

export default PlaylistsTab;
