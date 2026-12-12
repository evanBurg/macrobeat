import React from "react";
import { IoDisc } from "react-icons/io5";
import { Portrait } from "./Portrait";
import { hasPicture, plural } from "./libraryTools";

export const ArtistTile = ({ artist, onOpen }) => (
  <button type="button" className="lb-tile" onClick={() => onOpen(artist, "artist")}>
    <Portrait name={artist.Name} image={artist.Image} />
    <span className="lb-tile-name">{artist.Name}</span>
    <span className="lb-tile-sub">{plural(artist.Songs.length, "song")}</span>
  </button>
);

export const AlbumTile = ({ album, onOpen }) => (
  <button type="button" className="lb-tile lb-tile-album" onClick={() => onOpen(album, "album")}>
    <span className="lb-cover" style={hasPicture(album.Image) ? { backgroundImage: `url("${album.Image}")` } : null}>
      {!hasPicture(album.Image) && <IoDisc />}
    </span>
    <span className="lb-tile-name">{album.Name}</span>
    <span className="lb-tile-sub">{album.Artist}</span>
  </button>
);

export const TileSkeletons = ({ round, count = 9 }) =>
  Array.from({ length: count }, (_, i) => (
    <div className="lb-tile" key={i} aria-hidden="true">
      <div className={`${round ? "lb-portrait" : "lb-cover"} skeleton`} />
      <div className="skeleton lb-line" />
      <div className="skeleton lb-line lb-line-sub" />
    </div>
  ));
