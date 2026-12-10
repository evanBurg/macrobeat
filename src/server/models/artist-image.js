import { db } from "./db.js";

const find = db.prepare(`SELECT image_link FROM artist_images WHERE string_name = ?`);
const upsert = db.prepare(
  `INSERT INTO artist_images (string_name, spotify_id, image_link) VALUES (?, ?, ?)
   ON CONFLICT (string_name) DO UPDATE SET spotify_id = excluded.spotify_id, image_link = excluded.image_link`
);

export const getImage = name => find.get(name)?.image_link ?? null;

export const setImage = (name, spotifyId, imageLink) => upsert.run(name, spotifyId, imageLink);

export const getImages = names =>
  names.length
    ? db
        .prepare(`SELECT string_name AS name, image_link AS image FROM artist_images WHERE string_name IN (${names.map(() => `?`).join(`,`)})`)
        .all(...names)
    : [];
