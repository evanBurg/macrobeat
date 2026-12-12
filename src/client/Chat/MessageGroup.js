import React from "react";
import { IoLockClosed } from "react-icons/io5";
import { UserAvatar } from "../Components/avatar";
import SwipeRow from "../Components/SwipeRow";
import DrawingView from "../Components/DrawingView";
import { formatTime } from "../Components/time";
import { canDelete, whisperLabel } from "./chatTools";

const Bubble = ({ message, mine, whisper }) => (
  <div className={`ch-bubble ${mine ? "ch-mine" : ""} ${whisper ? "ch-whisper" : ""}`}>
    {message.text && <div className="ch-text">{message.text}</div>}
    {message.drawing && <DrawingView className="ch-draw" drawing={message.drawing} />}
  </div>
);

// One sender's run of messages: avatar, name and time once, then a bubble for each
const MessageGroup = ({ group, user, me, userID, isHost, nameOf, onDelete }) => {
  const mine = group.from === userID;
  const whisper = group.to !== null;
  const name = mine ? "You" : user.name || "Guest";

  return (
    <div className={`ch-group ${whisper ? "ch-group-whisper" : ""}`}>
      <UserAvatar profile id={group.from} name={mine ? me.name : user.name} version={mine ? me.avatarVersion : user.avatarVersion} size={36} />
      <div className="ch-col">
        <div className="ch-meta">
          <b>{name}</b>
          <time>{formatTime(group.createdAt)}</time>
          {whisper && (
            <span className="ch-tag">
              <IoLockClosed /> {whisperLabel(group.items[0], userID, nameOf)}
            </span>
          )}
        </div>
        {group.items.map(message =>
          canDelete(message, userID, isHost) ? (
            <SwipeRow key={message.id} className="ch-sw" onLongPress={() => onDelete(message)}>
              <Bubble message={message} mine={mine} whisper={whisper} />
            </SwipeRow>
          ) : (
            <Bubble key={message.id} message={message} mine={mine} whisper={whisper} />
          )
        )}
      </div>
    </div>
  );
};

export default MessageGroup;
