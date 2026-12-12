import { db } from "./db.js";

const get = db.prepare(`SELECT items_json, current_index, repeat, position_ms, volume FROM queue_state WHERE id = 1`);
const upsert = db.prepare(
  `INSERT INTO queue_state (id, items_json, current_index, repeat, position_ms, volume, updated_at)
   VALUES (1, ?, ?, ?, ?, ?, unixepoch())
   ON CONFLICT (id) DO UPDATE SET items_json = excluded.items_json, current_index = excluded.current_index,
     repeat = excluded.repeat, position_ms = excluded.position_ms, volume = excluded.volume, updated_at = excluded.updated_at`
);

export const load = () => get.get() ?? null;

export const save = ({ itemsJson, index, repeat, positionMs, volume }) =>
  upsert.run(itemsJson, index, repeat, positionMs, volume);
