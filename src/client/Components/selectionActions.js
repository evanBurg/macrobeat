import { plural, shuffled } from "../Library/libraryTools";
import { canEditSong } from "./permissions";
import { songKey } from "./selection";

const SHUFFLE_FROM = 3;

// Which bulk actions the picked songs allow, each with the songs it will touch.
// `inLibrary(song)` says if a song is already in the library; `currentId` is the playing queueId.
export const planActions = ({ songs, scope, isHost, userID, inLibrary, currentId }) => {
  if (songs.length === 0) return [];
  if (songs.every(song => song.queueId)) {
    const mine = songs.filter(song => canEditSong(isHost, userID, song));
    const movable = mine.filter(song => song.queueId !== currentId);
    return [
      movable.length > 0 && { key: "queueNext", songs: movable },
      { key: "playlist", songs },
      mine.length > 0 && { key: "queueRemove", songs: mine }
    ].filter(Boolean);
  }
  const have = songs.filter(inLibrary);
  const missing = songs.filter(song => !inLibrary(song));
  const scoped = scope && scope.remove && songs.every(song => scope.songs.some(other => songKey(other) === songKey(song)));
  return [
    { key: "queue", songs },
    { key: "next", songs },
    songs.length >= SHUFFLE_FROM && { key: "shuffle", songs },
    { key: "playlist", songs },
    missing.length > 0 && { key: "save", songs: missing },
    have.length > 0 && { key: "unsave", songs: have },
    scoped && { key: "playlistRemove", songs }
  ].filter(Boolean);
};

export const doneMessage = (key, count) => {
  const songs = plural(count, "song");
  switch (key) {
    case "queue": return `Added ${songs} to the queue`;
    case "next": return `Playing ${songs} next`;
    case "shuffle": return `Shuffled ${songs}, playing next`;
    case "save": return `Added ${songs} to the library`;
    case "unsave": return `Removed ${songs} from the library`;
    case "playlistRemove": return `Removed ${songs} from the playlist`;
    case "queueNext": return `Moved ${songs} up next`;
    case "queueRemove": return `Removed ${songs} from the queue`;
    default: return "";
  }
};

// Runs one planned action. Returns false when the caller should leave the selection alone.
export const runAction = (ctx, { key, songs }, scope) => {
  const queue = ctx.Queue;
  if (!queue) return false;
  switch (key) {
    case "queue": queue.AddSongsToQueue(songs); break;
    case "next": queue.PlaySongsNext(songs); break;
    case "shuffle": queue.PlaySongsNext(shuffled(songs)); break;
    case "save": songs.forEach(song => queue.AddToLibrary(song)); break;
    case "unsave": songs.forEach(song => queue.RemoveFromLibrary(song)); break;
    case "playlistRemove": scope.remove(songs); break;
    // Each one goes right after the playing song, so the last picked goes first to land in pick order
    case "queueNext": [...songs].reverse().forEach(song => queue.PlayNext(song)); break;
    case "queueRemove": queue.RemoveSongsFromQueue(songs); break;
    default: return false;
  }
  const message = doneMessage(key, songs.length);
  if (message) ctx.notify(message);
  return true;
};
