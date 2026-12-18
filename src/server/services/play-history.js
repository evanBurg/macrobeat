import { Song, PlayHistory } from "../models/index.js";
import { logger } from "../utilities/logger.js";
import { enrichSong } from "./library-enrichment.js";

const log = logger(`queue`);

export const MIN_PLAY_MS = 5000;
export const LIBRARY_AFTER_MS = 30000;

const trackKey = track => `${track.Type}:${track.ID}`;

/**
 * Records what the speaker actually played. Playback feeds it position reports
 * (`progress`) and says how a play ended (`finish`).
 * A play's time is the furthest position reported, so seeks don't inflate it much.
 */
export class HistoryRecorder {
  constructor({ now = Date.now, onChange = () => {}, onLibraryChange = () => {}, saveSong = Song.save, enrich = enrichSong } = {}) {
    this._now = now;
    this._onChange = onChange;
    this._onLibraryChange = onLibraryChange;
    this._saveSong = saveSong;
    this._enrich = enrich;
    this.open = null;
  }

  _begin(item) {
    if (this.open && this.open.item.queueId !== item.queueId) this.finish(`skipped`);
    this.open ??= { item, startedAt: this._now(), maxMs: 0, durationMs: 0, saved: false };
    return this.open;
  }

  _durationMs(play) {
    return play.durationMs || (play.item.track.Length || 0) * 1000;
  }

  _autoSave(play, playedMs) {
    const duration = this._durationMs(play);
    if (play.saved || playedMs < Math.min(LIBRARY_AFTER_MS, duration ? duration / 2 : Infinity)) return;
    play.saved = true;
    try {
      const record = Song.toRecord(play.item.track);
      this._saveSong(record, play.item.addedBy);
      this._enrich(record, this._onLibraryChange);
      this._onLibraryChange();
      this._onChange();
    } catch (err) {
      log.warn(`couldn't add played song to the library`, { err });
    }
  }

  /** The speaker reported a position while playing this item; the first report opens the play. */
  progress(item, positionMs, durationMs) {
    if (!item) return;
    const play = this._begin(item);
    if (Number.isFinite(durationMs) && durationMs > 0) play.durationMs = durationMs;
    if (Number.isFinite(positionMs)) play.maxMs = Math.max(play.maxMs, positionMs);
    this._autoSave(play, play.maxMs);
  }

  /** reason is `completed` (the speaker said the track ended) or `skipped` (anything else). */
  finish(reason, item) {
    if (!this.open && reason === `completed` && item) this._begin(item);
    const play = this.open;
    if (!play) return;
    this.open = null;
    const completed = reason === `completed`;
    const durationMs = this._durationMs(play);
    const playedMs = Math.round(completed ? Math.max(play.maxMs, durationMs) : play.maxMs);
    if (playedMs < MIN_PLAY_MS) return;
    this._autoSave(play, playedMs);
    try {
      PlayHistory.add({
        queueId: play.item.queueId,
        trackKey: trackKey(play.item.track),
        track: play.item.track,
        addedBy: play.item.addedBy,
        startedAt: play.startedAt,
        playedMs,
        durationMs,
        completed
      });
      this._onChange();
    } catch (err) {
      log.warn(`couldn't record play history`, { err });
    }
  }
}
