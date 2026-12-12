import React from "react";
import { IoList, IoListCircle, IoPlay, IoShuffle } from "react-icons/io5";
import { plural, shuffled } from "../Library/libraryTools";

// Play all and Shuffle go next in the queue and Add all goes to the end; none of them need host rights
const CollectionActions = ({ songs, queue, notify, onPlaylist }) => {
  const run = (done, act) => () => {
    if (!queue || songs.length === 0) return;
    act(queue);
    notify(done);
  };
  const count = plural(songs.length, "song");

  return (
    <div className="cv-actions">
      <button type="button" className="mb-button mb-button-primary cv-play" onClick={run(`Playing ${count} next`, q => q.PlaySongsNext(songs))}>
        <IoPlay /> Play all
      </button>
      <button type="button" className="mb-button cv-shuffle" onClick={run(`Shuffled ${count}, playing next`, q => q.PlaySongsNext(shuffled(songs)))}>
        <IoShuffle /> Shuffle
      </button>
      <button type="button" className="mb-button cv-add" onClick={run(`Added ${count} to the queue`, q => q.AddSongsToQueue(songs))}>
        <IoList /> Add all to queue
      </button>
      {onPlaylist && (
        <button type="button" className="mb-button cv-add" onClick={() => songs.length > 0 && onPlaylist(songs)}>
          <IoListCircle /> Add all to playlist
        </button>
      )}
    </div>
  );
};

export default CollectionActions;
