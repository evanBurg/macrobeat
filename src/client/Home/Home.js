import React, { Component } from "react";
import { Page } from "../Components/Page";
import { AppContext } from "../AppContext";
import Idle from "./Idle";
import UpNext from "./UpNext";
import Presence from "./Presence";
import { InstallCard } from "../Install/InstallCard";
import Bubbles from "../Status/Bubbles";
import { Shelf, TrackCard, ArtistCard } from "./Shelf";
import "./Home.css";

const EMPTY = { recentlyPlayed: [], mostPlayed: [], recentlyAdded: [], topArtists: [], topContributors: [] };

// Kept between visits so the shelves don't flash empty when switching tabs
let lastStats = null;

const useFixture = import.meta.env.DEV && new URLSearchParams(window.location.search).has("fixture");

class Home extends Component {
  static contextType = AppContext;

  state = { stats: lastStats, status: lastStats ? "ready" : "loading" };

  unmounted = false;

  fetchStats = async () => {
    try {
      let stats;
      if (useFixture) {
        const { fixtureStats } = await import("./fixture");
        const { Library, users } = this.context;
        if (!Library || Library.Songs.length === 0) return;
        stats = fixtureStats(Library.Songs, users || []);
      } else {
        const response = await fetch("/api/stats");
        if (!response.ok) throw new Error(`Stats ${response.status}`);
        stats = { ...EMPTY, ...(await response.json()) };
      }
      lastStats = stats;
      if (!this.unmounted) this.setState({ stats, status: "ready" });
    } catch {
      // The endpoint may not exist yet; show the empty states
      if (!this.unmounted && !this.state.stats) this.setState({ status: "unavailable" });
    }
  };

  refetch = () => {
    clearTimeout(this.timer);
    this.timer = setTimeout(this.fetchStats, 300);
  };

  componentDidMount() {
    this.fetchStats();
    const { socket } = this.context;
    socket.on("history:changed", this.refetch);
    socket.on("reloadLibrary", this.refetch);
  }

  componentDidUpdate() {
    // The fixture is built from the library, which may arrive after mount
    if (useFixture && this.state.status === "loading" && this.context.Library) this.fetchStats();
  }

  componentWillUnmount() {
    this.unmounted = true;
    clearTimeout(this.timer);
    const { socket } = this.context;
    socket.off("history:changed", this.refetch);
    socket.off("reloadLibrary", this.refetch);
  }

  render() {
    const { stats, status } = this.state;
    const loading = status === "loading";
    const data = stats || EMPTY;

    return (
      <Page heading="Home">
        <Bubbles />
        <div className="hm">
          <InstallCard />
          <Idle onSearch={this.props.goToSearch} />
          <UpNext />
          <Presence contributors={data.topContributors} />
          <Shelf title="Recently played" loading={loading} empty="Nothing has played yet.">
            {data.recentlyPlayed.map((track, i) => <TrackCard key={`${track.ID}-${i}`} track={track} />)}
          </Shelf>
          <Shelf title="Most played" loading={loading} empty="Play counts show up after a few songs.">
            {data.mostPlayed.map(({ track, plays }, i) => <TrackCard key={`${track.ID}-${i}`} track={track} plays={plays} />)}
          </Shelf>
          <Shelf title="Recently added" loading={loading} empty="Songs added to the library appear here.">
            {data.recentlyAdded.map((track, i) => <TrackCard key={`${track.ID}-${i}`} track={track} />)}
          </Shelf>
          <Shelf title="Top artists" round loading={loading} empty="Top artists appear once there's some history.">
            {data.topArtists.map(artist => <ArtistCard key={artist.name} artist={artist} />)}
          </Shelf>
        </div>
      </Page>
    );
  }
}

export default Home;
