import { QueueState } from "../models/index.js";
import { REPEAT_OFF, REPEAT_QUEUE, REPEAT_SONG } from "./queue-engine.js";
import { logger } from "../utilities/logger.js";

const log = logger(`queue`);

export const SAVE_EVERY_MS = 2000;

const REPEATS = [REPEAT_OFF, REPEAT_QUEUE, REPEAT_SONG];
const isItem = item => typeof item?.queueId === `string` && item.track && typeof item.track === `object` && item.track.ID && item.track.Type;
const inRange = (value, min, max, fallback) => (Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback);

// Throws on anything that doesn't look like a saved queue. Older saves hold just the items array.
const parse = row => {
  const saved = JSON.parse(row.items_json);
  const items = Array.isArray(saved) ? saved : saved?.items;
  const playing = !Array.isArray(saved) && saved?.playing === true;
  if (!Array.isArray(items) || !items.every(isItem)) throw new Error(`items are malformed`);
  const repeat = row.repeat === `off` ? REPEAT_OFF : row.repeat;
  if (!REPEATS.includes(repeat)) throw new Error(`unknown repeat mode ${row.repeat}`);
  const index = items.length ? (row.current_index >= 0 && row.current_index < items.length ? row.current_index : 0) : -1;
  return { items, index, repeat, playing, positionMs: inRange(row.position_ms, 0, Infinity, 0), volume: inRange(row.volume, 0, 100, 100) };
};

/**
 * Keeps the queue and playback position in the database: writes are debounced to one per `delayMs`,
 * `flush` writes right away (clear, shutdown) and `restore` rebuilds the engine and player at startup.
 */
export const createQueueStore = ({ engine, player, model = QueueState, delayMs = SAVE_EVERY_MS }) => {
  let timer = null;

  const write = () => {
    try {
      model.save({
        itemsJson: JSON.stringify({ items: engine.items, playing: player.wantsToPlay() }),
        index: engine.index,
        repeat: engine.repeat === REPEAT_OFF ? `off` : engine.repeat,
        positionMs: player.status === `ended` ? 0 : Math.round(player.getPositionMs()),
        volume: player.volume
      });
    } catch (err) {
      log.error(`couldn't save the queue`, { error: err.message });
    }
  };

  const schedule = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      write();
    }, delayMs);
    timer.unref();
  };

  const flush = () => {
    clearTimeout(timer);
    timer = null;
    write();
  };

  const restore = () => {
    try {
      const row = model.load();
      if (!row) return false;
      const saved = parse(row);
      engine.restore(saved);
      player.restore(saved);
      log.info(`restored the queue`, { songs: saved.items.length, index: saved.index, at: Math.round(saved.positionMs / 1000) + `s`, playing: saved.playing });
      return saved.items.length > 0;
    } catch (err) {
      log.warn(`couldn't restore the queue, starting empty`, { error: err.message });
      return false;
    }
  };

  return { schedule, flush, restore };
};
