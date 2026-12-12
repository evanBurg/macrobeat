import React, { Component } from "react";
import { UserAvatar } from "../Components/avatar";
import BlobEmoji from "./BlobEmoji";
import Sticker from "./Sticker";
import { FLOAT_MS, floatOf, withReaction } from "./reactionTools";
import "./reactions.css";

// Emoji and stickers drift up the screen as `reaction` events arrive. "tv" is big and carries the sender's face.
class FloatingReactions extends Component {
  state = { items: [] };

  seq = 0;
  timers = new Set();

  componentDidMount() {
    this.props.socket.on("reaction", this.onReaction);
  }

  componentWillUnmount() {
    this.props.socket.off("reaction", this.onReaction);
    this.timers.forEach(clearTimeout);
  }

  onReaction = reaction => {
    if (!reaction || !(reaction.emoji || reaction.sticker)) return;
    const item = floatOf(reaction, ++this.seq);
    this.setState(({ items }) => ({ items: withReaction(items, item) }));
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.setState(({ items }) => ({ items: items.filter(i => i.id !== item.id) }));
    }, FLOAT_MS + item.delay + 200);
    this.timers.add(timer);
  };

  render() {
    const { variant = "phone", userById } = this.props;
    const tv = variant === "tv";
    return (
      <div className={`rx rx-${variant}`} aria-hidden="true">
        {this.state.items.map(item => {
          const user = tv && userById ? userById(item.userId) : null;
          return (
            <span key={item.id} className="rx-item" style={{ left: `${item.left}%`, "--drift": `${item.drift}px`, animationDuration: `${FLOAT_MS}ms`, animationDelay: `${item.delay}ms` }}>
              {item.sticker
                ? <Sticker className="rx-sticker" id={item.sticker} size="var(--rx-sticker)" />
                : <BlobEmoji className="rx-emoji" emoji={item.emoji} size="var(--rx-size)" />}
              {tv && user && <UserAvatar id={user.id} name={user.name} version={user.avatarVersion} size="calc(var(--u, 1vw) * 1.8)" className="rx-ua" />}
            </span>
          );
        })}
      </div>
    );
  }
}

export default FloatingReactions;
