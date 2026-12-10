import { trackKey } from "../utilities/track.js";

/** Splits tracks into those not yet coming up and those already upcoming (or repeated within the batch). */
export const splitDuplicates = (engine, tracks, nameOf, selfName) => {
  const seen = new Map(engine.items.slice(engine.index + 1).map(item => [trackKey(item.track), nameOf(item.addedBy)]));
  const fresh = [];
  const duplicates = [];
  tracks.forEach(track => {
    const key = trackKey(track);
    if (seen.has(key)) return duplicates.push({ track, addedBy: seen.get(key) });
    seen.set(key, selfName);
    fresh.push(track);
  });
  return { fresh, duplicates };
};

export const duplicateMessage = (duplicates, requested) =>
  requested === 1 ? `Already in the queue (added by ${duplicates[0].addedBy})` : `Skipped ${duplicates.length} already in the queue`;
