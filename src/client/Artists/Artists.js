import React, { Component } from "react";
import { IoMic } from "react-icons/io5";
import { Page } from "../Components/Page";
import { AppContext } from "../AppContext";
import Empty from "../Components/Empty";
import { Tools } from "../Library/Tools";
import { ArtistTile, TileSkeletons } from "../Library/Tiles";
import { ARTIST_SORTS, plural, sortArtists } from "../Library/libraryTools";
import "../Library/library.css";

class Artists extends Component {
  state = { search: "", sort: null, plays: new Map() };

  unmounted = false;

  componentDidMount() {
    fetch("/api/stats")
      .then(res => (res.ok ? res.json() : Promise.reject(new Error(`Stats ${res.status}`))))
      .then(stats => !this.unmounted && this.setState({ plays: new Map((stats.topArtists || []).map(artist => [artist.name, artist.plays])) }))
      .catch(() => {});
  }

  componentWillUnmount() {
    this.unmounted = true;
  }

  getBody = context => {
    const { search, plays } = this.state;
    const sort = this.sort();
    const all = Object.values(context.Library ? context.Library.Artists : {});
    const artists = sortArtists(all.filter(artist => artist.Name.toLowerCase().includes(search.trim().toLowerCase())), sort, plays);

    if (artists.length === 0) {
      return <Empty icon={IoMic} title={search ? "No matching artists" : "No artists yet"} hint={search ? "Try a different name" : "Songs you add to the library show up here"} />;
    }

    return (
      <div className="lb-grid">
        {artists.map(artist => <ArtistTile key={artist.Name} artist={artist} onOpen={context.openCollection} />)}
      </div>
    );
  };

  hasPlays = () => [...this.state.plays.values()].some(count => count > 0);

  sort = () => this.state.sort || (this.hasPlays() ? "plays" : "az");

  render() {
    const { embedded } = this.props;

    return (
      <AppContext.Consumer>
        {context => {
          const waiting = context.loading || !context.Library;
          const count = waiting ? 0 : Object.keys(context.Library.Artists).length;
          const body = (
            <>
              <Tools
                label="artists"
                search={this.state.search}
                onSearch={search => this.setState({ search })}
                options={this.hasPlays() ? ARTIST_SORTS : ARTIST_SORTS.filter(option => option.key === "az")}
                sort={this.sort()}
                onSort={sort => this.setState({ sort })}
                summary={waiting ? "" : plural(count, "artist")}
              />
              {waiting ? <div className="lb-grid"><TileSkeletons round /></div> : this.getBody(context)}
            </>
          );

          return embedded ? body : <Page heading="Artists">{body}</Page>;
        }}
      </AppContext.Consumer>
    );
  }
}

export default Artists;
