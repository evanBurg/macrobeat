import crypto from "node:crypto";

export const songKey = song => `${song.source}:${song.id}`;

// Same library, same version, even across restarts, so a phone's saved copy stays good
export const libraryVersion = songs => crypto.createHash(`sha1`).update(JSON.stringify(songs)).digest(`base64url`).slice(0, 16);

/** Songs that are new or changed (in library order) and keys of songs that are gone. */
export const libraryDelta = (before, after) => {
  const old = new Map(before.map(song => [songKey(song), JSON.stringify(song)]));
  const upserts = after.filter(song => old.get(songKey(song)) !== JSON.stringify(song));
  const kept = new Set(after.map(songKey));
  const removed = before.map(songKey).filter(key => !kept.has(key));
  return { upserts, removed };
};

/**
 * Tracks what phones were last sent, so a change goes out as just the songs that moved
 * and a phone whose saved copy is current gets nothing on reconnect.
 */
export const createLibrarySync = ({ load }) => {
  let songs = load();
  let version = libraryVersion(songs);
  return {
    current: () => ({ songs, version }),
    change: () => {
      const next = load();
      const nextVersion = libraryVersion(next);
      if (nextVersion === version) return null;
      const delta = { from: version, version: nextVersion, ...libraryDelta(songs, next) };
      songs = next;
      version = nextVersion;
      return delta;
    }
  };
};
