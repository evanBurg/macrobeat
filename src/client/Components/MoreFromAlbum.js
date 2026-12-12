import React, { useCallback, useContext, useEffect, useState } from "react";
import { IoAddCircleOutline, IoCheckmarkCircleOutline } from "react-icons/io5";
import { AppContext } from "../AppContext";
import Song from "../View Models/Song";
import SongRow from "./SongRow";
import SelectionScope from "./SelectionScope";
import SkeletonRows from "./SkeletonRows";
import { missingTracks } from "./albumMore";
import { formatLength, plural } from "../Library/libraryTools";
import "./albumRest.css";

// The rest of an album's tracklist, loaded in the background when the album page opens
const MoreFromAlbum = ({ album }) => {
  const ctx = useContext(AppContext);
  const [state, setState] = useState({ status: "loading", tracks: [] });
  const [adding, setAdding] = useState(false);
  const { Name, Artist } = album;
  const { userID } = ctx;

  const load = useCallback(async () => {
    setState({ status: "loading", tracks: [] });
    try {
      const response = await fetch(`/api/album-tracks?artist=${encodeURIComponent(Artist)}&album=${encodeURIComponent(Name)}`, { headers: { "x-macrobeat-user": userID } });
      if (!response.ok) throw new Error(`Album ${response.status}`);
      const raw = await response.json();
      setState({ status: "ready", tracks: raw.map(song => new Song(song, song.source)) });
    } catch {
      setState({ status: "error", tracks: [] });
    }
  }, [Name, Artist, userID]);

  useEffect(() => {
    load();
  }, [load]);

  const missing = missingTracks(state.tracks, album.Songs);
  useEffect(() => {
    setAdding(false);
  }, [missing.length]);

  const add = () => {
    if (!ctx.Queue || adding) return;
    setAdding(true);
    ctx.Queue.AddSongsToLibrary(missing);
    ctx.notify(`Added ${plural(missing.length, "song")} to the library`);
  };

  if (state.status === "loading") {
    return (
      <div className="ar" aria-busy="true">
        <div className="ar-head">More from this album</div>
        <SkeletonRows count={3} />
      </div>
    );
  }

  if (state.status === "error" || state.tracks.length === 0) {
    return (
      <div className="ar">
        <div className="ar-note">
          {state.status === "error" ? "Couldn't load the rest of this album" : "Couldn't find the rest of this album"}
          {state.status === "error" && (
            <button type="button" className="ar-retry" onClick={load}>Try again</button>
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
