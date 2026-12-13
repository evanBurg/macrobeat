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
import { hasRealAlbum } from "./albumMore";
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
  constructor(props) {
    super(props);

    this.state = {
      image: null
    };
  }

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
  }

  componentDidUpdate() {
    this.attachFileInput();
  }

  render() {
    let { item, type, open, close } = this.props;

    if (!open) {
      return <React.Fragment />;
    }

    const image = this.state.image || item.Image;
    const sub = type === "album" ? item.Artist : "";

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
                  <button type="button" className="cv-btn" aria-label="Back" onPointerDown={e => e.stopPropagation()} onClick={close}>
                    <IoChevronBack />
                  </button>
                  {!item.remote && (
                    <button type="button" className="cv-btn" aria-label="More" onPointerDown={e => e.stopPropagation()} onClick={() => context.openContextMenu(item, type)}>
                      <IoEllipsisHorizontal />
                    </button>
                  )}
                </div>
                <SelectionScope id="collection" songs={item.Songs}>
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
                    <CollectionActions songs={item.Songs} queue={context.Queue} notify={context.notify} />
                  </div>
                </div>
                <div className="cv-songs">
                  {item.Songs.length === 0 && (
                    <div className="cv-empty"><IoMusicalNotes /> No songs left here</div>
                  )}
                  {item.Songs.map((song, index) => (
                    <SongRow key={index} song={song} type="song" number={type === "album" ? index + 1 : undefined} subtitle={rowSubtitle(song, type)} />
                  ))}
                </div>
                {type === "album" && !item.remote && hasRealAlbum(item) && <MoreFromAlbum album={item} />}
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
