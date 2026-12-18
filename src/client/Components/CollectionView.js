import { IoChevronBack, IoEllipsisHorizontal, IoMusicalNotes } from "react-icons/io5";
import React, { Component } from "react";
import { AppContext } from "../AppContext";
import Loader from "./Loader";
import DragSheet from "./DragSheet";
import { Header } from "../Components/WrapperComponents";
import SongRow from "./SongRow";
import SelectionScope from "./SelectionScope";
import CollectionActions from "./CollectionActions";
import MoreFromAlbum from "./MoreFromAlbum";
import BlurCanvas from "./BlurCanvas";
import Song from "../View Models/Song";
import { hasRealAlbum, orderByTracklist, prefersPlex } from "./albumMore";
import { albumLine } from "./songText";
import { formatDuration, formatLength, plural, totalSeconds } from "../Library/libraryTools";
import { ScrollLock, overlay } from "./motion";
import { BackClose } from "./backStack";
import "./collection.css";

const statsLine = (item, type) => {
  const songs = item.Songs;
  const albums = type === "artist" ? Object.keys(item.Albums).filter(name => name.toLowerCase() !== "unknown").length : 0;
  return [plural(songs.length, "song"), albums > 0 && plural(albums, "album"), formatDuration(totalSeconds(songs))].filter(Boolean).join(" · ");
};

const rowSubtitle = (song, type) => (type === "album" ? formatLength(song.Length) : [albumLine(song), formatLength(song.Length)].filter(Boolean).join(" · "));

class CollectionView extends Component {
  static contextType = AppContext;

  constructor(props) {
    super(props);

    this.state = {
      image: null,
      tracklist: { status: "loading", tracks: [] }
    };
  }

  wantsTracklist = () => {
    const { open, type, item } = this.props;
    return open && type === "album" && !!item && !item.remote && hasRealAlbum(item);
  };

  // The real album's tracklist: it orders the library songs and fills in More from this album
  loadTracklist = async () => {
    const { item } = this.props;
    this.tracklistAbort?.abort();
    const abort = (this.tracklistAbort = new AbortController());
    this.setState({ tracklist: { status: "loading", tracks: [] } });
    const params = new URLSearchParams({ artist: item.Artist, album: item.Name });
    if (prefersPlex(item.Songs)) params.set("prefer", "plex");
    try {
      const response = await fetch(`/api/album-tracks?${params}`, { headers: { "x-macrobeat-user": this.context.userID }, signal: abort.signal });
      if (!response.ok) throw new Error(`Album ${response.status}`);
      const raw = await response.json();
      this.setState({ tracklist: { status: "ready", tracks: raw.map(song => new Song(song, song.source)) } });
    } catch {
      if (!abort.signal.aborted) this.setState({ tracklist: { status: "error", tracks: [] } });
    }
  };

  startTracklist = () => {
    if (this.tracklistStarted || !this.wantsTracklist()) return;
    this.tracklistStarted = true;
    this.loadTracklist();
  };

  base64encode(file) {
    return new Promise((res, rej) => {
      var reader = new FileReader();
      reader.onloadend = function() {
        res(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  attachFileInput = () => {
    if (!this.state.eventListenerAdded) {
      this.fileInput = document.getElementById("image-input");
      const reactThis = this;
      const { type, item, setImage } = this.props;
      if (this.fileInput) {
        this.setState({ eventListenerAdded: true });
        this.fileInput.addEventListener("change", async function() {
          if (this.files && this.files[0]) {
            const base64 = await reactThis.base64encode(this.files[0]);
            reactThis.setState({
              image: base64
            });

            setImage(type, item.Name, base64);
          }
        });
        this.forceUpdate();
      }
    }
  };

  componentDidMount() {
    this.attachFileInput();
    this.startTracklist();
  }

  componentDidUpdate() {
    this.attachFileInput();
    this.startTracklist();
  }

  componentWillUnmount() {
    this.tracklistAbort?.abort();
  }

  render() {
    let { item, type, open, close } = this.props;

    if (!open) {
      return <React.Fragment />;
    }

    const image = this.state.image || item.Image;
    const sub = type === "album" ? item.Artist : "";
    const { tracklist } = this.state;
    const songs = this.wantsTracklist() && tracklist.status === "ready" ? orderByTracklist(item.Songs, tracklist.tracks) : item.Songs;

    return (
      <AppContext.Consumer>
        {context =>
          context.loading ? (
            <div className="cv"><Loader /></div>
          ) : (
            <DragSheet className="cv" onDismiss={close} {...overlay().panel}>
{start => (
<>
              <ScrollLock />
              <BackClose onClose={close} />
              <div className="cv-bg">{image && <BlurCanvas image={image} blur={3} tint="saturate(1.4) brightness(0.5)" />}</div>
              <div className="cv-scroll">
                <div className="cv-bar" onPointerDown={start}>
                  <button type="button" className="cv-btn" aria-label="Back" title="Back" onPointerDown={e => e.stopPropagation()} onClick={close}>
                    <IoChevronBack />
                  </button>
                  {!item.remote && (
                    <button type="button" className="cv-btn" aria-label="More" title="More" onPointerDown={e => e.stopPropagation()} onClick={() => context.openContextMenu(item, type)}>
                      <IoEllipsisHorizontal />
                    </button>
                  )}
                </div>
                <SelectionScope id="collection" songs={songs}>
                <div className="cv-hero">
                  <div
                    className={`cv-cover ${type === "artist" ? "cv-round" : ""}`}
                    role={item.remote ? "img" : "button"}
                    aria-label={item.remote ? "Album cover" : "Change picture"}
                    onClick={!item.remote && this.fileInput ? () => this.fileInput.click() : undefined}
                    style={{ backgroundImage: `url("${image}")` }}
                    key={image}
                  />
                  <div className="cv-meta">
                    <div className="cv-kind">{type === "artist" ? "Artist" : "Album"}</div>
                    <Header className="cv-name">{item.Name}</Header>
                    {sub && <div className="cv-sub">{sub}</div>}
                    <div className="cv-stats">{statsLine(item, type)}</div>
                    <CollectionActions songs={songs} queue={context.Queue} notify={context.notify} />
                  </div>
                </div>
                <div className="cv-songs">
                  {songs.length === 0 && (
                    <div className="cv-empty"><IoMusicalNotes /> No songs left here</div>
                  )}
                  {songs.map((song, index) => (
                    <SongRow key={index} song={song} type="song" number={type === "album" ? index + 1 : undefined} subtitle={rowSubtitle(song, type)} />
                  ))}
                </div>
                {this.wantsTracklist() && <MoreFromAlbum album={item} status={tracklist.status} tracks={tracklist.tracks} onRetry={this.loadTracklist} />}
                </SelectionScope>
              </div>
              <input
                id="image-input"
                type="file"
                accept="image/*"
                hidden
              />
</>
)}
            </DragSheet>
          )
        }
      </AppContext.Consumer>
    );
  }
}

export { CollectionView };
export default CollectionView;
