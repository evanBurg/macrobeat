import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { PLEX_URL, PLEX_TOKEN, QUERY_LIMIT, USER_AGENT } from "../utilities/config.js";

const SEARCH_TIMEOUT_MS = 8000;
const DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000;
const ART_PATH = /^\/library\/metadata\/\d+\/(thumb|art)\/\d+$/;
const PART_KEY = /^\/library\/parts\/\d+\/\d+\/[^/?#\\]+$/;

export const enabled = () => Boolean(PLEX_URL && PLEX_TOKEN);

export const isArtPath = value => typeof value === `string` && ART_PATH.test(value);

// Track IDs come from phones, so only real audio file paths ever get fetched with the token
export const isPartKey = value => typeof value === `string` && PART_KEY.test(value) && !value.includes(`..`);

export const toResult = item => {
  const partKey = item?.Media?.[0]?.Part?.[0]?.key;
  if (!isPartKey(partKey)) return null;
  const art = item.thumb || item.parentThumb || item.grandparentThumb;
  return {
    id: partKey,
    title: item.title,
    artist: item.originalTitle || item.grandparentTitle || `Unknown`,
    album: item.parentTitle,
    image: art ? `/api/plex/art?path=${encodeURIComponent(art)}` : null,
    lengthS: Math.round((item.duration || 0) / 1000),
    source: `plex`
  };
};

// Errors from fetch can carry the request URL, so only a fixed message leaves this module
const request = async (route, { timeout, accept = `*/*`, what }) => {
  let res;
  try {
    res = await fetch(`${PLEX_URL}${route}`, {
      headers: { Accept: accept, "X-Plex-Token": PLEX_TOKEN, "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(timeout)
    });
  } catch {
    throw new Error(`Couldn't reach Plex for ${what}`);
  }
  if (res.status !== 200) {
    res.body?.cancel().catch(() => {});
    throw new Error(`Plex said ${res.status} for ${what}`);
  }
  return res;
};

export const search = async (query, limit = QUERY_LIMIT) => {
  const res = await request(`/hubs/search?query=${encodeURIComponent(query)}&limit=${limit}`, { timeout: SEARCH_TIMEOUT_MS, accept: `application/json`, what: `a search` });
  const hubs = (await res.json())?.MediaContainer?.Hub || [];
  const tracks = hubs.find(hub => hub.type === `track`)?.Metadata || [];
  return tracks.map(toResult).filter(Boolean);
};

export const download = async (partKey, dir, key) => {
  if (!isPartKey(partKey)) throw new Error(`That isn't a Plex song`);
  const res = await request(partKey, { timeout: DOWNLOAD_TIMEOUT_MS, what: `a song` });
  const ext = path.extname(partKey).slice(1).replace(/[^a-z0-9]/gi, ``) || `audio`;
  const file = path.join(dir, `${key}.${ext}`);
  const temp = `${file}.part`;
  fs.mkdirSync(dir, { recursive: true });
  try {
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(temp));
    fs.renameSync(temp, file);
  } catch {
    fs.rmSync(temp, { force: true });
    throw new Error(`Plex stopped sending a song`);
  }
  return file;
};

export const fetchArt = artPath => request(artPath, { timeout: SEARCH_TIMEOUT_MS, what: `artwork` });
