import React from "react";
import { IoPlay, IoShuffle } from "react-icons/io5";
import { plural, shuffled } from "../Library/libraryTools";
import SelectButton from "./SelectButton";

// Play all and Shuffle go next in the queue; none of them need host rights
const CollectionActions = ({ songs, queue, notify }) => {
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
      <SelectButton className="mb-button cv-add" />
    </div>
  );
};

export default CollectionActions;
