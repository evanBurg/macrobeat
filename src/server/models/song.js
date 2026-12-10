import { db, transaction } from "./db.js";

const all = db.prepare(
  `SELECT id, title, artist, album, image, length_s AS lengthS, source, artist_image AS artistImage, added_by AS addedBy
   FROM library_songs ORDER BY added_at, rowid`
);
const upsert = db.prepare(
  `INSERT INTO library_songs (id, source, title, artist, album, image, length_s, artist_image, added_by)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
   ON CONFLICT (source, id) DO UPDATE SET title = excluded.title, artist = excluded.artist,
     album = COALESCE(NULLIF(library_songs.album, 'Unknown'), excluded.album),
     image = COALESCE(library_songs.image, excluded.image), length_s = excluded.length_s,
     artist_image = COALESCE(library_songs.artist_image, excluded.artist_image)`
);
const recent = db.prepare(
  `SELECT id, title, artist, album, image, length_s AS lengthS, source, artist_image AS artistImage
   FROM library_songs ORDER BY added_at DESC, rowid DESC LIMIT ?`
);
const deleteOne = db.prepare(`DELETE FROM library_songs WHERE id = ? AND source = ?`);
const deleteById = db.prepare(`DELETE FROM library_songs WHERE id = ?`);
const enrichOne = db.prepare(
  `UPDATE library_songs SET album = COALESCE(?, album), image = COALESCE(?, image), artist_image = COALESCE(?, artist_image)
   WHERE id = ? AND source = ?`
);
const artistImage = db.prepare(`UPDATE library_songs SET artist_image = ? WHERE artist = ?`);
const albumImage = db.prepare(`UPDATE library_songs SET image = ? WHERE album = ?`);

export const getLibrary = () => all.all();

export const getRecent = limit => recent.all(limit);

export const getArtistImages = names =>
  names.length
    ? db
        .prepare(
          `SELECT artist AS name, MAX(artist_image) AS image FROM library_songs
           WHERE artist_image IS NOT NULL AND artist IN (${names.map(() => `?`).join(`,`)}) GROUP BY artist`
        )
        .all(...names)
    : [];

export const toRecord = song => ({
  id: song.ID,
  title: song.Name,
  artist: song.Artist,
  album: song.Album,
  image: song.Image,
  lengthS: song.Length,
  source: song.Type
});

export const save = (song, addedBy = null) =>
  upsert.run(
    song.id,
    song.source,
    song.title,
    song.artist || `Unknown`,
    song.album || `Unknown`,
    song.image ?? null,
    Math.round(song.lengthS || 0),
    song.artistImage ?? null,
    addedBy
  );

export const enrich = (id, source, { album, image, artistImage }) =>
  enrichOne.run(album ?? null, image ?? null, artistImage ?? null, id, source);

export const remove = (id, source) => deleteOne.run(id, source);

export const removeMany = ids => transaction(() => ids.forEach(id => deleteById.run(id)));

export const setArtistImage = (name, image) => artistImage.run(image, name);

export const setAlbumImage = (name, image) => albumImage.run(image, name);
