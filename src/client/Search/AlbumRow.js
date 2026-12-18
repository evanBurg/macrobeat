import { IoDisc } from "react-icons/io5";
import React from "react";
import ScrollRow from "../Components/ScrollRow";

const AlbumRow = ({ albums, openingId, onOpen }) => (
  <section className="sx-albums" aria-label="Albums">
    <div className="sx-albums-head">Albums</div>
    <ScrollRow className="sx-albums-row">
      {albums.map(album => (
        <button
          type="button"
          key={album.id}
          className={`sx-album ${openingId === album.id ? "sx-album-busy" : ""}`}
          disabled={!!openingId}
          onClick={() => onOpen(album)}
        >
          <div className="sx-album-art" style={album.image ? { backgroundImage: `url("${album.image}")` } : null}>
            {!album.image && <IoDisc />}
          </div>
          <div className="sx-album-name">{album.title}</div>
          <div className="sx-album-sub">{[album.artist, album.year].filter(Boolean).join(" · ")}</div>
        </button>
      ))}
    </ScrollRow>
  </section>
);

export default AlbumRow;
