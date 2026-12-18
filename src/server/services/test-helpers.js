import { db } from "../models/db.js";
import { User } from "../models/index.js";

export const resetDb = () =>
  [`statuses`, `chat_messages`, `chat_reads`, `playlist_tracks`, `playlists`, `play_history`, `party_settings`, `user_aliases`, `users`].forEach(table => db.exec(`DELETE FROM ${table}`));

export const makeUser = (id, role = `user`) => {
  User.findOrCreate(id);
  User.updateName(id, id.toUpperCase());
  User.setRole(id, role);
  return User.findUser(id);
};

export const track = (n, extra = {}) => ({ ID: `id${n}`, Type: `youtube`, Name: `Song ${n}`, Artist: `Artist`, Album: `Album`, Image: `img${n}`, Length: 200, ...extra });

export const dot = { w: 256, h: 128, strokes: [{ c: 1, s: 2, p: [10, 10, 20, 20] }] };
