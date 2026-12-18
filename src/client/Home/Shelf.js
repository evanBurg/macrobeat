import { IoMusicalNotes } from "react-icons/io5";
import React, { useContext } from "react";
import { AppContext } from "../AppContext";
import { trackType } from "../Components/songActions";
import { artistLine } from "../Components/songText";
import ScrollRow from "../Components/ScrollRow";
import { useRightClick } from "../Components/useRightClick";

const SkeletonCards = ({ round }) =>
  Array.from({ length: 4 }, (_, i) => (
    <div className="hm-card" key={i} aria-hidden="true">
      <div className={`hm-card-art skeleton ${round ? "hm-round" : ""}`} />
      <div className="skeleton hm-line" />
      <div className="skeleton hm-line hm-line-sub" />
    </div>
  ));

// A titled row that scrolls sideways
export const Shelf = ({ title, loading, empty, round, children }) => (
  <section className="hm-section">
    <div className="hm-head"><h2>{title}</h2></div>
    {loading ? (
      <ScrollRow className="hm-row"><SkeletonCards round={round} /></ScrollRow>
    ) : React.Children.count(children) === 0 ? (
      <div className="hm-note hm-shelf-slot">{empty}</div>
    ) : (
      <ScrollRow className="hm-row">{children}</ScrollRow>
    )}
  </section>
);

export const TrackCard = ({ track, plays }) => {
  const ctx = useContext(AppContext);
  const open = () => ctx.openContextMenu(track, trackType(ctx, track));
  const rightClick = useRightClick(open);
  return (
    <button type="button" className="hm-card" onClick={open} {...rightClick}>
      <div className="hm-card-art" style={track.Image ? { backgroundImage: `url("${track.Image}")` } : null}>
        {!track.Image && <IoMusicalNotes />}
        {plays > 0 && <span className="hm-badge">{plays}x</span>}
      </div>
      <div className="hm-card-name">{track.Name}</div>
      <div className="hm-card-sub">{artistLine(track)}</div>
    </button>
  );
};

export const ArtistCard = ({ artist }) => {
  const ctx = useContext(AppContext);
  const inLibrary = ctx.Library && ctx.Library.getArtist(artist.name);
  return (
    <button
      type="button"
      className="hm-card"
      disabled={!inLibrary}
      onClick={() => inLibrary && ctx.openCollection(inLibrary, "artist")}
    >
      <div className="hm-card-art hm-round" style={artist.image ? { backgroundImage: `url("${artist.image}")` } : null}>
        {!artist.image && <span className="hm-initial">{(artist.name || "?").charAt(0).toUpperCase()}</span>}
      </div>
      <div className="hm-card-name hm-center">{artist.name}</div>
      <div className="hm-card-sub hm-center">{artist.plays} {artist.plays === 1 ? "play" : "plays"}</div>
    </button>
  );
};
