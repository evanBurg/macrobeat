import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";
import { shuffleArray } from "../utilities/util.js";

export const REPEAT_OFF = false;
export const REPEAT_QUEUE = `queue`;
export const REPEAT_SONG = `song`;

/**
 * Pure queue state machine. No I/O, no timers.
 * Items are `{ queueId, track, addedBy, addedAt }`; `index` is -1 when empty.
 * Every mutation emits `change` with `{ type }`.
 */
export class QueueEngine extends EventEmitter {
  constructor({ idGenerator = randomUUID, now = Date.now, random = Math.random } = {}) {
    super();
    this._id = idGenerator;
    this._now = now;
    this._random = random;
    this.items = [];
    this.index = -1;
    this.repeat = REPEAT_OFF;
  }

  get current() {
    return this.items[this.index] ?? null;
  }

  get length() {
    return this.items.length;
  }

  snapshot() {
    return { items: [...this.items], index: this.index, repeat: this.repeat };
  }

  /** Replaces the whole queue, e.g. with what was saved before a restart. */
  restore({ items, index, repeat }) {
    this.items = items;
    this.index = index;
    this.repeat = repeat;
    this._changed(`restore`);
  }

  /** Hands every song `fromId` added over to `toId`. Returns how many changed. */
  reassign(fromId, toId) {
    const mine = this.items.filter(item => item.addedBy === fromId);
    mine.forEach(item => (item.addedBy = toId));
    if (mine.length) this._changed(`reassign`);
    return mine.length;
  }

  upcoming(count) {
    return this.items.slice(this.index + 1, this.index + 1 + count);
  }

  _make(track, addedBy) {
    return { queueId: this._id(), track, addedBy: addedBy ?? null, addedAt: this._now() };
  }

  _changed(type) {
    this.emit(`change`, { type });
  }

  add(track, addedBy) {
    return this.addMany([track], addedBy)[0];
  }

  addMany(tracks, addedBy) {
    const made = tracks.map(t => this._make(t, addedBy));
    if (!made.length) return made;
    this.items.push(...made);
    if (this.index === -1) this.index = 0;
    this._changed(`add`);
    return made;
  }

  /**
   * Round-robin add for guests. Each upcoming song gets a round number (the nth song by its adder);
   * the new song joins its adder's next round, right before the first song in a later round (or at the end).
   * A null adder (autoplay) counts as one person.
   * The current song and the one after it never move, so everything lands after them.
   */
  addFairMany(tracks, addedBy) {
    const made = tracks.map(t => this._make(t, addedBy));
    if (!made.length) return made;
    if (this.index === -1) {
      this.items.push(...made);
      this.index = 0;
    } else {
      made.forEach(item => this.items.splice(this._fairIndex(item.addedBy), 0, item));
    }
    this._changed(`add`);
    return made;
  }

  _fairIndex(addedBy) {
    const start = this.index + 2;
    const counts = new Map();
    const rounds = this.items.slice(start).map(it => counts.set(it.addedBy, (counts.get(it.addedBy) ?? 0) + 1).get(it.addedBy));
    const mine = (counts.get(addedBy) ?? 0) + 1;
    const later = rounds.findIndex(round => round > mine);
    return later === -1 ? this.items.length : start + later;
  }

  playNext(track, addedBy) {
    return this.playNextMany([track], addedBy)[0];
  }

  playNextMany(tracks, addedBy) {
    const made = tracks.map(t => this._make(t, addedBy));
    if (!made.length) return made;
    if (this.index === -1) {
      this.items.push(...made);
      this.index = 0;
    } else {
      this.items.splice(this.index + 1, 0, ...made);
    }
    this._changed(`playNext`);
    return made;
  }

  /** Moves a queued item to play right after the current one. Returns the item, or null if unknown or current. */
  moveNext(queueId) {
    const from = this.items.findIndex(it => it.queueId === queueId);
    if (from === -1 || from === this.index) return null;
    const [item] = this.items.splice(from, 1);
    if (from < this.index) this.index -= 1;
    this.items.splice(this.index + 1, 0, item);
    this._changed(`moveNext`);
    return item;
  }

  /** Removes one item. Returns `{ item, wasCurrent }` or null if unknown. */
  remove(queueId) {
    const i = this.items.findIndex(it => it.queueId === queueId);
    if (i === -1) return null;
    const [item] = this.items.splice(i, 1);
    const wasCurrent = i === this.index;
    if (this.items.length === 0) this.index = -1;
    else if (i < this.index) this.index -= 1;
    else if (wasCurrent && this.index >= this.items.length) this.index = this.items.length - 1;
    this._changed(`remove`);
    return { item, wasCurrent };
  }

  /** Removes several items with one change. Returns `{ removed, wasCurrent }` or null if none were known. */
  removeMany(queueIds) {
    const ids = new Set(queueIds);
    const removed = this.items.filter(it => ids.has(it.queueId));
    if (!removed.length) return null;
    const wasCurrent = ids.has(this.current?.queueId);
    const before = this.items.slice(0, this.index).filter(it => !ids.has(it.queueId)).length;
    this.items = this.items.filter(it => !ids.has(it.queueId));
    this.index = this.items.length === 0 ? -1 : Math.min(before, this.items.length - 1);
    this._changed(`remove`);
    return { removed, wasCurrent };
  }

  /** Merges new track fields (cleaner title, artwork...) into one item. Returns the item or null if unknown. */
  updateTrack(queueId, fields) {
    const item = this.items.find(it => it.queueId === queueId);
    if (!item) return null;
    item.track = { ...item.track, ...fields };
    this._changed(`update`);
    return item;
  }

  clear() {
    this.items = [];
    this.index = -1;
    this._changed(`clear`);
  }

  /**
   * New order given as queueIds (or objects carrying a queueId). Unknown ids are ignored and
   * items not mentioned keep their relative order at the end, so a stale client can't lose songs.
   */
  reorder(order) {
    const currentId = this.current?.queueId;
    const next = this.resolveOrder(order);
    this.items = next;
    this.index = currentId ? next.findIndex(it => it.queueId === currentId) : -1;
    this._changed(`reorder`);
  }

  /** The items in the order reorder() would leave them. */
  resolveOrder(order) {
    const byId = new Map(this.items.map(it => [it.queueId, it]));
    const next = [];
    for (const entry of order ?? []) {
      const id = typeof entry === `string` ? entry : entry?.queueId;
      const item = byId.get(id);
      if (item) {
        next.push(item);
        byId.delete(id);
      }
    }
    // Phones only see recent history, so songs played before everything they sent stay in front
    const firstSent = Math.min(...next.map(item => this.items.indexOf(item)));
    const leftOver = [...byId.values()];
    return [...leftOver.filter(item => this.items.indexOf(item) < firstSent), ...next, ...leftOver.filter(item => this.items.indexOf(item) > firstSent)];
  }

  /** What phones are sent: the last few played songs, then the current one and everything after. */
  window(keepPlayed) {
    const from = Math.max(0, this.index - keepPlayed);
    return { items: this.items.slice(from), index: this.index < 0 ? this.index : this.index - from };
  }

  /** Shuffles the queue, keeping the current item first. */
  shuffle() {
    const cur = this.current;
    if (!cur) return;
    const rest = shuffleArray(
      this.items.filter(it => it !== cur),
      this._random
    );
    this.items = [cur, ...rest];
    this.index = 0;
    this._changed(`shuffle`);
  }

  cycleRepeat() {
    this.repeat =
      this.repeat === REPEAT_OFF ? REPEAT_QUEUE : this.repeat === REPEAT_QUEUE ? REPEAT_SONG : REPEAT_OFF;
    this._changed(`repeat`);
    return this.repeat;
  }

  /** Manual skip forward. Wraps only when repeating the queue. Returns the new current or null. */
  next() {
    if (this.index + 1 < this.items.length) this.index += 1;
    else if (this.repeat === REPEAT_QUEUE && this.items.length > 0) this.index = 0;
    else return null;
    this._changed(`next`);
    return this.current;
  }

  prev() {
    if (this.index <= 0) return null;
    this.index -= 1;
    this._changed(`prev`);
    return this.current;
  }

  /**
   * The current item finished playing on its own. Honors repeat modes.
   * Returns `{ item, replay }` for what should play next, or null if the queue is done.
   */
  advance() {
    if (!this.current) return null;
    if (this.repeat === REPEAT_SONG) return { item: this.current, replay: true };
    const item = this.next();
    return item ? { item, replay: false } : null;
  }

  jumpTo(queueId) {
    const i = this.items.findIndex(it => it.queueId === queueId);
    if (i === -1) return null;
    this.index = i;
    this._changed(`jump`);
    return this.current;
  }
}
