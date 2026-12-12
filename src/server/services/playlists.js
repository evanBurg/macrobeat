import { MetadataCache, Playlist, PlayHistory, User } from "../models/index.js";
import { cleanLine, charCount } from "../utilities/text.js";
import { cleanTrack, cleanTracks, trackKey } from "../utilities/track.js";
import { asObject, shuffleArray } from "../utilities/util.js";
import { dayKey, dayStart, dayEnd, daysAgoStart, dayLabel } from "../utilities/day.js";
import { canEditPlaylist } from "./permissions.js";
import { createVideoIdOf } from "./autoplay.js";

export const MAX_NAME_CHARS = 60;
export const MAX_TRACKS = 500;
export const MAX_ADD = 200;
export const DAILY_DAYS = 30;
const COVERS = 4;

const deny = message => ({ ok: false, message });

const cleanName = value => {
  const name = cleanLine(value);
  return name && charCount(name) <= MAX_NAME_CHARS ? name : null;
};

const toRows = (tracks, addedBy, now) =>
  tracks.map(track => ({ track_json: JSON.stringify(track), track_key: trackKey(track), added_by: addedBy, added_at: now }));

// Keeps the first of each song, and skips any in `have`
const fresh = (tracks, have = new Set()) => {
  const seen = new Set(have);
  return tracks.filter(track => !seen.has(trackKey(track)) && seen.add(trackKey(track)));
};

const findEditable = (user, id) => {
  const playlist = Number.isInteger(id) ? Playlist.findById(id) : null;
  if (!playlist) return deny(`That playlist doesn't exist anymore`);
  const verdict = canEditPlaylist(user, playlist);
  return verdict.ok ? { ok: true, playlist } : verdict;
};

const coversByPlaylist = () => {
  const map = new Map();
  Playlist.getCovers().forEach(({ playlist_id, image }) => {
    if (image) map.set(playlist_id, [...(map.get(playlist_id) ?? []), image]);
  });
  return map;
};

const summarize = (rows, covers) => {
  const users = new Map(User.findMany([...new Set(rows.map(row => row.created_by).filter(Boolean))]).map(user => [user.id, user]));
  return rows.map(row => ({
    id: row.id,
    name: row.name,
    createdBy: users.get(row.created_by) ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    savedFromDay: row.saved_from_day,
    trackCount: row.track_count,
    covers: covers.get(row.id) ?? []
  }));
};

export const list = () => summarize(Playlist.list(), coversByPlaylist());

export const get = id => {
  const row = Number.isInteger(id) ? Playlist.findById(id) : null;
  if (!row) return null;
  const tracks = Playlist.getTracks(id).map(track => ({
    ...JSON.parse(track.track_json),
    position: track.position,
    addedBy: track.added_by,
    addedAt: track.added_at
  }));
  const covers = new Map([[id, tracks.map(track => track.Image).filter(Boolean).slice(0, COVERS)]]);
  const [summary] = summarize([{ ...row, track_count: tracks.length }], covers);
  return { ...summary, tracks };
};

export const create = (user, data, now = Date.now()) => {
  const { name: rawName, tracks } = asObject(data);
  const name = cleanName(rawName);
  if (!name) return deny(`Playlist names are 1 to ${MAX_NAME_CHARS} characters`);
  const clean = fresh(cleanTracks(tracks)).slice(0, MAX_TRACKS);
  const id = Playlist.create({ name, createdBy: user.unique_id, rows: toRows(clean, user.unique_id, now), now });
  return { ok: true, id, name };
};

export const rename = (user, data, now = Date.now()) => {
  const { id, name: rawName } = asObject(data);
  const found = findEditable(user, id);
  if (!found.ok) return found;
  const name = cleanName(rawName);
  if (!name) return deny(`Playlist names are 1 to ${MAX_NAME_CHARS} characters`);
  Playlist.setName(id, name, now);
  return { ok: true };
};

export const remove = (user, data) => {
  const { id } = asObject(data);
  const found = findEditable(user, id);
  if (!found.ok) return found;
  Playlist.deleteById(id);
  return { ok: true };
};

// Anyone may add; songs already in the playlist are skipped
export const addTracks = (user, data, now = Date.now()) => {
  const { id, tracks } = asObject(data);
  const playlist = Number.isInteger(id) ? Playlist.findById(id) : null;
  if (!playlist) return deny(`That playlist doesn't exist anymore`);
  const existing = Playlist.getTracks(id);
  const added = fresh(cleanTracks(tracks).slice(0, MAX_ADD), new Set(existing.map(row => row.track_key)));
  if (!added.length) return deny(`Those songs are already in ${playlist.name}`);
  if (existing.length + added.length > MAX_TRACKS) return deny(`Playlists hold ${MAX_TRACKS} songs at most`);
  Playlist.setTracks(id, [...existing, ...toRows(added, user.unique_id, now)], now);
  return { ok: true, added: added.length, name: playlist.name };
};

export const removeTrack = (user, data, now = Date.now()) => {
  const { id, position } = asObject(data);
  const found = findEditable(user, id);
  if (!found.ok) return found;
  const rows = Playlist.getTracks(id);
  if (!Number.isInteger(position) || position < 0 || position >= rows.length) return deny(`That song isn't in the playlist`);
  Playlist.setTracks(id, rows.filter((row, i) => i !== position), now);
  return { ok: true };
};

// `positions` are the playlist spots to drop
export const removeTracks = (user, data, now = Date.now()) => {
  const { id, positions } = asObject(data);
  const found = findEditable(user, id);
  if (!found.ok) return found;
  const rows = Playlist.getTracks(id);
  const valid = Array.isArray(positions) && positions.length > 0 && positions.every(p => Number.isInteger(p) && p >= 0 && p < rows.length);
  if (!valid) return deny(`Those songs aren't in the playlist`);
  const drop = new Set(positions);
  Playlist.setTracks(id, rows.filter((row, i) => !drop.has(i)), now);
  return { ok: true, removed: drop.size };
};

// `order` lists every current position once, in the new order
export const reorder = (user, data, now = Date.now()) => {
  const { id, order } = asObject(data);
  const found = findEditable(user, id);
  if (!found.ok) return found;
  const rows = Playlist.getTracks(id);
  const valid =
    Array.isArray(order) && order.length === rows.length && new Set(order).size === rows.length && order.every(p => Number.isInteger(p) && p >= 0 && p < rows.length);
  if (!valid) return deny(`That order doesn't match the playlist`);
  Playlist.setTracks(id, order.map(p => rows[p]), now);
  return { ok: true };
};

// The songs to put in the queue, in order (or shuffled)
export const tracksToQueue = (data, random = Math.random) => {
  const { id, shuffle } = asObject(data);
  const playlist = Number.isInteger(id) ? Playlist.findById(id) : null;
  if (!playlist) return deny(`That playlist doesn't exist anymore`);
  const tracks = cleanTracks(Playlist.getTracks(id).map(row => JSON.parse(row.track_json)));
  if (!tracks.length) return deny(`${playlist.name} is empty`);
  return { ok: true, name: playlist.name, tracks: shuffle === true ? shuffleArray(tracks, random) : tracks };
};

// ---- daily playlists: derived from play history, never stored until someone saves one ----

const playsBetween = (from, to) =>
  PlayHistory.getQualifiedBetween(from, to).map(row => ({ day: dayKey(row.started_at), track: JSON.parse(row.track_json), addedBy: row.added_by }));

// De-duplicated, first play wins
const uniquePlays = plays => {
  const seen = new Set();
  return plays.filter(({ track }) => !seen.has(trackKey(track)) && seen.add(trackKey(track)));
};

export const listDaily = (now = Date.now()) => {
  const saved = new Set(Playlist.getSavedDays().map(row => row.day));
  const byDay = Map.groupBy(playsBetween(daysAgoStart(now, DAILY_DAYS - 1), dayEnd(daysAgoStart(now, 0))), play => play.day);
  return [...byDay.entries()]
    .map(([day, plays]) => {
      const unique = uniquePlays(plays);
      return {
        day,
        label: dayLabel(dayStart(day)),
        trackCount: unique.length,
        covers: unique.map(({ track }) => track.Image).filter(Boolean).slice(0, COVERS),
        saved: saved.has(day)
      };
    })
    .sort((a, b) => (a.day < b.day ? 1 : -1));
};

const inWindow = (start, now) => start !== null && start >= daysAgoStart(now, DAILY_DAYS - 1) && start <= daysAgoStart(now, 0);

// Null for a day that isn't one of the last 30
export const getDaily = (day, now = Date.now()) => {
  const start = dayStart(day);
  if (!inWindow(start, now)) return null;
  const plays = uniquePlays(playsBetween(start, dayEnd(start)));
  return {
    day,
    label: dayLabel(start),
    saved: Playlist.getSavedDays().some(row => row.day === day),
    tracks: plays.map(({ track }) => cleanTrack(track)).filter(Boolean)
  };
};

export const saveDay = (user, data, now = Date.now()) => {
  const { day, name: rawName } = asObject(data);
  const start = dayStart(day);
  if (!inWindow(start, now)) return deny(`That day is too long ago to save`);
  const name = rawName == null || rawName === `` ? dayLabel(start, true) : cleanName(rawName);
  if (!name) return deny(`Playlist names are 1 to ${MAX_NAME_CHARS} characters`);
  if (Playlist.getSavedDays().some(row => row.day === day)) return deny(`That day is already saved`);
  const plays = uniquePlays(playsBetween(start, dayEnd(start))).filter(({ track }) => cleanTrack(track)).slice(0, MAX_TRACKS);
  if (!plays.length) return deny(`Nothing was played that day`);
  const rows = plays.map(({ track, addedBy }) => ({
    track_json: JSON.stringify(cleanTrack(track)),
    track_key: trackKey(track),
    added_by: addedBy,
    added_at: now
  }));
  const id = Playlist.create({ name, createdBy: user.unique_id, savedFromDay: day, rows, now });
  return { ok: true, id, name };
};

// ---- export: YouTube's anonymous watch_videos link takes 50 ids, so a playlist goes out in parts ----

export const EXPORT_PART = 50;
const EXPORT_CONCURRENCY = 4;

const exportVideoIdOf = createVideoIdOf({ remember: MetadataCache.setResolution });

export const watchUrl = ids => `https://www.youtube.com/watch_videos?video_ids=${ids.join(`,`)}`;

const mapLimit = async (items, limit, fn) => {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
};

// One part: the tracks from `from` on, up to 50. `url` is null when none of them matched.
export const exportPart = async (tracks, from, { videoIdOf = exportVideoIdOf, concurrency = EXPORT_CONCURRENCY } = {}) => {
  const start = Number.isInteger(from) && from > 0 ? from : 0;
  const slice = tracks.slice(start, start + EXPORT_PART);
  const found = await mapLimit(slice, concurrency, track => videoIdOf(track).catch(() => null));
  const ids = [...new Set(found.filter(Boolean))];
  return { total: tracks.length, from: start, count: slice.length, url: ids.length ? watchUrl(ids) : null, matched: ids.length, unmatched: found.filter(id => !id).length };
};
