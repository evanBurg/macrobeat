import { MetadataCache, ArtistImage } from "../models/index.js";
import { LOOKUP_TTL, MISS_TTL } from "../utilities/config.js";
import { parseTitle } from "../utilities/title-parser.js";
import { diceCoefficient, log } from "../utilities/util.js";
import * as deezerservice from "./deezer-service.js";
import * as itunesservice from "./itunes-service.js";
import * as spotifyservice from "./spotify-service.js";

const MIN_TITLE = 0.85;
const MIN_ARTIST = 0.6;
const MAX_SECONDS_OFF = 20;
// SoundCloud uploads often have no album and an uploader for an artist, like YouTube videos
const LOOKUP_TYPES = [`youtube`, `url`, `soundcloud`];

const simplify = text =>
  String(text ?? ``)
    .toLowerCase()
    .replace(/[([].*?[)\]]/g, ` `)
    .replace(/[^\p{L}\p{N}]+/gu, ` `)
    .trim();

const artistSimilarity = (wanted, found) => {
  const a = simplify(wanted);
  const b = simplify(found);
  if (!a || !b) return 0;
  return a.includes(b) || b.includes(a) ? 1 : diceCoefficient(a, b);
};

/** A catalog entry is only trusted when title, artist and (if known) duration all agree. */
export const isConfidentMatch = (wanted, found) => {
  if (!wanted.artist || !found.title) return false;
  if (diceCoefficient(simplify(wanted.title), simplify(found.title)) < MIN_TITLE) return false;
  if (artistSimilarity(wanted.artist, found.artist) < MIN_ARTIST) return false;
  return !wanted.lengthS || !found.lengthS || Math.abs(wanted.lengthS - found.lengthS) <= MAX_SECONDS_OFF;
};

/**
 * First catalog that confidently knows the track: Deezer, then iTunes, then Spotify when it works.
 * `complete` is false when a catalog failed, so a miss isn't worth remembering.
 */
export const findCatalogMatch = async wanted => {
  const query = `${wanted.artist} ${wanted.title}`;
  const sources = [
    [`deezer`, () => deezerservice.findTracks(wanted)],
    [`itunes`, () => itunesservice.findTracks(query)],
    [`spotify`, async () => (spotifyservice.status().on ? spotifyservice.search(query) : [])]
  ];
  let complete = true;
  for (const [name, find] of sources) {
    try {
      const found = (await find()).find(candidate => isConfidentMatch(wanted, candidate));
      if (found) return { match: { ...found, source: name }, complete };
    } catch (e) {
      complete = false;
      if (e.name !== `CooldownError`) log(`${name} lookup failed: ${e.message}`);
    }
  }
  return { match: null, complete };
};

const toFields = match => {
  const fields = { Name: match.title, Artist: match.artist, Album: match.album, Image: match.image };
  if (match.artistImage) fields.ArtistImage = match.artistImage;
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value));
};

const pending = new Map();

const lookupUncached = async (track, key) => {
  const { artist, title } = parseTitle(track.Name, track.Artist);
  const { match, complete } = await findCatalogMatch({ artist, title, lengthS: track.Length });
  const fields = match ? toFields(match) : null;
  if (match || complete) MetadataCache.put(key, { fields }, fields ? LOOKUP_TTL : MISS_TTL);
  return fields;
};

/**
 * Clean display fields for a YouTube-style track (`{ ID, Type, Name, Artist, Length }`), or null.
 * Cache-first and keyed by track, so each ID is only looked up once.
 */
export const lookupTrackFields = track => {
  if (!LOOKUP_TYPES.includes(track.Type)) return Promise.resolve(null);
  const key = `lookup:${track.Type}:${track.ID}`;
  const known = MetadataCache.get(key);
  if (known) return Promise.resolve(known.fields ?? null);
  if (!pending.has(key)) pending.set(key, lookupUncached(track, key).finally(() => pending.delete(key)));
  return pending.get(key);
};

/** Album art, album and artist image for a library song, from the closest catalog match. */
export const lookupLibraryFields = async song => {
  const { artist, title } = parseTitle(song.title, song.artist === `Unknown` ? null : song.artist);
  const { match } = await findCatalogMatch({ artist, title, lengthS: song.lengthS });
  return match ? { album: match.album, image: match.image, artist: match.artist, artistImage: match.artistImage } : {};
};

/** Artist photo: stored one, then Deezer `picture_xl`, then Spotify when it works. */
export const findArtistImage = async artist => {
  const known = ArtistImage.getImage(artist);
  if (known) return known;
  try {
    const image = await deezerservice.findArtistImage(artist);
    if (image) {
      ArtistImage.setImage(artist, null, image);
      return image;
    }
  } catch (e) {
    log(`deezer artist image lookup failed: ${e.message}`);
  }
  return spotifyservice.status().on ? spotifyservice.attemptFindArtistImage(artist) : false;
};
