import { db } from "./db.js";

const all = db.prepare(`SELECT key, value FROM party_settings`);
const upsert = db.prepare(
  `INSERT INTO party_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`
);

export const getAll = () => Object.fromEntries(all.all().map(({ key, value }) => [key, JSON.parse(value)]));

export const set = (key, value) => upsert.run(key, JSON.stringify(value));
