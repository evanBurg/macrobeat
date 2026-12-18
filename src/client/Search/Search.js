import { IoAddCircle, IoClose, IoSearch, IoSparkles, IoTimeOutline, IoSwapVertical } from "react-icons/io5";
import React, { Component } from "react";
import { AppContext } from "../AppContext";
import { SearchField, TextField } from "../Components/ui";
import { Page } from "../Components/Page";
import Modal from "../Components/Modal";
import { Button } from "../Components/WrapperComponents";
import Song from "../View Models/Song";
import Empty from "../Components/Empty";
import SongRow from "../Components/SongRow";
import SelectionScope from "../Components/SelectionScope";
import { detailLine } from "../Components/songText";
import LinkCard from "./LinkCard";
import { linkKind } from "./linkKind";
import SearchSkeleton from "./SearchSkeleton";
import AlbumRow from "./AlbumRow";
import { albumFromResponse, hasAlbums } from "./albumTools";
import { createResultCache } from "./resultCache";
import { sortResults, sortsFor } from "./sortResults";
import { platformsFor, pickPlatform, loadPlatform, savePlatform, loadRecents, addRecent, clearRecents } from "./searchPrefs";
import "./Search.css";

const RESULT_LIMIT = 30;
const ALBUM_LIMIT = 12;
const DEBOUNCE_MS = 350;

// Lives outside the component so a lap round the other tabs keeps it
const cache = createResultCache();
const albumCache = createResultCache();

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
            <Button onClick={() => this.props.submit(true, this.state.url)}>
              Play Next
            </Button>
            <Button primary onClick={() => this.props.submit(false, this.state.url)}>
              Add to Queue
            </Button>
          </div>
        </div>
      </Modal>
    );
  }
}

class Search extends Component {
  static contextType = AppContext;

  constructor(props) {
    super(props);

    this.state = {
      platform: loadPlatform(localStorage),
      results: [],
      albums: [],
      openingAlbum: null,
      failed: false,
      search: "",
      loading: false,
      sort: "relevance",
      recents: loadRecents(localStorage),
      customOpen: false,
      similarOf: null,
      plex: false
    };
  }

  componentDidMount() {
    this.takeSimilar();
    this.loadParty();
  }

  componentDidUpdate() {
    this.takeSimilar();
  }

  // Find similar in a song menu lands here as a request; the list then shows like any search
  takeSimilar = () => {
    const request = this.context.similarRequest;
    if (!request) return;
    this.context.takeSimilarRequest();
    this.loadSimilar(request.track);
  };

  loadSimilar = async track => {
    clearTimeout(this.timer);
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    this.setState({ similarOf: track, search: "", results: [], albums: [], failed: false, loading: true, sort: "relevance" });
    try {
      const response = await fetch("/api/similar", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-macrobeat-user": this.context.userID },
        body: JSON.stringify({ track }),
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`similar failed: ${response.status}`);
      const raw = await response.json();
      if (controller.signal.aborted) return;
      this.setState({ results: this.toEntries(raw), loading: false });
    } catch (e) {
      if (controller.signal.aborted || e.name === "AbortError") return;
      this.setState({ results: [], failed: true, loading: false });
    }
  };

  leaveSimilar = () => {
    this.controller?.abort();
    this.setState({ similarOf: null, results: [], albums: [], failed: false, loading: false });
  };

  componentWillUnmount() {
    this.unmounted = true;
    this.controller?.abort();
    clearTimeout(this.timer);
  }

  loadParty = async () => {
    try {
      const response = await fetch("/api/party");
      const party = await response.json();
      if (!this.unmounted) this.setState({ plex: !!party.plex });
    } catch {
      // No party info just means no Plex chip
    }
  };

  platforms = () => platformsFor({ plex: this.state.plex });

  platformFor = () => pickPlatform(this.state.platform, this.platforms());

  toEntries = raw => raw.map(song => ({ song: new Song(song, song.source), rank: song.rank || 0 }));

  fetchResults = async (platform, search, signal) => {
    const response = await fetch(`/api/search/${encodeURIComponent(search)}?services=${platform}&limit=${RESULT_LIMIT}`, { signal });
    if (!response.ok) throw new Error(`search failed: ${response.status}`);
    return response.json();
  };

  // Albums are a bonus row: a failure just means no row
  fetchAlbums = async (platform, search, signal) => {
    try {
      const response = await fetch(`/api/albums?service=${platform}&q=${encodeURIComponent(search)}&limit=${ALBUM_LIMIT}`, {
        headers: { "x-macrobeat-user": this.context.userID },
        signal
      });
      if (!response.ok) return [];
      return await response.json();
    } catch {
      return [];
    }
  };

  loadAlbums = async (platform, search, controller) => {
    const raw = await this.fetchAlbums(platform, search, controller.signal);
    if (controller.signal.aborted) return;
    if (raw.length) albumCache.set(platform, search, raw);
    this.setState({ albums: raw });
  };

  openAlbum = async (album, ctx) => {
    if (this.state.openingAlbum) return;
    const platform = this.platformFor();
    this.setState({ openingAlbum: album.id });
    try {
      const response = await fetch(`/api/albums/${platform}/${encodeURIComponent(album.id)}`, { headers: { "x-macrobeat-user": ctx.userID } });
      if (!response.ok) throw new Error(`album failed: ${response.status}`);
      const detail = await response.json();
      ctx.openCollection(albumFromResponse(detail), "album");
    } catch {
      ctx.notify("Couldn't open that album");
    }
    if (!this.unmounted) this.setState({ openingAlbum: null });
  };

  getResults = async context => {
    const { search } = this.state;
    const platform = this.platformFor();

    // Only the newest search may update the results; this cancels every request still in flight
    this.controller?.abort();

    if (!search.trim()) {
      return this.setState({ results: [], albums: [], failed: false, loading: false });
    }

    const wantsAlbums = hasAlbums(platform);
    if (!wantsAlbums) this.setState({ albums: [] });

    const cachedAlbums = wantsAlbums && albumCache.get(platform, search);
    if (cachedAlbums) this.setState({ albums: cachedAlbums });

    const cached = cache.get(platform, search);
    if (cached) {
      if (wantsAlbums && !cachedAlbums) {
        const albumController = new AbortController();
        this.controller = albumController;
        this.loadAlbums(platform, search, albumController);
      }
      return this.setState({ results: this.toEntries(cached), failed: false, loading: false });
    }

    const controller = new AbortController();
    this.controller = controller;
    this.setState({ failed: false, loading: true });

    if (wantsAlbums && !cachedAlbums) this.loadAlbums(platform, search, controller);

    try {
      const raw = await this.fetchResults(platform, search, controller.signal);
      if (controller.signal.aborted) return;
      cache.set(platform, search, raw);
      this.setState({ results: this.toEntries(raw), failed: false, loading: false });
      if (raw.length) this.setState({ recents: addRecent(localStorage, search) });
    } catch (e) {
      if (controller.signal.aborted || e.name === "AbortError") return;
      this.setState({ results: [], failed: true, loading: false });
    }
  };

  debounce = ctx => {
    clearTimeout(this.timer);
    // A search we already have needs no waiting
    if (cache.get(this.platformFor(), this.state.search)) return this.getResults(ctx);
    this.timer = setTimeout(() => this.getResults(ctx), DEBOUNCE_MS);
    this.setState({ loading: !!this.state.search.trim(), failed: false });
  };

  handleSearchChange = ({ value }, ctx) => {
    this.setState({ search: value, similarOf: null }, () => {
      if (!linkKind(value)) return this.debounce(ctx);
      // A link is added, not searched for
      clearTimeout(this.timer);
      this.controller?.abort();
      this.setState({ results: [], albums: [], failed: false, loading: false });
    });
  };

  selectPlatform = (platform, ctx) => {
    if (platform === this.platformFor() && !this.state.similarOf) return;
    savePlatform(localStorage, platform);
    clearTimeout(this.timer);
    this.setState({ platform, results: [], albums: [], similarOf: null }, () => !linkKind(this.state.search) && this.getResults(ctx));
  };

  useRecent = (query, ctx) => {
    clearTimeout(this.timer);
    this.setState({ search: query, similarOf: null }, () => this.getResults(ctx));
  };

  clearRecents = () => {
    clearRecents(localStorage);
    this.setState({ recents: [] });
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

  renderSimilarHead = () => (
    <div className="sx-similar">
      <IoSparkles />
      <span className="sx-similar-text">Similar to <b>{this.state.similarOf.Name}</b></span>
      <button type="button" className="sx-similar-close" aria-label="Back to search" title="Back to search" onClick={this.leaveSimilar}><IoClose /></button>
    </div>
  );

  renderList = (platform, label) => {
    const { search, results, loading, failed, sort, similarOf } = this.state;
    const sorted = sortResults(results, sort);

    if (results.length === 0) {
      if (loading) return <SearchSkeleton albums={hasAlbums(platform) && !similarOf && this.state.albums.length === 0} />;
      if (similarOf && failed) return <Empty icon={IoSparkles} title="Couldn't find similar songs" hint="YouTube Music didn't answer. Try again in a bit" />;
      if (similarOf) return <Empty icon={IoSparkles} title="Nothing similar found" hint="Try a different song" />;
      if (failed) return <Empty icon={IoSearch} title={`Couldn't search ${label}`} hint="Try again, or switch platform" />;
      return <Empty icon={IoSearch} title="No results" hint={`Nothing on ${label} for "${search.trim()}". Try another platform.`} />;
    }

    const sorts = sortsFor(results);
    return (
      <section className="sx" aria-busy={loading}>
        <div className="sx-tools">
          <span className="sx-count">{results.length} results</span>
          <label className="sx-sort">
            <IoSwapVertical />
            <select aria-label="Sort results" value={sorts.some(s => s.value === sort) ? sort : "relevance"} onChange={e => this.setState({ sort: e.target.value })}>
              {sorts.map(s => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </label>
        </div>
        <div className={loading ? "list sx-stale" : "list"}>
          <SelectionScope id="search" songs={sorted.map(entry => entry.song)}>
            {sorted.map((entry, idx) => (
              <SongRow key={`${platform}-${entry.song.ID}-${idx}`} song={entry.song} type="searchSong" subtitle={detailLine(entry.song)} />
            ))}
          </SelectionScope>
        </div>
      </section>
    );
  };

  renderRecents = context => {
    const { recents } = this.state;
    if (!recents.length) {
      return <Empty icon={IoSearch} title="Find something to play" hint="Pick a platform above, or paste a link with the + button" />;
    }

    return (
      <section className="sx">
        <div className="sx-tools">
          <span className="sx-count">Recent searches</span>
          <button type="button" className="sx-clear" onClick={this.clearRecents}>Clear</button>
        </div>
        {recents.map(query => (
          <button type="button" key={query} className="sx-recent" onClick={() => this.useRecent(query, context)}>
            <IoTimeOutline />
            <span>{query}</span>
          </button>
        ))}
      </section>
    );
  };

  render() {
    return (
      <AppContext.Consumer>
        {context => {
          const platform = this.platformFor();
          const label = this.platforms().find(p => p.value === platform).label;

          return (
            <Page heading="Search">
              <div className="sx-bar">
                <div className="sx-field">
                  <button type="button" className="sx-custom" aria-label="Add a custom URL" title="Add a custom URL" onClick={() => this.setState({ customOpen: true })}>
                    <IoAddCircle />
                  </button>
                  <SearchField
                    accessibilityLabel={`Search ${label}`}
                    id="searchField"
                    onChange={e => this.handleSearchChange(e, context)}
                    placeholder={`Search ${label} or paste a link`}
                    value={this.state.search}
                  />
                </div>
                <div className="sx-seg" role="radiogroup" aria-label="Search on">
                  {this.platforms().map(p => (
                    <button
                      type="button"
                      key={p.value}
                      role="radio"
                      aria-checked={p.value === platform}
                      aria-label={p.label}
                      className={`sx-chip ${p.value === platform ? "sx-chip-on" : ""}`}
                      onClick={() => this.selectPlatform(p.value, context)}
                    >
                      <span className="sx-chip-in">
                        <span className="sx-chip-label">{p.label}</span>
                        <i className={p.icon} />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              {this.state.similarOf && this.renderSimilarHead()}
              {this.state.similarOf ? (
                this.renderList("similar", label)
              ) : linkKind(this.state.search) ? (
                <LinkCard kind={linkKind(this.state.search)} url={this.state.search} onAdd={url => this.queueLink(url, context)} />
              ) : !this.state.search.trim() ? (
                this.renderRecents(context)
              ) : (
                <>
                  {hasAlbums(platform) && this.state.albums.length > 0 && (
                    <AlbumRow albums={this.state.albums} openingId={this.state.openingAlbum} onOpen={album => this.openAlbum(album, context)} />
                  )}
                  {this.renderList(platform, label)}
                </>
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
