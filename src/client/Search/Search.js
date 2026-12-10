import { IoAddCircle, IoSearch } from "react-icons/io5";
import React, { Component } from "react";
import { AppContext } from "../AppContext";
import { SearchField, TextField } from "../Components/ui";
import { Page } from "../Components/Page";
import Modal from "../Components/Modal";
import { Button } from "../Components/WrapperComponents";
import Song from "../View Models/Song";
import Empty from "../Components/Empty";
import Loader from "../Components/Loader";
import SongRow from "../Components/SongRow";
import { detailLine } from "../Components/songText";
import LinkCard from "./LinkCard";
import { linkKind } from "./linkKind";
import SkeletonRows from "../Components/SkeletonRows";
import "./Search.css";

// Deezer is plain "Music" to guests, and the bundled Font Awesome has no Deezer logo
const iconFor = service => (service === "deezer" ? "fas fa-music" : `fab fa-${service}`);

class CustomSong extends Component {
  constructor(props) {
    super(props);

    this.state = {
      url: ""
    };
  }

  urlChange = event => {
    this.setState({
      url: event.value
    });
  };

  render() {
    return (
      <Modal
        lg
        toggleOpen={this.props.toggleOpen}
        open={this.props.open}
        title="Custom Song"
      >
        <div className="md-pad">
          <TextField
            id="url"
            onChange={this.urlChange}
            placeholder="Enter a custom URL..."
            value={this.state.url}
          />
          <div className="md-actions">
            <Button primary onClick={() => this.props.submit(false, this.state.url)}>
              Add to Queue
            </Button>
            <Button onClick={() => this.props.submit(true, this.state.url)}>
              Play Next
            </Button>
          </div>
        </div>
      </Modal>
    );
  }
}

class Search extends Component {
  constructor(props) {
    super(props);

    this.state = {
      bySource: {},
      search: "",
      searching: false,
      debounceTimer: null,
      customOpen: false,
      selectedServices: ["deezer", "youtube", "soundcloud", "spotify"]
    };
  }

  componentWillUnmount() {
    this.controller?.abort();
    clearTimeout(this.state.debounceTimer);
  }

  // Spotify can be off for reasons the server knows (no keys, app owner without premium)
  isAvailable = (source, context) => source !== "spotify" || context.sources.spotify.on;

  fetchSource = async (source, search, signal) => {
    const filter = encodeURIComponent(JSON.stringify([source]));
    try {
      const response = await fetch(`/api/search/${encodeURIComponent(search)}?services=${filter}`, { signal });
      if (!response.ok) return [];
      return (await response.json()).map(song => new Song(song, song.source));
    } catch (e) {
      if (e.name === "AbortError") throw e;
      return [];
    }
  };

  getResults = async context => {
    const { search, selectedServices } = this.state;

    // Only the newest search may update the results; this cancels every request still in flight
    this.controller?.abort();

    if (!search) {
      return this.setState({ bySource: {}, searching: false });
    }

    const controller = new AbortController();
    this.controller = controller;

    const sources = selectedServices.filter(source => this.isAvailable(source, context));
    const bySource = {};
    sources.forEach(source => (bySource[source] = { loading: true, results: [] }));
    this.setState({ bySource, searching: false });

    // One request per source; each section fills in on its own, so rows never jump between sources
    sources.forEach(async source => {
      let results;
      try {
        results = await this.fetchSource(source, search, controller.signal);
      } catch {
        return;
      }
      if (controller.signal.aborted) return;
      this.setState(state => ({ bySource: { ...state.bySource, [source]: { loading: false, results } } }));
    });
  };

  debounce = ctx => {
    let { debounceTimer } = this.state;

    clearTimeout(debounceTimer);

    this.setState({
      debounceTimer: setTimeout(() => this.getResults(ctx), 600),
      searching: !!this.state.search
    });
  };

  handleSearchChange = ({ value }, ctx) => {
    this.setState({ search: value }, () => {
      if (!linkKind(value)) return this.debounce(ctx);
      // A link is added, not searched for
      clearTimeout(this.state.debounceTimer);
      this.controller?.abort();
      this.setState({ bySource: {}, searching: false });
    });
  };

  // Bandcamp search sits behind a bot check the scraper can't pass; pasted Bandcamp links still play
  services = [
    {
      label: "Music",
      value: "deezer"
    },
    {
      label: "YouTube",
      value: "youtube"
    },
    {
      label: "SoundCloud",
      value: "soundcloud"
    },
    {
      label: "Spotify",
      value: "spotify"
    }
  ];

  selectService = (service, ctx) => {
    let { selectedServices } = this.state;
    selectedServices = JSON.parse(JSON.stringify(selectedServices));

    if (selectedServices.includes(service)) {
      selectedServices = selectedServices.filter(srv => srv !== service);
    } else {
      selectedServices.push(service);
    }

    this.setState({ selectedServices }, () => this.getResults(ctx));
  };

  queueLink = (url, ctx) => ctx.socket.emit("queueUrl", { url: url.trim() });

  addCustom = (playNext, url, ctx) => {
    const kind = linkKind(url);
    if (kind && kind.playlist) {
      this.queueLink(url, ctx);
      return this.setState({ customOpen: false });
    }
    const song = new Song(url, "custom");
    if (playNext) {
      ctx.Queue.PlayNext(song);
    } else {
      ctx.Queue.AddToQueue(song);
    }

    this.setState({ customOpen: false });
  };

  renderSection = srv => {
    const { bySource, searching } = this.state;
    const entry = bySource[srv.value];
    const loading = searching || !entry || entry.loading;
    const results = entry ? entry.results : [];

    return (
      <section className="sx" key={srv.value} aria-busy={loading}>
        <div className="sx-head">
          <i className={iconFor(srv.value)} />
          <span className="sx-name">{srv.label}</span>
          {loading ? <span className="sx-wait"><Loader /></span> : <span className="sx-count">{results.length}</span>}
        </div>
        {loading && results.length === 0 && <SkeletonRows count={2} />}
        {!loading && results.length === 0 && <div className="sx-empty">No results from {srv.label}</div>}
        {results.map((result, idx) => (
          <SongRow
            key={`${srv.value}-${idx}`}
            song={result}
            type="searchSong"
            subtitle={detailLine(result)}
          />
        ))}
      </section>
    );
  };

  render() {
    return (
      <AppContext.Consumer>
        {context => {
          const available = this.services.filter(srv => this.isAvailable(srv.value, context));
          const active = available.filter(srv => this.state.selectedServices.includes(srv.value));

          return (
            <Page heading="Search">
              <div className="sx-bar">
                <div className="sx-field">
                  <button type="button" className="sx-custom" aria-label="Add a custom URL" onClick={() => this.setState({ customOpen: true })}>
                    <IoAddCircle />
                  </button>
                  <SearchField
                    accessibilityLabel="Search services"
                    id="searchField"
                    onChange={e => this.handleSearchChange(e, context)}
                    placeholder="Search or paste a link"
                    value={this.state.search}
                  />
                </div>
                <div className="sx-chips">
                  {available.map(srv => {
                    const selected = this.state.selectedServices.includes(srv.value);

                    return (
                      <button
                        type="button"
                        key={srv.value}
                        aria-pressed={selected}
                        aria-label={srv.label}
                        className={`sx-chip ${selected ? "sx-chip-on" : ""}`}
                        onClick={() => this.selectService(srv.value, context)}
                      >
                        <span className="sx-chip-in">
                          <span className="sx-chip-label">{srv.label}</span>
                          <i className={iconFor(srv.value)} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              {linkKind(this.state.search) ? (
                <LinkCard kind={linkKind(this.state.search)} url={this.state.search} onAdd={url => this.queueLink(url, context)} />
              ) : !this.state.search ? (
                <Empty icon={IoSearch} title="Find something to play" hint="Search every source at once, or paste a link with the + button" />
              ) : active.length === 0 ? (
                <Empty icon={IoSearch} title="No sources selected" hint="Turn on a source above" />
              ) : (
                <div className="list">{active.map(this.renderSection)}</div>
              )}
              <CustomSong
                open={this.state.customOpen}
                toggleOpen={() =>
                  this.setState({ customOpen: !this.state.customOpen })
                }
                submit={(playNext, url) => this.addCustom(playNext, url, context)}
              />
            </Page>
          );
        }}
      </AppContext.Consumer>
    );
  }
}

export default Search;
