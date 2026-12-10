import { IoAdd, IoPlaySkipForward, IoTrash } from "react-icons/io5";

// Songs from history and stats may not be in the library, which changes what the context menu offers
export const trackType = (ctx, track) =>
  ctx.Library && ctx.Library.Songs.some(song => song.ID === track.ID) ? "song" : "searchSong";

export const addAction = (ctx, song) => ({
  icon: IoAdd,
  label: "Add",
  color: "var(--accent)",
  text: "var(--on-accent)",
  onTrigger: () => ctx.Queue && ctx.Queue.AddToQueue(song)
});

export const nextAction = (ctx, song) => ({
  icon: IoPlaySkipForward,
  label: "Next",
  color: "var(--warm)",
  text: "var(--bg)",
  onTrigger: () => ctx.Queue && ctx.Queue.PlayNext(song)
});

export const removeAction = (ctx, song) => ({
  icon: IoTrash,
  label: "Remove",
  color: "var(--danger)",
  text: "#fff",
  onTrigger: () => ctx.Queue && ctx.Queue.RemoveFromQueue(song)
});

// Swipe right to add to the queue, left to play next
export const rowActions = (ctx, song) => ({ right: addAction(ctx, song), left: nextAction(ctx, song) });
