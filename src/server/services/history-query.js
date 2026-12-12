import { Song, User, ArtistImage, PlayHistory } from "../models/index.js";

const MAX_LIMIT = 200;
const STATS_TOP = 20;

const unique = values => [...new Set(values.filter(Boolean))];

// Library art wins over the tiny images catalogs hand out; the ArtistImage table fills the rest
const artistImageMap = names => {
  const map = new Map(ArtistImage.getImages(names).map(({ name, image }) => [name, image]));
  Song.getArtistImages(names).forEach(({ name, image }) => map.set(name, image));
  return map;
};

const toTrack = (track, images) => ({
  ID: track.ID,
  Type: track.Type,
  Name: track.Name,
  Artist: track.Artist ?? `Unknown`,
  Album: track.Album ?? `Unknown`,
  Image: track.Image ?? null,
  ArtistImage: track.ArtistImage ?? images.get(track.Artist) ?? null,
  Length: track.Length ?? 0
});

const toTracks = tracks => {
  const images = artistImageMap(unique(tracks.map(track => track.Artist)));
  return tracks.map(track => toTrack(track, images));
};

const libraryTrack = song => ({
  ID: song.id,
  Type: song.source,
  Name: song.title,
  Artist: song.artist,
  Album: song.album,
  Image: song.image,
  ArtistImage: song.artistImage,
  Length: song.lengthS
});

export const getHistory = ({ limit = 50, before = Infinity } = {}) => {
  const size = Math.min(Math.max(Math.floor(limit) || 50, 1), MAX_LIMIT);
  const rows = PlayHistory.getPage(Number.isFinite(before) ? before : Number.MAX_SAFE_INTEGER, size + 1);
  const hasMore = rows.length > size;
  const page = rows.slice(0, size);
  const users = new Map(User.findMany(unique(page.map(row => row.added_by))).map(user => [user.id, user]));
  const tracks = toTracks(page.map(row => JSON.parse(row.track_json)));
  return {
    items: page.map((row, i) => ({
      id: row.id,
      track: tracks[i],
      addedBy: users.get(row.added_by) ?? null,
      startedAt: row.started_at,
      playedMs: row.played_ms,
      durationMs: row.duration_ms,
      completed: !!row.completed,
      skipped: !!row.skipped
    })),
    nextBefore: hasMore ? page[page.length - 1].started_at : null
  };
};

export const getStats = () => {
  const mostPlayed = PlayHistory.getMostPlayed(STATS_TOP);
  const most = toTracks(mostPlayed.map(row => JSON.parse(row.track_json)));
  const artists = PlayHistory.getTopArtists(12);
  const images = artistImageMap(artists.map(artist => artist.name));
  return {
    recentlyPlayed: toTracks(PlayHistory.getRecentlyPlayed(STATS_TOP).map(row => JSON.parse(row.track_json))),
    mostPlayed: mostPlayed.map((row, i) => ({ track: most[i], plays: row.plays })),
    recentlyAdded: toTracks(Song.getRecent(STATS_TOP).map(libraryTrack)),
    topArtists: artists.map(({ name, plays }) => ({ name, image: images.get(name) ?? null, plays })),
    topContributors: PlayHistory.getTopContributors(10).map(({ id, name, avatarVersion, plays }) => ({
      user: { id, name, avatarVersion },
      plays
    }))
  };
};
