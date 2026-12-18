import React from "react";
import { UserAvatar } from "../Components/avatar";
import { artistLine } from "../Components/songText";
import { AutoPick, isAutoPick } from "../Components/AutoPick";

export const UpNext = ({ songs, userById, more = 0, art = url => url }) => (
  <div className="sp-next">
    <div className="sp-next-label">Up next</div>
    {songs.length === 0 ? (
      <div className="sp-next-empty">Queue a song from your phone</div>
    ) : (
      <div className="sp-next-list">
        {songs.map((song, i) => {
          const adder = song.addedBy && userById(song.addedBy);
          return (
            <div className="sp-next-item" key={song.queueId || i}>
              <div className="sp-next-art" style={song.Image ? { backgroundImage: `url("${art(song.Image)}")` } : null} />
              <div className="sp-next-text">
                <div className="sp-next-title">{song.Name}</div>
                <div className="sp-next-artist">{artistLine(song)}</div>
              </div>
              {!song.addedBy && isAutoPick(song) && <AutoPick size="calc(var(--u) * 3.8)" />}
              {song.addedBy && <UserAvatar id={song.addedBy} name={adder?.name} version={adder?.avatarVersion} size="calc(var(--u) * 3.8)" className="sp-ua" />}
            </div>
          );
        })}
        {more > 0 && <div className="sp-next-more">+{more} more</div>}
      </div>
    )}
  </div>
);
