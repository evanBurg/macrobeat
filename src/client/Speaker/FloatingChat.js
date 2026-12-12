import React, { Component } from "react";
import { UserAvatar } from "../Components/avatar";
import DrawingView from "../Components/DrawingView";
import { CHAT_FLOAT_MS, chatFloatOf, placeChat, withChat } from "./chatFloat";

// Room messages drift up the TV like reactions, slower so they can be read. Whispers never reach the TV.
class FloatingChat extends Component {
  state = { items: [] };

  seq = 0;
  timers = new Set();
  lastStarts = [-Infinity, -Infinity];

  componentDidMount() {
    this.props.socket.on("chat:message", this.onMessage);
  }

  componentWillUnmount() {
    this.props.socket.off("chat:message", this.onMessage);
    this.timers.forEach(clearTimeout);
  }

  onMessage = message => {
    const now = performance.now();
    const place = placeChat(this.lastStarts, now);
    const item = chatFloatOf(message, ++this.seq, Math.random, place);
    if (!item) return;
    this.lastStarts[place.lane] = now + place.delay;
    this.setState(({ items }) => ({ items: withChat(items, item) }));
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.setState(({ items }) => ({ items: items.filter(i => i.id !== item.id) }));
    }, item.delay + CHAT_FLOAT_MS + 200);
    this.timers.add(timer);
  };

  render() {
    const { userById } = this.props;
    return (
      <div className="tc" aria-hidden="true">
        {this.state.items.map(item => {
          const user = userById(item.from);
          return (
            <div key={item.id} className="tc-item" style={{ left: `${item.left}%`, "--drift": `${item.drift}px`, "--tc-slot": item.slot, animationDuration: `${CHAT_FLOAT_MS}ms`, animationDelay: `${item.delay}ms` }}>
              {user && <UserAvatar id={user.id} name={user.name} version={user.avatarVersion} size="calc(var(--u) * 3)" className="tc-ua" />}
              <div className="tc-bubble">
                {user && user.name && <div className="tc-name">{user.name}</div>}
                {item.text && <div className="tc-text">{item.text}</div>}
                {item.drawing && <DrawingView className="tc-draw" drawing={item.drawing} />}
              </div>
            </div>
          );
        })}
      </div>
    );
  }
}

export default FloatingChat;
