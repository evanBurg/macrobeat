import React, { useContext, useEffect, useState } from "react";
import { IoAddCircleOutline, IoCheckmarkCircleOutline } from "react-icons/io5";
import { AppContext } from "../AppContext";
import SongRow from "./SongRow";
import SelectionScope from "./SelectionScope";
import SkeletonRows from "./SkeletonRows";
import { missingTracks } from "./albumMore";
import { formatLength, plural } from "../Library/libraryTools";
import "./albumRest.css";

// The rest of an album's tracklist, which the album page loads in the background
const MoreFromAlbum = ({ album, status, tracks, onRetry }) => {
  const ctx = useContext(AppContext);
  const [adding, setAdding] = useState(false);

  const missing = missingTracks(tracks, album.Songs);
  useEffect(() => {
    setAdding(false);
  }, [missing.length]);

  const add = () => {
    if (!ctx.Queue || adding) return;
    setAdding(true);
    ctx.Queue.AddSongsToLibrary(missing);
    ctx.notify(`Added ${plural(missing.length, "song")} to the library`);
  };

  if (status === "loading") {
    return (
      <div className="ar" aria-busy="true">
        <div className="ar-head">More from this album</div>
        <SkeletonRows count={3} />
      </div>
    );
  }

  if (status === "error" || tracks.length === 0) {
    return (
      <div className="ar">
        <div className="ar-note">
          {status === "error" ? "Couldn't load the rest of this album" : "Couldn't find the rest of this album"}
          {status === "error" && (
            <button type="button" className="ar-retry" onClick={onRetry}>Try again</button>
          )}
        </div>
      </div>
    );
  }

  if (missing.length === 0) {
    return (
      <div className="ar">
        <div className="ar-note"><IoCheckmarkCircleOutline /> You have the whole album</div>
      </div>
    );
  }

  return (
    <div className="ar">
      <div className="ar-head">More from this album</div>
      <SelectionScope id="albumRest" songs={missing}>
        <div className="ar-songs">
          {missing.map(song => (
            <SongRow key={`${song.Type}:${song.ID}`} song={song} type="searchSong" subtitle={formatLength(song.Length)} />
          ))}
        </div>
      </SelectionScope>
      <button type="button" className="mb-button mb-button-primary ar-add" disabled={adding} onClick={add}>
        <IoAddCircleOutline /> {adding ? "Adding..." : `Add ${plural(missing.length, "song")} to library`}
      </button>
    </div>
  );
};

export default MoreFromAlbum;
