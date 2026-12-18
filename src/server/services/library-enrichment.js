import { Song } from "../models/index.js";
import { logger } from "../utilities/logger.js";
import { lookupLibraryFields, findArtistImage } from "./metadata-lookup.js";

const log = logger(`search`);

const seen = new Set();
const LOOKUP_SOURCES = [`youtube`, `url`, `soundcloud`];

/** Runs after the song is saved. Looks are cache-first and each song is only tried once. */
export const enrichSong = async (song, onChange) => {
  const key = `${song.source}:${song.id}`;
  if (seen.has(key)) return;
  seen.add(key);
  try {
    const looked = LOOKUP_SOURCES.includes(song.source) ? await lookupLibraryFields(song) : {};
    const artist = looked.artist ?? song.artist;
    const hasArtist = artist && artist !== `Unknown`;
    const artistImage = looked.artistImage || (hasArtist ? await findArtistImage(artist) : false);
    const found = { album: looked.album, image: looked.image, artistImage: artistImage || undefined };
    const changed = Object.keys(found).some(field => found[field] && found[field] !== song[field]);
    if (!changed) return;
    Song.enrich(song.id, song.source, found);
    onChange();
  } catch (e) {
    seen.delete(key);
    log.warn(`library enrichment failed`, { err: e });
  }
};
